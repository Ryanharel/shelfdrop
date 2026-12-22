from __future__ import annotations

import io
import json
import logging
import re
import time
from pathlib import Path
from typing import Dict, List, Optional, Tuple

from PIL import Image

from .config import KNOWN_BRANDS
from .models import BoundingBox

GEMINI_FALLBACK_MODELS = [
    "gemini-3.1-flash-lite",
    "gemini-3.5-flash",
    "gemini-3.5-flash-lite",
    "gemini-3.8-flash",
    "gemini-flash-latest",
]


def _make_genai_client(api_key: str, timeout_ms: int = 35000):
    from google import genai
    from google.genai import types

    try:
        return genai.Client(api_key=api_key, http_options=types.HttpOptions(timeout=timeout_ms))
    except Exception:
        return genai.Client(api_key=api_key)


def _generate_gemini_json(client, primary_model: str, img_bytes: bytes, prompt: str) -> Tuple[str, str]:
    """
    Calls Gemini Vision with automatic fast-thinking config and resilient fallback
    across Flash models if a specific model experiences transient 503 high demand, timeout, or 404.
    Returns (raw_json_text, model_actually_used).
    """
    from google.genai import types

    candidates: List[str] = []
    for m in [primary_model, *GEMINI_FALLBACK_MODELS]:
        m_clean = (m or "").strip()
        if m_clean and m_clean not in candidates:
            candidates.append(m_clean)

    last_exc: Optional[Exception] = None
    for idx, m_name in enumerate(candidates):
        gen_cfg_kwargs = {
            "response_mime_type": "application/json",
            "temperature": 0.1,
        }
        try:
            if m_name in ("gemini-3.1-flash-lite", "gemini-flash-latest"):
                gen_cfg_kwargs["thinking_config"] = types.ThinkingConfig(thinking_budget=0)
            elif m_name in ("gemini-3.5-flash", "gemini-3.5-flash-lite"):
                gen_cfg_kwargs["thinking_config"] = types.ThinkingConfig(thinking_level="minimal")
            elif m_name.startswith("gemini-3.") or m_name.startswith("gemini-3-"):
                gen_cfg_kwargs["thinking_config"] = types.ThinkingConfig(thinking_level="low")
            else:
                gen_cfg_kwargs["thinking_config"] = types.ThinkingConfig(thinking_budget=0)
        except Exception:
            pass

        try:
            response = client.models.generate_content(
                model=m_name,
                contents=[
                    types.Part.from_bytes(data=img_bytes, mime_type="image/jpeg"),
                    prompt,
                ],
                config=types.GenerateContentConfig(**gen_cfg_kwargs),
            )
            return (response.text or "").strip(), m_name
        except Exception as exc:
            last_exc = exc
            msg = str(exc)
            logger.warning("Gemini model %s failed (%s); trying next fallback...", m_name, msg[:160])
            if any(k in msg for k in ("503", "504", "429", "404", "400", "UNAVAILABLE", "DEADLINE", "timeout", "Timeout")):
                if idx < len(candidates) - 1:
                    time.sleep(0.25)
                    continue
            raise
    if last_exc:
        raise last_exc
    raise RuntimeError("No Gemini model succeeded")

logger = logging.getLogger(__name__)

_OCR_ENGINE = None


def _get_ocr():
    global _OCR_ENGINE
    if _OCR_ENGINE is not None:
        return _OCR_ENGINE
    try:
        from rapidocr_onnxruntime import RapidOCR

        _OCR_ENGINE = RapidOCR()
        return _OCR_ENGINE
    except Exception as exc:
        logger.warning("RapidOCR unavailable: %s", exc)
        return None


def _ocr_region(img_bgr) -> str:
    ocr = _get_ocr()
    if ocr is None or img_bgr is None or img_bgr.size == 0:
        return ""
    try:
        import cv2

        # Upscale small crops for much sharper OCR
        h, w = img_bgr.shape[:2]
        if max(h, w) < 220:
            scale = 220.0 / max(h, w, 1)
            img_bgr = cv2.resize(img_bgr, (int(w * scale), int(h * scale)), interpolation=cv2.INTER_CUBIC)
        result, _ = ocr(img_bgr)
        if not result:
            return ""
        texts = [item[1].strip() for item in result if item and len(item) >= 2 and item[1].strip()]
        return " ".join(texts)
    except Exception as exc:
        logger.debug("OCR error: %s", exc)
        return ""


def _extract_price_from_text(text: str) -> Optional[float]:
    if not text:
        return None
    # Look for realistic retail prices (e.g., 15, 29.00, 89.00, 169, 282.00)
    candidates: List[float] = []
    for m in re.finditer(r"(?<!\d)(\d{2,4}(?:[.,]\d{1,2})?)(?!\d)", text):
        raw = m.group(1).replace(",", ".")
        try:
            val = float(raw)
        except ValueError:
            continue
        # Typical retail shelf price range (exclude barcodes / ml volumes where possible)
        if 10.0 <= val <= 2500.0:
            candidates.append(val)
    if not candidates:
        return None
    # Prefer numbers with decimal .00 or .50 or moderate values
    for val in candidates:
        if 15.0 <= val <= 599.0:
            return round(val, 2)
    return round(candidates[0], 2)


def _detect_known_brand(text: str) -> str:
    upper = text.upper()
    # Normalize common OCR confusions
    cleaned = re.sub(r"[^A-Z0-9\s&']", " ", upper)
    for brand in KNOWN_BRANDS:
        if brand in cleaned:
            return brand.title()
    # Partial fuzzy check for top personal care brands
    fuzzy_map = {
        "IVEA MEN": "Nivea Men",
        "IVEA": "Nivea",
        "NIVE": "Nivea",
        "REXON": "Rexona",
        "GARN": "Garnier",
        "GATSB": "Gatsby",
        "SRICH": "Srichand",
        "MEDIHE": "Mediheal",
        "ROJUK": "Rojukiss",
        "MAYBEL": "Maybelline",
        "VASEL": "Vaseline",
        "PROTEX": "Protex",
        "PROTE": "Protex",
        "GRAVIC": "Gravich",
        "SMOOTH": "Smooth E",
        "CATHY": "Cathy Doll",
        "TAFT": "Taft",
        "GILLETT": "Gillette",
        "LLETT": "Gillette",
        "KHAOK": "Khao Kho Talaypu",
        "COOL KICK": "Nivea Men",
        "ACNEFIGHT": "Garnier Men",
        "TURBOBRIGHT": "Garnier Men",
        "OILCONTROL": "Garnier Men",
    }
    for token, brand_name in fuzzy_map.items():
        if token in cleaned:
            return brand_name
    return ""


def _clean_ocr_title(ocr_text: str, brand: str, fallback_label: str, idx: int) -> str:
    # Keep mostly ASCII/Hebrew/digits words longer than 1 char for readable titles
    tokens = re.findall(r"[A-Za-z0-9\u0590-\u05FF&+\-]{2,}", ocr_text)
    filtered = []
    seen = set()
    for t in tokens:
        low = t.lower()
        if low in seen:
            continue
        if re.fullmatch(r"\d{4,}", t):
            continue
        seen.add(low)
        filtered.append(t)
        if len(filtered) >= 6:
            break

    if brand and filtered:
        rest = [t for t in filtered if t.lower() not in brand.lower().split()]
        title = f"{brand} {' '.join(rest[:4])}".strip()
        return title
    if brand:
        return f"{brand} {fallback_label.title()}"
    if filtered:
        return " ".join(filtered[:5])
    return f"Product #{idx} ({fallback_label})"


def _infer_category(text: str, yolo_label: str) -> str:
    combined = f"{text} {yolo_label}".lower()
    if any(k in combined for k in ["shirt", "tee", "hoodie", "jacket", "dress", "jeans", "pants", "trouser", "sweater", "coat", "apparel", "cotton", "denim"]):
        return "Clothing & Apparel"
    if any(k in combined for k in ["shoe", "sneaker", "boot", "sandal", "heel", "loafer", "nike", "adidas"]):
        return "Footwear"
    if any(k in combined for k in ["bag", "backpack", "handbag", "tote", "wallet", "belt", "cap", "hat", "watch", "sunglasses"]):
        return "Bags & Accessories"
    if any(k in combined for k in ["axe", "rexona", "deodorant", "roll on", "spray", "cool kick", "black & white", "72"]):
        return "Deodorant & Body Care"
    if any(k in combined for k in ["wax", "taft", "gatsby", "shampoo", "hair", "organic"]):
        return "Hair Care & Styling"
    if any(k in combined for k in ["gillette", "bic", "mach3", "shave"]):
        return "Shaving & Grooming"
    if any(k in combined for k in ["mask", "mediheal", "rojukiss", "srichand", "clear nose", "acne", "foam", "serum", "bright", "smooth", "gravich", "sachet", "pouch"]):
        return "Skincare & Cosmetics"
    if any(k in combined for k in ["powder", "protex", "snake"]):
        return "Body Powder & Care"
    return "General Merchandise"


def analyze_products_local_ocr(
    image_path: Path,
    indexed_boxes: List[Tuple[int, BoundingBox]],
) -> Dict[int, dict]:
    """
    Fast Single-Pass Spatial OCR:
    Runs RapidOCR ONCE on the full shelf image (upscaled 1.5x for sharp small text),
    then spatially maps detected text polygons to:
      1) Each product's bounding box (brand & product name)
      2) The shelf-edge price strip directly beneath each product (price tag)
    """
    try:
        import cv2
    except ImportError:
        return {}

    img_bgr = cv2.imread(str(image_path))
    if img_bgr is None:
        return {}
    h, w = img_bgr.shape[:2]

    ocr = _get_ocr()
    ocr_spans: List[Tuple[float, float, float, float, str]] = []
    if ocr is not None:
        try:
            scale = 1.5 if max(h, w) <= 1400 else 1.0
            ocr_img = (
                cv2.resize(img_bgr, (int(w * scale), int(h * scale)), interpolation=cv2.INTER_CUBIC)
                if scale != 1.0
                else img_bgr
            )
            raw_res, _ = ocr(ocr_img)
            if raw_res:
                for item in raw_res:
                    if not item or len(item) < 2:
                        continue
                    poly, text = item[0], str(item[1]).strip()
                    if not text:
                        continue
                    xs = [pt[0] / scale for pt in poly]
                    ys = [pt[1] / scale for pt in poly]
                    ocr_spans.append((min(xs), min(ys), max(xs), max(ys), text))
        except Exception as exc:
            logger.warning("Full-image RapidOCR failed: %s", exc)

    results: Dict[int, dict] = {}
    for idx, box in indexed_boxes:
        bh = max(1, box.y2 - box.y1)
        bw = max(1, box.x2 - box.x1)

        # Match text spans whose center falls inside the product box (with small margin)
        prod_texts: List[Tuple[float, str]] = []
        price_texts: List[Tuple[float, str]] = []

        py1 = box.y2 - bh * 0.08
        py2 = min(h, box.y2 + max(46, bh * 0.48))
        px1 = max(0, box.x1 - bw * 0.25)
        px2 = min(w, box.x2 + bw * 0.25)

        for sx1, sy1, sx2, sy2, txt in ocr_spans:
            cx = (sx1 + sx2) * 0.5
            cy = (sy1 + sy2) * 0.5
            if (box.x1 - 6 <= cx <= box.x2 + 6) and (box.y1 - 6 <= cy <= box.y2 + 4):
                prod_texts.append((cy, txt))
            elif (px1 <= cx <= px2) and (py1 <= cy <= py2):
                # Prefer spans closest horizontally to the product center
                dist = abs(cx - (box.x1 + box.x2) * 0.5)
                price_texts.append((dist, txt))

        prod_texts.sort(key=lambda t: t[0])
        price_texts.sort(key=lambda t: t[0])

        ocr_text = " ".join(t[1] for t in prod_texts)
        price_text = " ".join(t[1] for t in price_texts)
        shelf_price = _extract_price_from_text(price_text)

        brand = _detect_known_brand(ocr_text)
        title = _clean_ocr_title(ocr_text, brand, box.label, idx)
        category = _infer_category(ocr_text, box.label)

        results[idx] = {
            "title": title,
            "brand": brand,
            "variant": "",
            "category": category,
            "shelf_price": shelf_price,
            "ocr_raw_text": ocr_text,
            "price_tag_text": price_text,
            "description": "",
        }
    return results


def analyze_products_with_gemini(
    annotated_image_path: Path,
    indexed_boxes: List[Tuple[int, BoundingBox]],
    api_key: str,
    model_name: str = "gemini-3.5-flash",
    shelf_currency: str = "THB",
    lang: str = "en",
) -> Tuple[Optional[Dict[int, dict]], Optional[str]]:
    """
    Hybrid Vision AI stage (Gemini 3.5 Flash):
    Analyzes YOLO-World numbered bounding boxes in full shelf context:
      - Filters out promo/price signs (`promo_sign`) and blurry/unidentifiable items (`identifiable: false`)
      - Reads exact brand, commercial product title, variant/size, matching price tag underneath
      - Merges duplicate facings via canonical `duplicate_group`
      - Automatically generates a rich professional e-commerce product profile
        (short_summary, description, highlights bullets, how_to_use, specs) in the customer's language!
    """
    if not api_key:
        return None, "No API key"

    lang_name = {"en": "English", "th": "Thai", "he": "Hebrew"}.get(lang, "English")

    try:
        client = _make_genai_client(api_key, timeout_ms=35000)
        img_bytes = annotated_image_path.read_bytes()

        box_ids = [idx for idx, _ in indexed_boxes]
        prompt = f"""You are an expert retail computer-vision & e-commerce catalog merchandiser analyzing a store shelf photo.
The image has numbered bounding boxes (#1 to #{max(box_ids)}) detected by YOLO-World.

Evaluate EVERY box ID in this list: {box_ids}

Rules:
1. If a box is a yellow promo sign, price tag sign, shelf divider, background object, or empty space -> set "status": "ignore".
2. If a box shows a product that is TOO BLURRY, heavily cropped, obstructed, or whose exact brand/product name CANNOT be reliably identified so it could be found online -> set "status": "unidentified" and explain briefly in "reason".
3. Otherwise ("status": "identified"):
   - Read the exact Brand and full commercial Product Title in English (so web search / Google Shopping finds the exact studio packshot!).
   - Read the shelf price tag directly below that item in {shelf_currency} (or null if unreadable).
   - Assign a canonical lowercase "duplicate_group" slug shared ONLY by identical SKUs on the shelf so duplicate facings merge cleanly.
   - Write a PROFESSIONAL e-commerce product profile in **{lang_name}**:
     * "category": clean retail category in {lang_name}
     * "short_summary": punchy 1-sentence storefront hook in {lang_name}
     * "description": persuasive 2-3 sentence e-commerce product description in {lang_name}
     * "highlights": array of 3-4 concise key benefits/features in {lang_name}
     * "how_to_use": short 1-sentence usage guide in {lang_name}
     * "specs": concise key specs (volume/size, formula/target audience) in {lang_name}

Return STRICT JSON only:
{{
  "items": [
    {{
      "box_id": 1,
      "status": "identified",
      "reason": "",
      "brand": "Nivea Men",
      "title": "Nivea Men Cool Kick Anti-Perspirant Deodorant Spray 150ml",
      "variant": "Cool Kick 150ml",
      "category": "Deodorant & Body Care",
      "shelf_price": 169.0,
      "short_summary": "...",
      "description": "...",
      "highlights": ["...", "...", "..."],
      "how_to_use": "...",
      "specs": "150ml Spray | 48H Protection | Men's Care",
      "duplicate_group": "nivea-men-cool-kick-spray-150ml"
    }}
  ]
}}"""

        raw_text, _used_model = _generate_gemini_json(client, model_name, img_bytes, prompt)
        if raw_text.startswith("```"):
            raw_text = re.sub(r"^```(?:json)?\s*|\s*```$", "", raw_text, flags=re.S)

        parsed = json.loads(raw_text)
        items = parsed if isinstance(parsed, list) else (parsed.get("items", []) if isinstance(parsed, dict) else [])
        mapped: Dict[int, dict] = {}
        for item in items:
            try:
                bid = int(item.get("box_id"))
            except Exception:
                continue
            status = str(item.get("status") or "identified").strip().lower()
            highlights_raw = item.get("highlights") or []
            highlights = [str(h).strip() for h in highlights_raw if str(h).strip()][:5]
            mapped[bid] = {
                "status": status,
                "reason": str(item.get("reason") or "").strip(),
                "brand": str(item.get("brand") or "").strip(),
                "title": str(item.get("title") or "").strip(),
                "variant": str(item.get("variant") or "").strip(),
                "category": str(item.get("category") or "Personal Care").strip(),
                "shelf_price": float(item["shelf_price"]) if item.get("shelf_price") is not None else None,
                "short_summary": str(item.get("short_summary") or "").strip(),
                "description": str(item.get("description") or "").strip(),
                "highlights": highlights,
                "how_to_use": str(item.get("how_to_use") or "").strip(),
                "specs": str(item.get("specs") or "").strip(),
                "duplicate_group": str(item.get("duplicate_group") or "").strip().lower(),
            }
        return mapped, None
    except Exception as exc:
        logger.warning("Gemini Vision call failed: %s", exc)
        return None, str(exc)


def detect_and_analyze_shelf_with_gemini(
    image_path: Path,
    api_key: str,
    model_name: str = "gemini-3.5-flash",
    shelf_currency: str = "THB",
    lang: str = "en",
) -> Tuple[Optional[List[dict]], int, int, Optional[str]]:
    """
    Serverless Cloud Vision AI Pipeline (Zero PyTorch / Zero OpenCV):
    Uses Gemini 3.5 Flash native 2D object detection (`box_2d: [ymin, xmin, ymax, xmax]` in 0..1000)
    to detect, tightly bound, deduplicate facings, read shelf prices, filter promo signs & blurry items,
    and author rich e-commerce product profiles in a SINGLE fast API call.
    """
    pil_img = Image.open(image_path).convert("RGB")
    orig_w, orig_h = pil_img.size

    if not api_key:
        return None, orig_w, orig_h, "Missing GEMINI_API_KEY"

    # Downscale oversized phone photos to <=1280px longest edge for fast upload; box_2d is normalized 0..1000
    send_img = pil_img
    max_dim = max(orig_w, orig_h)
    if max_dim > 1280:
        scale = 1280.0 / float(max_dim)
        send_img = pil_img.resize((int(orig_w * scale), int(orig_h * scale)), Image.Resampling.LANCZOS)

    buf = io.BytesIO()
    send_img.save(buf, format="JPEG", quality=85)
    img_bytes = buf.getvalue()

    lang_name = {"en": "English", "th": "Thai", "he": "Hebrew"}.get(lang, "English")

    prompt = f"""You are a senior e-commerce merchandiser and computer-vision specialist analyzing a retail photo.
The photo may show:
- A full store shelf or display rack (cosmetics, groceries, household, electronics, snacks, drinks, etc.), OR
- Clothing, apparel, shoes, bags, or accessories (on a rack, hanger, mannequin, flat-lay, or single garment photo), OR
- A single standalone product photo.

Detect EVERY distinct sellable product SKU visible in the photo.

Rules:
1. For each distinct product SKU (if identical units sit side-by-side, emit ONE item around the clearest front unit and set "facing_count" to the visible count):
   - Provide tight normalized bounding box "box_2d": [ymin, xmin, ymax, xmax] with integers 0..1000 strictly around that single product/garment (NOT a whole shelf/rack, NOT price tags).
   - Set "status": "identified".
   - Read the exact "brand" (if visible or clearly recognizable; leave empty string "" only if genuinely unbranded).
   - Write an exact, highly searchable English commercial "title" (Brand + Model/Style + Garment/Product Type + Color/Variant + Size/Volume — e.g. "Nike Sportswear Club Fleece Hoodie Black" or "Nivea Men Cool Kick Deodorant Spray 150ml") so Google Shopping & Google Images find the EXACT official brand photos and retailer listings!
   - Read the price tag if visible on/below the item in {shelf_currency} as float "shelf_price" (or null if no price tag is shown).
   - Write a POLISHED, LUXURY E-COMMERCE PRODUCT PROFILE strictly 100% in **{lang_name}** (do NOT mix any other language into these fields):
     * "category": clean retail category in {lang_name}
     * "short_summary": compelling 1-sentence storefront hook in {lang_name}
     * "description": clear, persuasive 2-3 sentence professional retail product description in {lang_name} (describe fit/material/finish for clothing, or formula/benefits for beauty/goods)
     * "highlights": array of 3-4 crisp, specific buyer benefits/features in {lang_name}
     * "how_to_use": practical care/styling guide (for apparel/shoes) OR usage directions (for products) in {lang_name}
     * "specs": concise structured specs (e.g. Fabric/Material, Color, Fit/Size, or Volume) in {lang_name}
   - Assign a lowercase canonical "duplicate_group" slug.
2. For any product that is TOO BLURRY, heavily cut off, or impossible to recognize reliably:
   - Emit it with "status": "unidentified", its "box_2d", and brief "reason" (e.g. "blurry_or_obstructed").
3. COMPLETELY IGNORE yellow promo signs, price tag strips, shelf dividers, hangers alone, walls, and background people.
4. Scan systematically top to bottom, left to right (up to 30 clearest distinct SKUs). If it is a single clothing item or single product photo, emit 1 rich, ultra-detailed item tightly bounding that item!

Return STRICT JSON only:
{{
  "items": [
    {{
      "status": "identified",
      "reason": "",
      "box_2d": [120, 180, 880, 820],
      "facing_count": 1,
      "brand": "Nike",
      "title": "Nike Sportswear Club Fleece Pullover Hoodie Black",
      "variant": "Black Cotton Fleece",
      "category": "Men's Apparel",
      "shelf_price": 1890.0,
      "short_summary": "...",
      "description": "...",
      "highlights": ["...", "...", "..."],
      "how_to_use": "...",
      "specs": "80% Cotton / 20% Polyester | Regular Fit | Black",
      "duplicate_group": "nike-club-fleece-hoodie-black"
    }}
  ]
}}"""

    try:
        client = _make_genai_client(api_key, timeout_ms=35000)
        raw_text, _used_model = _generate_gemini_json(client, model_name, img_bytes, prompt)
        if raw_text.startswith("```"):
            raw_text = re.sub(r"^```(?:json)?\s*|\s*```$", "", raw_text, flags=re.S)

        parsed = json.loads(raw_text)
        raw_items = parsed if isinstance(parsed, list) else (parsed.get("items", []) if isinstance(parsed, dict) else [])
        cleaned: List[dict] = []
        for it in raw_items:
            b2d = it.get("box_2d")
            if not isinstance(b2d, list) or len(b2d) != 4:
                continue
            try:
                ymin, xmin, ymax, xmax = [int(round(float(v))) for v in b2d]
            except Exception:
                continue
            ymin = max(0, min(999, ymin))
            xmin = max(0, min(999, xmin))
            ymax = max(ymin + 5, min(1000, ymax))
            xmax = max(xmin + 5, min(1000, xmax))

            x1 = int(round((xmin / 1000.0) * orig_w))
            y1 = int(round((ymin / 1000.0) * orig_h))
            x2 = int(round((xmax / 1000.0) * orig_w))
            y2 = int(round((ymax / 1000.0) * orig_h))
            if (x2 - x1) < 12 or (y2 - y1) < 12:
                continue

            status = str(it.get("status") or "identified").strip().lower()
            if status == "ignore":
                continue

            highlights_raw = it.get("highlights") or []
            highlights = [str(h).strip() for h in highlights_raw if str(h).strip()][:5]
            price_val = None
            if it.get("shelf_price") is not None:
                try:
                    price_val = float(it["shelf_price"])
                except Exception:
                    price_val = None

            cleaned.append(
                {
                    "status": status,
                    "reason": str(it.get("reason") or "").strip(),
                    "bbox": BoundingBox(
                        x1=x1,
                        y1=y1,
                        x2=x2,
                        y2=y2,
                        nx1=round(x1 / float(orig_w), 4),
                        ny1=round(y1 / float(orig_h), 4),
                        nx2=round(x2 / float(orig_w), 4),
                        ny2=round(y2 / float(orig_h), 4),
                        confidence=0.92 if status == "identified" else 0.45,
                        label="product",
                    ),
                    "facing_count": max(1, int(it.get("facing_count") or 1)),
                    "brand": str(it.get("brand") or "").strip(),
                    "title": str(it.get("title") or "").strip(),
                    "variant": str(it.get("variant") or "").strip(),
                    "category": str(it.get("category") or "Personal Care").strip(),
                    "shelf_price": price_val,
                    "short_summary": str(it.get("short_summary") or "").strip(),
                    "description": str(it.get("description") or "").strip(),
                    "highlights": highlights,
                    "how_to_use": str(it.get("how_to_use") or "").strip(),
                    "specs": str(it.get("specs") or "").strip(),
                    "duplicate_group": str(it.get("duplicate_group") or "").strip().lower(),
                }
            )
        return cleaned, orig_w, orig_h, None
    except Exception as exc:
        logger.warning("Gemini native shelf detection failed: %s", exc)
        return None, orig_w, orig_h, str(exc)


_APPAREL_KEYWORDS = (
    "shirt", "t-shirt", "tee", "polo", "blouse", "top", "hoodie", "sweatshirt",
    "sweater", "cardigan", "jacket", "coat", "blazer", "vest", "dress", "gown",
    "skirt", "jeans", "denim", "pants", "trouser", "shorts", "leggings", "suit",
    "clothing", "apparel", "fashion", "garment", "wear", "knitwear", "activewear",
    "shoe", "sneaker", "boot", "sandal", "heel", "loafer", "footwear",
    "bag", "handbag", "tote", "backpack", "purse", "clutch", "wallet", "hat", "cap",
    "בגד", "חולצה", "שמלה", "מכנס", "ג'ינס", "מעיל", "ג'קט", "סווטשירט", "נעליים", "תיק",
    "เสื้อ", "กางเกง", "ชุดเดรส", "แจ็คเก็ต", "รองเท้า", "กระเป๋า", "แฟชั่น",
)


def is_apparel_item(title: str = "", category: str = "") -> bool:
    hay = f"{title} {category}".lower()
    return any(k in hay for k in _APPAREL_KEYWORDS)


def create_clean_white_studio_bytes(
    crop_bytes: bytes,
    is_apparel: bool = False,
    canvas_size: int = 800,
) -> bytes:
    """
    Zero-quota high-speed pure-white (#FFFFFF) studio catalog generator (Pillow).
    Works cleanly on Vercel serverless for both retail products and clothing photographed
    on hangers, beds, walls, or store racks:
      1) Auto exposure & white-balance correction for dim phone shots
      2) Dominant-border background flood removal with center-protection
      3) Apparel hanger-hook top trim (removes thin centered hook wire above neckline)
      4) Soft alpha feathering + tight foreground crop onto 800x800 pure #FFFFFF canvas
      5) Soft natural fashion-studio drop shadow
    """
    from PIL import ImageDraw, ImageEnhance, ImageFilter, ImageOps, ImageStat

    src = Image.open(io.BytesIO(crop_bytes)).convert("RGB")
    # Resize large phone photos down first so flood-fill stays <60ms on serverless
    src.thumbnail((720, 720), Image.Resampling.LANCZOS)

    # Gentle exposure lift if photographed in dim indoor lighting (avoid crushing dark garment fabric!)
    luma = ImageStat.Stat(src.convert("L")).mean[0]
    if luma < 120:
        src = ImageEnhance.Brightness(src).enhance(min(1.18, 128.0 / max(luma, 65.0)))
    src = ImageEnhance.Contrast(src).enhance(1.06)
    src = ImageEnhance.Sharpness(src).enhance(1.18)
    src = ImageEnhance.Color(src).enhance(1.05)

    rgba = src.convert("RGBA")
    px = rgba.load()
    rw, rh = rgba.size

    # Sample perimeter ring to capture real wall / bedsheet / floor / shelf background colors
    border_samples: List[Tuple[int, int, int]] = []
    step_x = max(1, rw // 24)
    step_y = max(1, rh // 24)
    for x in range(0, rw, step_x):
        border_samples.append(px[x, 0][:3])
        border_samples.append(px[x, rh - 1][:3])
    for y in range(0, rh, step_y):
        border_samples.append(px[0, y][:3])
        border_samples.append(px[rw - 1, y][:3])

    # Cluster border colors into coarse 24-step buckets and keep top 6 dominant background tones
    buckets: Dict[Tuple[int, int, int], List[Tuple[int, int, int]]] = {}
    for rgb in border_samples:
        key = (rgb[0] // 24, rgb[1] // 24, rgb[2] // 24)
        buckets.setdefault(key, []).append(rgb)
    top_clusters = sorted(buckets.values(), key=len, reverse=True)[:6]
    bg_palette = [
        (
            sum(c[0] for c in cl) // len(cl),
            sum(c[1] for c in cl) // len(cl),
            sum(c[2] for c in cl) // len(cl),
        )
        for cl in top_clusters
    ]

    # Adaptive tolerance (slightly wider for clothing against textured walls/sheets)
    tol = 68 if is_apparel else 56
    # Protect inner center core from over-erosion if garment itself is pure white
    core_x1, core_x2 = int(rw * 0.28), int(rw * 0.72)
    core_y1, core_y2 = int(rh * 0.28), int(rh * 0.72)

    def _is_bg(rgb: Tuple[int, int, int], x: int, y: int) -> bool:
        local_tol = int(tol * 0.65) if (core_x1 <= x <= core_x2 and core_y1 <= y <= core_y2) else tol
        for c in bg_palette:
            if abs(rgb[0] - c[0]) + abs(rgb[1] - c[1]) + abs(rgb[2] - c[2]) < local_tol:
                return True
        return False

    visited = bytearray(rw * rh)
    queue: List[Tuple[int, int]] = []
    for x in range(0, rw, max(1, rw // 32)):
        queue.append((x, 0))
        queue.append((x, rh - 1))
    for y in range(0, rh, max(1, rh // 32)):
        queue.append((0, y))
        queue.append((rw - 1, y))

    removed_count = 0
    while queue:
        cx, cy = queue.pop()
        if cx < 0 or cy < 0 or cx >= rw or cy >= rh:
            continue
        idx = cy * rw + cx
        if visited[idx]:
            continue
        visited[idx] = 1
        if _is_bg(px[cx, cy][:3], cx, cy):
            px[cx, cy] = (255, 255, 255, 0)
            removed_count += 1
            if cx + 1 < rw:
                queue.append((cx + 1, cy))
            if cx - 1 >= 0:
                queue.append((cx - 1, cy))
            if cy + 1 < rh:
                queue.append((cx, cy + 1))
            if cy - 1 >= 0:
                queue.append((cx, cy - 1))

    # Safety check: if flood-fill removed >88% of image (e.g., white t-shirt on white wall), restore clean crop
    if removed_count > int(rw * rh * 0.88):
        rgba = src.convert("RGBA")
        px = rgba.load()
    elif is_apparel:
        # Hanger-hook auto-trim: if top 12% has a narrow centered wire/hook (<16% of width), erase cleanly
        bbox = rgba.getbbox()
        if bbox:
            bx1, by1, bx2, by2 = bbox
            bw = max(1, bx2 - bx1)
            bh = max(1, by2 - by1)
            hook_limit_y = by1 + int(bh * 0.13)
            for y in range(by1, min(rh, hook_limit_y)):
                row_fg = [x for x in range(bx1, bx2) if px[x, y][3] > 30]
                if row_fg and (max(row_fg) - min(row_fg)) < int(bw * 0.16):
                    for x in row_fg:
                        px[x, y] = (255, 255, 255, 0)

    # Soften alpha edges slightly for crisp fashion cutout look & tight-crop to garment/product
    alpha = rgba.split()[3].filter(ImageFilter.GaussianBlur(1.0))
    rgba.putalpha(alpha)
    tight_box = rgba.getbbox()
    if tight_box:
        tw = tight_box[2] - tight_box[0]
        th = tight_box[3] - tight_box[1]
        if tw >= rw * 0.25 and th >= rh * 0.25:
            rgba = rgba.crop(tight_box)

    # Center symmetrically on crisp pure #FFFFFF e-commerce studio canvas
    canvas = Image.new("RGBA", (canvas_size, canvas_size), (255, 255, 255, 255))
    fill_ratio = 0.84 if is_apparel else 0.80
    fitted = ImageOps.contain(
        rgba,
        (int(canvas_size * fill_ratio), int(canvas_size * fill_ratio)),
        method=Image.Resampling.LANCZOS,
    )
    fw, fh = fitted.size
    ox = (canvas_size - fw) // 2
    oy = (canvas_size - fh) // 2

    # Natural studio shadow (subtle soft drop-shadow behind flat-lay apparel, floor ellipse for upright items)
    if is_apparel:
        fg_alpha = fitted.split()[3]
        drop = Image.new("RGBA", (canvas_size, canvas_size), (0, 0, 0, 0))
        shadow_sil = Image.new("RGBA", (fw, fh), (15, 23, 42, 26))
        drop.paste(shadow_sil, (ox + 4, oy + 10), fg_alpha)
        drop = drop.filter(ImageFilter.GaussianBlur(14))
        canvas = Image.alpha_composite(canvas, drop)
    else:
        shadow = Image.new("RGBA", (canvas_size, canvas_size), (0, 0, 0, 0))
        ImageDraw.Draw(shadow).ellipse(
            [ox + int(fw * 0.14), oy + fh - 12, ox + int(fw * 0.86), oy + fh + 20],
            fill=(15, 23, 42, 32),
        )
        shadow = shadow.filter(ImageFilter.GaussianBlur(14))
        canvas = Image.alpha_composite(canvas, shadow)

    canvas.paste(fitted, (ox, oy), fitted)
    out_buf = io.BytesIO()
    canvas.convert("RGB").save(out_buf, format="PNG")
    return out_buf.getvalue()


def generate_ai_white_studio_packshot(
    crop_bytes: bytes,
    title: str,
    brand: str,
    api_key: str,
    category: str = "",
) -> Tuple[Optional[bytes], Optional[str]]:
    """
    Uses Gemini native image generation (`gemini-3.1-flash-lite-image` / `gemini-2.5-flash-image`)
    to transform any photographed garment into a luxury Ghost-Mannequin / Flat-Lay studio photo
    or any retail item into a crisp pure-#FFFFFF studio packshot.
    Seamlessly falls back to our zero-quota Pillow studio engine if Gemini image quota is exhausted.
    """
    if not crop_bytes:
        return None, "Missing product crop image"

    apparel = is_apparel_item(title, category)

    if api_key:
        from google.genai import types

        client = _make_genai_client(api_key, timeout_ms=45000)
        if apparel:
            prompt = (
                f"Transform this photographed clothing/fashion item ({brand} {title}) into a luxury "
                f"high-fashion e-commerce Ghost-Mannequin / Flat-Lay studio catalog photograph on a pure "
                f"solid white (#FFFFFF) background. Completely remove any hanger, hook, bed, floor, "
                f"hands, store rack, price tag, wrinkles, and background clutter. Straighten, steam, and "
                f"shape the garment symmetrically with crisp tailored form, soft even studio lighting, "
                f"and subtle natural depth shadow. Faithfully preserve the exact fabric color, texture, "
                f"pattern, prints, buttons, zippers, collar, and brand logo. No extra text or watermarks."
            )
        else:
            prompt = (
                f"Create a clean professional e-commerce studio packshot of this exact retail product: "
                f"{brand} {title}. Remove the retail shelf, neighboring items, price tags, and background completely. "
                f"Place the single product upright, straight, centered on a pure solid white (#FFFFFF) background "
                f"with soft studio lighting and a subtle natural floor shadow. Keep the exact packaging shape, "
                f"colors, brand logo, and label graphics faithful to the input photo. No extra text or watermarks."
            )

        for model_name in ("gemini-3.1-flash-lite-image", "gemini-2.5-flash-image", "gemini-3.1-flash-image"):
            try:
                resp = client.models.generate_content(
                    model=model_name,
                    contents=[
                        types.Part.from_bytes(data=crop_bytes, mime_type="image/jpeg"),
                        prompt,
                    ],
                    config=types.GenerateContentConfig(
                        response_modalities=["IMAGE"],
                        temperature=0.2,
                    ),
                )
                candidates = getattr(resp, "candidates", None) or []
                for cand in candidates:
                    parts = getattr(getattr(cand, "content", None), "parts", None) or []
                    for part in parts:
                        inline = getattr(part, "inline_data", None)
                        if inline and getattr(inline, "data", None):
                            raw = inline.data
                            if isinstance(raw, str):
                                import base64
                                raw = base64.b64decode(raw)
                            im = Image.open(io.BytesIO(raw)).convert("RGB")
                            im.thumbnail((800, 800), Image.Resampling.LANCZOS)
                            out_buf = io.BytesIO()
                            im.save(out_buf, format="PNG")
                            return out_buf.getvalue(), None
            except Exception as exc:
                logger.warning("Studio packshot model %s failed: %s", model_name, str(exc)[:160])
                continue

    # Reliable zero-quota fallback: smart pure-white Ghost-Mannequin / Flat-Lay / Studio card
    try:
        return create_clean_white_studio_bytes(crop_bytes, is_apparel=apparel, canvas_size=800), None
    except Exception as fb_exc:
        return None, str(fb_exc)
