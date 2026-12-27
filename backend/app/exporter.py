from __future__ import annotations

import csv
import io
import re

from .models import ProductItem, ScanRecord


def _slugify(text: str, fallback: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")
    return slug or fallback


def _format_live_title(title: str, idx: int, number_titles: bool, max_len: int = 150) -> str:
    base = (title or "Retail Item").strip()
    if not number_titles:
        return base[:max_len]
    prefix = f"#{idx} "
    return f"{prefix}{base[: max(1, max_len - len(prefix))]}"


def _resolve_image_url(product: ProductItem, base_url: str) -> str:
    if product.selected_image_mode == "web" and product.web_image_url:
        return product.web_image_url
    rel = product.studio_crop_url if product.selected_image_mode == "studio" else product.crop_url
    if not rel:
        return product.web_image_url or ""
    if rel.startswith("http://") or rel.startswith("https://"):
        return rel
    return f"{base_url.rstrip('/')}{rel}"


def _resolve_gallery_urls(product: ProductItem, base_url: str, max_images: int = 8) -> list[str]:
    primary = _resolve_image_url(product, base_url)
    urls: list[str] = []
    if primary:
        urls.append(primary)
    # Include seller-uploaded extra angle photos first (crucial for unbranded garments!), then official web photos
    for cand in list(product.extra_photo_urls or []) + list(product.web_image_candidates or []):
        if not cand:
            continue
        full = cand if (cand.startswith("http://") or cand.startswith("https://")) else f"{base_url.rstrip('/')}{cand}"
        if full not in urls:
            urls.append(full)
        if len(urls) >= max_images:
            break
    return urls


def _variant_combinations(p: ProductItem) -> list[tuple[str, str, str]]:
    """
    Returns [(opt1_val, opt2_val, sku_suffix)] for size/color combinations.
    If no sizes or colors are set, returns a single default row.
    """
    sizes = [s.strip() for s in (p.sizes or []) if s.strip()]
    colors = [c.strip() for c in (p.colors or []) if c.strip()]
    if sizes and colors:
        out = []
        for s in sizes:
            for c in colors:
                suf = f"-{re.sub(r'[^A-Z0-9]+', '', s.upper())[:6]}-{re.sub(r'[^A-Z0-9]+', '', c.upper())[:6]}"
                out.append((s, c, suf))
        return out
    if sizes:
        return [(s, "", f"-{re.sub(r'[^A-Z0-9]+', '', s.upper())[:6]}") for s in sizes]
    if colors:
        return [(c, "", f"-{re.sub(r'[^A-Z0-9]+', '', c.upper())[:6]}") for c in colors]
    return [(p.variant or "Default Title", "", "")]


def _build_rich_html(p: ProductItem) -> str:
    parts = [f"<p>{p.description or p.short_summary or p.title}</p>"]
    if p.highlights:
        lis = "".join(f"<li>{h}</li>" for h in p.highlights if h)
        if lis:
            parts.append(f"<ul>{lis}</ul>")
    if p.how_to_use:
        parts.append(f"<p><strong>How to Use / Care:</strong> {p.how_to_use}</p>")
    if p.specs:
        parts.append(f"<p><strong>Specs:</strong> {p.specs}</p>")
    elif p.variant:
        parts.append(f"<p><strong>Variant / Size:</strong> {p.variant}</p>")
    return "".join(parts)


def export_shopify_csv(scan: ScanRecord, base_url: str, number_titles: bool = False) -> str:
    """Produces a Shopify-compliant Product Import CSV with UTF-8 BOM."""
    buf = io.StringIO()
    buf.write("\ufeff")
    headers = [
        "Handle",
        "Title",
        "Body (HTML)",
        "Vendor",
        "Product Category",
        "Type",
        "Tags",
        "Published",
        "Option1 Name",
        "Option1 Value",
        "Option2 Name",
        "Option2 Value",
        "Variant SKU",
        "Variant Grams",
        "Variant Inventory Tracker",
        "Variant Inventory Qty",
        "Variant Inventory Policy",
        "Variant Fulfillment Service",
        "Variant Price",
        "Variant Compare At Price",
        "Variant Requires Shipping",
        "Variant Taxable",
        "Variant Barcode",
        "Image Src",
        "Image Position",
        "Image Alt Text",
        "Status",
    ]
    writer = csv.writer(buf)
    writer.writerow(headers)

    live_idx = 0
    for p in scan.products:
        if not p.published:
            continue
        live_idx += 1
        out_title = _format_live_title(p.title, live_idx, number_titles, max_len=255)
        handle = _slugify(f"{p.title}-{p.sku}", p.id)
        body_html = _build_rich_html(p)
        gallery = _resolve_gallery_urls(p, base_url, max_images=8)
        compare_at = f"{p.sell_price * 1.2:.2f}" if p.sell_price > 0 else ""

        sizes = [s.strip() for s in (p.sizes or []) if s.strip()]
        colors = [c.strip() for c in (p.colors or []) if c.strip()]
        opt1_name = "Size" if sizes else ("Color" if colors else "Title")
        opt2_name = "Color" if (sizes and colors) else ""
        combos = _variant_combinations(p)

        for v_idx, (v1, v2, suf) in enumerate(combos):
            img_for_row = gallery[v_idx] if v_idx < len(gallery) else ""
            img_pos = str(v_idx + 1) if img_for_row else ""
            if v_idx == 0:
                writer.writerow([
                    handle,
                    out_title,
                    body_html,
                    p.brand or scan.store_name,
                    p.category or "Retail",
                    p.category,
                    ", ".join(p.tags),
                    "TRUE",
                    opt1_name,
                    v1,
                    opt2_name,
                    v2,
                    f"{p.sku}{suf}",
                    "200",
                    "shopify",
                    max(1, p.facing_count * 5),
                    "deny",
                    "manual",
                    f"{p.sell_price:.2f}",
                    compare_at,
                    "TRUE",
                    "TRUE",
                    p.barcode or "",
                    img_for_row,
                    img_pos,
                    p.title if img_for_row else "",
                    "active",
                ])
            else:
                writer.writerow([
                    handle, "", "", "", "", "", "", "",
                    "", v1, "", v2,
                    f"{p.sku}{suf}",
                    "200", "shopify", max(1, p.facing_count * 5), "deny", "manual",
                    f"{p.sell_price:.2f}", compare_at, "TRUE", "TRUE", p.barcode or "",
                    img_for_row, img_pos, p.title if img_for_row else "", "",
                ])

        # Any remaining gallery images beyond variant row count
        for pos, extra_img in enumerate(gallery[len(combos):], start=len(combos) + 1):
            writer.writerow([
                handle, "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "",
                extra_img, str(pos), p.title, "",
            ])
    return buf.getvalue()


def export_woocommerce_csv(scan: ScanRecord, base_url: str, number_titles: bool = False) -> str:
    """Produces a WooCommerce native CSV Product Importer file with UTF-8 BOM + Size/Color attributes."""
    buf = io.StringIO()
    buf.write("\ufeff")
    headers = [
        "Type",
        "SKU",
        "Name",
        "Published",
        "Is featured?",
        "Visibility in catalog",
        "Short description",
        "Description",
        "In stock?",
        "Stock",
        "Regular price",
        "Categories",
        "Tags",
        "Images",
        "Brands",
        "Attribute 1 name",
        "Attribute 1 value(s)",
        "Attribute 1 visible",
        "Attribute 1 global",
        "Attribute 2 name",
        "Attribute 2 value(s)",
        "Attribute 2 visible",
        "Attribute 2 global",
    ]
    writer = csv.writer(buf)
    writer.writerow(headers)

    live_idx = 0
    for p in scan.products:
        if not p.published:
            continue
        live_idx += 1
        out_title = _format_live_title(p.title, live_idx, number_titles, max_len=255)
        all_imgs = _resolve_gallery_urls(p, base_url, max_images=8)
        sizes = [s.strip() for s in (p.sizes or []) if s.strip()]
        colors = [c.strip() for c in (p.colors or []) if c.strip()]
        has_vars = bool(sizes or colors)
        writer.writerow([
            "variable" if has_vars else "simple",
            p.sku,
            out_title,
            1,
            0,
            "visible",
            (p.short_summary or p.description or p.title)[:160],
            _build_rich_html(p),
            1,
            max(1, p.facing_count * 5),
            f"{p.sell_price:.2f}",
            p.category,
            ", ".join(p.tags),
            ", ".join(all_imgs),
            p.brand,
            "Size" if sizes else "",
            ", ".join(sizes),
            1 if sizes else "",
            1 if sizes else "",
            "Color" if colors else "",
            ", ".join(colors),
            1 if colors else "",
            1 if colors else "",
        ])
    return buf.getvalue()


def export_shopee_lazada_csv(scan: ScanRecord, base_url: str, number_titles: bool = False) -> str:
    """Produces a Shopee Thailand / Lazada Seller Center Mass-Upload CSV (UTF-8 BOM) with variations & multi-photo gallery."""
    buf = io.StringIO()
    buf.write("\ufeff")
    headers = [
        "Category",
        "Product Name",
        "Product Description",
        "SKU",
        "Brand",
        "Variation Name",
        "Option for Variation",
        "Price",
        "Currency",
        "Stock",
        "Barcode / GTIN",
        "Cover Image URL",
        "Image 2 URL",
        "Image 3 URL",
        "Image 4 URL",
        "Image 5 URL",
        "Weight (kg)",
        "Status",
    ]
    writer = csv.writer(buf)
    writer.writerow(headers)

    live_idx = 0
    for p in scan.products:
        if not p.published:
            continue
        live_idx += 1
        out_title = _format_live_title(p.title, live_idx, number_titles, max_len=120)
        imgs = _resolve_gallery_urls(p, base_url, max_images=5)
        while len(imgs) < 5:
            imgs.append("")
        sizes = [s.strip() for s in (p.sizes or []) if s.strip()]
        colors = [c.strip() for c in (p.colors or []) if c.strip()]
        var_name = "Size / Color" if (sizes and colors) else ("Size" if sizes else ("Color" if colors else ""))
        combos = _variant_combinations(p)
        for v1, v2, suf in combos:
            opt_val = f"{v1} / {v2}".strip(" /") if (sizes or colors) else ""
            writer.writerow([
                p.category,
                out_title,
                p.description or p.title,
                f"{p.sku}{suf}",
                p.brand or "No Brand",
                var_name,
                opt_val,
                f"{p.sell_price:.2f}",
                scan.sell_currency,
                max(1, p.facing_count * 5),
                p.barcode or "",
                imgs[0],
                imgs[1],
                imgs[2],
                imgs[3],
                imgs[4],
                "0.25",
                "Active",
            ])
    return buf.getvalue()


def export_excel_csv(scan: ScanRecord, base_url: str, number_titles: bool = False) -> str:
    """Produces a clean UTF-8 BOM Excel catalog table with Cost, Source, Bin & Net Profit."""
    buf = io.StringIO()
    buf.write("\ufeff")
    headers = [
        "SKU",
        "Product Title",
        "Brand",
        "Variant / Size",
        "Category",
        "Condition",
        "Source Store",
        "Bin #",
        f"Cost ({scan.sell_currency})",
        f"Shelf Price ({scan.shelf_currency})",
        f"Sell Price ({scan.sell_currency})",
        f"Est. Net Profit ({scan.sell_currency})",
        "Shipping Profile",
        "Description",
        "Selected Image URL",
        "Web Source URL",
        "Social Caption",
    ]
    writer = csv.writer(buf)
    writer.writerow(headers)

    live_idx = 0
    for p in scan.products:
        if not p.published:
            continue
        live_idx += 1
        out_title = _format_live_title(p.title, live_idx, number_titles, max_len=200)
        eff_cost = p.cost_price
        if eff_cost is None and p.shelf_price is not None:
            eff_cost = round(p.shelf_price * scan.exchange_rate, 2)
        net_profit = f"{(p.sell_price - eff_cost):.2f}" if eff_cost is not None else ""
        writer.writerow([
            p.sku,
            out_title,
            p.brand,
            ", ".join(p.sizes) if p.sizes else p.variant,
            p.category,
            p.condition or "New",
            p.source_store,
            p.bin_location,
            f"{eff_cost:.2f}" if eff_cost is not None else "",
            p.shelf_price if p.shelf_price is not None else "",
            f"{p.sell_price:.2f}",
            net_profit,
            p.shipping_profile,
            p.description,
            _resolve_image_url(p, base_url),
            p.web_matches[0].url if p.web_matches else "",
            p.social_caption.replace("\n", " | "),
        ])
    return buf.getvalue()


def export_whatnot_csv(scan: ScanRecord, base_url: str, number_titles: bool = False) -> str:
    """
    Produces a Whatnot Seller Hub Bulk Upload CSV (supports #1/#2 live-show title numbering,
    SKU, Cost Per Item, Shipping Profile, Condition, and up to 8 permanent HTTPS Image URLs).
    """
    buf = io.StringIO()
    buf.write("\ufeff")
    headers = [
        "Category",
        "Sub Category",
        "Title",
        "Description",
        "Quantity",
        "Type",
        "Price",
        "Shipping Profile",
        "Offerable",
        "Hazmat",
        "Condition",
        "Cost Per Item",
        "SKU",
        "Image URL 1",
        "Image URL 2",
        "Image URL 3",
        "Image URL 4",
        "Image URL 5",
        "Image URL 6",
        "Image URL 7",
        "Image URL 8",
    ]
    writer = csv.writer(buf)
    writer.writerow(headers)

    live_idx = 0
    for p in scan.products:
        if not p.published:
            continue
        live_idx += 1
        out_title = _format_live_title(p.title, live_idx, number_titles, max_len=150)
        imgs = _resolve_gallery_urls(p, base_url, max_images=8)
        while len(imgs) < 8:
            imgs.append("")
        eff_cost = p.cost_price
        if eff_cost is None and p.shelf_price is not None:
            eff_cost = round(p.shelf_price * scan.exchange_rate, 2)
        desc_parts = [p.description or p.short_summary or p.title]
        if p.highlights:
            desc_parts.append(" | ".join(p.highlights[:4]))
        if p.sizes:
            desc_parts.append(f"Sizes: {', '.join(p.sizes)}")
        if p.colors:
            desc_parts.append(f"Colors: {', '.join(p.colors)}")
        writer.writerow([
            p.category or "General Merchandise",
            p.brand or "",
            out_title,
            "\n".join(part for part in desc_parts if part)[:2000],
            max(1, p.facing_count),
            "Buy It Now",
            f"{max(1.0, p.sell_price):.2f}",
            p.shipping_profile or "0-1 lb",
            "TRUE",
            "Not Hazmat",
            p.condition or "New",
            f"{eff_cost:.2f}" if eff_cost is not None else "",
            p.sku,
            *imgs,
        ])
    return buf.getvalue()


def export_ebay_csv(scan: ScanRecord, base_url: str, number_titles: bool = False) -> str:
    """
    Produces an eBay Seller Hub Reports / File Exchange Upload CSV (US FixedPrice GTC).
    """
    buf = io.StringIO()
    buf.write("\ufeff")
    headers = [
        "*Action(SiteID=US|Country=US|Currency=USD|Version=1193)",
        "CustomLabel",
        "*Category",
        "*Title",
        "Subtitle",
        "*ConditionID",
        "*Format",
        "*Duration",
        "*StartPrice",
        "*Quantity",
        "C:Brand",
        "C:Size",
        "C:Color",
        "Product:UPC",
        "PicURL",
        "*Description",
    ]
    writer = csv.writer(buf)
    writer.writerow(headers)

    live_idx = 0
    for p in scan.products:
        if not p.published:
            continue
        live_idx += 1
        ebay_title = _format_live_title(p.title or "Retail Item", live_idx, number_titles, max_len=80)
        subtitle = (p.short_summary or p.variant or "")[:55]
        desc_parts = [f"<p>{p.description or p.title}</p>"]
        if p.highlights:
            desc_parts.append("<ul>" + "".join(f"<li>{h}</li>" for h in p.highlights) + "</ul>")
        if p.how_to_use:
            desc_parts.append(f"<p><strong>How to use:</strong> {p.how_to_use}</p>")
        if p.specs:
            desc_parts.append(f"<p><strong>Specs:</strong> {p.specs}</p>")
        gallery_pipe = "|".join(_resolve_gallery_urls(p, base_url, max_images=8))
        writer.writerow([
            "Add",
            p.sku,
            "26395",
            ebay_title,
            subtitle,
            "1000",
            "FixedPrice",
            "GTC",
            f"{max(0.99, p.sell_price):.2f}",
            max(1, p.facing_count * 5),
            p.brand or "Unbranded",
            ", ".join(p.sizes) if p.sizes else (p.variant or ""),
            ", ".join(p.colors) if p.colors else "",
            p.barcode or "Does not apply",
            gallery_pipe,
            "".join(desc_parts),
        ])
    return buf.getvalue()


def export_amazon_csv(scan: ScanRecord, base_url: str, number_titles: bool = False) -> str:
    """
    Produces an Amazon Seller Central Inventory Flat File CSV (US / Global).
    Includes EAN/UPC barcode when extracted, 3 key bullet points, and official packshot URL.
    """
    buf = io.StringIO()
    buf.write("\ufeff")
    headers = [
        "item_sku",
        "external_product_id",
        "external_product_id_type",
        "item_name",
        "brand_name",
        "manufacturer",
        "standard_price",
        "currency",
        "quantity",
        "condition_type",
        "product_description",
        "bullet_point1",
        "bullet_point2",
        "bullet_point3",
        "main_image_url",
        "other_image_url1",
        "other_image_url2",
        "other_image_url3",
        "size_name",
        "color_name",
        "generic_keywords",
    ]
    writer = csv.writer(buf)
    writer.writerow(headers)

    live_idx = 0
    for p in scan.products:
        if not p.published:
            continue
        live_idx += 1
        out_title = _format_live_title(p.title or "", live_idx, number_titles, max_len=200)
        code = (p.barcode or "").strip()
        id_type = "EAN" if len(code) == 13 else ("UPC" if len(code) == 12 else "")
        hl = p.highlights or []
        b1 = hl[0] if len(hl) > 0 else (p.short_summary or p.title)
        b2 = hl[1] if len(hl) > 1 else (p.specs or f"Category: {p.category}")
        b3 = hl[2] if len(hl) > 2 else (p.how_to_use or "Authentic retail stock, fast shipping")
        imgs = _resolve_gallery_urls(p, base_url, max_images=4)
        while len(imgs) < 4:
            imgs.append("")
        writer.writerow([
            p.sku,
            code,
            id_type,
            out_title,
            p.brand or "Generic",
            p.brand or "Generic",
            f"{max(0.99, p.sell_price):.2f}",
            scan.sell_currency,
            max(1, p.facing_count * 5),
            "new_new",
            (p.description or p.title)[:2000],
            b1[:250],
            b2[:250],
            b3[:250],
            imgs[0],
            imgs[1],
            imgs[2],
            imgs[3],
            ", ".join(p.sizes) if p.sizes else (p.variant or ""),
            ", ".join(p.colors) if p.colors else "",
            ", ".join(p.tags)[:250],
        ])
    return buf.getvalue()
