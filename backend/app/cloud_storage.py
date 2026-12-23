from __future__ import annotations

import logging
import mimetypes
from pathlib import Path
from typing import Optional, Tuple
from urllib.parse import quote

import httpx

from .config import CROPS_DIR, UPLOADS_DIR, get_supabase_config, is_supabase_enabled

logger = logging.getLogger(__name__)

PRIVATE_BUCKET = "shelf-uploads"
PUBLIC_BUCKET = "product-crops"

_SHARED_HTTP_CLIENT: Optional[httpx.Client] = None


def _get_http_client() -> httpx.Client:
    global _SHARED_HTTP_CLIENT
    if _SHARED_HTTP_CLIENT is None or _SHARED_HTTP_CLIENT.is_closed:
        _SHARED_HTTP_CLIENT = httpx.Client(
            timeout=25.0,
            limits=httpx.Limits(max_connections=24, max_keepalive_connections=16),
        )
    return _SHARED_HTTP_CLIENT


def _storage_headers(content_type: Optional[str] = None) -> dict:
    _, key = get_supabase_config()
    headers = {
        "apikey": key,
        "Authorization": f"Bearer {key}",
    }
    if content_type:
        headers["Content-Type"] = content_type
    return headers


def _guess_content_type(filename: str) -> str:
    ext = Path(filename).suffix.lower()
    if ext in (".jpg", ".jpeg"):
        return "image/jpeg"
    if ext == ".png":
        return "image/png"
    if ext == ".webp":
        return "image/webp"
    guessed, _ = mimetypes.guess_type(filename)
    return guessed or "application/octet-stream"


def upload_private_shelf_bytes(filename: str, data: bytes, content_type: Optional[str] = None) -> str:
    """
    Stores a private shelf photo or annotated shelf overlay.
    Always returns the protected backend route (`/api/media/uploads/...` or `/api/media/crops/...`)
    so FastAPI enforces strict owner-only authentication.
    """
    safe = Path(filename).name
    ctype = content_type or _guess_content_type(safe)
    if is_supabase_enabled():
        sb_url, _ = get_supabase_config()
        url = f"{sb_url}/storage/v1/object/{PRIVATE_BUCKET}/{quote(safe)}"
        headers = _storage_headers(ctype)
        headers["x-upsert"] = "true"
        try:
            resp = _get_http_client().post(url, content=data, headers=headers)
            if resp.status_code not in (200, 201):
                logger.warning("Supabase private upload failed (%s): %s", resp.status_code, resp.text[:200])
        except Exception as exc:
            logger.warning("Supabase private upload exception: %s", exc)
    else:
        target_dir = CROPS_DIR if safe.endswith("_annotated.jpg") else UPLOADS_DIR
        (target_dir / safe).write_bytes(data)

    if safe.endswith("_annotated.jpg"):
        return f"/api/media/crops/{safe}"
    return f"/api/media/uploads/{safe}"


def download_private_shelf_bytes(filename: str) -> Optional[Tuple[bytes, str]]:
    """Reads a private shelf upload or annotated overlay from local disk or Supabase private storage."""
    safe = Path(filename).name
    ctype = _guess_content_type(safe)

    local_dir = CROPS_DIR if safe.endswith("_annotated.jpg") else UPLOADS_DIR
    local_path = local_dir / safe
    if local_path.is_file():
        return local_path.read_bytes(), ctype

    if is_supabase_enabled():
        sb_url, _ = get_supabase_config()
        url = f"{sb_url}/storage/v1/object/authenticated/{PRIVATE_BUCKET}/{quote(safe)}"
        try:
            resp = _get_http_client().get(url, headers=_storage_headers())
            if resp.status_code == 200:
                return resp.content, resp.headers.get("content-type", ctype)
        except Exception as exc:
            logger.warning("Supabase private download failed for %s: %s", safe, exc)
    return None


def upload_public_crop_bytes(filename: str, data: bytes, content_type: Optional[str] = None) -> str:
    """
    Stores a cropped product image or studio card.
    In Supabase cloud mode: uploads to public `product-crops` bucket and returns a permanent CDN HTTPS URL
    (directly usable in Shopify, WooCommerce, eBay, Amazon, Shopee CSVs and /s/<slug> storefronts!).
    In local mode: saves to CROPS_DIR and returns `/api/media/crops/{filename}`.
    """
    safe = Path(filename).name
    ctype = content_type or _guess_content_type(safe)
    if is_supabase_enabled():
        sb_url, _ = get_supabase_config()
        upload_url = f"{sb_url}/storage/v1/object/{PUBLIC_BUCKET}/{quote(safe)}"
        headers = _storage_headers(ctype)
        headers["x-upsert"] = "true"
        headers["cache-control"] = "31536000"
        try:
            resp = _get_http_client().post(upload_url, content=data, headers=headers)
            if resp.status_code in (200, 201):
                return f"{sb_url}/storage/v1/object/public/{PUBLIC_BUCKET}/{quote(safe)}"
            logger.warning("Supabase public crop upload failed (%s): %s", resp.status_code, resp.text[:200])
        except Exception as exc:
            logger.warning("Supabase public crop upload exception: %s", exc)

    # Local fallback
    (CROPS_DIR / safe).write_bytes(data)
    return f"/api/media/crops/{safe}"


def upload_storage_object(bucket: str, object_path: str, data: bytes, content_type: str = "application/octet-stream") -> bool:
    """Uploads an arbitrary object (e.g. cache JSON) to a Supabase Storage bucket."""
    if not is_supabase_enabled() or not object_path:
        return False
    sb_url, _ = get_supabase_config()
    clean_path = "/".join(quote(seg) for seg in object_path.strip("/").split("/") if seg)
    url = f"{sb_url}/storage/v1/object/{bucket}/{clean_path}"
    headers = _storage_headers(content_type)
    headers["x-upsert"] = "true"
    try:
        resp = _get_http_client().post(url, content=data, headers=headers)
        return resp.status_code in (200, 201)
    except Exception:
        return False


def download_storage_object(bucket: str, object_path: str) -> Optional[bytes]:
    """Downloads an arbitrary object (e.g. cache JSON) from a Supabase Storage bucket."""
    if not is_supabase_enabled() or not object_path:
        return None
    sb_url, _ = get_supabase_config()
    clean_path = "/".join(quote(seg) for seg in object_path.strip("/").split("/") if seg)
    url = f"{sb_url}/storage/v1/object/authenticated/{bucket}/{clean_path}"
    try:
        resp = _get_http_client().get(url, headers=_storage_headers())
        if resp.status_code == 200:
            return resp.content
    except Exception:
        pass
    return None


def delete_storage_objects(bucket: str, filenames: list[str]) -> int:
    """Deletes objects from Supabase Storage bucket."""
    clean = [Path(f).name for f in filenames if f]
    if not clean or not is_supabase_enabled():
        return 0
    sb_url, _ = get_supabase_config()
    url = f"{sb_url}/storage/v1/object/{bucket}"
    try:
        with httpx.Client(timeout=15.0) as client:
            resp = client.request(
                "DELETE",
                url,
                json={"prefixes": clean},
                headers=_storage_headers("application/json"),
            )
            if resp.status_code in (200, 204):
                return len(clean)
            logger.warning("Supabase delete %s failed (%s): %s", bucket, resp.status_code, resp.text[:200])
    except Exception as exc:
        logger.warning("Supabase delete exception: %s", exc)
    return 0


def extract_filename_from_media_url(url: str) -> Optional[str]:
    if not url:
        return None
    if url.startswith("/api/media/uploads/") or url.startswith("/api/media/crops/"):
        return Path(url).name
    marker = f"/storage/v1/object/public/{PUBLIC_BUCKET}/"
    if marker in url:
        return Path(url.split(marker, 1)[1].split("?", 1)[0]).name
    return None
