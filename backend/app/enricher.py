from __future__ import annotations

import hashlib
import io
import logging
import re
import statistics
from typing import List, Optional, Tuple
from urllib.parse import quote_plus

import httpx

from .cloud_storage import upload_public_crop_bytes
from .config import KNOWN_BRANDS
from .db import get_enrichment_cache, set_enrichment_cache
from .models import ProductItem, UserIntegrations, WebMatch

logger = logging.getLogger(__name__)

# Category-context keywords prevent off-topic search hits (e.g. "Taft Power Equipment")
CATEGORY_SEARCH_HINTS = {
    "עיצוב וטיפוח שיער": "hair styling",
    "דאודורנט וטיפוח גוף": "deodorant body care",
    "טיפוח פנים וקוסמטיקה": "skincare cosmetics",
    "גילוח לגבר": "shaving grooming",
    "אבקות וטיפוח גוף": "body powder",
}

FORM_FACTOR_GROUPS = [
    ("spray", {"spray", "aerosol", "mist", "body spray"}),
    ("rollon", {"roll-on", "roll on", "rollon", "roller"}),
    ("stick", {"stick", "balm"}),
    ("foam", {"foam", "cleanser", "face wash", "facial wash", "scrub"}),
    ("serum", {"serum", "ampoule", "essence", "concentrate"}),
    ("mask", {"mask", "sheet mask", "pad", "patch"}),
    ("powder", {"powder", "talc", "cooling powder", "loose powder"}),
    ("wax", {"wax", "pomade", "clay", "gel"}),
    ("foundation", {"foundation", "bb cream", "cc cream", "cushion", "concealer"}),
    ("sunscreen", {"sunscreen", "sunblock", "uv", "spf"}),
    ("razor", {"razor", "blade", "shaver", "mach3"}),
    # Apparel, footwear & accessories form factors
    ("tshirt", {"t-shirt", "tee", "polo", "tank top", "singlet"}),
    ("hoodie", {"hoodie", "sweatshirt", "pullover", "sweater", "cardigan"}),
    ("jacket", {"jacket", "coat", "blazer", "windbreaker", "parka", "bomber"}),
    ("shirt", {"button-down", "dress shirt", "blouse", "oxford shirt", "flannel"}),
    ("dress", {"dress", "gown", "jumpsuit", "romper", "skirt"}),
    ("pants", {"jeans", "pants", "trousers", "chinos", "leggings", "joggers", "shorts"}),
    ("shoes", {"sneakers", "shoes", "boots", "sandals", "loafers", "heels", "trainers"}),
    ("bag", {"handbag", "backpack", "tote", "crossbody", "shoulder bag", "wallet", "clutch"}),
]

TRUSTED_PACKSHOT_DOMAINS = (
    "amazon.",
    "media-amazon.",
    "m.media-amazon.",
    "shopee.",
    "susercontent.",
    "lazada.",
    "alicdn.",
    "watsons.",
    "boots.",
    "walmartimages.",
    "target.",
    "nivea.",
    "garnier.",
    "loreal",
    "unilever",
    "srichand",
    "mediheal",
    "rojukiss",
    "maybelline",
    "nike.com",
    "adidas.",
    "zara.net",
    "hm.com",
    "uniqlo.com",
    "shopify.com",
    "cdn.shopify.com",
    "asos-media.",
    "nordstrom",
    "farfetch",
    "sephora.",
    "gstatic.com",
    "googleusercontent.com",
)

STOP_WORDS = {
    "the", "and", "for", "with", "men", "women", "new", "pack", "pcs", "pc", "set",
    "original", "authentic", "official", "product", "buy", "online", "sale", "free",
    "shipping", "best", "price", "shop", "store", "size", "formula", "care",
}


def _tokenize(text: str) -> List[str]:
    # Support Latin, Hebrew, and Thai tokens so localized titles are never scored as empty
    return [
        t
        for t in re.findall(r"[a-z0-9\u0590-\u05ff\u0e00-\u0e7f]+", (text or "").lower())
        if len(t) >= 2
    ]


_KNOWN_MAJOR_BRANDS = {b.lower() for b in KNOWN_BRANDS} | {
    "nike", "adidas", "zara", "uniqlo", "hm", "h&m", "mango", "levis", "puma",
    "converse", "vans", "new balance", "ralph lauren", "calvin klein", "tommy hilfiger",
    "lululemon", "apple", "samsung", "sony", "dyson", "sephora", "mac", "dior", "chanel",
    "gucci", "prada", "coach", "michael kors", "nivea", "axe", "rexona", "dove", "garnier",
    "loreal", "l'oreal", "maybelline", "cerave", "cetaphil", "la roche-posay", "bioderma",
    "vaseline", "gillette", "gatsby", "taft", "schwarzkopf", "shiseido", "laneige", "innisfree",
    "mediheal", "rojukiss", "srichand", "mizumi", "banobagi", "eucerin", "neutrogena",
}


def _is_major_brand(brand: str) -> bool:
    b = (brand or "").strip().lower()
    if not b:
        return False
    return b in _KNOWN_MAJOR_BRANDS or any(mb in b for mb in _KNOWN_MAJOR_BRANDS if len(mb) >= 4)


def _mirror_web_image_to_cdn(url: str, product_id: str, slot_idx: int = 0) -> Optional[str]:
    """
    Fetches a third-party web packshot server-side (no browser Referer so Shopee/Lazada/Zara/Shopify
    hotlink protection never returns 403), validates it is a real crisp image (>=220px),
    and mirrors it into our own public Supabase Storage CDN for 100% reliable browser & CSV loading.
    """
    if not url or not url.startswith("http"):
        return None
    if "supabase.co/storage/v1/object/public/" in url:
        return url
    try:
        from PIL import Image, ImageOps

        hdrs = {
            "User-Agent": (
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
            ),
            "Accept": "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
        }
        with httpx.Client(timeout=8.0, follow_redirects=True) as client:
            r = client.get(url, headers=hdrs)
            if r.status_code != 200 or len(r.content) < 2500 or len(r.content) > 12 * 1024 * 1024:
                return None
            ct = (r.headers.get("content-type") or "").lower()
            if "svg" in ct or "html" in ct or "text/" in ct:
                return None

            im = ImageOps.exif_transpose(Image.open(io.BytesIO(r.content))).convert("RGB")
            w, h = im.size
            if w < 220 or h < 220:
                return None
            im.thumbnail((1200, 1200), Image.Resampling.LANCZOS)
            out = io.BytesIO()
            im.save(out, format="JPEG", quality=88)
            url_hash = hashlib.sha1(url.encode("utf-8")).hexdigest()[:10]
            fname = f"web_{product_id}_{slot_idx}_{url_hash}.jpg"
            mirrored_url = upload_public_crop_bytes(fname, out.getvalue(), "image/jpeg")
            # On Vercel/serverless, only swap to the mirrored URL if it actually uploaded to public HTTPS CDN
            if mirrored_url and mirrored_url.startswith("http"):
                return mirrored_url
            return url
    except Exception as exc:
        logger.debug("Mirror web image failed for %s: %s", url[:80], exc)
        return None


def _extract_sizes(text: str) -> set[str]:
    return {
        m.group(0).replace(" ", "")
        for m in re.finditer(r"\b\d+(?:\.\d+)?\s*(?:ml|g|mg|oz|l|spf\d+)\b", (text or "").lower())
    }


def _detect_form_factors(text: str) -> set[str]:
    low = (text or "").lower()
    found = set()
    for name, kws in FORM_FACTOR_GROUPS:
        if any(k in low for k in kws):
            found.add(name)
    return found


def _parse_currency_and_price(raw_price: str, extracted: Optional[float] = None) -> Tuple[Optional[float], str]:
    txt = (raw_price or "").strip()
    currency = "USD"
    if "฿" in txt or "THB" in txt.upper():
        currency = "THB"
    elif "₪" in txt or "ILS" in txt.upper():
        currency = "ILS"
    elif "€" in txt or "EUR" in txt.upper():
        currency = "EUR"
    elif "£" in txt or "GBP" in txt.upper():
        currency = "GBP"
    elif "$" in txt or "USD" in txt.upper():
        currency = "USD"

    if extracted is not None:
        try:
            v = float(extracted)
            if v > 0:
                return round(v, 2), currency
        except Exception:
            pass
    m = re.search(r"(\d{1,5}(?:[.,]\d{1,2})?)", txt.replace(",", ""))
    if m:
        try:
            v = float(m.group(1))
            if v > 0:
                return round(v, 2), currency
        except Exception:
            pass
    return None, currency


def _score_product_match(product: ProductItem, candidate_title: str, image_url: str = "") -> float:
    """
    Scores how accurately a web search result matches the EXACT product on the shelf (0.0 .. 1.0).
    Strictly checks brand presence, variant/product tokens, size/volume, and form-factor consistency
    so a 'Nivea Men Cool Kick Spray' never gets a 'Nivea Roll-On' photo!
    """
    cand_low = (candidate_title or "").lower()
    if not cand_low:
        return 0.0

    brand_tokens = [t for t in _tokenize(product.brand) if t not in {"men", "for", "the"}]
    title_tokens = [
        t for t in _tokenize(f"{product.title} {product.variant}")
        if t not in STOP_WORDS and t not in brand_tokens
    ]
    cand_tokens = set(_tokenize(candidate_title))

    score = 0.0

    # 1. Brand check: strict for major global retail brands; gentle for tiny boutique/local labels
    #    so an unindexed boutique garment label never nukes 100 valid visual/title matches to 0.05!
    if brand_tokens:
        brand_hits = sum(1 for bt in brand_tokens if bt in cand_tokens or bt in cand_low)
        brand_ratio = brand_hits / float(len(brand_tokens))
        if brand_ratio == 0:
            if _is_major_brand(product.brand):
                return 0.05  # Wrong major brand (e.g. Nike vs Adidas, Nivea vs Axe)
            # Boutique / unindexed local label: allow strong title overlap to pass cleanly
            score += 0.08
        else:
            score += 0.35 * brand_ratio
    else:
        score += 0.15

    # 2. Core product & variant token overlap
    if title_tokens:
        unique_t = list(dict.fromkeys(title_tokens))
        hits = sum(1 for tk in unique_t if tk in cand_tokens or (len(tk) >= 4 and tk in cand_low))
        overlap = hits / float(max(1, min(len(unique_t), 6)))
        score += 0.45 * min(1.0, overlap)
    else:
        score += 0.15

    # 3. Exact size / SPF match bonus
    prod_sizes = _extract_sizes(f"{product.title} {product.variant} {product.specs}")
    cand_sizes = _extract_sizes(candidate_title)
    if prod_sizes and cand_sizes:
        if prod_sizes & cand_sizes:
            score += 0.12
        else:
            score -= 0.06

    # 4. Form-factor consistency (e.g. Spray vs Roll-On vs Powder)
    prod_forms = _detect_form_factors(f"{product.title} {product.variant} {product.specs}")
    cand_forms = _detect_form_factors(candidate_title)
    if prod_forms and cand_forms:
        if prod_forms & cand_forms:
            score += 0.10
        else:
            score -= 0.30

    # 5. Trusted clean retail packshot CDN bonus
    img_low = (image_url or "").lower()
    if img_low and any(dom in img_low for dom in TRUSTED_PACKSHOT_DOMAINS):
        score += 0.06
    if any(bad in img_low for bad in ("logo", "banner", "icon", "avatar", "placeholder", ".svg")):
        score -= 0.45

    return round(max(0.0, min(1.0, score)), 3)


def _build_search_query(product: ProductItem) -> str:
    parts = []
    if product.brand and product.brand.lower() not in product.title.lower():
        parts.append(product.brand)
    if product.title and not product.title.startswith(("מוצר מדף", "Product #")):
        alpha_chars = sum(1 for c in product.title if c.isalpha())
        if alpha_chars >= 3:
            parts.append(product.title)
    if product.variant and product.variant.lower() not in " ".join(parts).lower():
        parts.append(product.variant)
    query = " ".join(parts).strip()
    if not query and product.ocr_raw_text:
        tokens = re.findall(r"[A-Za-z]{3,}", product.ocr_raw_text)
        query = " ".join(tokens[:5])
    return query


_NON_RETAIL_LENS_DOMAINS = (
    "unsplash.com", "pexels.com", "pixabay.com", "shutterstock.com", "istockphoto.com",
    "gettyimages.com", "freepik.com", "dreamstime.com", "123rf.com", "alamy.com",
    "pinterest.", "reddit.com", "quora.com", "facebook.com", "instagram.com",
    "tiktok.com", "youtube.com", "youtu.be", "wikipedia.org", "medium.com",
)

_RETAIL_LENS_DOMAINS = (
    "nike.com", "adidas.", "zara.com", "zara.net", "hm.com", "uniqlo.com", "mango.com",
    "pullandbear.com", "bershka.com", "stradivarius.com", "massimodutti.com", "cos.com",
    "asos.com", "nordstrom.com", "farfetch.com", "ssense.com", "net-a-porter.com",
    "mytheresa.com", "shein.com", "shopee.", "lazada.", "amazon.", "ebay.", "walmart.com",
    "target.com", "sephora.", "ulta.com", "stockx.com", "goat.com", "poshmark.com",
    "depop.com", "mercari.com", "etsy.com", "shopify.com", "myshopify.com", "central.co.th",
    "watsons.", "boots.", "konvy.com", "eveandboy.com", "zalora.", "pomelofashion.com",
    "lululemon.com", "ralphlauren.com", "tommy.com", "calvinklein.", "levis.com",
    "newbalance.com", "puma.com", "converse.com", "vans.com", "underarmour.com",
)


def _search_google_lens_serpapi(
    product: ProductItem,
    api_key: str,
    lang: str = "en",
) -> Tuple[Optional[dict], List[Tuple[float, WebMatch]], List[Tuple[float, str]], List[Tuple[float, str]]]:
    """
    Layer 0 (Visual Image-to-Image Match): SerpAPI Google Lens directly on the cropped product photo.
    Finds the EXACT garment, shoe, bag, or retail product on Zara / Nike / Shopee / Amazon / eBay
    even when there is NO visible logo or text label in the photo!
    """
    img_url = (product.crop_url or "").strip()
    if not api_key or not img_url.startswith("https://") or "127.0.0.1" in img_url or "localhost" in img_url:
        return None, [], [], []

    scored_matches: List[Tuple[float, WebMatch]] = []
    scored_images: List[Tuple[float, str]] = []
    verified_prices: List[Tuple[float, str]] = []
    best_meta: Optional[dict] = None

    try:
        hl = "th" if lang == "th" else "en"
        with httpx.Client(timeout=14.0) as client:
            r = client.get(
                "https://serpapi.com/search.json",
                params={
                    "engine": "google_lens",
                    "url": img_url,
                    "hl": hl,
                    "api_key": api_key,
                },
            )
            if r.status_code != 200:
                return None, [], [], []
            data = r.json()
            visual_matches = data.get("visual_matches") or []

            for rank, item in enumerate(visual_matches[:24]):
                link = (item.get("link") or "").strip()
                link_low = link.lower()
                if not link or any(bad in link_low for bad in _NON_RETAIL_LENS_DOMAINS):
                    continue

                title = (item.get("title") or "").strip()
                source = (item.get("source") or "Web Store").strip()
                orig_img = (item.get("image") or "").strip()
                thumb_img = (item.get("thumbnail") or "").strip()
                iw = int(item.get("image_width") or 0)
                ih = int(item.get("image_height") or 0)

                # Pick high-res product photo when available & crisp, else Google Lens thumbnail
                chosen_img = orig_img if (orig_img.startswith("http") and (iw == 0 or (iw >= 300 and ih >= 300))) else thumb_img
                if not chosen_img.startswith("http"):
                    chosen_img = ""
                if any(bad in chosen_img.lower() for bad in ("logo", "avatar", "icon", ".svg", "placeholder")):
                    chosen_img = thumb_img if thumb_img.startswith("http") else ""

                # Score combines Google Lens visual ranking + retail domain trust + shoppable price signal
                rank_score = max(0.42, 0.78 - rank * 0.018)
                is_trusted_retail = any(dom in link_low or dom in chosen_img.lower() for dom in _RETAIL_LENS_DOMAINS)
                if is_trusted_retail:
                    rank_score += 0.14

                price_obj = item.get("price") or {}
                price_str = ""
                if isinstance(price_obj, dict):
                    price_str = (price_obj.get("value") or "").strip()
                    p_val, p_cur = _parse_currency_and_price(price_str, price_obj.get("extracted_value"))
                    if p_val is not None:
                        rank_score += 0.10
                        verified_prices.append((p_val, p_cur))

                if iw >= 500 and ih >= 500 and chosen_img == orig_img:
                    rank_score += 0.05

                # Blend lightly with text similarity if we already know brand/title
                if product.brand and product.brand.lower() in f"{title} {source}".lower():
                    rank_score += 0.06

                final_score = round(min(0.99, rank_score), 3)

                if chosen_img:
                    scored_images.append((final_score, chosen_img))

                if title and link:
                    snip_parts = [source]
                    if price_str:
                        snip_parts.append(price_str)
                    if item.get("in_stock") is True:
                        snip_parts.append("In Stock")
                    scored_matches.append(
                        (
                            final_score,
                            WebMatch(
                                title=title,
                                url=link,
                                snippet=" · ".join(snip_parts),
                                image_url=chosen_img or None,
                                source=f"Google Lens · {source}",
                            ),
                        )
                    )

                    # Track cleanest shoppable title for upgrading unbranded/generic garment titles
                    if (is_trusted_retail or price_str) and len(title) >= 8:
                        clean_title = re.sub(r"^(pre-owned|used|nwt|nwot|vintage)\s+", "", title, flags=re.I).strip()
                        if best_meta is None or final_score > best_meta["score"]:
                            best_meta = {
                                "title": clean_title[:110],
                                "source": source,
                                "image_url": chosen_img or None,
                                "score": final_score,
                            }
    except Exception as exc:
        logger.debug("SerpAPI Google Lens lookup failed for %s: %s", img_url, exc)

    return best_meta, scored_matches, scored_images, verified_prices


def _search_serpapi(
    product: ProductItem,
    query: str,
    api_key: str,
) -> Tuple[Optional[dict], List[Tuple[float, WebMatch]], List[Tuple[float, str]], List[Tuple[float, str]]]:
    """
    Layer 1 (Pro): SerpAPI Google Shopping + Google Images High-Res Packshot Lookup.
    Returns:
      - best_meta (title, image_url, score)
      - scored WebMatches [(score, WebMatch)]
      - scored Images [(score, image_url)]
      - verified online prices [(price_float, currency)]
    """
    if not api_key or not query:
        return None, [], [], []

    scored_matches: List[Tuple[float, WebMatch]] = []
    scored_images: List[Tuple[float, str]] = []
    verified_prices: List[Tuple[float, str]] = []
    best_meta: Optional[dict] = None

    try:
        with httpx.Client(timeout=10.0) as client:
            # 1A: Google Shopping (exact products + live market prices + clean thumbnails)
            r = client.get(
                "https://serpapi.com/search.json",
                params={
                    "engine": "google_shopping",
                    "q": query,
                    "api_key": api_key,
                    "num": 8,
                },
            )
            if r.status_code == 200:
                data = r.json()
                for item in (data.get("shopping_results") or [])[:8]:
                    title = (item.get("title") or "").strip()
                    link = (item.get("product_link") or item.get("link") or "").strip()
                    thumb = (item.get("thumbnail") or "").strip()
                    source = (item.get("source") or "Google Shopping").strip()
                    price_str = (item.get("price") or "").strip()
                    rating = item.get("rating")
                    reviews = item.get("reviews")

                    score = _score_product_match(product, title, thumb)
                    if score < 0.25:
                        continue

                    p_val, p_cur = _parse_currency_and_price(price_str, item.get("extracted_price"))
                    if p_val is not None and score >= 0.35:
                        verified_prices.append((p_val, p_cur))

                    if thumb.startswith("http"):
                        scored_images.append((score + 0.04, thumb))

                    if title and link:
                        snip_parts = [source]
                        if price_str:
                            snip_parts.append(price_str)
                        if rating:
                            snip_parts.append(f"★{rating}" + (f" ({reviews})" if reviews else ""))
                        scored_matches.append(
                            (
                                score,
                                WebMatch(
                                    title=title,
                                    url=link,
                                    snippet=" · ".join(snip_parts),
                                    image_url=thumb or None,
                                    source="Google Shopping",
                                ),
                            )
                        )
                        if best_meta is None or score > best_meta["score"]:
                            best_meta = {"title": title, "image_url": thumb or None, "score": score}

    # 1B: High-Res Official Gallery Packshots via SerpAPI Google Images (ALWAYS fetch multi-angle official photos!)
            r_img = client.get(
                "https://serpapi.com/search.json",
                params={
                    "engine": "google_images",
                    "q": f"{query} product photo",
                    "api_key": api_key,
                    "num": 10,
                },
            )
            if r_img.status_code == 200:
                for im in (r_img.json().get("images_results") or [])[:10]:
                    orig = (im.get("original") or im.get("thumbnail") or "").strip()
                    im_title = (im.get("title") or "").strip()
                    ow = int(im.get("original_width") or 0)
                    oh = int(im.get("original_height") or 0)
                    if not orig.startswith("http"):
                        continue
                    if ow > 0 and (ow < 260 or oh < 260):
                        continue
                    sc = _score_product_match(product, im_title or query, orig)
                    if sc >= 0.24:
                        hi_bonus = 0.10 if ow >= 500 else 0.03
                        scored_images.append((min(1.0, sc + hi_bonus), orig))

            # 1C: Boutique-brand fallback — if query included an unindexed boutique brand and yielded <2 images,
            #     automatically retry Google Images using just the descriptive product title!
            if len(scored_images) < 2 and product.brand and not _is_major_brand(product.brand):
                title_only = (product.title or "").strip()
                if title_only and title_only.lower() != query.lower():
                    r_fb = client.get(
                        "https://serpapi.com/search.json",
                        params={
                            "engine": "google_images",
                            "q": f"{title_only} product",
                            "api_key": api_key,
                            "num": 8,
                        },
                    )
                    if r_fb.status_code == 200:
                        for im in (r_fb.json().get("images_results") or [])[:8]:
                            orig = (im.get("original") or im.get("thumbnail") or "").strip()
                            im_title = (im.get("title") or "").strip()
                            ow = int(im.get("original_width") or 0)
                            oh = int(im.get("original_height") or 0)
                            if not orig.startswith("http"):
                                continue
                            if ow > 0 and (ow < 260 or oh < 260):
                                continue
                            sc = _score_product_match(product, im_title or title_only, orig)
                            if sc >= 0.22:
                                scored_images.append((min(0.95, sc + 0.06), orig))
    except Exception as exc:
        logger.debug("SerpAPI lookup failed for %r: %s", query, exc)

    return best_meta, scored_matches, scored_images, verified_prices


def _search_google_cse(
    product: ProductItem,
    query: str,
    api_key: str,
    cx: str,
) -> Tuple[List[Tuple[float, WebMatch]], List[Tuple[float, str]]]:
    """
    Layer 2 (Pro): Official Google Custom Search JSON API (Image + Web).
    """
    if not api_key or not cx or not query:
        return [], []
    matches: List[Tuple[float, WebMatch]] = []
    images: List[Tuple[float, str]] = []
    try:
        with httpx.Client(timeout=8.0) as client:
            r_img = client.get(
                "https://www.googleapis.com/customsearch/v1",
                params={"key": api_key, "cx": cx, "q": f"{query} product packshot", "searchType": "image", "num": 5},
            )
            if r_img.status_code == 200:
                for it in r_img.json().get("items") or []:
                    link = (it.get("link") or "").strip()
                    title = (it.get("title") or "").strip()
                    sc = _score_product_match(product, title, link)
                    if link.startswith("http") and sc >= 0.30:
                        images.append((sc, link))

            r_web = client.get(
                "https://www.googleapis.com/customsearch/v1",
                params={"key": api_key, "cx": cx, "q": query, "num": 4},
            )
            if r_web.status_code == 200:
                for it in r_web.json().get("items") or []:
                    title = (it.get("title") or "").strip()
                    link = (it.get("link") or "").strip()
                    snippet = (it.get("snippet") or "").strip()
                    sc = _score_product_match(product, title)
                    if title and link and sc >= 0.25:
                        matches.append((sc, WebMatch(title=title, url=link, snippet=snippet[:220], source="Google Search")))
    except Exception as exc:
        logger.debug("Google CSE lookup failed for %r: %s", query, exc)
    return matches, images


def _search_open_beauty_facts(
    product: ProductItem,
    query: str,
) -> Tuple[Optional[dict], List[Tuple[float, WebMatch]], List[Tuple[float, str]]]:
    """
    Layer 3 (Free structured catalog): Open Beauty Facts API — EAN barcodes, brands, sizes, ingredients & packshots.
    """
    if not query or len(query) < 3:
        return None, [], []
    url = (
        "https://world.openbeautyfacts.org/cgi/search.pl"
        f"?search_terms={quote_plus(query)}&search_simple=1&action=process&json=1&page_size=5"
    )
    matches: List[Tuple[float, WebMatch]] = []
    images: List[Tuple[float, str]] = []
    best_meta: Optional[dict] = None
    try:
        with httpx.Client(timeout=6.0, follow_redirects=True) as client:
            resp = client.get(url, headers={"User-Agent": "ShelfDropCatalog/4.0"})
            if resp.status_code != 200:
                return None, [], []
            data = resp.json()
            for p in data.get("products") or []:
                pname = (p.get("product_name") or "").strip()
                brands = (p.get("brands") or "").strip()
                code = (p.get("code") or "").strip()
                img = p.get("image_front_url") or p.get("image_url")
                if not pname and not brands:
                    continue
                full_title = (
                    f"{brands} {pname}".strip()
                    if brands and brands.lower() not in pname.lower()
                    else (pname or brands)
                )
                sc = _score_product_match(product, full_title, img or "")
                if sc < 0.28:
                    continue

                if img and img.startswith("http"):
                    images.append((sc, img))
                page_url = f"https://world.openbeautyfacts.org/product/{code}" if code else "https://world.openbeautyfacts.org"
                qty = (p.get("quantity") or "").strip()
                snippet_parts = []
                if brands:
                    snippet_parts.append(f"Brand: {brands}")
                if qty:
                    snippet_parts.append(f"Size: {qty}")
                if code:
                    snippet_parts.append(f"EAN: {code}")
                snippet = " · ".join(snippet_parts)
                matches.append(
                    (
                        sc,
                        WebMatch(
                            title=full_title,
                            url=page_url,
                            snippet=snippet,
                            image_url=img,
                            source="OpenBeautyFacts",
                        ),
                    )
                )
                if best_meta is None or sc > best_meta["score"]:
                    best_meta = {
                        "title": full_title,
                        "brand": brands.split(",")[0].strip() if brands else "",
                        "variant": qty,
                        "barcode": code or None,
                        "image_url": img,
                        "ingredients": (p.get("ingredients_text") or "").strip()[:180],
                        "score": sc,
                    }
    except Exception as exc:
        logger.debug("OpenBeautyFacts lookup failed for %r: %s", query, exc)
    return best_meta, matches, images


def _search_duckduckgo(
    product: ProductItem,
    query: str,
    category_hint: str = "",
) -> Tuple[List[Tuple[float, WebMatch]], List[Tuple[float, str]]]:
    """
    Layer 4 (Free web & packshot fallback): DuckDuckGo search strictly filtered by exact product score.
    """
    if not query or len(query) < 3:
        return [], []
    matches: List[Tuple[float, WebMatch]] = []
    images: List[Tuple[float, str]] = []
    ctx_query = f"{query} {category_hint}".strip()
    try:
        from ddgs import DDGS

        with DDGS(timeout=6) as ddgs:
            try:
                text_res = list(ddgs.text(f"{ctx_query} product", max_results=4))
                for r in text_res:
                    title = (r.get("title") or "").strip()
                    href = (r.get("href") or r.get("link") or "").strip()
                    body = (r.get("body") or r.get("snippet") or "").strip()
                    sc = _score_product_match(product, title)
                    if title and href and sc >= 0.28:
                        matches.append((sc, WebMatch(title=title, url=href, snippet=body[:220], source="DuckDuckGo")))
            except Exception as exc:
                logger.debug("DDG text search error for %r: %s", query, exc)

            try:
                img_res = list(ddgs.images(f"{ctx_query} official packshot", max_results=6))
                for im in img_res:
                    img_url = (im.get("image") or "").strip()
                    im_title = (im.get("title") or "").strip()
                    w = int(im.get("width") or 0)
                    h = int(im.get("height") or 0)
                    if img_url.startswith("http") and (w == 0 or (w >= 260 and h >= 260)):
                        sc = _score_product_match(product, im_title or query, img_url)
                        if sc >= 0.34:
                            images.append((sc, img_url))
            except Exception as exc:
                logger.debug("DDG image search error for %r: %s", query, exc)
    except Exception as exc:
        logger.warning("DDGS package error: %s", exc)

    return matches, images


def generate_social_caption(product: ProductItem, lang: str = "en") -> str:
    currency_sym = {"ILS": "₪", "USD": "$", "EUR": "€", "THB": "฿"}.get(
        product.sell_currency, product.sell_currency
    )
    price_str = f"{currency_sym}{product.sell_price:.2f}" if product.sell_price > 0 else ""
    if price_str.endswith(".00"):
        price_str = price_str[:-3]
    brand_tag = re.sub(r"[^A-Za-z0-9]", "", product.brand or "")

    if lang == "he":
        p_txt = f"ב-{price_str} בלבד!" if price_str else "במחיר מיוחד!"
        tags = ["#טיפוח", "#קוסמטיקה", "#שופינגאונליין"]
        if brand_tag:
            tags.insert(0, f"#{brand_tag}")
        return (
            f"✨ חדש בחנות! {product.title}\n"
            f"🔥 זמין עכשיו להזמנה מהירה {p_txt}\n"
            f"📦 מלאי מוגבל — לחצו על הקישור בביו לרכישה.\n"
            f"{' '.join(tags)}"
        )

    if lang == "th":
        p_txt = f"เพียง {price_str} เท่านั้น!" if price_str else "ราคาพิเศษ!"
        tags = ["#สกินแคร์", "#ของดีบอกต่อ", "#ช้อปออนไลน์"]
        if brand_tag:
            tags.insert(0, f"#{brand_tag}")
        return (
            f"✨ สินค้าเข้าใหม่! {product.title}\n"
            f"🔥 พร้อมส่งทันที {p_txt}\n"
            f"📦 สินค้ามีจำนวนจำกัด กดลิงก์หน้าโปรไฟล์เพื่อสั่งซื้อได้เลย\n"
            f"{' '.join(tags)}"
        )

    p_txt = f"for just {price_str}!" if price_str else "at a special price!"
    tags = ["#Skincare", "#BeautyFinds", "#ShopNow", "#TikTokMadeMeBuyIt"]
    if brand_tag:
        tags.insert(0, f"#{brand_tag}")
    return (
        f"✨ Now in stock: {product.title}\n"
        f"🔥 Available now {p_txt}\n"
        f"📦 Limited stock — tap the link in bio to order.\n"
        f"{' '.join(tags)}"
    )


def _build_cache_key(query: str, lang: str) -> str:
    norm = re.sub(r"\s+", " ", re.sub(r"[^a-z0-9\u0590-\u05ff\u0e00-\u0e7f]+", " ", (query or "").lower())).strip()
    if len(norm) < 5 or norm.startswith(("product ", "מוצר מדף")):
        return ""
    raw = f"v1|{lang}|{norm}"
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:32]


def enrich_product_from_web(
    product: ProductItem,
    custom_query: Optional[str] = None,
    integrations: Optional[UserIntegrations] = None,
    auto_select_web_image: bool = True,
    lang: str = "en",
) -> ProductItem:
    """
    5-Layer Visual + Exact-Product Web Matching, Official Packshot & Market Price Engine
    with 14-day Shared Supabase/SQLite Cache:
      C) Shared 14-day Enrichment Cache (instant <40ms repeat lookup, 0 SerpAPI quota!)
      0) SerpAPI Google Lens (Image-to-Image visual match directly on cropped garment/product!)
      1) SerpAPI Google Shopping + Google Images (verified exact match + multi-angle official photos + live market prices!)
      2) Google Custom Search API (if configured)
      3) Open Beauty Facts (EAN barcodes, exact volume/variant, official front packshot)
      4) Context-filtered DuckDuckGo (strictly scored so wrong variants are rejected)
    """
    query = (custom_query or _build_search_query(product)).strip()
    has_public_crop = bool(
        (product.crop_url or "").startswith("https://")
        and "127.0.0.1" not in (product.crop_url or "")
        and "localhost" not in (product.crop_url or "")
    )
    if not query and not (integrations and integrations.serpapi_api_key and has_public_crop):
        product.social_caption = product.social_caption or generate_social_caption(product, lang=lang)
        return product

    # Layer C: Shared 14-day Cache Check (skip when seller explicitly searches a custom_query)
    cache_key = _build_cache_key(query, lang) if (query and not custom_query) else ""
    if cache_key:
        cached = get_enrichment_cache(cache_key)
        if cached and cached.get("web_image_candidates"):
            c_imgs = list(cached.get("web_image_candidates") or [])[:8]
            c_matches = [WebMatch(**m) for m in (cached.get("web_matches") or [])[:8]]
            product.web_image_candidates = c_imgs
            product.web_matches = c_matches
            product.web_match_score = float(cached.get("web_match_score") or 0.75)
            if c_imgs:
                product.web_image_url = c_imgs[0]
            if cached.get("market_price"):
                product.market_price = cached.get("market_price")
                product.market_price_low = cached.get("market_price_low")
                product.market_price_high = cached.get("market_price_high")
                product.market_currency = cached.get("market_currency") or "USD"
                product.market_source = cached.get("market_source") or "Google Shopping"
            if cached.get("barcode") and not product.barcode:
                product.barcode = cached["barcode"]
            prefer_web = (
                integrations.auto_select_web_image
                if integrations is not None
                else auto_select_web_image
            )
            if prefer_web and product.web_image_url and product.web_match_score >= 0.30:
                product.selected_image_mode = "web"
            base_src = cached.get("enrichment_source") or "Web"
            product.enrichment_source = f"Cached · {base_src}"
            product.social_caption = product.social_caption or generate_social_caption(product, lang=lang)
            product.enriched = True
            return product

    hint = CATEGORY_SEARCH_HINTS.get(product.category, "")
    sources_used: List[str] = []
    scored_matches: List[Tuple[float, WebMatch]] = []
    scored_images: List[Tuple[float, str]] = []
    verified_prices: List[Tuple[float, str]] = []

    # Layer 0: Google Lens Image-to-Image Match (finds exact Zara/Nike/Shopee/Amazon items even without labels!)
    lens_meta = None
    if integrations and integrations.serpapi_api_key and has_public_crop and not custom_query:
        lens_meta, lm, li, lp = _search_google_lens_serpapi(product, integrations.serpapi_api_key, lang=lang)
        if lm or li:
            sources_used.append("Google Lens")
            scored_matches.extend(lm)
            scored_images.extend(li)
            verified_prices.extend(lp)
            # If the item had no brand or generic title (e.g., clothing with hidden tag), upgrade query with Lens match!
            if lens_meta and lens_meta.get("title") and lens_meta.get("score", 0) >= 0.68:
                if (not product.brand) or product.title.startswith(("מוצר מדף", "Product #")) or len(query) < 8:
                    query = lens_meta["title"]

    serp_meta = None
    if integrations and integrations.serpapi_api_key and query:
        serp_meta, sm, si, sp = _search_serpapi(product, query, integrations.serpapi_api_key)
        if sm or si:
            sources_used.append("Google Shopping")
            scored_matches.extend(sm)
            scored_images.extend(si)
            verified_prices.extend(sp)

    if integrations and integrations.google_cse_api_key and integrations.google_cse_cx:
        gm, gi = _search_google_cse(product, query, integrations.google_cse_api_key, integrations.google_cse_cx)
        if gm or gi:
            sources_used.append("Google CSE")
            scored_matches.extend(gm)
            scored_images.extend(gi)

    obf_meta, obf_matches, obf_images = _search_open_beauty_facts(product, query)
    if obf_matches or obf_images:
        sources_used.append("OpenBeautyFacts")
        scored_matches.extend(obf_matches)
        scored_images.extend(obf_images)

    # Supplement with DuckDuckGo ONLY when SerpAPI isn't configured or returned 0 images (avoids 15s slow timeouts)
    has_serp = bool(integrations and integrations.serpapi_api_key)
    if (not has_serp and len(scored_images) < 3) or (has_serp and len(scored_images) == 0):
        ddg_matches, ddg_images = _search_duckduckgo(product, query, category_hint=hint)
        if ddg_matches or ddg_images:
            sources_used.append("DuckDuckGo")
            scored_matches.extend(ddg_matches)
            scored_images.extend(ddg_images)

    # Rank all matches and images by exact-product score descending
    scored_matches.sort(key=lambda x: x[0], reverse=True)
    scored_images.sort(key=lambda x: x[0], reverse=True)

    dedup_images: List[str] = []
    best_img_score = 0.0
    for sc, u in scored_images:
        if u and u not in dedup_images:
            if not dedup_images:
                best_img_score = sc
            dedup_images.append(u)

    dedup_matches: List[WebMatch] = []
    seen_urls = set()
    for _, m in scored_matches:
        if m.url not in seen_urls:
            seen_urls.add(m.url)
            dedup_matches.append(m)

    # Live Market Price Intelligence from Google Shopping
    if verified_prices:
        # Group by most frequent currency so we never mix USD and THB
        currencies = [cur for _, cur in verified_prices]
        dom_cur = max(set(currencies), key=currencies.count)
        vals = sorted([v for v, cur in verified_prices if cur == dom_cur])
        if vals:
            product.market_price = round(float(statistics.median(vals)), 2)
            product.market_price_low = round(float(vals[0]), 2)
            product.market_price_high = round(float(vals[-1]), 2)
            product.market_currency = dom_cur
            product.market_source = f"Google Shopping ({len(vals)})"

    # Merge verified structured metadata from OpenBeautyFacts / Google Shopping
    if obf_meta:
        if (not product.brand) and obf_meta.get("brand"):
            product.brand = obf_meta["brand"]
        if (not product.variant) and obf_meta.get("variant"):
            product.variant = obf_meta["variant"]
        if obf_meta.get("barcode"):
            product.barcode = obf_meta["barcode"]
        if product.title.startswith("מוצר מדף") or len(product.title) < 6:
            if obf_meta.get("title"):
                product.title = obf_meta["title"]

    if lens_meta and lens_meta.get("title") and lens_meta.get("score", 0) >= 0.72:
        if (not product.brand) or product.title.startswith(("מוצר מדף", "Product #")) or len(product.title) < 8:
            product.title = lens_meta["title"]
            if (not product.brand) and lens_meta.get("source"):
                src_name = lens_meta["source"]
                if src_name.lower() not in ("ebay", "amazon", "shopee", "lazada", "poshmark", "depop", "mercari", "web store"):
                    product.brand = src_name

    if serp_meta and serp_meta.get("title") and (product.title.startswith(("מוצר מדף", "Product #")) or len(product.title) < 8):
        product.title = serp_meta["title"]

    # Ensure rich professional product profile is always populated
    if not product.description:
        if lang == "he":
            product.description = (
                f"{product.title} — מוצר מקורי איכותי מבית {product.brand or 'המותג הרשמי'} "
                f"בקטגוריית {product.category}, זמין למשלוח מהיר."
            )
        elif lang == "th":
            product.description = (
                f"{product.title} — สินค้าของแท้จาก {product.brand or 'แบรนด์แท้'} "
                f"ในหมวด {product.category} พร้อมจัดส่งทันที"
            )
        else:
            product.description = (
                f"{product.title} — Authentic {product.brand or 'retail'} product in {product.category}, "
                f"verified online and ready for fast delivery."
            )

    if not product.short_summary:
        product.short_summary = product.description[:140]

    spec_parts = [s.strip() for s in (product.specs or "").split("|") if s.strip()]
    if product.barcode and not any(product.barcode in s for s in spec_parts):
        spec_parts.append(f"EAN: {product.barcode}")
    if product.variant and not any(product.variant.lower() in s.lower() for s in spec_parts):
        spec_parts.insert(0, product.variant)
    if spec_parts:
        product.specs = " | ".join(spec_parts[:4])

    # Verify & mirror top 3 winning web photos into our own Supabase Storage CDN so browsers & CSV
    # imports NEVER hit 403 hotlink blocks (Shopee/Lazada/Zara/SHEIN) or silently fall back to the upload!
    verified_gallery: List[str] = []
    mirrored_count = 0
    for cand_url in dedup_images[:8]:
        if mirrored_count < 3:
            mirrored = _mirror_web_image_to_cdn(cand_url, product.id, slot_idx=mirrored_count)
            if mirrored:
                verified_gallery.append(mirrored)
                mirrored_count += 1
                continue
        # Keep remaining unmirrored candidates only after we've tried mirroring top ones
        if mirrored_count >= 3:
            verified_gallery.append(cand_url)

    # If mirroring failed on all candidates (e.g. local disk/network quirk), keep raw dedup_images
    final_web_images = verified_gallery if verified_gallery else dedup_images[:8]

    product.web_matches = dedup_matches[:8]
    product.web_image_candidates = final_web_images[:8]
    product.web_match_score = round(best_img_score, 3)

    if final_web_images:
        product.web_image_url = final_web_images[0]

    prefer_web = (
        integrations.auto_select_web_image
        if integrations is not None
        else auto_select_web_image
    )
    if prefer_web and product.web_image_url and best_img_score >= 0.22:
        product.selected_image_mode = "web"

    tag_set = set(product.tags)
    if product.brand:
        tag_set.add(product.brand)
    if product.category:
        tag_set.add(product.category)
    tag_set.add("ShelfDrop")
    product.tags = sorted(tag_set)

    product.social_caption = generate_social_caption(product, lang=lang)
    product.enrichment_source = " + ".join(sources_used) if sources_used else "Local"
    product.enriched = True

    # Persist verified results to 14-day Shared Enrichment Cache so future scans cost 0 SerpAPI credits!
    save_key = cache_key or _build_cache_key(query, lang)
    if save_key and final_web_images and best_img_score >= 0.30:
        set_enrichment_cache(
            cache_key=save_key,
            query_norm=query,
            lang=lang,
            payload={
                "web_image_candidates": final_web_images[:8],
                "web_matches": [m.model_dump() for m in dedup_matches[:8]],
                "web_match_score": round(best_img_score, 3),
                "market_price": product.market_price,
                "market_price_low": product.market_price_low,
                "market_price_high": product.market_price_high,
                "market_currency": product.market_currency,
                "market_source": product.market_source,
                "barcode": product.barcode,
                "enrichment_source": product.enrichment_source,
            },
            ttl_days=14,
        )
    return product
