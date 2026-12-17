from __future__ import annotations

import hashlib
import hmac
import os
import re
import secrets
from datetime import datetime, timedelta, timezone
from urllib.parse import urlencode

import httpx
from fastapi import HTTPException

from .db import pop_oauth_state, save_oauth_state

SHOPIFY_SCOPES = "write_products,read_products"
SHOP_DOMAIN_RE = re.compile(r"^[a-z0-9][a-z0-9\-]*\.myshopify\.com$")


def get_shopify_oauth_config() -> tuple[str, str]:
    cid = os.getenv("SHOPIFY_CLIENT_ID", "").strip()
    secret = os.getenv("SHOPIFY_CLIENT_SECRET", "").strip()
    return cid, secret


def normalize_shop_domain(raw: str) -> str:
    d = (raw or "").strip().lower()
    d = d.replace("https://", "").replace("http://", "").split("/")[0].strip()
    if d and "." not in d:
        d = f"{d}.myshopify.com"
    if not SHOP_DOMAIN_RE.match(d):
        raise HTTPException(
            status_code=400,
            detail="Please enter a valid Shopify store domain (e.g. mystore.myshopify.com).",
        )
    return d


def build_shopify_authorize_url(user_id: str, raw_shop: str, redirect_uri: str) -> dict:
    client_id, client_secret = get_shopify_oauth_config()
    shop = normalize_shop_domain(raw_shop)
    if not client_id or not client_secret:
        raise HTTPException(
            status_code=503,
            detail=(
                "1-Click Shopify OAuth requires SHOPIFY_CLIENT_ID and SHOPIFY_CLIENT_SECRET in backend/.env "
                "(from Shopify Partners). You can still paste an Admin Access Token manually below."
            ),
        )

    state = secrets.token_urlsafe(24)
    now = datetime.now(timezone.utc)
    expires = now + timedelta(minutes=15)

    save_oauth_state(
        state=state,
        user_id=user_id,
        provider="shopify",
        shop_domain=shop,
        expires_at=expires.isoformat(),
        created_at=now.isoformat(),
    )

    qs = urlencode(
        {
            "client_id": client_id,
            "scope": SHOPIFY_SCOPES,
            "redirect_uri": redirect_uri,
            "state": state,
        }
    )
    return {
        "authorize_url": f"https://{shop}/admin/oauth/authorize?{qs}",
        "shop": shop,
        "state": state,
    }


def verify_shopify_hmac(query_params: dict, secret: str) -> bool:
    received = query_params.get("hmac", "")
    if not received or not secret:
        return False
    pairs = []
    for k in sorted(query_params.keys()):
        if k in ("hmac", "signature"):
            continue
        pairs.append(f"{k}={query_params[k]}")
    msg = "&".join(pairs).encode("utf-8")
    expected = hmac.new(secret.encode("utf-8"), msg, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, received)


def exchange_shopify_callback(query_params: dict) -> tuple[str, str, str]:
    """
    Verifies Shopify OAuth callback (state + HMAC) and exchanges `code` for an offline Admin Access Token.
    Returns (user_id, shop_domain, access_token).
    """
    client_id, client_secret = get_shopify_oauth_config()
    if not client_id or not client_secret:
        raise HTTPException(status_code=503, detail="Shopify OAuth not configured.")

    state = (query_params.get("state") or "").strip()
    code = (query_params.get("code") or "").strip()
    shop = normalize_shop_domain(query_params.get("shop") or "")

    if not verify_shopify_hmac(query_params, client_secret):
        raise HTTPException(status_code=401, detail="Invalid Shopify HMAC signature.")

    now = datetime.now(timezone.utc)
    row = pop_oauth_state(state=state, provider="shopify")
    if not row:
        raise HTTPException(status_code=400, detail="Invalid or expired OAuth state.")

    if now > datetime.fromisoformat(row["expires_at"]):
        raise HTTPException(status_code=400, detail="OAuth session expired. Please try again.")

    with httpx.Client(timeout=15.0) as client:
        resp = client.post(
            f"https://{shop}/admin/oauth/access_token",
            json={
                "client_id": client_id,
                "client_secret": client_secret,
                "code": code,
            },
        )
        if resp.status_code != 200:
            raise HTTPException(status_code=502, detail=f"Shopify token exchange failed: {resp.text[:160]}")
        access_token = (resp.json().get("access_token") or "").strip()
        if not access_token:
            raise HTTPException(status_code=502, detail="Shopify did not return an access token.")

    return str(row["user_id"]), shop, access_token
