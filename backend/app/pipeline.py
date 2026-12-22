from __future__ import annotations

import logging
import math
import os
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, List, Optional, Tuple

from .detector import (
    cluster_into_shelf_rows,
    deduplicate_adjacent_facings,
    detect_shelf_products,
    get_model_label,
    has_local_yolo_detector,
    render_annotated_shelf,
    save_product_crops,
)
from .enricher import enrich_product_from_web, generate_social_caption
from .models import (
    AppSettings,
    BoundingBox,
    ProductItem,
    ScanRecord,
    UnidentifiedBox,
    UserIntegrations,
)
from .publishers import run_enabled_auto_publishers
from .vision_ai import (
    analyze_products_local_ocr,
    analyze_products_with_gemini,
    detect_and_analyze_shelf_with_gemini,
    is_apparel_item,
)

logger = logging.getLogger(__name__)


def compute_sell_price(
    shelf_price: Optional[float],
    exchange_rate: float,
    price_adjust_percent: float,
    rounding_mode: str = "whole",
) -> float:
    """
    Computes the catalog sell price directly from the price detected on the shelf image:
        sell_price = shelf_price * exchange_rate * (1 + price_adjust_percent / 100)
    Supports both discounts (negative %, e.g. -20%) and markups (positive %, e.g. +45%).
    """
    if shelf_price is None or shelf_price <= 0:
        return 0.0
    factor = max(0.05, 1.0 + price_adjust_percent / 100.0)
    raw = shelf_price * max(0.0001, exchange_rate) * factor

    if rounding_mode == "exact":
        return round(raw, 2)
    if rounding_mode == "dot90":
        base = math.floor(raw)
        return round(max(0.9, base + 0.9), 2)
    if raw >= 10:
        return float(round(raw))
    return round(raw * 2.0) / 2.0


def run_shelf_scan_pipeline(
    user_id: str,
    image_path: Path,
    original_filename: str,
    image_url: str,
    settings: AppSettings,
    integrations: Optional[UserIntegrations] = None,
    auto_enrich: bool = True,
    base_url: str = "http://127.0.0.1:8000",
    lang: str = "en",
) -> ScanRecord:
    scan_id = f"scan_{uuid.uuid4().hex[:8]}"

    gemini_key = (integrations.gemini_api_key if integrations else "") or settings.gemini_api_key
    gemini_model = (integrations.gemini_model if integrations else "") or settings.gemini_model

    vision_mode = (os.getenv("VISION_MODE") or "").strip().lower()
    use_cloud_native = (
        vision_mode == "gemini_native"
        or bool(os.getenv("VERCEL") or os.getenv("VERCEL_ENV"))
        or not has_local_yolo_detector()
    )

    products: List[ProductItem] = []
    unidentified_boxes: List[UnidentifiedBox] = []
    dup_group_index: Dict[str, ProductItem] = {}
    sku_counter = 1

    if use_cloud_native:
        # Cloud Serverless Mode: Gemini 3.5 Flash Native 2D Detection + Pillow Cropping (zero PyTorch/OpenCV)
        detected_items, width, height, err = detect_and_analyze_shelf_with_gemini(
            image_path=image_path,
            api_key=gemini_key,
            model_name=gemini_model,
            shelf_currency=settings.default_shelf_currency,
            lang=lang,
        )
        if detected_items is None:
            raise RuntimeError(f"Cloud Vision AI detection failed: {err}")

        raw_count = len(detected_items)
        engine_label = f"Gemini Native Vision ({gemini_model})"

        all_bboxes = [it["bbox"] for it in detected_items]
        clustered = cluster_into_shelf_rows(all_bboxes, img_height=height)
        bbox_to_row: Dict[int, int] = {id(b): r for r, b in clustered}

        # Sort items top-to-bottom, left-to-right by clustered shelf row
        ordered_items = sorted(
            detected_items,
            key=lambda it: (bbox_to_row.get(id(it["bbox"]), 1), it["bbox"].x1),
        )

        indexed_boxes: List[Tuple[int, BoundingBox]] = [
            (i, it["bbox"]) for i, it in enumerate(ordered_items, start=1)
        ]
        annotated_url, _ = render_annotated_shelf(
            image_path=image_path,
            scan_id=scan_id,
            product_boxes=indexed_boxes,
        )

        for it in ordered_items:
            bbox = it["bbox"]
            shelf_row = bbox_to_row.get(id(bbox), 1)
            if it["status"] != "identified" or not it["title"]:
                unidentified_boxes.append(
                    UnidentifiedBox(
                        id=f"u_{uuid.uuid4().hex[:8]}",
                        bbox=bbox,
                        shelf_row=shelf_row,
                        reason=it["reason"] or "blurry_or_unrecognized",
                        confidence=bbox.confidence,
                    )
                )
                continue

            dup_slug = it["duplicate_group"]
            if settings.deduplicate_facings and dup_slug and dup_slug in dup_group_index:
                existing = dup_group_index[dup_slug]
                existing.facing_count += it["facing_count"]
                existing.all_bboxes.append(bbox)
                if existing.shelf_price is None and it["shelf_price"] is not None:
                    existing.shelf_price = it["shelf_price"]
                    existing.sell_price = compute_sell_price(
                        existing.shelf_price,
                        settings.default_exchange_rate,
                        settings.default_markup_percent,
                        settings.default_rounding_mode,
                    )
                continue

            product_id = f"p_{uuid.uuid4().hex[:8]}"
            sell_price = compute_sell_price(
                it["shelf_price"],
                settings.default_exchange_rate,
                settings.default_markup_percent,
                settings.default_rounding_mode,
            )
            tags = [t for t in [it["brand"], it["category"]] if t]
            item = ProductItem(
                id=product_id,
                scan_id=scan_id,
                sku=f"SHF-{sku_counter:03d}",
                title=it["title"],
                brand=it["brand"],
                variant=it["variant"],
                category=it["category"],
                short_summary=it["short_summary"],
                description=it["description"],
                highlights=it["highlights"],
                how_to_use=it["how_to_use"],
                specs=it["specs"],
                shelf_price=it["shelf_price"],
                shelf_currency=settings.default_shelf_currency,
                sell_price=sell_price,
                sell_currency=settings.default_sell_currency,
                facing_count=it["facing_count"],
                shelf_row=shelf_row,
                bbox=bbox,
                all_bboxes=[bbox],
                crop_url="",
                studio_crop_url="",
                selected_image_mode="studio",
                tags=tags,
                confidence=bbox.confidence,
                published=True,
            )
            item.social_caption = generate_social_caption(item, lang=lang)
            products.append(item)
            sku_counter += 1
            if dup_slug:
                dup_group_index[dup_slug] = item

        # Upload all product crops & studio cards concurrently (10x faster than sequential cloud uploads)
        if products:
            def _crop_and_upload(prod: ProductItem) -> None:
                c_url, s_url = save_product_crops(
                    image_path=image_path,
                    scan_id=scan_id,
                    product_id=prod.id,
                    box=prod.bbox,
                    is_apparel=is_apparel_item(prod.title, prod.category),
                )
                prod.crop_url = c_url
                prod.studio_crop_url = s_url

            with ThreadPoolExecutor(max_workers=10) as crop_pool:
                list(crop_pool.map(_crop_and_upload, products))
    else:
        # Local Workstation Mode: YOLO-World multi-scale detection + Single-Pass RapidOCR + Gemini Vision
        raw_boxes, width, height = detect_shelf_products(
            image_path=image_path,
            conf_threshold=settings.detection_confidence,
        )
        raw_count = len(raw_boxes)

        row_boxes = cluster_into_shelf_rows(raw_boxes, img_height=height)

        if settings.deduplicate_facings:
            grouped = deduplicate_adjacent_facings(image_path, row_boxes)
        else:
            grouped = [(r, b, [b]) for r, b in row_boxes]

        indexed_primary: List[Tuple[int, BoundingBox]] = [
            (idx, primary_box) for idx, (_, primary_box, _) in enumerate(grouped, start=1)
        ]
        annotated_url, annotated_path = render_annotated_shelf(
            image_path=image_path,
            scan_id=scan_id,
            product_boxes=indexed_primary,
        )

        local_info = analyze_products_local_ocr(image_path, indexed_primary)

        gemini_info: Optional[Dict[int, dict]] = None
        engine_label = f"{get_model_label()} + RapidOCR"
        if gemini_key:
            gemini_info, err = analyze_products_with_gemini(
                annotated_image_path=annotated_path,
                indexed_boxes=indexed_primary,
                api_key=gemini_key,
                model_name=gemini_model,
                shelf_currency=settings.default_shelf_currency,
                lang=lang,
            )
            if gemini_info:
                engine_label = f"{get_model_label()} + Gemini Vision ({gemini_model})"
            else:
                logger.warning("Falling back to local OCR because Gemini failed: %s", err)

        for idx, (shelf_row, primary_box, all_boxes) in enumerate(grouped, start=1):
            loc = local_info.get(idx, {})
            gem = gemini_info.get(idx) if gemini_info else None

            if gemini_info is not None:
                status = (gem.get("status") if gem else "unidentified") or "unidentified"
                if status == "ignore" or (gem and gem.get("title", "").upper() == "IGNORE"):
                    continue
                if status != "identified" or not gem or not gem.get("title"):
                    unidentified_boxes.append(
                        UnidentifiedBox(
                            id=f"u_{uuid.uuid4().hex[:8]}",
                            bbox=primary_box,
                            shelf_row=shelf_row,
                            reason=(gem.get("reason") if gem else "") or "blurry_or_unrecognized",
                            confidence=primary_box.confidence,
                        )
                    )
                    continue
            else:
                loc_title = loc.get("title", "")
                loc_brand = loc.get("brand", "")
                alpha_count = sum(1 for c in loc_title if c.isalpha())
                if loc_title.startswith(("מוצר מדף", "Product #")) or (not loc_brand and alpha_count < 4):
                    unidentified_boxes.append(
                        UnidentifiedBox(
                            id=f"u_{uuid.uuid4().hex[:8]}",
                            bbox=primary_box,
                            shelf_row=shelf_row,
                            reason="blurry_or_unrecognized",
                            confidence=primary_box.confidence,
                        )
                    )
                    continue

            title = (gem.get("title") if gem and gem.get("title") else loc.get("title")) or f"Product #{idx}"
            brand = (gem.get("brand") if gem and gem.get("brand") else loc.get("brand")) or ""
            variant = (gem.get("variant") if gem else "") or ""
            category = (gem.get("category") if gem and gem.get("category") else loc.get("category")) or "General Merchandise"
            short_summary = (gem.get("short_summary") if gem else "") or ""
            description = (gem.get("description") if gem else "") or ""
            highlights = (gem.get("highlights") if gem else []) or []
            how_to_use = (gem.get("how_to_use") if gem else "") or ""
            specs = (gem.get("specs") if gem else "") or ""
            shelf_price = gem.get("shelf_price") if (gem and gem.get("shelf_price") is not None) else loc.get("shelf_price")

            dup_slug = (gem.get("duplicate_group") if gem else "") or ""
            if settings.deduplicate_facings and dup_slug and dup_slug in dup_group_index:
                existing = dup_group_index[dup_slug]
                existing.facing_count += len(all_boxes)
                existing.all_bboxes.extend(all_boxes)
                if existing.shelf_price is None and shelf_price is not None:
                    existing.shelf_price = shelf_price
                    existing.sell_price = compute_sell_price(
                        shelf_price,
                        settings.default_exchange_rate,
                        settings.default_markup_percent,
                        settings.default_rounding_mode,
                    )
                continue

            product_id = f"p_{uuid.uuid4().hex[:8]}"
            crop_url, studio_crop_url = save_product_crops(
                image_path=image_path,
                scan_id=scan_id,
                product_id=product_id,
                box=primary_box,
                is_apparel=is_apparel_item(title, category),
            )

            sell_price = compute_sell_price(
                shelf_price,
                settings.default_exchange_rate,
                settings.default_markup_percent,
                settings.default_rounding_mode,
            )

            tags = [t for t in [brand, category] if t]
            item = ProductItem(
                id=product_id,
                scan_id=scan_id,
                sku=f"SHF-{sku_counter:03d}",
                title=title,
                brand=brand,
                variant=variant,
                category=category,
                short_summary=short_summary,
                description=description,
                highlights=highlights,
                how_to_use=how_to_use,
                specs=specs,
                shelf_price=shelf_price,
                shelf_currency=settings.default_shelf_currency,
                sell_price=sell_price,
                sell_currency=settings.default_sell_currency,
                facing_count=len(all_boxes),
                shelf_row=shelf_row,
                bbox=primary_box,
                all_bboxes=list(all_boxes),
                crop_url=crop_url,
                studio_crop_url=studio_crop_url,
                selected_image_mode="studio",
                ocr_raw_text=loc.get("ocr_raw_text", ""),
                price_tag_text=loc.get("price_tag_text", ""),
                tags=tags,
                confidence=primary_box.confidence,
                published=True,
            )
            item.social_caption = generate_social_caption(item, lang=lang)
            products.append(item)
            sku_counter += 1
            if dup_slug:
                dup_group_index[dup_slug] = item

    # Stage 3: Parallel 4-layer web catalog enrichment (SerpAPI -> Google CSE -> OpenBeautyFacts -> DDG)
    if auto_enrich and settings.auto_enrich_limit > 0 and products:
        candidates = products[: settings.auto_enrich_limit]
        with ThreadPoolExecutor(max_workers=8) as pool:
            list(
                pool.map(
                    lambda prod: enrich_product_from_web(
                        prod,
                        integrations=integrations,
                        auto_select_web_image=settings.auto_select_web_image,
                        lang=lang,
                    ),
                    candidates,
                )
            )

    # Post-enrichment filter: on multi-item shelf photos, move completely unrecognized items to unidentified_boxes
    verified_products: List[ProductItem] = []
    for p in products:
        if len(products) > 1 and not p.brand and not p.web_matches and not p.web_image_url:
            unidentified_boxes.append(
                UnidentifiedBox(
                    id=f"u_{uuid.uuid4().hex[:8]}",
                    bbox=p.bbox,
                    shelf_row=p.shelf_row,
                    reason="not_found_online",
                    confidence=p.confidence,
                )
            )
        else:
            verified_products.append(p)

    # Re-sequence clean SKUs after filtering
    for i, p in enumerate(verified_products, start=1):
        p.sku = f"SHF-{i:03d}"

    scan = ScanRecord(
        id=scan_id,
        user_id=user_id,
        filename=original_filename,
        image_url=image_url,
        annotated_url=annotated_url,
        width=width,
        height=height,
        created_at=datetime.now(timezone.utc).isoformat(),
        detection_engine=engine_label,
        raw_detection_count=raw_count,
        product_count=len(verified_products),
        shelf_currency=settings.default_shelf_currency,
        sell_currency=settings.default_sell_currency,
        exchange_rate=settings.default_exchange_rate,
        markup_percent=settings.default_markup_percent,
        rounding_mode=settings.default_rounding_mode,
        store_name=settings.store_name,
        unidentified_boxes=unidentified_boxes,
        products=verified_products,
    )

    if integrations:
        auto_summary = run_enabled_auto_publishers(scan, integrations, base_url=base_url)
        scan.auto_publish_summary = auto_summary

    return scan
