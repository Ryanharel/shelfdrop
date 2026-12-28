from __future__ import annotations

import json
import logging
import os
import shutil
import uuid
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import List, Optional

from fastapi import Depends, FastAPI, File, Form, HTTPException, Query, Request, Response, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

# Prevent httpx/httpcore from logging query-string API keys (e.g., SerpAPI api_key=...) in server logs
logging.getLogger("httpx").setLevel(logging.WARNING)
logging.getLogger("httpcore").setLevel(logging.WARNING)
logging.getLogger("primp").setLevel(logging.WARNING)
logging.getLogger("ddgs").setLevel(logging.WARNING)

from .auth import (
    SESSION_COOKIE_NAME,
    create_and_send_otp,
    extract_session_token,
    get_google_client_id,
    get_optional_user,
    is_smtp_configured,
    require_user,
    revoke_session,
    verify_google_id_token_and_login,
    verify_otp_and_create_session,
)
from .billing import (
    PLANS_BY_ID,
    PRICING_PLANS,
    add_credits,
    consume_credits,
    get_checkout_url_for_plan,
    get_user_wallet,
    verify_lemonsqueezy_signature,
    verify_stripe_signature,
)
from .catalog import build_unified_master_catalog
from .cloud_storage import (
    PRIVATE_BUCKET,
    PUBLIC_BUCKET,
    delete_storage_objects,
    download_private_shelf_bytes,
    extract_filename_from_media_url,
    upload_private_shelf_bytes,
    upload_public_crop_bytes,
)
from .config import (
    BASE_DIR,
    CROPS_DIR,
    EXCHANGE_RATES_FROM_THB,
    SAMPLES_DIR,
    UPLOADS_DIR,
    is_supabase_enabled,
)
from .detector import has_local_yolo_detector
from .db import (
    create_store_order,
    delete_user_scan,
    find_public_product,
    find_user_product,
    get_or_create_store_profile,
    get_public_scan,
    get_store_profile_by_slug,
    get_user_by_email,
    get_user_scan,
    init_db,
    list_seller_orders,
    list_user_scans,
    load_user_integrations,
    load_user_settings,
    save_user_config,
    save_user_scan,
    update_seller_order_status,
    update_store_profile,
)
from .divider_batch import run_divider_batch_pipeline
from .enricher import enrich_product_from_web, generate_social_caption
from .exporter import (
    export_amazon_csv,
    export_ebay_csv,
    export_excel_csv,
    export_shopee_lazada_csv,
    export_shopify_csv,
    export_whatnot_csv,
    export_woocommerce_csv,
)
from .models import (
    HandoffState,
    ListingPreset,
    ProductItem,
    ProductUpdateRequest,
    SavedDescriptionTemplate,
    ScanPricingUpdateRequest,
    ScanRecord,
    UserIntegrations,
)
from .oauth_shopify import (
    build_shopify_authorize_url,
    exchange_shopify_callback,
    get_shopify_oauth_config,
)
from .marketplace_oauth import (
    build_shopee_authorize_url,
    build_tiktok_authorize_url,
    exchange_shopee_callback,
    exchange_tiktok_callback,
    get_shopee_oauth_config,
    get_tiktok_oauth_config,
)
from .pipeline import compute_sell_price, run_shelf_scan_pipeline
from .publishers import publish_scan_to_platform, test_platform_connection
from .vision_ai import generate_ai_white_studio_packshot

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(name)s: %(message)s")
logger = logging.getLogger(__name__)

# Ensure SQLite tables exist on startup
init_db()

app = FastAPI(title="ShelfDrop AI — Multi-Tenant Shelf-to-Store Engine", version="2.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Strict private media serving:
# - Original shelf uploads (/api/media/uploads/*) are STRICTLY owner-only (authenticated user_id check!)
# - Annotated shelf overlays (/api/media/crops/*_annotated.jpg) are strictly owner-only
if SAMPLES_DIR.is_dir():
    app.mount("/api/media/samples", StaticFiles(directory=str(SAMPLES_DIR)), name="samples")


def _get_base_url(request: Request) -> str:
    proto = request.headers.get("x-forwarded-proto") or request.url.scheme
    host = request.headers.get("x-forwarded-host") or request.headers.get("host") or request.url.netloc
    return f"{proto}://{host}".rstrip("/")


def _is_https(request: Request) -> bool:
    proto = (request.headers.get("x-forwarded-proto") or request.url.scheme or "").lower()
    return proto == "https"


@app.get("/api/media/uploads/{filename}")
def api_private_upload_media(filename: str, user: dict = Depends(require_user)):
    safe_name = Path(filename).name
    user_scans = list_user_scans(user["id"])
    expected_url = f"/api/media/uploads/{safe_name}"
    if not any(s.image_url == expected_url for s in user_scans):
        raise HTTPException(status_code=403, detail="Access denied: shelf photo belongs to another account.")
    blob = download_private_shelf_bytes(safe_name)
    if not blob:
        raise HTTPException(status_code=404, detail="Original shelf photo was deleted.")
    data, ctype = blob
    return Response(content=data, media_type=ctype, headers={"Cache-Control": "private, max-age=3600"})


@app.get("/api/media/crops/{filename}")
def api_crop_media(filename: str, request: Request):
    safe_name = Path(filename).name
    if safe_name.endswith("_annotated.jpg"):
        user = get_optional_user(request)
        if not user:
            raise HTTPException(status_code=401, detail="Authentication required.")
        expected = f"/api/media/crops/{safe_name}"
        if not any(s.annotated_url == expected for s in list_user_scans(user["id"])):
            raise HTTPException(status_code=403, detail="Access denied.")
        blob = download_private_shelf_bytes(safe_name)
        if not blob:
            raise HTTPException(status_code=404, detail="Image not found")
        data, ctype = blob
        return Response(content=data, media_type=ctype, headers={"Cache-Control": "private, max-age=3600"})

    file_path = CROPS_DIR / safe_name
    if not file_path.is_file():
        raise HTTPException(status_code=404, detail="Image not found")
    return FileResponse(file_path)


# --- Request Bodies ---

class OtpRequestBody(BaseModel):
    email: str
    lang: str = "en"


class OtpVerifyBody(BaseModel):
    email: str
    code: str
    lang: str = "en"


class GoogleAuthBody(BaseModel):
    credential: str
    lang: str = "en"


class EnrichQueryBody(BaseModel):
    query: Optional[str] = None
    lang: str = "en"


class SampleScanRequest(BaseModel):
    sample_id: str
    auto_enrich: bool = True
    lang: str = "en"


class PublishRequestBody(BaseModel):
    product_ids: Optional[List[str]] = None


class CheckoutRequestBody(BaseModel):
    plan_id: str


class MarketPriceApplyBody(BaseModel):
    offset_percent: float = -5.0
    rounding_mode: Optional[str] = None


class ShopifyOAuthStartBody(BaseModel):
    shop_domain: str


class StoreProfileUpdateBody(BaseModel):
    store_slug: Optional[str] = None
    store_name: Optional[str] = None
    tagline: Optional[str] = None
    whatsapp_number: Optional[str] = None
    line_id: Optional[str] = None
    promptpay_id: Optional[str] = None
    stripe_payment_link: Optional[str] = None
    currency: Optional[str] = None


class OrderItemInput(BaseModel):
    product_id: str
    title: str
    sku: str = ""
    quantity: int = 1
    unit_price: float = 0.0
    image_url: str = ""


class PublicOrderCreateBody(BaseModel):
    buyer_name: str
    buyer_contact: str
    buyer_address: str = ""
    payment_method: str = "whatsapp_line"
    note: str = ""
    items: List[OrderItemInput]


class OrderStatusUpdateBody(BaseModel):
    status: str


class SettingsUpdateRequest(BaseModel):
    gemini_api_key: Optional[str] = None
    gemini_model: Optional[str] = None
    default_shelf_currency: Optional[str] = None
    default_sell_currency: Optional[str] = None
    default_exchange_rate: Optional[float] = None
    default_markup_percent: Optional[float] = None
    default_rounding_mode: Optional[str] = None
    detection_confidence: Optional[float] = None
    deduplicate_facings: Optional[bool] = None
    auto_enrich_limit: Optional[int] = None
    auto_select_web_image: Optional[bool] = None
    auto_delete_source_photo: Optional[bool] = None
    store_name: Optional[str] = None


class IntegrationsUpdateRequest(BaseModel):
    gemini_api_key: Optional[str] = None
    gemini_model: Optional[str] = None
    openai_api_key: Optional[str] = None
    openai_model: Optional[str] = None

    serpapi_api_key: Optional[str] = None
    google_cse_api_key: Optional[str] = None
    google_cse_cx: Optional[str] = None
    auto_select_web_image: Optional[bool] = None

    shopify_shop_domain: Optional[str] = None
    shopify_access_token: Optional[str] = None
    shopify_api_version: Optional[str] = None
    shopify_auto_publish: Optional[bool] = None

    woo_store_url: Optional[str] = None
    woo_consumer_key: Optional[str] = None
    woo_consumer_secret: Optional[str] = None
    woo_auto_publish: Optional[bool] = None

    shopee_partner_id: Optional[str] = None
    shopee_partner_key: Optional[str] = None
    shopee_shop_id: Optional[str] = None
    shopee_access_token: Optional[str] = None
    shopee_region: Optional[str] = None
    shopee_auto_publish: Optional[bool] = None

    tiktok_app_key: Optional[str] = None
    tiktok_app_secret: Optional[str] = None
    tiktok_shop_cipher: Optional[str] = None
    tiktok_access_token: Optional[str] = None
    tiktok_region: Optional[str] = None
    tiktok_auto_publish: Optional[bool] = None

    webhook_url: Optional[str] = None
    webhook_api_key: Optional[str] = None
    webhook_platform_label: Optional[str] = None
    webhook_auto_publish: Optional[bool] = None


def _mask_secret(val: str) -> str:
    if not val:
        return ""
    if len(val) <= 8:
        return "••••••"
    return f"{val[:4]}••••{val[-4:]}"


def _serialize_integrations(integ: UserIntegrations) -> dict:
    return {
        # Vision AI
        "has_gemini_key": bool(integ.gemini_api_key),
        "gemini_api_key_masked": _mask_secret(integ.gemini_api_key),
        "gemini_model": integ.gemini_model,
        "has_openai_key": bool(integ.openai_api_key),
        "openai_api_key_masked": _mask_secret(integ.openai_api_key),
        "openai_model": integ.openai_model,
        # Web Search / Catalog
        "has_serpapi_key": bool(integ.serpapi_api_key),
        "serpapi_api_key_masked": _mask_secret(integ.serpapi_api_key),
        "has_google_cse_key": bool(integ.google_cse_api_key),
        "google_cse_api_key_masked": _mask_secret(integ.google_cse_api_key),
        "google_cse_cx": integ.google_cse_cx,
        "auto_select_web_image": integ.auto_select_web_image,
        # Shopify
        "shopify_shop_domain": integ.shopify_shop_domain,
        "has_shopify_token": bool(integ.shopify_access_token),
        "shopify_access_token_masked": _mask_secret(integ.shopify_access_token),
        "shopify_api_version": integ.shopify_api_version,
        "shopify_auto_publish": integ.shopify_auto_publish,
        "shopify_ready": bool(integ.shopify_shop_domain and integ.shopify_access_token),
        # WooCommerce
        "woo_store_url": integ.woo_store_url,
        "has_woo_key": bool(integ.woo_consumer_key),
        "woo_consumer_key_masked": _mask_secret(integ.woo_consumer_key),
        "has_woo_secret": bool(integ.woo_consumer_secret),
        "woo_consumer_secret_masked": _mask_secret(integ.woo_consumer_secret),
        "woo_auto_publish": integ.woo_auto_publish,
        "woo_ready": bool(integ.woo_store_url and integ.woo_consumer_key and integ.woo_consumer_secret),
        # Shopee Open Platform Partner API
        "shopee_partner_id": integ.shopee_partner_id,
        "has_shopee_partner_key": bool(integ.shopee_partner_key),
        "shopee_partner_key_masked": _mask_secret(integ.shopee_partner_key),
        "shopee_shop_id": integ.shopee_shop_id,
        "has_shopee_token": bool(integ.shopee_access_token),
        "shopee_access_token_masked": _mask_secret(integ.shopee_access_token),
        "shopee_region": integ.shopee_region,
        "shopee_auto_publish": integ.shopee_auto_publish,
        "shopee_ready": bool(integ.shopee_shop_id and integ.shopee_access_token),
        # TikTok Shop Partner API
        "tiktok_app_key": integ.tiktok_app_key,
        "has_tiktok_app_secret": bool(integ.tiktok_app_secret),
        "tiktok_app_secret_masked": _mask_secret(integ.tiktok_app_secret),
        "tiktok_shop_cipher": integ.tiktok_shop_cipher,
        "has_tiktok_token": bool(integ.tiktok_access_token),
        "tiktok_access_token_masked": _mask_secret(integ.tiktok_access_token),
        "tiktok_region": integ.tiktok_region,
        "tiktok_auto_publish": integ.tiktok_auto_publish,
        "tiktok_ready": bool(integ.tiktok_access_token and (integ.tiktok_app_key or get_tiktok_oauth_config()[0])),
        # Webhook / Custom Store
        "webhook_url": integ.webhook_url,
        "has_webhook_key": bool(integ.webhook_api_key),
        "webhook_api_key_masked": _mask_secret(integ.webhook_api_key),
        "webhook_platform_label": integ.webhook_platform_label,
        "webhook_auto_publish": integ.webhook_auto_publish,
        "webhook_ready": bool(integ.webhook_url),
    }


def _apply_secret_field(updates: dict, field_name: str) -> None:
    if field_name not in updates:
        return
    val = (updates[field_name] or "").strip()
    if val == "__CLEAR__":
        updates[field_name] = ""
    elif val == "":
        updates.pop(field_name)
    else:
        updates[field_name] = val


# --- Health & Auth (Gmail-only OTP) ---

@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "version": "3.2.0",
        "multi_tenant": True,
        "database": "supabase" if is_supabase_enabled() else "sqlite_local",
        "storage": "supabase_storage" if is_supabase_enabled() else "local_disk",
        "vision_engine": (
            "gemini_native"
            if (os.getenv("VERCEL") or os.getenv("VERCEL_ENV") or not has_local_yolo_detector())
            else "yolo_world_hybrid"
        ),
        "auth_provider": "gmail_otp_only",
        "smtp_user": os.getenv("SMTP_USER", "shelfdropai@gmail.com").strip(),
        "smtp_configured": is_smtp_configured(),
    }


# --- Billing, Credits & Pay-Per-Upload ---

@app.get("/api/billing/plans")
def api_public_plans():
    return {"plans": PRICING_PLANS, "starter_free_credits": 15}


@app.get("/api/billing/status")
def api_billing_status(user: dict = Depends(require_user)):
    return get_user_wallet(user["id"])


@app.post("/api/billing/checkout")
def api_billing_checkout(body: CheckoutRequestBody, user: dict = Depends(require_user)):
    plan = PLANS_BY_ID.get(body.plan_id)
    if not plan:
        raise HTTPException(status_code=404, detail="Credit pack not found.")

    live_url = get_checkout_url_for_plan(plan["id"], user["email"])
    if live_url:
        return {
            "mode": "live_redirect",
            "checkout_url": live_url,
            "plan": plan,
        }

    # Sandbox / local test instant top-up when live payment links are not yet configured in .env
    new_plan = "pro" if plan["billing_type"] == "monthly" else "credits"
    new_balance = add_credits(
        user_id=user["id"],
        amount=int(plan["credits"]),
        reason=f"Purchased {plan['name']} (+{plan['credits']} credits — sandbox demo)",
        ref_id=plan["id"],
        new_plan=new_plan,
    )
    return {
        "mode": "sandbox_instant",
        "credits_added": int(plan["credits"]),
        "credits_balance": new_balance,
        "plan": plan,
        "message": f"Added {plan['credits']} credits to your account (sandbox mode).",
    }


@app.post("/api/billing/webhook/lemonsqueezy")
async def api_lemonsqueezy_webhook(request: Request):
    raw_body = await request.body()
    sig = request.headers.get("X-Signature", "")
    if not verify_lemonsqueezy_signature(raw_body, sig):
        raise HTTPException(status_code=401, detail="Invalid webhook signature")

    payload = json.loads(raw_body.decode("utf-8"))
    event_name = payload.get("meta", {}).get("event_name", "")
    if event_name not in ("order_created", "subscription_payment_success"):
        return {"ignored": True, "event": event_name}

    attrs = payload.get("data", {}).get("attributes", {})
    email = (attrs.get("user_email") or "").strip().lower()
    custom_plan_id = (payload.get("meta", {}).get("custom_data", {}) or {}).get("plan_id", "credits_100")
    plan = PLANS_BY_ID.get(custom_plan_id, PLANS_BY_ID["credits_100"])

    user = get_user_by_email(email)
    if not user:
        return {"ok": False, "reason": "user_not_found", "email": email}

    new_bal = add_credits(
        user_id=user["id"],
        amount=int(plan["credits"]),
        reason=f"Lemon Squeezy payment — {plan['name']}",
        ref_id=str(payload.get("data", {}).get("id", "")),
        new_plan="pro" if plan["billing_type"] == "monthly" else "credits",
    )
    return {"ok": True, "email": email, "credits_balance": new_bal}


@app.post("/api/billing/webhook/stripe")
async def api_stripe_webhook(request: Request):
    raw_body = await request.body()
    sig = request.headers.get("Stripe-Signature", "")
    if not verify_stripe_signature(raw_body, sig):
        raise HTTPException(status_code=401, detail="Invalid Stripe signature")

    event = json.loads(raw_body.decode("utf-8"))
    if event.get("type") not in ("checkout.session.completed", "invoice.paid"):
        return {"ignored": True, "type": event.get("type")}

    obj = (event.get("data") or {}).get("object") or {}
    email = (
        (obj.get("customer_details") or {}).get("email")
        or obj.get("customer_email")
        or ""
    ).strip().lower()
    plan_id = (
        obj.get("client_reference_id")
        or (obj.get("metadata") or {}).get("plan_id")
        or "credits_100"
    )
    plan = PLANS_BY_ID.get(plan_id, PLANS_BY_ID["credits_100"])
    user = get_user_by_email(email)
    if not user:
        return {"ok": False, "reason": "user_not_found", "email": email}

    new_bal = add_credits(
        user_id=user["id"],
        amount=int(plan["credits"]),
        reason=f"Stripe payment — {plan['name']}",
        ref_id=str(obj.get("id", "")),
        new_plan="pro" if plan["billing_type"] == "monthly" else "credits",
    )
    return {"ok": True, "email": email, "credits_balance": new_bal}


@app.get("/api/auth/config")
def api_auth_config():
    cid = get_google_client_id()
    return {
        "google_client_id": cid,
        "google_oauth_enabled": bool(cid),
        "smtp_configured": is_smtp_configured(),
    }


@app.post("/api/auth/request-code")
def api_request_code(body: OtpRequestBody):
    return create_and_send_otp(body.email, lang=body.lang)


@app.post("/api/auth/verify-code")
def api_verify_code(body: OtpVerifyBody, request: Request):
    user, token = verify_otp_and_create_session(body.email, body.code, lang=body.lang)
    resp = JSONResponse({"authenticated": True, "user": user, "token": token})
    resp.set_cookie(
        key=SESSION_COOKIE_NAME,
        value=token,
        httponly=True,
        secure=_is_https(request),
        samesite="lax",
        max_age=14 * 24 * 3600,
    )
    return resp


@app.post("/api/auth/google")
def api_google_login(body: GoogleAuthBody, request: Request):
    user, token = verify_google_id_token_and_login(body.credential, lang=body.lang)
    resp = JSONResponse({"authenticated": True, "user": user, "token": token})
    resp.set_cookie(
        key=SESSION_COOKIE_NAME,
        value=token,
        httponly=True,
        secure=_is_https(request),
        samesite="lax",
        max_age=14 * 24 * 3600,
    )
    return resp


@app.get("/api/auth/me")
def api_me(request: Request):
    user = get_optional_user(request)
    return {
        "authenticated": bool(user),
        "user": user,
        "smtp_configured": is_smtp_configured(),
    }


@app.post("/api/auth/logout")
def api_logout(request: Request):
    token = extract_session_token(request)
    if token:
        revoke_session(token)
    resp = JSONResponse({"logged_out": True})
    resp.delete_cookie(SESSION_COOKIE_NAME)
    return resp


# --- Built-in Sample Shelf Photos ---

@app.get("/api/samples")
def list_samples():
    samples = []
    meta = {
        "mens_grooming_shelf.jpg": {
            "title": "Men's Grooming Shelf (7-Eleven)",
            "subtitle": "Nivea Men, Axe, Rexona, Gatsby, Taft, Garnier Men",
        },
        "skincare_cosmetics_shelf.jpg": {
            "title": "Skincare & Cosmetics Shelf",
            "subtitle": "Maybelline, Srichand, Mediheal, Rojukiss, Protex",
        },
    }
    for p in sorted(SAMPLES_DIR.glob("*.jpg")):
        info = meta.get(p.name, {"title": p.stem, "subtitle": "Sample shelf photo"})
        samples.append(
            {
                "id": p.name,
                "title": info["title"],
                "subtitle": info["subtitle"],
                "image_url": f"/api/media/samples/{p.name}",
            }
        )
    return {"samples": samples}


# --- Per-User Settings & Integrations ---

@app.get("/api/settings")
def api_get_settings(user: dict = Depends(require_user)):
    s = load_user_settings(user["id"])
    data = s.model_dump()
    key = data.get("gemini_api_key") or ""
    data["has_gemini_key"] = bool(key)
    data["gemini_api_key_masked"] = _mask_secret(key)
    data["gemini_api_key"] = ""
    data["exchange_presets"] = EXCHANGE_RATES_FROM_THB
    return data


@app.put("/api/settings")
def api_update_settings(body: SettingsUpdateRequest, user: dict = Depends(require_user)):
    current = load_user_settings(user["id"])
    updates = body.model_dump(exclude_unset=True)
    _apply_secret_field(updates, "gemini_api_key")
    merged = current.model_copy(update=updates)
    save_user_config(user["id"], settings=merged)
    return api_get_settings(user=user)


@app.get("/api/integrations")
def api_get_integrations(user: dict = Depends(require_user)):
    integ = load_user_integrations(user["id"])
    return _serialize_integrations(integ)


@app.put("/api/integrations")
def api_update_integrations(body: IntegrationsUpdateRequest, user: dict = Depends(require_user)):
    current = load_user_integrations(user["id"])
    updates = body.model_dump(exclude_unset=True)
    for secret_key in (
        "gemini_api_key",
        "openai_api_key",
        "serpapi_api_key",
        "google_cse_api_key",
        "shopify_access_token",
        "woo_consumer_key",
        "woo_consumer_secret",
        "shopee_partner_key",
        "shopee_access_token",
        "tiktok_app_secret",
        "tiktok_access_token",
        "webhook_api_key",
    ):
        _apply_secret_field(updates, secret_key)

    merged = current.model_copy(update=updates)
    settings = load_user_settings(user["id"])
    if "auto_select_web_image" in updates:
        settings.auto_select_web_image = bool(updates["auto_select_web_image"])
    save_user_config(user["id"], settings=settings, integrations=merged)
    return _serialize_integrations(merged)


@app.post("/api/integrations/test/{platform}")
def api_test_integration(platform: str, user: dict = Depends(require_user)):
    integ = load_user_integrations(user["id"])
    return test_platform_connection(platform, integ)


# --- User-Isolated Scans ---

@app.get("/api/scans")
def api_list_scans(user: dict = Depends(require_user)):
    scans = list_user_scans(user["id"])
    return {
        "scans": [
            {
                "id": s.id,
                "filename": s.filename,
                "image_url": s.image_url,
                "annotated_url": s.annotated_url,
                "created_at": s.created_at,
                "detection_engine": s.detection_engine,
                "raw_detection_count": s.raw_detection_count,
                "product_count": len(s.products),
                "store_name": s.store_name,
            }
            for s in scans
        ]
    }


@app.get("/api/scans/{scan_id}", response_model=ScanRecord)
def api_get_scan(scan_id: str, user: dict = Depends(require_user)):
    scan = get_user_scan(user["id"], scan_id)
    if not scan:
        raise HTTPException(status_code=404, detail="Scan not found")
    return scan


def _unlink_scan_source_files(scan: ScanRecord) -> int:
    """Deletes original uploaded shelf photo & annotated overlay from disk and Supabase private storage."""
    removed = 0
    private_keys: List[str] = []
    if scan.image_url.startswith("/api/media/uploads/"):
        name = Path(scan.image_url).name
        private_keys.append(name)
        p = UPLOADS_DIR / name
        if p.is_file():
            p.unlink(missing_ok=True)
            removed += 1
    if scan.annotated_url.startswith("/api/media/crops/"):
        name = Path(scan.annotated_url).name
        private_keys.append(name)
        p = CROPS_DIR / name
        if p.is_file():
            p.unlink(missing_ok=True)
            removed += 1
    if private_keys:
        removed += delete_storage_objects(PRIVATE_BUCKET, private_keys)
    return removed


def _unlink_all_scan_files(scan: ScanRecord) -> int:
    """Permanently deletes ALL files associated with a scan (source shelf + annotated + all product crops)."""
    removed = _unlink_scan_source_files(scan)
    public_keys: List[str] = []
    for prod in scan.products:
        for url in (prod.crop_url, prod.studio_crop_url):
            name = extract_filename_from_media_url(url)
            if name:
                public_keys.append(name)
                p = CROPS_DIR / name
                if p.is_file():
                    p.unlink(missing_ok=True)
                    removed += 1
    if public_keys:
        removed += delete_storage_objects(PUBLIC_BUCKET, public_keys)
    return removed


@app.delete("/api/scans/{scan_id}/source-image", response_model=ScanRecord)
def api_delete_scan_source_image(scan_id: str, user: dict = Depends(require_user)):
    """
    Deletes the original full shelf photo from disk for privacy/storage cleanup
    while keeping ALL extracted products, studio crops, web images, and profiles intact!
    """
    scan = get_user_scan(user["id"], scan_id)
    if not scan:
        raise HTTPException(status_code=404, detail="Scan not found")
    _unlink_scan_source_files(scan)
    scan.image_url = ""
    scan.annotated_url = ""
    save_user_scan(user["id"], scan)
    return scan


@app.delete("/api/scans/{scan_id}")
def api_delete_scan(scan_id: str, user: dict = Depends(require_user)):
    scan = get_user_scan(user["id"], scan_id)
    if not scan:
        raise HTTPException(status_code=404, detail="Scan not found")
    files_removed = _unlink_all_scan_files(scan)
    delete_user_scan(user["id"], scan_id)
    return {"deleted": True, "id": scan_id, "files_removed": files_removed}


@app.post("/api/scans/upload", response_model=ScanRecord)
async def api_upload_and_scan(
    request: Request,
    file: UploadFile = File(...),
    auto_enrich: bool = Form(True),
    lang: str = Form("en"),
    user: dict = Depends(require_user),
):
    ext = Path(file.filename or "shelf.jpg").suffix.lower()
    if ext not in {".jpg", ".jpeg", ".png", ".webp"}:
        ext = ".jpg"
    saved_name = f"{user['id']}_{uuid.uuid4().hex[:10]}{ext}"
    raw_bytes = await file.read()
    dest = UPLOADS_DIR / saved_name
    dest.write_bytes(raw_bytes)
    image_url = upload_private_shelf_bytes(saved_name, raw_bytes)

    settings = load_user_settings(user["id"])
    integ = load_user_integrations(user["id"])
    base_url = _get_base_url(request)

    scan = run_shelf_scan_pipeline(
        user_id=user["id"],
        image_path=dest,
        original_filename=file.filename or saved_name,
        image_url=image_url,
        settings=settings,
        integrations=integ,
        auto_enrich=auto_enrich,
        base_url=base_url,
        lang=lang,
    )
    if settings.auto_delete_source_photo:
        _unlink_scan_source_files(scan)
        scan.image_url = ""
        scan.annotated_url = ""
    save_user_scan(user["id"], scan)
    return scan


@app.post("/api/scans/sample", response_model=ScanRecord)
def api_scan_sample(
    body: SampleScanRequest,
    request: Request,
    user: dict = Depends(require_user),
):
    sample_path = SAMPLES_DIR / Path(body.sample_id).name
    if not sample_path.exists():
        raise HTTPException(status_code=404, detail="Sample image not found")

    saved_name = f"{user['id']}_sample_{uuid.uuid4().hex[:8]}_{sample_path.name}"
    raw_bytes = sample_path.read_bytes()
    dest = UPLOADS_DIR / saved_name
    dest.write_bytes(raw_bytes)
    image_url = upload_private_shelf_bytes(saved_name, raw_bytes)

    settings = load_user_settings(user["id"])
    integ = load_user_integrations(user["id"])
    base_url = _get_base_url(request)

    scan = run_shelf_scan_pipeline(
        user_id=user["id"],
        image_path=dest,
        original_filename=sample_path.name,
        image_url=image_url,
        settings=settings,
        integrations=integ,
        auto_enrich=body.auto_enrich,
        base_url=base_url,
        lang=body.lang,
    )
    save_user_scan(user["id"], scan)
    return scan


@app.patch("/api/scans/{scan_id}/pricing", response_model=ScanRecord)
def api_update_scan_pricing(
    scan_id: str,
    body: ScanPricingUpdateRequest,
    user: dict = Depends(require_user),
):
    scan = get_user_scan(user["id"], scan_id)
    if not scan:
        raise HTTPException(status_code=404, detail="Scan not found")

    if body.shelf_currency is not None:
        scan.shelf_currency = body.shelf_currency
    if body.sell_currency is not None:
        scan.sell_currency = body.sell_currency
    if body.exchange_rate is not None:
        scan.exchange_rate = body.exchange_rate
    if body.markup_percent is not None:
        # Clamp between -90% (huge discount) and +500% (markup)
        scan.markup_percent = max(-90.0, min(500.0, float(body.markup_percent)))
    if body.rounding_mode is not None:
        scan.rounding_mode = body.rounding_mode
    if body.store_name is not None:
        scan.store_name = body.store_name

    for p in scan.products:
        p.shelf_currency = scan.shelf_currency
        p.sell_currency = scan.sell_currency
        if p.shelf_price is not None:
            p.sell_price = compute_sell_price(
                p.shelf_price,
                scan.exchange_rate,
                scan.markup_percent,
                scan.rounding_mode,
            )
        p.social_caption = generate_social_caption(p)

    save_user_scan(user["id"], scan)
    return scan


@app.post("/api/scans/{scan_id}/enrich-all", response_model=ScanRecord)
def api_enrich_all(
    scan_id: str,
    limit: int = Query(30, ge=1, le=50),
    lang: str = Query("en"),
    user: dict = Depends(require_user),
):
    scan = get_user_scan(user["id"], scan_id)
    if not scan:
        raise HTTPException(status_code=404, detail="Scan not found")

    integ = load_user_integrations(user["id"])
    settings = load_user_settings(user["id"])
    targets = [p for p in scan.products if not p.web_image_url][:limit]
    if not targets:
        targets = scan.products[:limit]

    with ThreadPoolExecutor(max_workers=8) as pool:
        list(
            pool.map(
                lambda prod: enrich_product_from_web(
                    prod,
                    integrations=integ,
                    auto_select_web_image=settings.auto_select_web_image,
                    lang=lang,
                ),
                targets,
            )
        )

    save_user_scan(user["id"], scan)
    return scan


def _convert_market_to_sell_currency(amount: float, from_cur: str, to_cur: str) -> float:
    """Converts an online market price into the seller's target currency using approximate USD pivots."""
    to_usd = {"USD": 1.0, "THB": 0.029, "ILS": 0.275, "EUR": 1.08, "GBP": 1.27}
    f = (from_cur or "USD").upper()
    t = (to_cur or "USD").upper()
    if f == t:
        return amount
    usd_val = amount * to_usd.get(f, 1.0)
    return usd_val / to_usd.get(t, 1.0)


def _apply_market_pricing_to_scan(scan: ScanRecord, offset_percent: float, rounding_mode: str) -> int:
    updated_count = 0
    clamped = max(-50.0, min(100.0, float(offset_percent)))
    for p in scan.products:
        if p.market_price is None or p.market_price <= 0:
            continue
        base_in_sell_cur = _convert_market_to_sell_currency(
            p.market_price, p.market_currency, scan.sell_currency
        )
        p.sell_price = compute_sell_price(
            shelf_price=base_in_sell_cur,
            exchange_rate=1.0,
            price_adjust_percent=clamped,
            rounding_mode=rounding_mode,
        )
        p.social_caption = generate_social_caption(p)
        updated_count += 1
    return updated_count


@app.post("/api/scans/{scan_id}/price-by-market", response_model=ScanRecord)
def api_price_scan_by_market(
    scan_id: str,
    body: MarketPriceApplyBody,
    user: dict = Depends(require_user),
):
    scan = get_user_scan(user["id"], scan_id)
    if not scan:
        raise HTTPException(status_code=404, detail="Scan not found")
    rmode = body.rounding_mode or scan.rounding_mode
    _apply_market_pricing_to_scan(scan, body.offset_percent, rmode)
    save_user_scan(user["id"], scan)
    return scan


@app.post("/api/catalog/price-by-market", response_model=ScanRecord)
def api_price_master_by_market(
    body: MarketPriceApplyBody,
    user: dict = Depends(require_user),
):
    scans = list_user_scans(user["id"])
    for scan in scans:
        rmode = body.rounding_mode or scan.rounding_mode
        if _apply_market_pricing_to_scan(scan, body.offset_percent, rmode) > 0:
            save_user_scan(user["id"], scan)
    profile = get_or_create_store_profile(user)
    return build_unified_master_catalog(user["id"], scans, store_name=profile["store_name"])


def _ensure_scan_credits_unlocked(user_id: str, scan: ScanRecord, action_label: str) -> int:
    """
    Pay-Per-Upload billing gate:
    Scanning and editing are FREE. Publishing via API or exporting CSV unlocks the scan
    for 1 credit per active (published) product. Re-exporting or publishing to a second
    platform afterwards is free (no double charging).
    """
    if scan.export_unlocked:
        return get_user_wallet(user_id)["credits_balance"]

    active_count = len([p for p in scan.products if p.published])
    cost = max(1, active_count)
    ok, balance = consume_credits(
        user_id=user_id,
        cost=cost,
        reason=f"{action_label} ({active_count} products — {scan.filename})",
        ref_id=scan.id,
    )
    if not ok:
        raise HTTPException(
            status_code=402,
            detail={
                "code": "INSUFFICIENT_CREDITS",
                "required": cost,
                "balance": balance,
                "message": (
                    f"Requires {cost} credits to publish/export {active_count} active products "
                    f"(current balance: {balance}). Hide unneeded items or top up credits to continue."
                ),
            },
        )
    scan.export_unlocked = True
    save_user_scan(user_id, scan)
    return balance


@app.post("/api/scans/{scan_id}/publish/{platform}")
def api_publish_scan(
    scan_id: str,
    platform: str,
    request: Request,
    body: Optional[PublishRequestBody] = None,
    user: dict = Depends(require_user),
):
    scan = get_user_scan(user["id"], scan_id)
    if not scan:
        raise HTTPException(status_code=404, detail="Scan not found")

    # Step 1: Check balance BEFORE publishing (without deducting yet so failed API calls cost 0!)
    active_count = len([p for p in scan.products if p.published])
    wallet = get_user_wallet(user["id"])
    is_unlimited = wallet.get("plan_name") == "unlimited"
    required_cost = 0 if (scan.export_unlocked or is_unlimited) else max(1, active_count)
    if required_cost > 0 and wallet["credits_balance"] < required_cost:
        raise HTTPException(
            status_code=402,
            detail={
                "code": "INSUFFICIENT_CREDITS",
                "required": required_cost,
                "balance": wallet["credits_balance"],
                "message": (
                    f"Requires {required_cost} credits to publish {active_count} active products "
                    f"(current balance: {wallet['credits_balance']})."
                ),
            },
        )

    # Step 2: Execute live publish to target platform
    integ = load_user_integrations(user["id"])
    base_url = _get_base_url(request)
    res = publish_scan_to_platform(
        platform=platform,
        scan=scan,
        integ=integ,
        base_url=base_url,
        product_ids=body.product_ids if body else None,
    )

    # Step 3: Only charge credits if at least 1 product actually published!
    remaining = wallet["credits_balance"]
    if required_cost > 0 and res.get("published_count", 0) > 0:
        actual_charge = min(required_cost, int(res["published_count"]))
        ok, remaining = consume_credits(
            user_id=user["id"],
            cost=actual_charge,
            reason=f"Auto-publish to {platform} ({actual_charge} products — {scan.filename})",
            ref_id=scan.id,
        )
        if ok:
            scan.export_unlocked = True

    save_user_scan(user["id"], scan)
    return {"result": res, "scan": scan, "credits_balance": remaining}


# --- User-Isolated Products ---

@app.patch("/api/products/{product_id}")
def api_update_product(
    product_id: str,
    body: ProductUpdateRequest,
    user: dict = Depends(require_user),
):
    found = find_user_product(user["id"], product_id)
    if not found:
        raise HTTPException(status_code=404, detail="Product not found")
    scan, product = found

    updates = body.model_dump(exclude_unset=True)
    if "sku" in updates and "sku_locked" not in updates:
        updates["sku_locked"] = bool((updates.get("sku") or "").strip())
    for k, v in updates.items():
        setattr(product, k, v)

    src_store = (updates.get("source_store") or "").strip()
    if src_store:
        st = load_user_settings(user["id"])
        if src_store not in st.saved_sources:
            st.saved_sources = [src_store] + list(st.saved_sources)[:29]
            save_user_config(user["id"], settings=st)

    if "shelf_price" in updates and "sell_price" not in updates:
        product.sell_price = compute_sell_price(
            product.shelf_price,
            scan.exchange_rate,
            scan.markup_percent,
            scan.rounding_mode,
        )
    if "social_caption" not in updates and any(k in updates for k in ("title", "sell_price", "brand")):
        product.social_caption = generate_social_caption(product)

    save_user_scan(user["id"], scan)
    return product


@app.delete("/api/products/{product_id}")
def api_delete_product(product_id: str, user: dict = Depends(require_user)):
    found = find_user_product(user["id"], product_id)
    if not found:
        raise HTTPException(status_code=404, detail="Product not found")
    scan, _ = found
    scan.products = [p for p in scan.products if p.id != product_id]
    save_user_scan(user["id"], scan)
    return {"deleted": True, "product_id": product_id}


@app.post("/api/products/{product_id}/enrich")
def api_enrich_single_product(
    product_id: str,
    body: Optional[EnrichQueryBody] = None,
    user: dict = Depends(require_user),
):
    found = find_user_product(user["id"], product_id)
    if not found:
        raise HTTPException(status_code=404, detail="Product not found")
    scan, product = found
    integ = load_user_integrations(user["id"])
    settings = load_user_settings(user["id"])
    custom_q = body.query if body else None
    req_lang = body.lang if body else "en"
    enrich_product_from_web(
        product,
        custom_query=custom_q,
        integrations=integ,
        auto_select_web_image=settings.auto_select_web_image,
        lang=req_lang,
    )
    save_user_scan(user["id"], scan)
    return product


@app.post("/api/products/{product_id}/photos")
async def api_upload_product_extra_photos(
    product_id: str,
    files: List[UploadFile] = File(...),
    user: dict = Depends(require_user),
):
    """
    Uploads 1-6 additional angle photos for a single product (essential for unbranded clothing/items).
    Normalizes to clean JPEG, uploads to public Supabase CDN, and appends to `extra_photo_urls`.
    """
    import io as _io
    from PIL import Image as _Image, ImageOps as _ImageOps

    found = find_user_product(user["id"], product_id)
    if not found:
        raise HTTPException(status_code=404, detail="Product not found")
    scan, product = found

    added_urls: List[str] = []
    for f in (files or [])[:6]:
        raw = await f.read()
        if not raw or len(raw) > 15 * 1024 * 1024:
            continue
        try:
            im = _ImageOps.exif_transpose(_Image.open(_io.BytesIO(raw))).convert("RGB")
            im.thumbnail((1200, 1200), _Image.Resampling.LANCZOS)
            buf = _io.BytesIO()
            im.save(buf, format="JPEG", quality=88)
            fname = f"{scan.id}_{product.id}_extra_{uuid.uuid4().hex[:6]}.jpg"
            pub_url = upload_public_crop_bytes(fname, buf.getvalue(), "image/jpeg")
            if pub_url and pub_url not in product.extra_photo_urls:
                product.extra_photo_urls.append(pub_url)
                added_urls.append(pub_url)
            if pub_url and pub_url not in product.web_image_candidates:
                product.web_image_candidates.append(pub_url)
        except Exception as exc:
            logger.warning("Failed processing extra angle photo: %s", exc)
            continue

    if not added_urls:
        raise HTTPException(status_code=400, detail="No valid image files uploaded.")
    product.extra_photo_urls = product.extra_photo_urls[:8]
    save_user_scan(user["id"], scan)
    return product


class RotatePhotoBody(BaseModel):
    target: Literal["crop", "studio", "extra", "web"] = "crop"
    image_url: Optional[str] = None
    angle: int = 90  # clockwise degrees (90, 180, 270)


class SplitPhotosBody(BaseModel):
    photo_urls: List[str]
    new_title: Optional[str] = None


class ReorderProductsBody(BaseModel):
    product_ids: List[str]


class BatchEditProductsBody(BaseModel):
    product_ids: List[str]
    title_prefix: Optional[str] = None
    title_suffix: Optional[str] = None
    published: Optional[bool] = None
    delete: bool = False
    category: Optional[str] = None
    condition: Optional[str] = None
    bin_location: Optional[str] = None


@app.post("/api/products/{product_id}/rotate-photo")
def api_rotate_product_photo(
    product_id: str,
    body: RotatePhotoBody,
    user: dict = Depends(require_user),
):
    """
    Rotates a product photo clockwise (default 90°), uploads a fresh CDN file so marketplaces
    never serve stale orientation, updates the product record, and returns it.
    """
    import io as _io
    import httpx as _httpx
    from PIL import Image as _Image, ImageOps as _ImageOps

    found = find_user_product(user["id"], product_id)
    if not found:
        raise HTTPException(status_code=404, detail="Product not found")
    scan, product = found

    src_url = (body.image_url or "").strip()
    if not src_url:
        if body.target == "studio":
            src_url = product.studio_crop_url
        elif body.target == "web" and product.web_image_url:
            src_url = product.web_image_url
        else:
            src_url = product.crop_url

    img_bytes: Optional[bytes] = None
    if src_url.startswith("http://") or src_url.startswith("https://"):
        try:
            r = _httpx.get(src_url, timeout=15.0, follow_redirects=True)
            if r.status_code == 200:
                img_bytes = r.content
        except Exception:
            pass
    elif src_url.startswith("/api/media/crops/"):
        p = CROPS_DIR / Path(src_url).name
        if p.is_file():
            img_bytes = p.read_bytes()

    if not img_bytes:
        raise HTTPException(status_code=404, detail="Source photo could not be fetched for rotation.")

    angle = int(body.angle or 90) % 360
    im = _ImageOps.exif_transpose(_Image.open(_io.BytesIO(img_bytes)))
    has_alpha = im.mode in ("RGBA", "LA")
    rotated = im.rotate(-angle, expand=True)
    buf = _io.BytesIO()
    if has_alpha and body.target == "studio":
        rotated.save(buf, format="PNG")
        ext, mime = "png", "image/png"
    else:
        rotated.convert("RGB").save(buf, format="JPEG", quality=90)
        ext, mime = "jpg", "image/jpeg"

    fname = f"{scan.id}_{product.id}_rot{angle}_{uuid.uuid4().hex[:5]}.{ext}"
    new_url = upload_public_crop_bytes(fname, buf.getvalue(), mime)

    if body.target == "studio" or src_url == product.studio_crop_url:
        product.studio_crop_url = new_url
    elif body.target == "crop" or src_url == product.crop_url:
        product.crop_url = new_url
    elif body.target == "web" or src_url == product.web_image_url:
        product.web_image_url = new_url

    product.extra_photo_urls = [new_url if u == src_url else u for u in (product.extra_photo_urls or [])]
    product.web_image_candidates = [new_url if u == src_url else u for u in (product.web_image_candidates or [])]

    save_user_scan(user["id"], scan)
    return product


@app.post("/api/products/{product_id}/split-photos")
def api_split_product_photos(
    product_id: str,
    body: SplitPhotosBody,
    user: dict = Depends(require_user),
):
    """
    Moves selected gallery photos from a merged product into a brand-new separate product card
    in the same scan (matching ShelfDrop's 'Move to new slot' workflow).
    """
    found = find_user_product(user["id"], product_id)
    if not found:
        raise HTTPException(status_code=404, detail="Product not found")
    scan, product = found

    move_urls = [u.strip() for u in (body.photo_urls or []) if u and u.strip()]
    if not move_urls:
        raise HTTPException(status_code=400, detail="Select at least one photo to split.")

    # Remove moved URLs from source product's extra gallery / candidates
    product.extra_photo_urls = [u for u in (product.extra_photo_urls or []) if u not in move_urls]
    product.web_image_candidates = [u for u in (product.web_image_candidates or []) if u not in move_urls]
    if product.web_image_url in move_urls:
        product.web_image_url = product.web_image_candidates[0] if product.web_image_candidates else None

    new_id = f"prod_{uuid.uuid4().hex[:10]}"
    new_prod = ProductItem(
        id=new_id,
        scan_id=scan.id,
        sku=f"{product.sku}-S{len(scan.products) + 1}",
        title=(body.new_title or "").strip() or f"{product.title} (Split Item)",
        brand=product.brand,
        category=product.category,
        condition=product.condition,
        shipping_profile=product.shipping_profile,
        source_store=product.source_store,
        bin_location=product.bin_location,
        shelf_price=product.shelf_price,
        shelf_currency=product.shelf_currency,
        sell_price=product.sell_price,
        sell_currency=product.sell_currency,
        facing_count=1,
        shelf_row=product.shelf_row,
        bbox=product.bbox,
        all_bboxes=[product.bbox],
        crop_url=move_urls[0],
        studio_crop_url=move_urls[0],
        selected_image_mode="crop",
        extra_photo_urls=move_urls[1:],
        web_image_candidates=move_urls[:],
        description=product.description,
        published=True,
    )
    new_prod.social_caption = generate_social_caption(new_prod)

    # Insert right after the original product
    insert_at = next((i + 1 for i, p in enumerate(scan.products) if p.id == product.id), len(scan.products))
    scan.products.insert(insert_at, new_prod)
    scan.product_count = len(scan.products)
    save_user_scan(user["id"], scan)
    return {"scan": scan, "new_product": new_prod, "source_product": product}


@app.post("/api/scans/{scan_id}/reorder")
def api_reorder_scan_products(
    scan_id: str,
    body: ReorderProductsBody,
    user: dict = Depends(require_user),
):
    """Persists custom drag-and-drop card ordering (used for live-show #1/#2/#3 CSV exports)."""
    order_map = {pid: idx for idx, pid in enumerate(body.product_ids or [])}
    if scan_id == "master":
        scans = list_user_scans(user["id"])
        for sc in scans:
            sc.products.sort(key=lambda p: order_map.get(p.id, 10**9))
            save_user_scan(user["id"], sc)
        profile = get_or_create_store_profile(user)
        return build_unified_master_catalog(user["id"], scans, store_name=profile["store_name"])

    scan = get_user_scan(user["id"], scan_id)
    if not scan:
        raise HTTPException(status_code=404, detail="Scan not found")
    scan.products.sort(key=lambda p: order_map.get(p.id, 10**9))
    save_user_scan(user["id"], scan)
    return scan


@app.post("/api/scans/{scan_id}/batch-edit")
def api_batch_edit_products(
    scan_id: str,
    body: BatchEditProductsBody,
    user: dict = Depends(require_user),
):
    """
    Bulk actions on selected products: add title prefix/suffix (max 150 chars),
    publish/hide, update category/condition/bin, or delete selected items in 1 click.
    """
    target_ids = set(body.product_ids or [])
    if not target_ids:
        raise HTTPException(status_code=400, detail="No products selected.")

    is_master = scan_id == "master"
    target_scans = list_user_scans(user["id"]) if is_master else []
    if not is_master:
        sc = get_user_scan(user["id"], scan_id)
        if not sc:
            raise HTTPException(status_code=404, detail="Scan not found")
        target_scans = [sc]

    affected = 0
    pref = (body.title_prefix or "").strip()
    suff = (body.title_suffix or "").strip()

    for sc in target_scans:
        changed = False
        if body.delete:
            before = len(sc.products)
            sc.products = [p for p in sc.products if p.id not in target_ids]
            diff = before - len(sc.products)
            if diff > 0:
                sc.product_count = len(sc.products)
                affected += diff
                changed = True
        else:
            for p in sc.products:
                if p.id not in target_ids:
                    continue
                if pref and not p.title.startswith(pref):
                    p.title = f"{pref} {p.title}"[:150]
                if suff and not p.title.endswith(suff):
                    joiner = "" if suff.startswith((" ", "-", "|", "(")) else " "
                    max_base = max(1, 150 - len(joiner) - len(suff))
                    p.title = f"{p.title[:max_base].rstrip()}{joiner}{suff}"
                if body.published is not None:
                    p.published = bool(body.published)
                if body.category is not None and body.category.strip():
                    p.category = body.category.strip()
                if body.condition is not None and body.condition.strip():
                    p.condition = body.condition.strip()
                if body.bin_location is not None and body.bin_location.strip():
                    p.bin_location = body.bin_location.strip()
                affected += 1
                changed = True
        if changed:
            save_user_scan(user["id"], sc)

    if is_master:
        profile = get_or_create_store_profile(user)
        out_scan = build_unified_master_catalog(user["id"], target_scans, store_name=profile["store_name"])
    else:
        out_scan = target_scans[0]
    return {"affected_count": affected, "scan": out_scan}


@app.post("/api/scans/divider-batch")
async def api_divider_batch_upload(
    files: List[UploadFile] = File(...),
    auto_enrich: bool = Form(True),
    lang: str = Form("en"),
    user: dict = Depends(require_user),
):
    """
    Multi-Angle Divider Batch Mode:
    Sellers shoot multiple angles per single item (front, back, tag, flaws) separated by blank
    divider photos. AI drops dividers, groups each item's photos together, reads all angles, and
    creates 1 enriched multi-photo listing per item.
    """
    if not files:
        raise HTTPException(status_code=400, detail="Please upload at least 1 photo.")

    raw_items: List[tuple[str, bytes]] = []
    for f in files[:30]:
        data = await f.read()
        if data:
            raw_items.append((f.filename or "photo.jpg", data))

    if not raw_items:
        raise HTTPException(status_code=400, detail="No valid photo bytes received.")

    settings = load_user_settings(user["id"])
    integ = load_user_integrations(user["id"])
    try:
        scan, dividers_removed = run_divider_batch_pipeline(
            raw_files=raw_items,
            settings=settings,
            integrations=integ,
            auto_enrich=auto_enrich,
            lang=lang,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    scan.user_id = user["id"]
    save_user_scan(user["id"], scan)
    return {
        "scan": scan,
        "dividers_removed": dividers_removed,
        "items_created": len(scan.products),
    }


@app.post("/api/products/{product_id}/studio-packshot")
def api_generate_studio_packshot(
    product_id: str,
    user: dict = Depends(require_user),
):
    """
    Generates a clean pure-white (#FFFFFF) studio catalog packshot from the product's shelf crop
    using Gemini native image generation, uploads it to public Supabase CDN, and selects it.
    """
    import httpx as _httpx

    found = find_user_product(user["id"], product_id)
    if not found:
        raise HTTPException(status_code=404, detail="Product not found")
    scan, product = found
    integ = load_user_integrations(user["id"])
    settings = load_user_settings(user["id"])
    api_key = integ.gemini_api_key or settings.gemini_api_key
    if not api_key:
        raise HTTPException(status_code=400, detail="Gemini API key not configured.")

    # Load source crop bytes (from public CDN URL or local disk)
    crop_bytes: Optional[bytes] = None
    src_url = product.crop_url or product.studio_crop_url
    if src_url.startswith("http"):
        try:
            r = _httpx.get(src_url, timeout=15.0, follow_redirects=True)
            if r.status_code == 200:
                crop_bytes = r.content
        except Exception:
            pass
    elif src_url.startswith("/api/media/crops/"):
        p = CROPS_DIR / Path(src_url).name
        if p.is_file():
            crop_bytes = p.read_bytes()

    if not crop_bytes:
        raise HTTPException(status_code=404, detail="Product crop image unavailable.")

    png_bytes, err = generate_ai_white_studio_packshot(
        crop_bytes=crop_bytes,
        title=product.title,
        brand=product.brand,
        api_key=api_key,
        category=product.category,
    )
    if not png_bytes:
        raise HTTPException(status_code=502, detail=f"AI Studio Packshot generation failed: {err}")

    fname = f"{scan.id}_{product.id}_ai_studio_{uuid.uuid4().hex[:4]}.png"
    cdn_url = upload_public_crop_bytes(fname, png_bytes, "image/png")
    product.studio_crop_url = cdn_url
    product.selected_image_mode = "studio"
    save_user_scan(user["id"], scan)
    return product


@app.get("/api/scans/{scan_id}/export/{fmt}")
def api_export_scan(
    scan_id: str,
    fmt: str,
    request: Request,
    number_titles: bool = Query(False),
    user: dict = Depends(require_user),
):
    scan = get_user_scan(user["id"], scan_id)
    if not scan:
        raise HTTPException(status_code=404, detail="Scan not found")

    _ensure_scan_credits_unlocked(user["id"], scan, f"Catalog Export ({fmt})")

    base_url = _get_base_url(request)
    fmt_low = fmt.lower()
    if fmt_low == "shopify":
        csv_text = export_shopify_csv(scan, base_url, number_titles=number_titles)
        filename = f"{scan.id}_shopify.csv"
    elif fmt_low == "woocommerce":
        csv_text = export_woocommerce_csv(scan, base_url, number_titles=number_titles)
        filename = f"{scan.id}_woocommerce.csv"
    elif fmt_low == "whatnot":
        csv_text = export_whatnot_csv(scan, base_url, number_titles=number_titles)
        filename = f"{scan.id}_whatnot.csv"
    elif fmt_low == "ebay":
        csv_text = export_ebay_csv(scan, base_url, number_titles=number_titles)
        filename = f"{scan.id}_ebay_us.csv"
    elif fmt_low == "amazon":
        csv_text = export_amazon_csv(scan, base_url, number_titles=number_titles)
        filename = f"{scan.id}_amazon.csv"
    elif fmt_low in ("shopee", "lazada", "shopee_lazada"):
        csv_text = export_shopee_lazada_csv(scan, base_url, number_titles=number_titles)
        filename = f"{scan.id}_shopee_lazada.csv"
    elif fmt_low in ("excel", "csv"):
        csv_text = export_excel_csv(scan, base_url, number_titles=number_titles)
        filename = f"{scan.id}_catalog.csv"
    else:
        raise HTTPException(status_code=400, detail="Unsupported export format")

    return Response(
        content=csv_text.lstrip("\ufeff").encode("utf-8-sig"),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


# --- Unified Master Catalog (All Scans Merged & Deduplicated) ---

@app.get("/api/catalog", response_model=ScanRecord)
def api_get_master_catalog(user: dict = Depends(require_user)):
    scans = list_user_scans(user["id"])
    profile = get_or_create_store_profile(user)
    return build_unified_master_catalog(user["id"], scans, store_name=profile["store_name"])


@app.patch("/api/catalog/pricing", response_model=ScanRecord)
def api_update_master_catalog_pricing(
    body: ScanPricingUpdateRequest,
    user: dict = Depends(require_user),
):
    scans = list_user_scans(user["id"])
    for scan in scans:
        if body.shelf_currency is not None:
            scan.shelf_currency = body.shelf_currency
        if body.sell_currency is not None:
            scan.sell_currency = body.sell_currency
        if body.exchange_rate is not None:
            scan.exchange_rate = body.exchange_rate
        if body.markup_percent is not None:
            scan.markup_percent = max(-90.0, min(500.0, float(body.markup_percent)))
        if body.rounding_mode is not None:
            scan.rounding_mode = body.rounding_mode
        if body.store_name is not None:
            scan.store_name = body.store_name

        for p in scan.products:
            p.shelf_currency = scan.shelf_currency
            p.sell_currency = scan.sell_currency
            if p.shelf_price is not None:
                p.sell_price = compute_sell_price(
                    p.shelf_price,
                    scan.exchange_rate,
                    scan.markup_percent,
                    scan.rounding_mode,
                )
            p.social_caption = generate_social_caption(p)
        save_user_scan(user["id"], scan)

    profile = get_or_create_store_profile(user)
    return build_unified_master_catalog(user["id"], scans, store_name=profile["store_name"])


@app.get("/api/catalog/export/{fmt}")
def api_export_master_catalog(
    fmt: str,
    request: Request,
    number_titles: bool = Query(False),
    user: dict = Depends(require_user),
):
    scans = list_user_scans(user["id"])
    if not scans:
        raise HTTPException(status_code=404, detail="No scans available to export.")

    profile = get_or_create_store_profile(user)
    master = build_unified_master_catalog(user["id"], scans, store_name=profile["store_name"])

    # Charge credits only for scans not yet unlocked
    locked_scans = [s for s in scans if not s.export_unlocked]
    if locked_scans:
        locked_active = sum(len([p for p in s.products if p.published]) for s in locked_scans)
        cost = max(1, locked_active)
        ok, balance = consume_credits(
            user_id=user["id"],
            cost=cost,
            reason=f"Master Catalog export ({fmt}, {len(locked_scans)} scans, {locked_active} products)",
            ref_id=master.id,
        )
        if not ok:
            raise HTTPException(
                status_code=402,
                detail={
                    "code": "INSUFFICIENT_CREDITS",
                    "required": cost,
                    "balance": balance,
                    "message": f"Requires {cost} credits to export {locked_active} unlocked products (balance: {balance}).",
                },
            )
        for s in locked_scans:
            s.export_unlocked = True
            save_user_scan(user["id"], s)

    base_url = _get_base_url(request)
    fmt_low = fmt.lower()
    if fmt_low == "shopify":
        csv_text = export_shopify_csv(master, base_url, number_titles=number_titles)
        filename = "shelfdrop_master_shopify.csv"
    elif fmt_low == "woocommerce":
        csv_text = export_woocommerce_csv(master, base_url, number_titles=number_titles)
        filename = "shelfdrop_master_woocommerce.csv"
    elif fmt_low == "whatnot":
        csv_text = export_whatnot_csv(master, base_url, number_titles=number_titles)
        filename = "shelfdrop_master_whatnot.csv"
    elif fmt_low == "ebay":
        csv_text = export_ebay_csv(master, base_url, number_titles=number_titles)
        filename = "shelfdrop_master_ebay_us.csv"
    elif fmt_low == "amazon":
        csv_text = export_amazon_csv(master, base_url, number_titles=number_titles)
        filename = "shelfdrop_master_amazon.csv"
    elif fmt_low in ("shopee", "lazada", "shopee_lazada"):
        csv_text = export_shopee_lazada_csv(master, base_url, number_titles=number_titles)
        filename = "shelfdrop_master_shopee_lazada.csv"
    elif fmt_low in ("excel", "csv"):
        csv_text = export_excel_csv(master, base_url, number_titles=number_titles)
        filename = "shelfdrop_master_catalog.csv"
    else:
        raise HTTPException(status_code=400, detail="Unsupported export format")

    return Response(
        content=csv_text.lstrip("\ufeff").encode("utf-8-sig"),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@app.post("/api/catalog/publish/{platform}")
def api_publish_master_catalog(
    platform: str,
    request: Request,
    user: dict = Depends(require_user),
):
    scans = list_user_scans(user["id"])
    if not scans:
        raise HTTPException(status_code=404, detail="No scans available to publish.")

    profile = get_or_create_store_profile(user)
    master = build_unified_master_catalog(user["id"], scans, store_name=profile["store_name"])

    locked_scans = [s for s in scans if not s.export_unlocked]
    wallet = get_user_wallet(user["id"])
    is_unlimited = wallet.get("plan_name") == "unlimited"
    required_cost = (
        0
        if (is_unlimited or not locked_scans)
        else max(1, sum(len([p for p in s.products if p.published]) for s in locked_scans))
    )
    if required_cost > 0 and wallet["credits_balance"] < required_cost:
        raise HTTPException(
            status_code=402,
            detail={
                "code": "INSUFFICIENT_CREDITS",
                "required": required_cost,
                "balance": wallet["credits_balance"],
                "message": f"Requires {required_cost} credits to publish Master Catalog (balance: {wallet['credits_balance']}).",
            },
        )

    integ = load_user_integrations(user["id"])
    base_url = _get_base_url(request)
    res = publish_scan_to_platform(platform, master, integ, base_url)

    remaining = wallet["credits_balance"]
    if required_cost > 0 and res.get("published_count", 0) > 0:
        actual_charge = min(required_cost, int(res["published_count"]))
        ok, remaining = consume_credits(
            user_id=user["id"],
            cost=actual_charge,
            reason=f"Master Catalog publish to {platform} ({actual_charge} products)",
            ref_id=master.id,
        )
        if ok:
            for s in locked_scans:
                s.export_unlocked = True
                save_user_scan(user["id"], s)

    return {"result": res, "catalog": master, "credits_balance": remaining}


# --- 1-Click OAuth 2.0 Connect (Google, Shopify, Shopee Open Platform, TikTok Shop) ---

@app.get("/api/oauth/status")
def api_oauth_status(request: Request):
    base = _get_base_url(request)
    sh_id, sh_sec = get_shopify_oauth_config()
    sp_id, sp_key = get_shopee_oauth_config()
    tt_key, tt_sec = get_tiktok_oauth_config()
    return {
        "google": {"enabled": bool(get_google_client_id())},
        "shopify": {
            "enabled": bool(sh_id and sh_sec),
            "callback_url": f"{base}/api/oauth/shopify/callback",
        },
        "shopee": {
            "enabled": bool(sp_id and sp_key),
            "callback_url": f"{base}/api/oauth/shopee/callback",
        },
        "tiktok": {
            "enabled": bool(tt_key and tt_sec),
            "callback_url": f"{base}/api/oauth/tiktok/callback",
        },
    }


@app.get("/api/oauth/shopify/config")
def api_shopify_oauth_config():
    cid, secret = get_shopify_oauth_config()
    return {"enabled": bool(cid and secret)}


@app.post("/api/oauth/shopify/start")
def api_shopify_oauth_start(
    body: ShopifyOAuthStartBody,
    request: Request,
    user: dict = Depends(require_user),
):
    base_url = _get_base_url(request)
    redirect_uri = f"{base_url}/api/oauth/shopify/callback"
    return build_shopify_authorize_url(user["id"], body.shop_domain, redirect_uri)


@app.get("/api/oauth/shopify/callback")
def api_shopify_oauth_callback(request: Request):
    params = dict(request.query_params)
    user_id, shop_domain, access_token = exchange_shopify_callback(params)
    integ = load_user_integrations(user_id)
    updated = integ.model_copy(
        update={
            "shopify_shop_domain": shop_domain,
            "shopify_access_token": access_token,
        }
    )
    save_user_config(user_id, integrations=updated)
    return RedirectResponse(url="/?shopify_connected=1")


@app.post("/api/oauth/shopee/start")
def api_shopee_oauth_start(
    request: Request,
    region: str = Query("TH"),
    user: dict = Depends(require_user),
):
    base_url = _get_base_url(request)
    redirect_uri = f"{base_url}/api/oauth/shopee/callback"
    return build_shopee_authorize_url(user["id"], redirect_uri, region=region)


@app.get("/api/oauth/shopee/callback")
def api_shopee_oauth_callback(request: Request):
    params = dict(request.query_params)
    user_id, shop_id, access_token, region = exchange_shopee_callback(params)
    integ = load_user_integrations(user_id)
    updated = integ.model_copy(
        update={
            "shopee_shop_id": shop_id,
            "shopee_access_token": access_token,
            "shopee_region": region,
        }
    )
    save_user_config(user_id, integrations=updated)
    return RedirectResponse(url="/?shopee_connected=1")


@app.post("/api/oauth/tiktok/start")
def api_tiktok_oauth_start(
    request: Request,
    region: str = Query("US"),
    user: dict = Depends(require_user),
):
    base_url = _get_base_url(request)
    redirect_uri = f"{base_url}/api/oauth/tiktok/callback"
    return build_tiktok_authorize_url(user["id"], redirect_uri, region=region)


@app.get("/api/oauth/tiktok/callback")
def api_tiktok_oauth_callback(request: Request):
    params = dict(request.query_params)
    user_id, shop_cipher, access_token, region = exchange_tiktok_callback(params)
    integ = load_user_integrations(user_id)
    updated = integ.model_copy(
        update={
            "tiktok_shop_cipher": shop_cipher,
            "tiktok_access_token": access_token,
            "tiktok_region": region,
        }
    )
    save_user_config(user_id, integrations=updated)
    return RedirectResponse(url="/?tiktok_connected=1")


# --- Instant Unified Storefront (/s/{slug}) & Seller Orders ---

@app.get("/api/my-store")
def api_get_my_store(user: dict = Depends(require_user)):
    profile = get_or_create_store_profile(user)
    orders = list_seller_orders(user["id"])
    scans = list_user_scans(user["id"])
    master = build_unified_master_catalog(user["id"], scans, store_name=profile["store_name"])
    return {
        "profile": profile,
        "published_product_count": len([p for p in master.products if p.published]),
        "orders_count": len(orders),
        "new_orders_count": len([o for o in orders if o["status"] == "new"]),
    }


@app.put("/api/my-store")
def api_update_my_store(body: StoreProfileUpdateBody, user: dict = Depends(require_user)):
    try:
        updated = update_store_profile(user, body.model_dump(exclude_unset=True))
        return {"profile": updated}
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc))


@app.get("/api/orders")
def api_list_orders(user: dict = Depends(require_user)):
    return {"orders": list_seller_orders(user["id"])}


@app.patch("/api/orders/{order_id}")
def api_update_order_status(
    order_id: str,
    body: OrderStatusUpdateBody,
    user: dict = Depends(require_user),
):
    try:
        updated = update_seller_order_status(user["id"], order_id, body.status)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    if not updated:
        raise HTTPException(status_code=404, detail="Order not found")
    return {"order": updated}


@app.get("/api/public/s/{store_slug}")
def api_public_unified_store(store_slug: str):
    profile = get_store_profile_by_slug(store_slug)
    if not profile:
        raise HTTPException(status_code=404, detail="Store not found")
    scans = list_user_scans(profile["user_id"])
    master = build_unified_master_catalog(profile["user_id"], scans, store_name=profile["store_name"])
    published = [p for p in master.products if p.published]
    return {
        "profile": {
            "store_slug": profile["store_slug"],
            "store_name": profile["store_name"],
            "tagline": profile["tagline"],
            "whatsapp_number": profile["whatsapp_number"],
            "line_id": profile["line_id"],
            "promptpay_id": profile["promptpay_id"],
            "stripe_payment_link": profile["stripe_payment_link"],
            "currency": profile["currency"] or master.sell_currency,
        },
        "products": published,
        "product_count": len(published),
    }


@app.post("/api/public/s/{store_slug}/orders")
def api_public_create_order(store_slug: str, body: PublicOrderCreateBody):
    profile = get_store_profile_by_slug(store_slug)
    if not profile:
        raise HTTPException(status_code=404, detail="Store not found")
    if not body.items:
        raise HTTPException(status_code=400, detail="Order cart cannot be empty.")
    if not body.buyer_name.strip() or not body.buyer_contact.strip():
        raise HTTPException(status_code=400, detail="Please enter your name and contact details.")

    scans = list_user_scans(profile["user_id"])
    effective_currency = scans[0].sell_currency if scans else (profile["currency"] or "USD")

    # Enforce server-side canonical catalog prices so buyers cannot tamper with unit_price in the request
    catalog_by_id = {
        p.id: p
        for s in scans
        for p in s.products
        if p.published
    }
    verified_items = []
    total = 0.0
    for it in body.items:
        qty = max(1, min(999, int(it.quantity)))
        real_prod = catalog_by_id.get(it.product_id)
        canonical_price = float(real_prod.sell_price) if real_prod else max(0.0, float(it.unit_price))
        canonical_title = real_prod.title if real_prod else it.title
        item_dict = it.model_dump()
        item_dict["quantity"] = qty
        item_dict["unit_price"] = canonical_price
        item_dict["title"] = canonical_title
        verified_items.append(item_dict)
        total += qty * canonical_price
    total = round(total, 2)

    order = create_store_order(
        seller_user_id=profile["user_id"],
        store_slug=profile["store_slug"],
        buyer_name=body.buyer_name,
        buyer_contact=body.buyer_contact,
        buyer_address=body.buyer_address,
        payment_method=body.payment_method,
        items=verified_items,
        total_amount=total,
        currency=effective_currency,
        note=body.note,
    )
    return {
        "ok": True,
        "order": order,
        "stripe_payment_link": profile["stripe_payment_link"],
        "promptpay_id": profile["promptpay_id"],
    }


# --- Public Read-Only Shareable Storefront & Product Pages ---

@app.get("/api/public/store/{scan_id}")
def api_public_store(scan_id: str):
    scan = get_public_scan(scan_id)
    if not scan:
        raise HTTPException(status_code=404, detail="Store not found")
    # Return only published products for public shoppers
    pub_scan = scan.model_copy(update={"products": [p for p in scan.products if p.published]})
    return pub_scan


@app.get("/api/public/product/{product_id}")
def api_public_product(product_id: str):
    found = find_public_product(product_id)
    if not found:
        raise HTTPException(status_code=404, detail="Product not found")
    scan, product = found
    pub_scan = scan.model_copy(update={"products": [p for p in scan.products if p.published]})
    return {"product": product, "scan": pub_scan}


# --- Power-Seller Tools: SKU Builder, Presets, Saved Descriptions & Phone-to-Desktop Handoff ---

class SkuGenerateBody(BaseModel):
    scan_id: Optional[str] = None
    master: bool = False
    sku_format: str = "{source}-{cost}-{date}-{bin}-{number}"
    default_source: str = ""
    default_bin: str = ""
    default_date: str = ""
    overwrite_locked: bool = False


class SkuResetBody(BaseModel):
    start_from: int = 1
    sku_format: Optional[str] = None


class PresetSaveBody(BaseModel):
    id: Optional[str] = None
    name: str
    category: str = ""
    condition: str = "New"
    shipping_profile: str = ""
    markup_percent: float = 25.0
    source_store: str = ""
    custom_description_footer: str = ""


class ApplyPresetBody(BaseModel):
    category: str = ""
    condition: str = ""
    shipping_profile: str = ""
    source_store: str = ""
    markup_percent: Optional[float] = None
    custom_description_footer: str = ""


class DescriptionSaveBody(BaseModel):
    id: Optional[str] = None
    name: str
    body: str


class HandoffSaveBody(BaseModel):
    scan_id: str
    filename: str = ""
    product_count: int = 0
    device_label: str = "Phone"


def _sku_clean_token(val: str, max_len: int = 14) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9.]+", "", (val or "").strip().lower())
    return cleaned[:max_len]


def _format_sku_date(iso_date: str) -> str:
    raw = (iso_date or "").strip()
    if not raw:
        raw = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    parts = re.findall(r"\d+", raw)
    if len(parts) >= 3:
        y, m, d = parts[0], parts[1].zfill(2), parts[2].zfill(2)
        return f"{m}{d}{y[-2:]}"
    return datetime.now(timezone.utc).strftime("%m%d%y")


@app.post("/api/sku/generate")
def api_generate_skus(body: SkuGenerateBody, user: dict = Depends(require_user)):
    settings = load_user_settings(user["id"])
    fmt = (body.sku_format or settings.sku_format or "{source}-{cost}-{date}-{bin}-{number}").strip()
    settings.sku_format = fmt

    def_src = (body.default_source or "").strip()
    def_bin = (body.default_bin or "").strip()
    def_date = (body.default_date or "").strip() or datetime.now(timezone.utc).strftime("%Y-%m-%d")

    if def_src and def_src not in settings.saved_sources:
        settings.saved_sources = [def_src] + list(settings.saved_sources)[:29]

    target_scans: list[ScanRecord] = []
    if body.master or not body.scan_id or body.scan_id == "master":
        target_scans = list_user_scans(user["id"])
    else:
        sc = get_user_scan(user["id"], body.scan_id)
        if not sc:
            raise HTTPException(status_code=404, detail="Scan not found")
        target_scans = [sc]

    seq = max(1, int(settings.sku_counter or 1))
    updated_count = 0
    uses_number = "{number}" in fmt

    for sc in target_scans:
        changed = False
        for p in sc.products:
            if def_src and not p.source_store:
                p.source_store = def_src
                changed = True
            if def_bin and not p.bin_location:
                p.bin_location = def_bin
                changed = True
            if not p.acquired_date:
                p.acquired_date = def_date
                changed = True
            if p.sku_locked and not body.overwrite_locked:
                continue

            eff_cost = p.cost_price
            if eff_cost is None and p.shelf_price is not None:
                eff_cost = round(p.shelf_price * sc.exchange_rate, 2)
            cost_str = f"{eff_cost:.2f}".rstrip("0").rstrip(".") if eff_cost is not None else ""

            tokens = {
                "source": _sku_clean_token(p.source_store or def_src, 12),
                "cost": cost_str,
                "date": _format_sku_date(p.acquired_date or def_date),
                "bin": _sku_clean_token(p.bin_location or def_bin, 10),
                "category": _sku_clean_token(p.category, 8),
                "condition": _sku_clean_token(p.condition or "new", 6),
                "number": str(seq).zfill(3),
            }
            raw_sku = fmt
            for tk, tv in tokens.items():
                raw_sku = raw_sku.replace("{" + tk + "}", tv)
            clean_sku = re.sub(r"-{2,}", "-", raw_sku).strip("-")
            if not clean_sku:
                clean_sku = f"shf-{str(seq).zfill(3)}"
            p.sku = clean_sku.upper()
            p.sku_locked = False
            if uses_number:
                seq += 1
            updated_count += 1
            changed = True
        if changed:
            save_user_scan(user["id"], sc)

    settings.sku_counter = seq
    save_user_config(user["id"], settings=settings)

    if body.master or not body.scan_id or body.scan_id == "master":
        profile = get_or_create_store_profile(user)
        result_scan = build_unified_master_catalog(user["id"], target_scans, store_name=profile["store_name"])
    else:
        result_scan = target_scans[0]

    return {
        "updated_count": updated_count,
        "next_counter": settings.sku_counter,
        "sku_format": settings.sku_format,
        "saved_sources": settings.saved_sources,
        "scan": result_scan,
    }


@app.post("/api/sku/reset-counter")
def api_reset_sku_counter(body: SkuResetBody, user: dict = Depends(require_user)):
    settings = load_user_settings(user["id"])
    settings.sku_counter = max(1, int(body.start_from or 1))
    if body.sku_format is not None and body.sku_format.strip():
        settings.sku_format = body.sku_format.strip()
    save_user_config(user["id"], settings=settings)
    return {"sku_counter": settings.sku_counter, "sku_format": settings.sku_format}


@app.post("/api/presets")
def api_save_preset(body: PresetSaveBody, user: dict = Depends(require_user)):
    settings = load_user_settings(user["id"])
    pid = (body.id or "").strip() or f"pre_{uuid.uuid4().hex[:8]}"
    preset = ListingPreset(
        id=pid,
        name=body.name.strip()[:60] or "Default Preset",
        category=body.category.strip()[:60],
        condition=body.condition.strip()[:40] or "New",
        shipping_profile=body.shipping_profile.strip()[:60],
        markup_percent=max(-90.0, min(500.0, float(body.markup_percent))),
        source_store=body.source_store.strip()[:60],
        custom_description_footer=body.custom_description_footer.strip()[:1200],
    )
    existing = [p for p in settings.listing_presets if p.id != pid]
    settings.listing_presets = [preset] + existing[:24]
    if preset.source_store and preset.source_store not in settings.saved_sources:
        settings.saved_sources = [preset.source_store] + list(settings.saved_sources)[:29]
    save_user_config(user["id"], settings=settings)
    return {"preset": preset, "listing_presets": settings.listing_presets}


@app.delete("/api/presets/{preset_id}")
def api_delete_preset(preset_id: str, user: dict = Depends(require_user)):
    settings = load_user_settings(user["id"])
    settings.listing_presets = [p for p in settings.listing_presets if p.id != preset_id]
    save_user_config(user["id"], settings=settings)
    return {"deleted": True, "listing_presets": settings.listing_presets}


@app.post("/api/scans/{scan_id}/apply-preset")
def api_apply_preset_to_scan(
    scan_id: str,
    body: ApplyPresetBody,
    user: dict = Depends(require_user),
):
    is_master = scan_id == "master"
    target_scans = list_user_scans(user["id"]) if is_master else []
    if not is_master:
        sc = get_user_scan(user["id"], scan_id)
        if not sc:
            raise HTTPException(status_code=404, detail="Scan not found")
        target_scans = [sc]

    footer = (body.custom_description_footer or "").strip()
    applied = 0
    for sc in target_scans:
        if body.markup_percent is not None:
            sc.markup_percent = max(-90.0, min(500.0, float(body.markup_percent)))
        for p in sc.products:
            if body.category.strip():
                p.category = body.category.strip()
            if body.condition.strip():
                p.condition = body.condition.strip()
            if body.shipping_profile.strip():
                p.shipping_profile = body.shipping_profile.strip()
            if body.source_store.strip():
                p.source_store = body.source_store.strip()
            if body.markup_percent is not None and p.shelf_price is not None:
                p.sell_price = compute_sell_price(
                    p.shelf_price, sc.exchange_rate, sc.markup_percent, sc.rounding_mode
                )
            if footer:
                base_desc = (p.description or "").strip()
                if footer not in base_desc:
                    p.description = f"{base_desc}\n\n{footer}".strip() if base_desc else footer
            applied += 1
        save_user_scan(user["id"], sc)

    if body.source_store.strip():
        settings = load_user_settings(user["id"])
        if body.source_store.strip() not in settings.saved_sources:
            settings.saved_sources = [body.source_store.strip()] + list(settings.saved_sources)[:29]
            save_user_config(user["id"], settings=settings)

    if is_master:
        profile = get_or_create_store_profile(user)
        out_scan = build_unified_master_catalog(user["id"], target_scans, store_name=profile["store_name"])
    else:
        out_scan = target_scans[0]
    return {"applied_count": applied, "scan": out_scan}


@app.post("/api/descriptions")
def api_save_description_template(body: DescriptionSaveBody, user: dict = Depends(require_user)):
    settings = load_user_settings(user["id"])
    did = (body.id or "").strip() or f"desc_{uuid.uuid4().hex[:8]}"
    tpl = SavedDescriptionTemplate(
        id=did,
        name=body.name.strip()[:60] or "Shipping Policy",
        body=body.body.strip()[:1500],
    )
    existing = [d for d in settings.saved_descriptions if d.id != did]
    settings.saved_descriptions = [tpl] + existing[:24]
    save_user_config(user["id"], settings=settings)
    return {"template": tpl, "saved_descriptions": settings.saved_descriptions}


@app.delete("/api/descriptions/{desc_id}")
def api_delete_description_template(desc_id: str, user: dict = Depends(require_user)):
    settings = load_user_settings(user["id"])
    settings.saved_descriptions = [d for d in settings.saved_descriptions if d.id != desc_id]
    save_user_config(user["id"], settings=settings)
    return {"deleted": True, "saved_descriptions": settings.saved_descriptions}


@app.get("/api/handoff")
def api_get_handoff(user: dict = Depends(require_user)):
    settings = load_user_settings(user["id"])
    return {"handoff": settings.handoff_state}


@app.post("/api/handoff")
def api_save_handoff(body: HandoffSaveBody, user: dict = Depends(require_user)):
    settings = load_user_settings(user["id"])
    settings.handoff_state = HandoffState(
        scan_id=body.scan_id,
        filename=body.filename,
        product_count=body.product_count,
        device_label=body.device_label or "Phone",
        saved_at=datetime.now(timezone.utc).isoformat(),
    )
    save_user_config(user["id"], settings=settings)
    return {"handoff": settings.handoff_state}


@app.delete("/api/handoff")
def api_clear_handoff(user: dict = Depends(require_user)):
    settings = load_user_settings(user["id"])
    settings.handoff_state = None
    save_user_config(user["id"], settings=settings)
    return {"handoff": None}


# --- AI Agent Markdown Negotiation & Real HTTP 404 Endpoints ---

_AGENT_MARKDOWN_PAGES = {
    "/": """# ShelfDrop AI — Snap a Retail Shelf, Sell Online in Seconds

> Smartphone shelf-photo-to-catalog Vision AI for e-commerce sellers in the US, Thailand, and worldwide.

- **URL:** https://shelfdropai.xyz/
- **Support:** shelfdropai@gmail.com
- **Languages:** English, Thai (ไทย), Hebrew (עברית)
- **Agent Guide:** https://shelfdropai.xyz/llms.txt

## What ShelfDrop AI Does
1. **Vision AI Detection & OCR:** Separates individual products from any retail shelf or clothing photo, extracts shelf prices and brand labels, and generates clean white-background studio packshots for apparel.
2. **Official Web Enrichment:** Matches each product via Google Lens visual search and web product search to assemble multi-angle galleries, descriptions, and apparel size/color variants.
3. **Bulk ±% Margin Pricing & Multi-Currency:** Convert currencies (USD, THB, ILS, EUR, GBP) and apply a global markup percentage across every product at once.
4. **1-Click Store Publishing & CSV Exports:** Publish directly via Shopify, WooCommerce, Shopee Open Platform v2, TikTok Shop Open API, or custom webhooks, export UTF-8 BOM CSVs for Amazon, eBay, Shopify, TikTok Shop, Shopee, and Lazada, or launch an instant hosted storefront at `/s/<your-slug>`.

## Pricing
- **Free Trial:** 15 free credits on sign-up (Gmail OTP or Google Sign-In).
- **Credit Packs:** Starter (100), Growth (500), Scale (2,000) — pay only when exporting or publishing.

## Links
- [About](https://shelfdropai.xyz/about)
- [Contact](https://shelfdropai.xyz/contact)
- [Privacy Policy](https://shelfdropai.xyz/privacy)
- [LLMs Guide](https://shelfdropai.xyz/llms.txt)
- [Sitemap](https://shelfdropai.xyz/sitemap.xml)
""",
    "/about": """# About ShelfDrop AI

ShelfDrop AI is a mobile-first Vision AI catalog studio for retail arbitrage sellers, apparel sourcers, and multi-channel e-commerce merchants.

## Pipeline
- **Input:** Smartphone photo of a retail shelf, wholesale rack, or clothing item.
- **Processing:** Vision AI object detection + OCR price extraction + Google Lens visual matching + white-background studio cutout for apparel + 14-day shared enrichment cache.
- **Output:** Enriched multi-photo listings with variants, bulk ±% pricing, direct API publishing (Shopify, WooCommerce, Shopee, TikTok Shop, Webhooks), ready CSV templates (Amazon, eBay, Shopify, TikTok Shop, Shopee, Lazada), or an instant hosted storefront (`/s/<slug>`).

- Homepage: https://shelfdropai.xyz/
- Contact: shelfdropai@gmail.com
""",
    "/contact": """# Contact ShelfDrop AI

- **Support & Business Email:** shelfdropai@gmail.com
- **Markets & Languages:** US & Thailand (English, Thai, Hebrew)
- **Response Time:** Within 1 business day.

For marketplace onboarding (Shopify, TikTok Shop, Shopee, Lazada, eBay, Amazon, WooCommerce) or account/privacy requests, email shelfdropai@gmail.com with your registered account email and target platform. Never send private API secrets over email.
""",
    "/privacy": """# Privacy Policy — ShelfDrop AI

- **Effective Date:** December 2026
- **Contact:** shelfdropai@gmail.com

## Key Guarantees
1. **Strict Multi-Tenant Isolation:** Every account's uploaded photos, scans, catalogs, store profiles, orders, and marketplace API tokens are isolated per account with Postgres Row-Level Security (RLS).
2. **Purpose-Limited Processing:** Uploaded photos are processed via Vision AI and visual product search solely to generate your product listings.
3. **User Control & Deletion:** Delete any scan or photo inside the dashboard at any time, or email shelfdropai@gmail.com with subject `Privacy Request` for full account deletion.
""",
    "/guide": """# ShelfDrop AI — Complete Seller Guide

Turn smartphone shelf or garment photos into enriched, ready-to-import store listings in 4 steps.

## Step 1 — Shoot & Load Photos (HEIC + Auto-Compress + WakeLock)
- Photograph any retail shelf, wholesale rack, or clothing item directly from your phone camera or photo library.
- ShelfDrop AI converts iPhone `.HEIC` files to JPEG, fixes EXIF rotation, and compresses photos in your browser before uploading so large batches never fail.
- Screen WakeLock keeps your phone awake during multi-photo batches, and IndexedDB auto-saves interrupted loads so you can resume without starting over.

## Step 2 — Review Products, Official Web Packshots & Studio Cutouts
- Vision AI separates every item on the shelf, reads shelf price tags via OCR, and pulls official multi-angle product photos and descriptions via Google Lens and web search.
- Apparel photographed on a hanger or bed automatically gets a clean white-background studio packshot.

## Step 3 — Apply Margin, Presets & Custom SKUs
- Set a global ±% profit margin or price 5% below live online market averages.
- Use **Listing Presets** to save default Category, Condition, Shipping Profile, and a reusable Shipping/Returns footer appended to all descriptions.
- Use the **SKU Builder** (`{source}-{cost}-{date}-{bin}-{number}`) with an account-wide sequential counter that never repeats across phone and desktop.

## Step 4 — Export CSV or Publish to Your Store
- **Shopify:** Click `Shopify CSV` → Shopify Admin → Products → Import → Upload file (or connect Shopify API for 1-click publish).
- **Whatnot (US Live Shows):** Tick `Number titles (#1, #2...)` → click `Whatnot CSV` → Whatnot Seller Hub → Inventory → Cloud Import icon.
- **eBay US:** Click `eBay US CSV` → Seller Hub → Reports → Uploads → Upload template.
- **Amazon US:** Click `Amazon CSV` → Seller Central → Catalog → Add Products via Upload.
- **Shopee / Lazada TH:** Click `Shopee / Lazada CSV` → Seller Centre → Mass Upload.
- **Phone → Desktop Handoff:** Tap `Continue on Desktop` on your phone, then open https://shelfdropai.xyz/ on your computer to pick up the exact scan.
""",
}


@app.get("/api/agent-page")
def api_agent_page(path: str = Query("/")):
    norm = "/" + path.strip("/") if path.strip("/") else "/"
    md = _AGENT_MARKDOWN_PAGES.get(norm)
    if not md:
        return Response(
            content=(
                "# 404 — Page Not Found\n\n"
                f"The requested path `{norm}` does not exist on ShelfDrop AI.\n\n"
                "- Homepage: https://shelfdropai.xyz/\n"
                "- AI Agent Guide: https://shelfdropai.xyz/llms.txt\n"
                "- Sitemap: https://shelfdropai.xyz/sitemap.xml\n"
            ),
            status_code=404,
            media_type="text/markdown; charset=utf-8",
            headers={"Vary": "Accept"},
        )
    return Response(
        content=md,
        status_code=200,
        media_type="text/markdown; charset=utf-8",
        headers={"Vary": "Accept"},
    )


@app.get("/api/not-found")
def api_not_found(request: Request, path: str = Query("")):
    accept = (request.headers.get("accept") or "").lower()
    display_path = "/" + path.lstrip("/") if path else str(request.url.path)
    if "text/markdown" in accept:
        body = (
            "# 404 — Not Found\n\n"
            f"The requested resource `{display_path}` does not exist on ShelfDrop AI.\n\n"
            "## Helpful Resources\n"
            "- Homepage: https://shelfdropai.xyz/\n"
            "- About: https://shelfdropai.xyz/about\n"
            "- Contact: https://shelfdropai.xyz/contact\n"
            "- Privacy: https://shelfdropai.xyz/privacy\n"
            "- Agent Guide: https://shelfdropai.xyz/llms.txt\n"
            "- XML Sitemap: https://shelfdropai.xyz/sitemap.xml\n"
        )
        return Response(
            content=body,
            status_code=404,
            media_type="text/markdown; charset=utf-8",
            headers={"Vary": "Accept"},
        )
    html = (
        "<!doctype html><html lang='en'><head><meta charset='UTF-8'/>"
        "<meta name='viewport' content='width=device-width,initial-scale=1'/>"
        "<title>404 Not Found — ShelfDrop AI</title></head>"
        "<body style='font-family:system-ui,sans-serif;background:#FAF9F6;color:#111315;"
        "max-width:640px;margin:64px auto;padding:0 20px;line-height:1.6'>"
        "<h1>404 — Page Not Found</h1>"
        "<p>The page you requested does not exist on ShelfDrop AI.</p>"
        "<p><a href='/' style='color:#C93D1D;font-weight:600'>Return to ShelfDrop AI</a> · "
        "<a href='/llms.txt' style='color:#C93D1D'>llms.txt</a> · "
        "<a href='/sitemap.xml' style='color:#C93D1D'>sitemap.xml</a></p>"
        "</body></html>"
    )
    return Response(
        content=html,
        status_code=404,
        media_type="text/html; charset=utf-8",
        headers={"Vary": "Accept"},
    )


# Serve built frontend bundle (local dev) or handle Vercel edge rewrites (Markdown / 404)
FRONTEND_DIST = BASE_DIR.parent / "frontend" / "dist"
if FRONTEND_DIST.exists():
    assets_dir = FRONTEND_DIST / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="frontend_assets")

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str, request: Request):
        if full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="API endpoint not found")
        norm = "/" + full_path.strip("/") if full_path.strip("/") else "/"
        if "text/markdown" in (request.headers.get("accept") or "").lower() and norm in _AGENT_MARKDOWN_PAGES:
            return api_agent_page(path=norm)
        candidate = FRONTEND_DIST / full_path
        if full_path and candidate.is_file():
            return FileResponse(candidate)
        if norm in ("/about", "/contact", "/privacy", "/guide") and (FRONTEND_DIST / f"{norm.lstrip('/')}.html").is_file():
            return FileResponse(FRONTEND_DIST / f"{norm.lstrip('/')}.html", headers={"Vary": "Accept"})
        if norm in ("/", "/login") or norm.startswith(("/s/", "/store/", "/p/")):
            entry = FRONTEND_DIST / "app.html"
            if not entry.is_file():
                entry = FRONTEND_DIST / "index.html"
            return FileResponse(entry, headers={"Vary": "Accept"})
        return api_not_found(request, path=full_path)
else:
    @app.get("/")
    def vercel_root_markdown(request: Request):
        return api_agent_page(path="/")

    @app.get("/about")
    def vercel_about_markdown(request: Request):
        return api_agent_page(path="/about")

    @app.get("/contact")
    def vercel_contact_markdown(request: Request):
        return api_agent_page(path="/contact")

    @app.get("/privacy")
    def vercel_privacy_markdown(request: Request):
        return api_agent_page(path="/privacy")

    @app.get("/guide")
    def vercel_guide_markdown(request: Request):
        return api_agent_page(path="/guide")

    @app.get("/{full_path:path}")
    def vercel_not_found_catchall(full_path: str, request: Request):
        if full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="API endpoint not found")
        return api_not_found(request, path=full_path)
