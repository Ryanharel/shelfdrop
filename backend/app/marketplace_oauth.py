"""
Official Partner OAuth & Signed API Helpers for:
  1) Shopee Open Platform v2 (Thailand, Singapore, Malaysia, Vietnam, Philippines, US)
  2) TikTok Shop Partner Open API v202309 (US, Thailand, UK)

Both flows follow official HMAC-SHA256 partner signing specifications.
When platform partner env vars (`SHOPEE_PARTNER_ID`/`SHOPEE_PARTNER_KEY` or
`TIKTOK_APP_KEY`/`TIKTOK_APP_SECRET`) are configured in Vercel/backend env,
1-Click OAuth Connect activates automatically with zero code changes.
"""
from __future__ import annotations

import hashlib
import hmac
import os
import secrets
import time
from datetime import datetime, timedelta, timezone
from urllib.parse import urlencode

import httpx
from fastapi import HTTPException

from .db import pop_oauth_state, save_oauth_state

SHOPEE_HOST = "https://partner.shopeemobile.com"
TIKTOK_AUTH_HOST = "https://services.tiktokshop.com"
TIKTOK_TOKEN_HOST = "https://auth.tiktok-shops.com"
TIKTOK_API_HOST = "https://open-api.tiktokglobalshop.com"


# ---------------------------------------------------------------------------
# Shopee Open Platform v2 (Official HMAC-SHA256 Signing & OAuth)
# ---------------------------------------------------------------------------

def get_shopee_oauth_config() -> tuple[str, str]:
    pid = os.getenv("SHOPEE_PARTNER_ID", "").strip()
    pkey = os.getenv("SHOPEE_PARTNER_KEY", "").strip()
    return pid, pkey


def sign_shopee_v2(
    partner_id: str,
    partner_key: str,
    api_path: str,
    timestamp: int,
    access_token: str = "",
    shop_id: str = "",
) -> str:
    base_str = f"{partner_id}{api_path}{timestamp}"
    if access_token:
        base_str += access_token
    if shop_id:
        base_str += str(shop_id)
    return hmac.new(partner_key.encode("utf-8"), base_str.encode("utf-8"), hashlib.sha256).hexdigest()


def build_shopee_authorize_url(user_id: str, redirect_uri: str, region: str = "TH") -> dict:
    partner_id, partner_key = get_shopee_oauth_config()
    if not partner_id or not partner_key:
        raise HTTPException(
            status_code=503,
            detail=(
                "1-Click Shopee OAuth requires SHOPEE_PARTNER_ID and SHOPEE_PARTNER_KEY "
                "(from open.shopee.com). You can enter Partner credentials manually below or export Shopee CSV."
            ),
        )

    state = secrets.token_urlsafe(20)
    now = datetime.now(timezone.utc)
    save_oauth_state(
        state=state,
        user_id=user_id,
        provider="shopee",
        shop_domain=region.upper(),
        expires_at=(now + timedelta(minutes=15)).isoformat(),
        created_at=now.isoformat(),
    )

    ts = int(time.time())
    path = "/api/v2/shop/auth_partner"
    sign = sign_shopee_v2(partner_id, partner_key, path, ts)
    # Append state to redirect_uri so callback resolves the exact user safely
    sep = "&" if "?" in redirect_uri else "?"
    callback_with_state = f"{redirect_uri}{sep}state={state}"
    qs = urlencode(
        {
            "partner_id": int(partner_id) if partner_id.isdigit() else partner_id,
            "timestamp": ts,
            "sign": sign,
            "redirect": callback_with_state,
        }
    )
    return {
        "authorize_url": f"{SHOPEE_HOST}{path}?{qs}",
        "state": state,
        "region": region.upper(),
    }


def exchange_shopee_callback(query_params: dict) -> tuple[str, str, str, str]:
    """
    Exchanges Shopee `code` + `shop_id` for an official v2 access_token.
    Returns (user_id, shop_id, access_token, region).
    """
    partner_id, partner_key = get_shopee_oauth_config()
    if not partner_id or not partner_key:
        raise HTTPException(status_code=503, detail="Shopee OAuth not configured.")

    state = (query_params.get("state") or "").strip()
    code = (query_params.get("code") or "").strip()
    shop_id = (query_params.get("shop_id") or "").strip()
    if not code or not shop_id:
        raise HTTPException(status_code=400, detail="Missing Shopee authorization code or shop_id.")

    row = pop_oauth_state(state=state, provider="shopee")
    if not row:
        raise HTTPException(status_code=400, detail="Invalid or expired Shopee OAuth state.")
    if datetime.now(timezone.utc) > datetime.fromisoformat(row["expires_at"]):
        raise HTTPException(status_code=400, detail="Shopee OAuth session expired.")

    ts = int(time.time())
    path = "/api/v2/auth/token/get"
    sign = sign_shopee_v2(partner_id, partner_key, path, ts)
    pid_val = int(partner_id) if partner_id.isdigit() else partner_id
    sid_val = int(shop_id) if shop_id.isdigit() else shop_id

    with httpx.Client(timeout=15.0) as client:
        resp = client.post(
            f"{SHOPEE_HOST}{path}",
            params={"partner_id": pid_val, "timestamp": ts, "sign": sign},
            json={"code": code, "shop_id": sid_val, "partner_id": pid_val},
        )
        data = resp.json() if resp.content else {}
        token = (data.get("access_token") or "").strip()
        if resp.status_code != 200 or not token:
            raise HTTPException(
                status_code=502,
                detail=f"Shopee token exchange failed: {data.get('message') or resp.text[:160]}",
            )
    return str(row["user_id"]), str(shop_id), token, (row.get("shop_domain") or "TH")


# ---------------------------------------------------------------------------
# TikTok Shop Partner Open API v202309 (Official HMAC-SHA256 Signing & OAuth)
# ---------------------------------------------------------------------------

def get_tiktok_oauth_config() -> tuple[str, str]:
    app_key = os.getenv("TIKTOK_APP_KEY", "").strip()
    app_secret = os.getenv("TIKTOK_APP_SECRET", "").strip()
    return app_key, app_secret


def sign_tiktok_v2(
    app_secret: str,
    api_path: str,
    query_params: dict,
    body_str: str = "",
) -> str:
    """Official TikTok Shop Open API v202309 HMAC-SHA256 request signer."""
    excluded = {"sign", "access_token"}
    sorted_keys = sorted(k for k in query_params.keys() if k not in excluded)
    concat = "".join(f"{k}{query_params[k]}" for k in sorted_keys)
    raw = f"{app_secret}{api_path}{concat}{body_str}{app_secret}"
    return hmac.new(app_secret.encode("utf-8"), raw.encode("utf-8"), hashlib.sha256).hexdigest()


def build_tiktok_authorize_url(user_id: str, redirect_uri: str, region: str = "US") -> dict:
    app_key, app_secret = get_tiktok_oauth_config()
    if not app_key or not app_secret:
        raise HTTPException(
            status_code=503,
            detail=(
                "1-Click TikTok Shop OAuth requires TIKTOK_APP_KEY and TIKTOK_APP_SECRET "
                "(from partner.tiktokshop.com). You can still use Webhook/Make.com or CSV export below."
            ),
        )

    state = secrets.token_urlsafe(20)
    now = datetime.now(timezone.utc)
    save_oauth_state(
        state=state,
        user_id=user_id,
        provider="tiktok",
        shop_domain=region.upper(),
        expires_at=(now + timedelta(minutes=15)).isoformat(),
        created_at=now.isoformat(),
    )

    qs = urlencode(
        {
            "app_key": app_key,
            "state": state,
        }
    )
    return {
        "authorize_url": f"{TIKTOK_AUTH_HOST}/open/authorize?{qs}",
        "state": state,
        "region": region.upper(),
        "redirect_uri": redirect_uri,
    }


def exchange_tiktok_callback(query_params: dict) -> tuple[str, str, str, str]:
    """
    Exchanges TikTok Shop OAuth `code` for access_token & authorized shop_cipher.
    Returns (user_id, shop_cipher, access_token, region).
    """
    app_key, app_secret = get_tiktok_oauth_config()
    if not app_key or not app_secret:
        raise HTTPException(status_code=503, detail="TikTok Shop OAuth not configured.")

    state = (query_params.get("state") or "").strip()
    code = (query_params.get("code") or "").strip()
    if not code:
        raise HTTPException(status_code=400, detail="Missing TikTok Shop authorization code.")

    row = pop_oauth_state(state=state, provider="tiktok")
    if not row:
        raise HTTPException(status_code=400, detail="Invalid or expired TikTok OAuth state.")
    if datetime.now(timezone.utc) > datetime.fromisoformat(row["expires_at"]):
        raise HTTPException(status_code=400, detail="TikTok OAuth session expired.")

    with httpx.Client(timeout=15.0) as client:
        resp = client.get(
            f"{TIKTOK_TOKEN_HOST}/api/v2/token/get",
            params={
                "app_key": app_key,
                "app_secret": app_secret,
                "auth_code": code,
                "grant_type": "authorized_code",
            },
        )
        data = resp.json() if resp.content else {}
        token_data = data.get("data") or {}
        access_token = (token_data.get("access_token") or "").strip()
        if resp.status_code != 200 or not access_token:
            raise HTTPException(
                status_code=502,
                detail=f"TikTok token exchange failed: {data.get('message') or resp.text[:160]}",
            )

        # Resolve authorized shop_cipher via /authorization/202309/shops
        shop_cipher = ""
        try:
            ts = str(int(time.time()))
            shop_path = "/authorization/202309/shops"
            q = {"app_key": app_key, "timestamp": ts}
            q["sign"] = sign_tiktok_v2(app_secret, shop_path, q)
            sr = client.get(
                f"{TIKTOK_API_HOST}{shop_path}",
                params=q,
                headers={"x-tts-access-token": access_token},
            )
            shops = (sr.json().get("data") or {}).get("shops") or []
            if shops:
                shop_cipher = str(shops[0].get("cipher") or "")
        except Exception:
            pass

    return str(row["user_id"]), shop_cipher, access_token, (row.get("shop_domain") or "US")
