from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import Dict, List, Optional

import httpx

from .models import ProductItem, PublishedPlatformRef, ScanRecord, UserIntegrations

logger = logging.getLogger(__name__)


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _best_public_image(product: ProductItem, base_url: str) -> str:
    if product.selected_image_mode == "web" and product.web_image_url:
        return product.web_image_url
    rel = product.studio_crop_url if product.selected_image_mode == "studio" else product.crop_url
    if not rel:
        return product.web_image_url or ""
    if rel.startswith(("http://", "https://")):
        return rel
    return f"{base_url.rstrip('/')}{rel}"


def _clean_shopify_domain(raw: str) -> str:
    d = (raw or "").strip().lower()
    d = d.replace("https://", "").replace("http://", "").strip("/")
    return d


def _clean_url(raw: str) -> str:
    u = (raw or "").strip().rstrip("/")
    if u and not u.startswith(("http://", "https://")):
        u = f"https://{u}"
    return u


def _best_public_gallery(product: ProductItem, base_url: str, max_images: int = 5) -> List[str]:
    primary = _best_public_image(product, base_url)
    urls: List[str] = []
    if primary and primary.startswith("http"):
        urls.append(primary)
    for cand in product.web_image_candidates or []:
        if cand and cand.startswith("http") and cand not in urls:
            urls.append(cand)
        if len(urls) >= max_images:
            break
    return urls


def _build_publish_html(product: ProductItem) -> str:
    parts = [f"<p>{product.description or product.title}</p>"]
    if product.highlights:
        items = "".join(f"<li>{h}</li>" for h in product.highlights if h)
        if items:
            parts.append(f"<ul>{items}</ul>")
    if product.how_to_use:
        parts.append(f"<p>{product.how_to_use}</p>")
    if product.specs:
        parts.append(f"<p><small>{product.specs}</small></p>")
    return "".join(parts)


# --- Connection Tests ---

def test_platform_connection(platform: str, integ: UserIntegrations) -> dict:
    p = platform.lower()

    if p == "gemini":
        if not integ.gemini_api_key:
            return {"ok": False, "message": "Gemini API key is not configured."}
        try:
            from google import genai
            client = genai.Client(api_key=integ.gemini_api_key)
            resp = client.models.generate_content(model=integ.gemini_model, contents="Say OK")
            return {"ok": True, "message": f"Gemini ({integ.gemini_model}) connected! ({(resp.text or 'OK')[:20]})"}
        except Exception as exc:
            return {"ok": False, "message": f"Gemini error: {exc}"}

    if p == "serpapi":
        if not integ.serpapi_api_key:
            return {"ok": False, "message": "SerpAPI key is not configured."}
        try:
            with httpx.Client(timeout=8.0) as client:
                r = client.get("https://serpapi.com/account.json", params={"api_key": integ.serpapi_api_key})
                if r.status_code == 200:
                    data = r.json()
                    left = data.get("total_searches_left", "?")
                    return {"ok": True, "message": f"SerpAPI connected! ({left} searches remaining)"}
                return {"ok": False, "message": f"SerpAPI returned HTTP {r.status_code}"}
        except Exception as exc:
            return {"ok": False, "message": f"SerpAPI connection error: {exc}"}

    if p == "google_cse":
        if not integ.google_cse_api_key or not integ.google_cse_cx:
            return {"ok": False, "message": "Both Google API Key and Search Engine ID (CX) are required."}
        try:
            with httpx.Client(timeout=8.0) as client:
                r = client.get(
                    "https://www.googleapis.com/customsearch/v1",
                    params={
                        "key": integ.google_cse_api_key,
                        "cx": integ.google_cse_cx,
                        "q": "Nivea Men",
                        "num": 1,
                    },
                )
                if r.status_code == 200:
                    return {"ok": True, "message": "Google Custom Search connected!"}
                return {"ok": False, "message": f"Google CSE returned HTTP {r.status_code}: {r.text[:140]}"}
        except Exception as exc:
            return {"ok": False, "message": f"Google CSE error: {exc}"}

    if p == "shopify":
        domain = _clean_shopify_domain(integ.shopify_shop_domain)
        if not domain or not integ.shopify_access_token:
            return {"ok": False, "message": "Shopify store domain (e.g. store.myshopify.com) and Admin Access Token are required."}
        url = f"https://{domain}/admin/api/{integ.shopify_api_version}/shop.json"
        try:
            with httpx.Client(timeout=10.0) as client:
                r = client.get(url, headers={"X-Shopify-Access-Token": integ.shopify_access_token})
                if r.status_code == 200:
                    shop_name = r.json().get("shop", {}).get("name", domain)
                    return {"ok": True, "message": f"Connected to Shopify store: {shop_name}"}
                return {"ok": False, "message": f"Shopify returned HTTP {r.status_code}: {r.text[:160]}"}
        except Exception as exc:
            return {"ok": False, "message": f"Shopify connection error: {exc}"}

    if p == "woocommerce":
        store_url = _clean_url(integ.woo_store_url)
        if not store_url or not integ.woo_consumer_key or not integ.woo_consumer_secret:
            return {"ok": False, "message": "WooCommerce Store URL, Consumer Key, and Consumer Secret are required."}
        url = f"{store_url}/wp-json/wc/v3/products"
        try:
            with httpx.Client(timeout=10.0) as client:
                r = client.get(
                    url,
                    params={"per_page": 1},
                    auth=(integ.woo_consumer_key, integ.woo_consumer_secret),
                )
                if r.status_code == 200:
                    return {"ok": True, "message": f"Connected to WooCommerce ({store_url})!"}
                return {"ok": False, "message": f"WooCommerce returned HTTP {r.status_code}: {r.text[:160]}"}
        except Exception as exc:
            return {"ok": False, "message": f"WooCommerce connection error: {exc}"}

    if p == "webhook":
        url = _clean_url(integ.webhook_url)
        if not url:
            return {"ok": False, "message": "Webhook / TikTok API URL is not configured."}
        headers = {"Content-Type": "application/json"}
        if integ.webhook_api_key:
            headers["Authorization"] = f"Bearer {integ.webhook_api_key}"
            headers["X-API-Key"] = integ.webhook_api_key
        try:
            with httpx.Client(timeout=10.0) as client:
                r = client.post(
                    url,
                    headers=headers,
                    json={"event": "shelfdrop.ping", "timestamp": _utc_now()},
                )
                if 200 <= r.status_code < 300:
                    return {"ok": True, "message": f"Webhook responded OK (HTTP {r.status_code})!"}
                return {"ok": False, "message": f"Webhook returned HTTP {r.status_code}: {r.text[:140]}"}
        except Exception as exc:
            return {"ok": False, "message": f"Webhook connection error: {exc}"}

    return {"ok": False, "message": f"Unsupported platform: {platform}"}


# --- Automatic Publishing Engines ---

def publish_to_shopify(
    scan: ScanRecord,
    integ: UserIntegrations,
    base_url: str,
    product_ids: Optional[List[str]] = None,
) -> dict:
    domain = _clean_shopify_domain(integ.shopify_shop_domain)
    if not domain or not integ.shopify_access_token:
        return {"platform": "shopify", "ok": False, "error": "Shopify API credentials are not configured.", "published_count": 0, "failed_count": 0}

    targets = [
        p for p in scan.products
        if p.published and (product_ids is None or p.id in product_ids)
    ]
    endpoint = f"https://{domain}/admin/api/{integ.shopify_api_version}/products.json"
    headers = {
        "X-Shopify-Access-Token": integ.shopify_access_token,
        "Content-Type": "application/json",
    }

    ok_count = 0
    fail_count = 0
    errors: List[str] = []

    with httpx.Client(timeout=15.0) as client:
        for p in targets:
            gallery = _best_public_gallery(p, base_url, max_images=5)
            payload = {
                "product": {
                    "title": p.title,
                    "body_html": _build_publish_html(p),
                    "vendor": p.brand or scan.store_name,
                    "product_type": p.category,
                    "tags": ", ".join(p.tags),
                    "status": "active",
                    "variants": [
                        {
                            "price": f"{max(0.0, p.sell_price):.2f}",
                            "sku": p.sku,
                            "barcode": p.barcode or "",
                            "inventory_quantity": max(1, p.facing_count * 5),
                            "option1": p.variant or "Default Title",
                        }
                    ],
                    "images": [{"src": u} for u in gallery],
                }
            }
            try:
                r = client.post(endpoint, headers=headers, json=payload)
                if 200 <= r.status_code < 300:
                    created = r.json().get("product", {})
                    ext_id = str(created.get("id", ""))
                    p.published_platforms["shopify"] = PublishedPlatformRef(
                        platform="shopify",
                        external_id=ext_id,
                        external_url=f"https://{domain}/admin/products/{ext_id}" if ext_id else "",
                        status="published",
                        published_at=_utc_now(),
                    )
                    ok_count += 1
                else:
                    msg = f"{p.sku}: HTTP {r.status_code} {r.text[:100]}"
                    errors.append(msg)
                    p.published_platforms["shopify"] = PublishedPlatformRef(
                        platform="shopify",
                        status="error",
                        error=msg,
                        published_at=_utc_now(),
                    )
                    fail_count += 1
                    # Fail-fast on auth / bad-domain errors instead of hammering Shopify 20+ times
                    if r.status_code in (401, 403, 404) and ok_count == 0:
                        errors.append("Stopped early: invalid Shopify domain or Admin Access Token.")
                        break
            except Exception as exc:
                msg = f"{p.sku}: {exc}"
                errors.append(msg)
                fail_count += 1

    return {
        "platform": "shopify",
        "ok": ok_count > 0 or fail_count == 0,
        "published_count": ok_count,
        "failed_count": fail_count,
        "errors": errors[:5],
    }


def publish_to_woocommerce(
    scan: ScanRecord,
    integ: UserIntegrations,
    base_url: str,
    product_ids: Optional[List[str]] = None,
) -> dict:
    store_url = _clean_url(integ.woo_store_url)
    if not store_url or not integ.woo_consumer_key or not integ.woo_consumer_secret:
        return {"platform": "woocommerce", "ok": False, "error": "WooCommerce API credentials are not configured.", "published_count": 0, "failed_count": 0}

    targets = [
        p for p in scan.products
        if p.published and (product_ids is None or p.id in product_ids)
    ]
    endpoint = f"{store_url}/wp-json/wc/v3/products/batch"

    ok_count = 0
    fail_count = 0
    errors: List[str] = []

    # WooCommerce supports up to 100 items per batch call; send in chunks of 25
    with httpx.Client(timeout=25.0) as client:
        for i in range(0, len(targets), 25):
            chunk = targets[i : i + 25]
            create_list = []
            for p in chunk:
                gallery = _best_public_gallery(p, base_url, max_images=5)
                item_payload = {
                    "name": p.title,
                    "type": "simple",
                    "regular_price": f"{max(0.0, p.sell_price):.2f}",
                    "description": _build_publish_html(p),
                    "short_description": (p.short_summary or p.description or p.title)[:160],
                    "sku": p.sku,
                    "manage_stock": True,
                    "stock_quantity": max(1, p.facing_count * 5),
                    "images": [{"src": u} for u in gallery],
                }
                create_list.append(item_payload)

            try:
                r = client.post(
                    endpoint,
                    auth=(integ.woo_consumer_key, integ.woo_consumer_secret),
                    json={"create": create_list},
                )
                if 200 <= r.status_code < 300:
                    created_items = r.json().get("create", [])
                    for p, res_item in zip(chunk, created_items):
                        if res_item.get("error"):
                            err_msg = str(res_item["error"].get("message", "Woo error"))
                            errors.append(f"{p.sku}: {err_msg}")
                            p.published_platforms["woocommerce"] = PublishedPlatformRef(
                                platform="woocommerce", status="error", error=err_msg, published_at=_utc_now()
                            )
                            fail_count += 1
                        else:
                            ext_id = str(res_item.get("id", ""))
                            p.published_platforms["woocommerce"] = PublishedPlatformRef(
                                platform="woocommerce",
                                external_id=ext_id,
                                external_url=str(res_item.get("permalink") or ""),
                                status="published",
                                published_at=_utc_now(),
                            )
                            ok_count += 1
                else:
                    msg = f"HTTP {r.status_code}: {r.text[:140]}"
                    errors.append(msg)
                    fail_count += len(chunk)
            except Exception as exc:
                errors.append(str(exc))
                fail_count += len(chunk)

    return {
        "platform": "woocommerce",
        "ok": ok_count > 0 or fail_count == 0,
        "published_count": ok_count,
        "failed_count": fail_count,
        "errors": errors[:5],
    }


def publish_to_webhook(
    scan: ScanRecord,
    integ: UserIntegrations,
    base_url: str,
    product_ids: Optional[List[str]] = None,
) -> dict:
    url = _clean_url(integ.webhook_url)
    if not url:
        return {"platform": "webhook", "ok": False, "error": "Webhook / TikTok Shop URL is not configured.", "published_count": 0, "failed_count": 0}

    targets = [
        p for p in scan.products
        if p.published and (product_ids is None or p.id in product_ids)
    ]
    headers = {"Content-Type": "application/json"}
    if integ.webhook_api_key:
        headers["Authorization"] = f"Bearer {integ.webhook_api_key}"
        headers["X-API-Key"] = integ.webhook_api_key

    payload = {
        "event": "shelfdrop.catalog.publish",
        "scan_id": scan.id,
        "store_name": scan.store_name,
        "currency": scan.sell_currency,
        "timestamp": _utc_now(),
        "products": [
            {
                "id": p.id,
                "sku": p.sku,
                "title": p.title,
                "brand": p.brand,
                "variant": p.variant,
                "category": p.category,
                "description": p.description,
                "shelf_price": p.shelf_price,
                "shelf_currency": p.shelf_currency,
                "sell_price": p.sell_price,
                "sell_currency": p.sell_currency,
                "stock": max(1, p.facing_count * 5),
                "barcode": p.barcode,
                "image_url": _best_public_image(p, base_url),
                "image_urls": _best_public_gallery(p, base_url, max_images=5),
                "social_caption": p.social_caption,
                "tags": p.tags,
            }
            for p in targets
        ],
    }

    try:
        with httpx.Client(timeout=20.0) as client:
            r = client.post(url, headers=headers, json=payload)
            if 200 <= r.status_code < 300:
                now = _utc_now()
                for p in targets:
                    p.published_platforms["webhook"] = PublishedPlatformRef(
                        platform="webhook",
                        external_id=scan.id,
                        external_url=url,
                        status="published",
                        published_at=now,
                    )
                return {
                    "platform": "webhook",
                    "ok": True,
                    "published_count": len(targets),
                    "failed_count": 0,
                    "errors": [],
                }
            return {
                "platform": "webhook",
                "ok": False,
                "published_count": 0,
                "failed_count": len(targets),
                "errors": [f"HTTP {r.status_code}: {r.text[:160]}"],
            }
    except Exception as exc:
        return {
            "platform": "webhook",
            "ok": False,
            "published_count": 0,
            "failed_count": len(targets),
            "errors": [str(exc)],
        }


def publish_scan_to_platform(
    platform: str,
    scan: ScanRecord,
    integ: UserIntegrations,
    base_url: str,
    product_ids: Optional[List[str]] = None,
) -> dict:
    p = platform.lower()
    if p == "shopify":
        return publish_to_shopify(scan, integ, base_url, product_ids)
    if p == "woocommerce":
        return publish_to_woocommerce(scan, integ, base_url, product_ids)
    if p == "webhook":
        return publish_to_webhook(scan, integ, base_url, product_ids)
    return {"platform": p, "ok": False, "error": f"Unsupported platform: {platform}", "published_count": 0, "failed_count": 0}


def run_enabled_auto_publishers(
    scan: ScanRecord,
    integ: UserIntegrations,
    base_url: str,
) -> List[dict]:
    summaries: List[dict] = []
    if integ.shopify_auto_publish and integ.shopify_shop_domain and integ.shopify_access_token:
        summaries.append(publish_to_shopify(scan, integ, base_url))
    if integ.woo_auto_publish and integ.woo_store_url and integ.woo_consumer_key and integ.woo_consumer_secret:
        summaries.append(publish_to_woocommerce(scan, integ, base_url))
    if integ.webhook_auto_publish and integ.webhook_url:
        summaries.append(publish_to_webhook(scan, integ, base_url))
    return summaries
