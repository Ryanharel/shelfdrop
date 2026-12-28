from __future__ import annotations

import io
import json
import logging
import re
import uuid
from datetime import datetime, timezone
from typing import List, Optional, Tuple

from PIL import Image, ImageFilter, ImageOps, ImageStat

from .enricher import enrich_product_from_web, generate_social_caption
from .models import (
    AppSettings,
    BoundingBox,
    ProductItem,
    ScanRecord,
    UserIntegrations,
)
from .pipeline import compute_sell_price
from .cloud_storage import upload_public_crop_bytes
from .vision_ai import (
    GEMINI_FALLBACK_MODELS,
    _make_genai_client,
    create_clean_white_studio_bytes,
)

_APPAREL_WORDS = ("shirt", "t-shirt", "tee", "hoodie", "jacket", "coat", "dress", "pants", "jeans", "shorts", "skirt", "sweater", "shoe", "sneaker", "apparel", "clothing", "garment", "footwear")


def _is_apparel_item(title: str, category: str, variant: str) -> bool:
    hay = f"{title} {category} {variant}".lower()
    return any(w in hay for w in _APPAREL_WORDS)

logger = logging.getLogger(__name__)


def _normalize_jpeg_bytes(raw: bytes, max_dim: int = 1280, quality: int = 86) -> Tuple[bytes, int, int]:
    im = ImageOps.exif_transpose(Image.open(io.BytesIO(raw))).convert("RGB")
    im.thumbnail((max_dim, max_dim), Image.Resampling.LANCZOS)
    w, h = im.size
    buf = io.BytesIO()
    im.save(buf, format="JPEG", quality=quality)
    return buf.getvalue(), w, h


def _make_thumb_bytes(raw: bytes, max_dim: int = 256) -> bytes:
    im = ImageOps.exif_transpose(Image.open(io.BytesIO(raw))).convert("RGB")
    im.thumbnail((max_dim, max_dim), Image.Resampling.LANCZOS)
    buf = io.BytesIO()
    im.save(buf, format="JPEG", quality=70)
    return buf.getvalue()


def _heuristic_is_divider(raw: bytes) -> bool:
    """
    Fast Pillow edge-density fallback when Gemini is unavailable.
    A blank divider photo (table surface, mat, wall, hand palm) has very low edge energy.
    """
    im = Image.open(io.BytesIO(raw)).convert("L")
    im.thumbnail((160, 160))
    edges = im.filter(ImageFilter.FIND_EDGES)
    edge_mean = ImageStat.Stat(edges).mean[0]
    std_dev = ImageStat.Stat(im).stddev[0]
    return edge_mean < 11.5 and std_dev < 26.0


def classify_divider_photos(
    image_bytes_list: List[bytes],
    api_key: str,
    primary_model: str = "gemini-3.1-flash-lite",
) -> List[str]:
    """
    Classifies each photo in order as "item" or "divider".
    Uses one fast Gemini Vision multi-image call on 256px thumbnails, falling back to edge variance.
    """
    n = len(image_bytes_list)
    if n <= 1:
        return ["item"] * n

    if not api_key:
        return ["divider" if _heuristic_is_divider(b) else "item" for b in image_bytes_list]

    try:
        from google.genai import types

        client = _make_genai_client(api_key, timeout_ms=25000)
        parts = []
        for idx, raw in enumerate(image_bytes_list):
            parts.append(types.Part.from_text(text=f"Image {idx}:"))
            parts.append(types.Part.from_bytes(data=_make_thumb_bytes(raw), mime_type="image/jpeg"))

        prompt = (
            f"You are sorting a seller's camera roll of {n} photos (Image 0 to Image {n - 1}).\n"
            "Sellers take multiple photos of one item (front, back, tag, barcode, flaws), then take a "
            "plain DIVIDER photo (empty table, blank mat, wall, hand, solid floor with NO product, NO text, NO garment, NO label) "
            "before photographing the next item.\n"
            "Classify EVERY image strictly as either 'item' or 'divider'.\n"
            "If an image shows ANY product, clothing, book, box, printed text, label, spine, barcode, or packaging, classify it as 'item'.\n"
            "Return ONLY a JSON array of length "
            f"{n}, e.g. [\"item\", \"item\", \"divider\", \"item\"]."
        )
        parts.append(types.Part.from_text(text=prompt))

        candidates = [m for m in [primary_model, *GEMINI_FALLBACK_MODELS] if m]
        raw_text = ""
        for m_name in candidates[:3]:
            try:
                cfg_kwargs = {"response_mime_type": "application/json", "temperature": 0.0}
                try:
                    cfg_kwargs["thinking_config"] = types.ThinkingConfig(thinking_budget=0)
                except Exception:
                    pass
                resp = client.models.generate_content(
                    model=m_name,
                    contents=parts,
                    config=types.GenerateContentConfig(**cfg_kwargs),
                )
                raw_text = (resp.text or "").strip()
                if raw_text:
                    break
            except Exception as exc:
                logger.warning("Divider classify model %s failed: %s", m_name, str(exc)[:120])

        parsed = json.loads(raw_text)
        if isinstance(parsed, list) and len(parsed) == n:
            out = []
            for v in parsed:
                val = str(v.get("kind") if isinstance(v, dict) else v).strip().lower()
                out.append("divider" if "div" in val or "empty" in val or "blank" in val else "item")
            return out
    except Exception as exc:
        logger.warning("Gemini divider classification fallback: %s", exc)

    return ["divider" if _heuristic_is_divider(b) else "item" for b in image_bytes_list]


def read_multi_angle_item(
    photo_bytes_list: List[bytes],
    api_key: str,
    primary_model: str = "gemini-3.1-flash-lite",
    lang: str = "en",
) -> dict:
    """
    Sends up to 4 angles of a single item (front, back, tag, flaws) to Gemini Vision
    to extract exact title, brand, sizes, colors, condition, price, barcode, and SEO description.
    """
    lang_map = {"he": "Hebrew", "th": "Thai", "en": "English"}
    lang_name = lang_map.get((lang or "en").lower(), "English")

    if not api_key:
        return {}

    try:
        from google.genai import types

        client = _make_genai_client(api_key, timeout_ms=25000)
        parts = []
        for idx, raw in enumerate(photo_bytes_list[:4]):
            parts.append(types.Part.from_text(text=f"Angle {idx + 1}:"))
            parts.append(types.Part.from_bytes(data=_make_thumb_bytes(raw, max_dim=900), mime_type="image/jpeg"))

        prompt = (
            "These photos show DIFFERENT ANGLES of ONE single item for sale (e.g., front, back, size/brand tag, label, barcode, or condition flaws).\n"
            f"Write marketing copy (short_summary, description, highlights, how_to_use, specs) in {lang_name}. Keep brand names & model codes accurate.\n"
            "Return ONLY a JSON object with keys:\n"
            "{\n"
            '  "title": "Clean concise product title (brand + model + key detail, max 110 chars)",\n'
            '  "brand": "Brand name or empty string",\n'
            '  "variant": "Size/color/edition/volume",\n'
            '  "category": "Apparel | Footwear | Books | Personal Care | Electronics | Accessories | Home | General Merchandise",\n'
            '  "condition": "New | Like New | Good | Pre-owned",\n'
            '  "sizes": ["M"],\n'
            '  "colors": ["Black"],\n'
            '  "shelf_price": 0.0,\n'
            '  "barcode": "",\n'
            '  "short_summary": "1 crisp sentence hook",\n'
            '  "description": "3-4 factual sentences describing item, material/edition, and any visible flaws",\n'
            '  "highlights": ["bullet 1", "bullet 2", "bullet 3"],\n'
            '  "specs": "Material / size / edition / weight",\n'
            '  "tags": ["tag1", "tag2", "tag3"]\n'
            "}\n"
            "Set shelf_price to null if no price tag is visible."
        )
        parts.append(types.Part.from_text(text=prompt))

        candidates = [m for m in [primary_model, *GEMINI_FALLBACK_MODELS] if m]
        for m_name in candidates[:3]:
            try:
                cfg_kwargs = {"response_mime_type": "application/json", "temperature": 0.1}
                try:
                    cfg_kwargs["thinking_config"] = types.ThinkingConfig(thinking_budget=0)
                except Exception:
                    pass
                resp = client.models.generate_content(
                    model=m_name,
                    contents=parts,
                    config=types.GenerateContentConfig(**cfg_kwargs),
                )
                txt = (resp.text or "").strip()
                if txt:
                    data = json.loads(txt)
                    if isinstance(data, dict):
                        return data
            except Exception as exc:
                logger.warning("Multi-angle read model %s failed: %s", m_name, str(exc)[:120])
    except Exception as exc:
        logger.warning("Multi-angle read error: %s", exc)
    return {}


def run_divider_batch_pipeline(
    raw_files: List[Tuple[str, bytes]],
    settings: AppSettings,
    integrations: Optional[UserIntegrations] = None,
    auto_enrich: bool = True,
    lang: str = "en",
) -> Tuple[ScanRecord, int]:
    """
    Groups a multi-photo camera roll separated by blank divider photos into separate multi-angle products.
    Returns (ScanRecord, dividers_removed_count).
    """
    api_key = (
        (integrations.gemini_api_key if integrations and integrations.gemini_api_key else "")
        or settings.gemini_api_key
    )
    model = (
        (integrations.gemini_model if integrations and integrations.gemini_model else "")
        or settings.gemini_model
        or "gemini-3.1-flash-lite"
    )

    normalized: List[Tuple[str, bytes, int, int]] = []
    for fname, raw in raw_files:
        try:
            jpg, w, h = _normalize_jpeg_bytes(raw)
            normalized.append((fname, jpg, w, h))
        except Exception as exc:
            logger.warning("Skipping invalid image %s in divider batch: %s", fname, exc)

    if not normalized:
        raise ValueError("No valid image files found in batch.")

    labels = classify_divider_photos([b for _, b, _, _ in normalized], api_key, model)
    dividers_removed = sum(1 for lb in labels if lb == "divider")

    # Split into contiguous item groups
    groups: List[List[Tuple[str, bytes, int, int]]] = []
    current: List[Tuple[str, bytes, int, int]] = []
    for item_tuple, lb in zip(normalized, labels):
        if lb == "divider":
            if current:
                groups.append(current)
                current = []
        else:
            current.append(item_tuple)
    if current:
        groups.append(current)

    # Edge case: if every image looked blank, treat all as 1 item instead of empty
    if not groups:
        groups = [normalized]
        dividers_removed = 0

    scan_id = f"batch_{uuid.uuid4().hex[:10]}"
    now_iso = datetime.now(timezone.utc).isoformat()
    first_url = ""
    first_w, first_h = normalized[0][2], normalized[0][3]
    products: List[ProductItem] = []

    for g_idx, group in enumerate(groups, start=1):
        prod_id = f"prod_{uuid.uuid4().hex[:10]}"
        photo_urls: List[str] = []
        for p_idx, (_, jpg_bytes, _, _) in enumerate(group[:8]):
            cname = f"{scan_id}_{prod_id}_ang{p_idx + 1}_{uuid.uuid4().hex[:4]}.jpg"
            cdn_url = upload_public_crop_bytes(cname, jpg_bytes, "image/jpeg")
            if cdn_url:
                photo_urls.append(cdn_url)

        if not photo_urls:
            continue
        if not first_url:
            first_url = photo_urls[0]

        meta = read_multi_angle_item([b for _, b, _, _ in group], api_key, model, lang=lang)
        title = str(meta.get("title") or "").strip() or f"Item #{g_idx} ({group[0][0]})"
        brand = str(meta.get("brand") or "").strip()
        variant = str(meta.get("variant") or "").strip()
        category = str(meta.get("category") or "General Merchandise").strip()
        condition = str(meta.get("condition") or "New").strip()
        sizes = [str(s).strip() for s in (meta.get("sizes") or []) if str(s).strip()][:10]
        colors = [str(c).strip() for c in (meta.get("colors") or []) if str(c).strip()][:8]
        barcode = str(meta.get("barcode") or "").strip() or None
        raw_price = meta.get("shelf_price")
        shelf_price: Optional[float] = None
        if raw_price is not None:
            try:
                pv = float(raw_price)
                if pv > 0:
                    shelf_price = pv
            except Exception:
                pass

        is_apparel = _is_apparel_item(title, category, variant)
        try:
            studio_png = create_clean_white_studio_bytes(group[0][1], is_apparel=is_apparel)
            studio_url = upload_public_crop_bytes(
                f"{scan_id}_{prod_id}_studio_{uuid.uuid4().hex[:4]}.png",
                studio_png,
                "image/png",
            )
        except Exception:
            studio_url = photo_urls[0]

        sell_price = (
            compute_sell_price(
                shelf_price,
                settings.default_exchange_rate,
                settings.default_markup_percent,
                settings.default_rounding_mode,
            )
            if shelf_price is not None
            else 0.0
        )

        bbox = BoundingBox(x1=0, y1=0, x2=group[0][2], y2=group[0][3], nx1=0.0, ny1=0.0, nx2=1.0, ny2=1.0, confidence=0.95)
        prod = ProductItem(
            id=prod_id,
            scan_id=scan_id,
            sku=f"SHF-{scan_id[-4:].upper()}-{str(g_idx).zfill(3)}",
            title=title[:140],
            brand=brand,
            variant=variant,
            category=category,
            condition=condition,
            sizes=sizes,
            colors=colors,
            short_summary=str(meta.get("short_summary") or "").strip(),
            description=str(meta.get("description") or "").strip() or title,
            highlights=[str(h).strip() for h in (meta.get("highlights") or []) if str(h).strip()][:5],
            specs=str(meta.get("specs") or "").strip(),
            tags=[str(tg).strip() for tg in (meta.get("tags") or []) if str(tg).strip()][:10],
            shelf_price=shelf_price,
            shelf_currency=settings.default_shelf_currency,
            sell_price=sell_price,
            sell_currency=settings.default_sell_currency,
            facing_count=1,
            shelf_row=1,
            bbox=bbox,
            all_bboxes=[bbox],
            crop_url=photo_urls[0],
            studio_crop_url=studio_url,
            selected_image_mode="crop",
            extra_photo_urls=photo_urls[1:],
            web_image_candidates=photo_urls[:],
            barcode=barcode,
            confidence=0.92,
            published=True,
        )
        prod.social_caption = generate_social_caption(prod)
        if auto_enrich and g_idx <= 8:
            try:
                enrich_product_from_web(
                    prod,
                    integrations=integrations,
                    auto_select_web_image=False,  # Keep seller's own multi-angle photos primary!
                    lang=lang,
                )
            except Exception:
                pass
        products.append(prod)

    scan = ScanRecord(
        id=scan_id,
        filename=f"Multi-Angle Batch ({len(products)} items, {len(normalized)} photos)",
        image_url=first_url,
        annotated_url=first_url,
        width=first_w,
        height=first_h,
        created_at=now_iso,
        detection_engine=f"divider-batch ({model})",
        raw_detection_count=len(normalized),
        product_count=len(products),
        shelf_currency=settings.default_shelf_currency,
        sell_currency=settings.default_sell_currency,
        exchange_rate=settings.default_exchange_rate,
        markup_percent=settings.default_markup_percent,
        rounding_mode=settings.default_rounding_mode,
        store_name=settings.store_name,
        products=products,
    )
    return scan, dividers_removed
