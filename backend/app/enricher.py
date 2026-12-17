from __future__ import annotations

import logging
import re
from typing import List, Optional, Tuple
from urllib.parse import quote_plus

import httpx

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


def _build_search_query(product: ProductItem) -> str:
    parts = []
    if product.brand and product.brand.lower() not in product.title.lower():
        parts.append(product.brand)
    if product.title and not product.title.startswith("מוצר מדף"):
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


def _search_serpapi(query: str, api_key: str) -> Tuple[Optional[dict], List[WebMatch], List[str]]:
    """
    Layer 1 (Pro): SerpAPI Google Shopping + Google Images packshot lookup.
    Pulls clean studio white-background packshots, official titles, and retail links.
    """
    if not api_key or not query:
        return None, [], []
    matches: List[WebMatch] = []
    images: List[str] = []
    best_meta: Optional[dict] = None
    try:
        with httpx.Client(timeout=10.0) as client:
            # Google Shopping returns clean retail catalog cards + packshot thumbnails
            r = client.get(
                "https://serpapi.com/search.json",
                params={
                    "engine": "google_shopping",
                    "q": query,
                    "api_key": api_key,
                    "num": 5,
                },
            )
            if r.status_code == 200:
                data = r.json()
                for item in (data.get("shopping_results") or [])[:5]:
                    title = (item.get("title") or "").strip()
                    link = (item.get("product_link") or item.get("link") or "").strip()
                    thumb = (item.get("thumbnail") or "").strip()
                    source = (item.get("source") or "Google Shopping").strip()
                    price_str = (item.get("price") or "").strip()
                    if thumb.startswith("http") and thumb not in images:
                        images.append(thumb)
                    if title and link:
                        matches.append(
                            WebMatch(
                                title=title,
                                url=link,
                                snippet=f"{source}" + (f" | מחיר ברשת: {price_str}" if price_str else ""),
                                image_url=thumb or None,
                                source="Google Shopping (SerpAPI)",
                            )
                        )
                        if best_meta is None:
                            best_meta = {"title": title, "image_url": thumb or None}
    except Exception as exc:
        logger.debug("SerpAPI lookup failed for %r: %s", query, exc)
    return best_meta, matches, images


def _search_google_cse(query: str, api_key: str, cx: str) -> Tuple[List[WebMatch], List[str]]:
    """
    Layer 2 (Pro): Official Google Custom Search JSON API (Image + Web).
    """
    if not api_key or not cx or not query:
        return [], []
    matches: List[WebMatch] = []
    images: List[str] = []
    try:
        with httpx.Client(timeout=8.0) as client:
            r_img = client.get(
                "https://www.googleapis.com/customsearch/v1",
                params={"key": api_key, "cx": cx, "q": f"{query} product packshot", "searchType": "image", "num": 5},
            )
            if r_img.status_code == 200:
                for it in r_img.json().get("items") or []:
                    link = (it.get("link") or "").strip()
                    if link.startswith("http") and link not in images:
                        images.append(link)

            r_web = client.get(
                "https://www.googleapis.com/customsearch/v1",
                params={"key": api_key, "cx": cx, "q": query, "num": 4},
            )
            if r_web.status_code == 200:
                for it in r_web.json().get("items") or []:
                    title = (it.get("title") or "").strip()
                    link = (it.get("link") or "").strip()
                    snippet = (it.get("snippet") or "").strip()
                    if title and link:
                        matches.append(WebMatch(title=title, url=link, snippet=snippet[:220], source="Google Search"))
    except Exception as exc:
        logger.debug("Google CSE lookup failed for %r: %s", query, exc)
    return matches, images


def _search_open_beauty_facts(query: str) -> Tuple[Optional[dict], List[WebMatch], List[str]]:
    """
    Layer 3 (Free structured catalog): Open Beauty Facts API — EAN barcodes, brands, sizes & packshots.
    """
    if not query or len(query) < 3:
        return None, [], []
    url = (
        "https://world.openbeautyfacts.org/cgi/search.pl"
        f"?search_terms={quote_plus(query)}&search_simple=1&action=process&json=1&page_size=4"
    )
    matches: List[WebMatch] = []
    images: List[str] = []
    best_meta: Optional[dict] = None
    try:
        with httpx.Client(timeout=6.0, follow_redirects=True) as client:
            resp = client.get(url, headers={"User-Agent": "ShelfDropCatalog/2.0"})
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
                if img and img.startswith("http") and img not in images:
                    images.append(img)
                page_url = f"https://world.openbeautyfacts.org/product/{code}" if code else "https://world.openbeautyfacts.org"
                qty = (p.get("quantity") or "").strip()
                snippet_parts = []
                if brands:
                    snippet_parts.append(f"מותג: {brands}")
                if qty:
                    snippet_parts.append(f"תכולה: {qty}")
                if code:
                    snippet_parts.append(f"ברקוד: {code}")
                snippet = " | ".join(snippet_parts)
                matches.append(
                    WebMatch(
                        title=full_title,
                        url=page_url,
                        snippet=snippet,
                        image_url=img,
                        source="OpenBeautyFacts",
                    )
                )
                if best_meta is None:
                    best_meta = {
                        "title": full_title,
                        "brand": brands.split(",")[0].strip() if brands else "",
                        "variant": qty,
                        "barcode": code or None,
                        "image_url": img,
                    }
    except Exception as exc:
        logger.debug("OpenBeautyFacts lookup failed for %r: %s", query, exc)
    return best_meta, matches, images


def _search_duckduckgo(query: str, category_hint: str = "") -> Tuple[List[WebMatch], List[str]]:
    """
    Layer 4 (Free web & packshot fallback): DuckDuckGo search with category context to stay on-topic.
    """
    if not query or len(query) < 3:
        return [], []
    matches: List[WebMatch] = []
    images: List[str] = []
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
                    if title and href:
                        matches.append(WebMatch(title=title, url=href, snippet=body[:220], source="DuckDuckGo"))
            except Exception as exc:
                logger.debug("DDG text search error for %r: %s", query, exc)

            try:
                img_res = list(ddgs.images(f"{ctx_query} official packshot", max_results=6))
                for im in img_res:
                    img_url = (im.get("image") or "").strip()
                    w = int(im.get("width") or 0)
                    h = int(im.get("height") or 0)
                    if img_url.startswith("http") and (w == 0 or (w >= 240 and h >= 240)):
                        if img_url not in images:
                            images.append(img_url)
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

    # Default English (US)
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


def enrich_product_from_web(
    product: ProductItem,
    custom_query: Optional[str] = None,
    integrations: Optional[UserIntegrations] = None,
    auto_select_web_image: bool = True,
    lang: str = "en",
) -> ProductItem:
    """
    4-Layer Professional Catalog Enrichment Engine:
      1) SerpAPI Google Shopping (if user configured SerpAPI key)
      2) Google Custom Search API (if user configured Google CSE)
      3) Open Beauty Facts (structured cosmetics/personal-care catalog & barcodes)
      4) Context-filtered DuckDuckGo packshot + web specs
    """
    query = (custom_query or _build_search_query(product)).strip()
    if not query:
        product.social_caption = product.social_caption or generate_social_caption(product)
        return product

    hint = CATEGORY_SEARCH_HINTS.get(product.category, "cosmetics personal care")
    sources_used: List[str] = []
    all_matches: List[WebMatch] = []
    all_images: List[str] = []

    serp_meta = None
    if integrations and integrations.serpapi_api_key:
        serp_meta, sm, si = _search_serpapi(f"{query} {hint}", integrations.serpapi_api_key)
        if sm or si:
            sources_used.append("SerpAPI")
            all_matches.extend(sm)
            all_images.extend(si)

    if integrations and integrations.google_cse_api_key and integrations.google_cse_cx:
        gm, gi = _search_google_cse(f"{query} {hint}", integrations.google_cse_api_key, integrations.google_cse_cx)
        if gm or gi:
            sources_used.append("Google CSE")
            all_matches.extend(gm)
            all_images.extend(gi)

    obf_meta, obf_matches, obf_images = _search_open_beauty_facts(query)
    if obf_matches or obf_images:
        sources_used.append("OpenBeautyFacts")
        all_matches.extend(obf_matches)
        all_images.extend(obf_images)

    # Always supplement with DuckDuckGo if we have fewer than 3 catalog images
    if len(all_images) < 3:
        ddg_matches, ddg_images = _search_duckduckgo(query, category_hint=hint)
        if ddg_matches or ddg_images:
            sources_used.append("DuckDuckGo")
            all_matches.extend(ddg_matches)
            all_images.extend(ddg_images)

    dedup_images: List[str] = []
    for u in all_images:
        if u and u not in dedup_images:
            dedup_images.append(u)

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

    if serp_meta and serp_meta.get("title") and (product.title.startswith("מוצר מדף") or len(product.title) < 8):
        product.title = serp_meta["title"]

    if not product.description:
        if lang == "he":
            product.description = f"{product.title} — מוצר מקורי איכותי בקטגוריית {product.category}, זמין להזמנה מיידית."
        elif lang == "th":
            product.description = f"{product.title} — สินค้าของแท้ในหมวด {product.category} พร้อมจัดส่งทันที"
        else:
            product.description = f"{product.title} — Authentic retail product in {product.category}, ready for fast shipping."

    if not product.short_summary:
        product.short_summary = product.description[:140]

    if not product.specs and (product.brand or product.variant or product.barcode):
        spec_parts = [x for x in [product.brand, product.variant, f"EAN: {product.barcode}" if product.barcode else ""] if x]
        product.specs = " | ".join(spec_parts)

    product.web_matches = all_matches[:8]
    product.web_image_candidates = dedup_images[:8]
    if dedup_images and not product.web_image_url:
        product.web_image_url = dedup_images[0]

    prefer_web = (
        integrations.auto_select_web_image
        if integrations is not None
        else auto_select_web_image
    )
    if prefer_web and product.web_image_url and (product.brand or serp_meta or obf_meta):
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
    return product
