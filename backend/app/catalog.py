from __future__ import annotations

import re
from datetime import datetime, timezone
from typing import Dict, List

from .models import ProductItem, ScanRecord


def _dedup_key(p: ProductItem) -> str:
    raw = f"{p.brand} {p.title}".lower().strip()
    clean = re.sub(r"[^a-z0-9\u0590-\u05ff\u0e00-\u0e7f]+", "", raw)
    return clean or p.id


def build_unified_master_catalog(
    user_id: str,
    scans: List[ScanRecord],
    store_name: str,
) -> ScanRecord:
    """
    Merges all verified products across ALL of a user's shelf scans into a single
    deduplicated Master Catalog (summing facings for identical items found across
    multiple shelf photos) ready for 1-click unified CSV export, API auto-publish,
    or public Instant Storefront (/s/<slug>).
    """
    merged_map: Dict[str, ProductItem] = {}
    ordered_products: List[ProductItem] = []

    shelf_currency = scans[0].shelf_currency if scans else "THB"
    sell_currency = scans[0].sell_currency if scans else "USD"
    exchange_rate = scans[0].exchange_rate if scans else 0.03
    markup_percent = scans[0].markup_percent if scans else 25.0
    rounding_mode = scans[0].rounding_mode if scans else "dot90"

    for scan in scans:
        for p in scan.products:
            key = _dedup_key(p)
            if key in merged_map:
                existing = merged_map[key]
                existing.facing_count += p.facing_count
                if not existing.web_image_url and p.web_image_url:
                    existing.web_image_url = p.web_image_url
                    existing.selected_image_mode = "web"
                if existing.sell_price <= 0 and p.sell_price > 0:
                    existing.sell_price = p.sell_price
                    existing.shelf_price = p.shelf_price
            else:
                clone = p.model_copy(deep=True)
                merged_map[key] = clone
                ordered_products.append(clone)

    # Clean sequential master SKUs
    for idx, prod in enumerate(ordered_products, start=1):
        prod.sku = f"CAT-{idx:03d}"

    return ScanRecord(
        id=f"master_{user_id}",
        user_id=user_id,
        filename=f"Master Catalog ({len(scans)} scans)",
        image_url=scans[0].image_url if scans else "",
        annotated_url=scans[0].annotated_url if scans else "",
        width=scans[0].width if scans else 0,
        height=scans[0].height if scans else 0,
        created_at=datetime.now(timezone.utc).isoformat(),
        detection_engine=f"Unified Master Catalog ({len(scans)} shelf photos)",
        raw_detection_count=sum(s.raw_detection_count for s in scans),
        product_count=len(ordered_products),
        shelf_currency=shelf_currency,
        sell_currency=sell_currency,
        exchange_rate=exchange_rate,
        markup_percent=markup_percent,
        rounding_mode=rounding_mode,
        store_name=store_name,
        export_unlocked=all(s.export_unlocked for s in scans) if scans else False,
        products=ordered_products,
    )
