from __future__ import annotations

import csv
import io
import re

from .models import ProductItem, ScanRecord


def _slugify(text: str, fallback: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")
    return slug or fallback


def _resolve_image_url(product: ProductItem, base_url: str) -> str:
    if product.selected_image_mode == "web" and product.web_image_url:
        return product.web_image_url
    rel = product.studio_crop_url if product.selected_image_mode == "studio" else product.crop_url
    if not rel:
        return product.web_image_url or ""
    if rel.startswith("http://") or rel.startswith("https://"):
        return rel
    return f"{base_url.rstrip('/')}{rel}"


def _resolve_gallery_urls(product: ProductItem, base_url: str, max_images: int = 5) -> list[str]:
    primary = _resolve_image_url(product, base_url)
    urls: list[str] = []
    if primary:
        urls.append(primary)
    for cand in product.web_image_candidates or []:
        if cand and cand.startswith("http") and cand not in urls:
            urls.append(cand)
        if len(urls) >= max_images:
            break
    return urls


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


def export_shopify_csv(scan: ScanRecord, base_url: str) -> str:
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

    for p in scan.products:
        if not p.published:
            continue
        handle = _slugify(f"{p.title}-{p.sku}", p.id)
        body_html = _build_rich_html(p)
        gallery = _resolve_gallery_urls(p, base_url, max_images=5)
        img_url = gallery[0] if gallery else ""
        compare_at = f"{p.sell_price * 1.2:.2f}" if p.sell_price > 0 else ""
        writer.writerow([
            handle,
            p.title,
            body_html,
            p.brand or scan.store_name,
            p.category or "Retail",
            p.category,
            ", ".join(p.tags),
            "TRUE",
            "Title",
            p.variant or "Default Title",
            p.sku,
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
            img_url,
            "1",
            p.title,
            "active",
        ])
        # Additional official gallery images for this product (positions 2..5)
        for pos, extra_img in enumerate(gallery[1:], start=2):
            writer.writerow([
                handle, "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "",
                extra_img, str(pos), p.title, "",
            ])
    return buf.getvalue()


def export_woocommerce_csv(scan: ScanRecord, base_url: str) -> str:
    """Produces a WooCommerce native CSV Product Importer file with UTF-8 BOM."""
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
    ]
    writer = csv.writer(buf)
    writer.writerow(headers)

    for p in scan.products:
        if not p.published:
            continue
        all_imgs = _resolve_gallery_urls(p, base_url, max_images=5)
        writer.writerow([
            "simple",
            p.sku,
            p.title,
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
        ])
    return buf.getvalue()


def export_shopee_lazada_csv(scan: ScanRecord, base_url: str) -> str:
    """Produces a Shopee Thailand / Lazada Seller Center Mass-Upload compatible CSV (UTF-8 BOM)."""
    buf = io.StringIO()
    buf.write("\ufeff")
    headers = [
        "Category",
        "Product Name",
        "Product Description",
        "SKU",
        "Brand",
        "Price",
        "Currency",
        "Stock",
        "Barcode / GTIN",
        "Cover Image URL",
        "Image 2 URL",
        "Weight (kg)",
        "Status",
    ]
    writer = csv.writer(buf)
    writer.writerow(headers)

    for p in scan.products:
        if not p.published:
            continue
        primary_img = _resolve_image_url(p, base_url)
        alt_img = p.web_image_url if (p.web_image_url and p.web_image_url != primary_img) else ""
        writer.writerow([
            p.category,
            p.title,
            p.description or p.title,
            p.sku,
            p.brand or "No Brand",
            f"{p.sell_price:.2f}",
            scan.sell_currency,
            max(1, p.facing_count * 5),
            p.barcode or "",
            primary_img,
            alt_img,
            "0.25",
            "Active",
        ])
    return buf.getvalue()


def export_excel_csv(scan: ScanRecord, base_url: str) -> str:
    """Produces a clean UTF-8 BOM Excel catalog table."""
    buf = io.StringIO()
    buf.write("\ufeff")
    headers = [
        "SKU",
        "Product Title",
        "Brand",
        "Variant / Size",
        "Category",
        "Shelf Row",
        "Shelf Facings",
        f"Shelf Price ({scan.shelf_currency})",
        f"Sell Price ({scan.sell_currency})",
        "Description",
        "Selected Image URL",
        "Web Source URL",
        "Social Caption",
    ]
    writer = csv.writer(buf)
    writer.writerow(headers)

    for p in scan.products:
        if not p.published:
            continue
        writer.writerow([
            p.sku,
            p.title,
            p.brand,
            p.variant,
            p.category,
            p.shelf_row,
            p.facing_count,
            p.shelf_price if p.shelf_price is not None else "",
            f"{p.sell_price:.2f}",
            p.description,
            _resolve_image_url(p, base_url),
            p.web_matches[0].url if p.web_matches else "",
            p.social_caption.replace("\n", " | "),
        ])
    return buf.getvalue()


def export_ebay_csv(scan: ScanRecord, base_url: str) -> str:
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
        "Product:UPC",
        "PicURL",
        "*Description",
    ]
    writer = csv.writer(buf)
    writer.writerow(headers)

    for p in scan.products:
        if not p.published:
            continue
        # eBay titles are strictly capped at 80 characters
        ebay_title = (p.title or "Retail Item")[:80]
        subtitle = (p.short_summary or p.variant or "")[:55]
        desc_parts = [f"<p>{p.description or p.title}</p>"]
        if p.highlights:
            desc_parts.append("<ul>" + "".join(f"<li>{h}</li>" for h in p.highlights) + "</ul>")
        if p.how_to_use:
            desc_parts.append(f"<p><strong>How to use:</strong> {p.how_to_use}</p>")
        if p.specs:
            desc_parts.append(f"<p><strong>Specs:</strong> {p.specs}</p>")
        img_url = _resolve_image_url(p, base_url)
        writer.writerow([
            "Add",
            p.sku,
            "26395",  # Health & Beauty default eBay US leaf category (seller can refine)
            ebay_title,
            subtitle,
            "1000",  # Brand New
            "FixedPrice",
            "GTC",
            f"{max(0.99, p.sell_price):.2f}",
            max(1, p.facing_count * 5),
            p.brand or "Unbranded",
            p.barcode or "Does not apply",
            img_url,
            "".join(desc_parts),
        ])
    return buf.getvalue()


def export_amazon_csv(scan: ScanRecord, base_url: str) -> str:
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
        "generic_keywords",
    ]
    writer = csv.writer(buf)
    writer.writerow(headers)

    for p in scan.products:
        if not p.published:
            continue
        code = (p.barcode or "").strip()
        id_type = "EAN" if len(code) == 13 else ("UPC" if len(code) == 12 else "")
        hl = p.highlights or []
        b1 = hl[0] if len(hl) > 0 else (p.short_summary or p.title)
        b2 = hl[1] if len(hl) > 1 else (p.specs or f"Category: {p.category}")
        b3 = hl[2] if len(hl) > 2 else (p.how_to_use or "Authentic retail stock, fast shipping")
        img_url = _resolve_image_url(p, base_url)
        writer.writerow([
            p.sku,
            code,
            id_type,
            (p.title or "")[:200],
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
            img_url,
            ", ".join(p.tags)[:250],
        ])
    return buf.getvalue()
