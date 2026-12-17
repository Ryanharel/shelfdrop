from __future__ import annotations

import importlib.util
import io
import logging
import math
import statistics
from pathlib import Path
from typing import List, Optional, Tuple

from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageOps

from .cloud_storage import upload_private_shelf_bytes, upload_public_crop_bytes
from .config import CROPS_DIR, RETAIL_PRODUCT_CLASSES
from .models import BoundingBox

logger = logging.getLogger(__name__)

_WORLD_MODEL = None
_MODEL_NAME_USED = "yolov8s-worldv2.pt"


def has_local_yolo_detector() -> bool:
    return (
        importlib.util.find_spec("ultralytics") is not None
        and importlib.util.find_spec("cv2") is not None
        and importlib.util.find_spec("numpy") is not None
    )


def _get_model():
    global _WORLD_MODEL, _MODEL_NAME_USED
    if _WORLD_MODEL is not None:
        return _WORLD_MODEL

    from ultralytics import YOLOWorld, YOLO

    try:
        logger.info("Loading YOLO-World open-vocabulary retail model (yolov8s-worldv2.pt)...")
        model = YOLOWorld("yolov8s-worldv2.pt")
        model.set_classes(RETAIL_PRODUCT_CLASSES)
        _WORLD_MODEL = model
        _MODEL_NAME_USED = "YOLO-World v2 (Open-Vocab Retail)"
        logger.info("YOLO-World loaded successfully.")
        return _WORLD_MODEL
    except Exception as exc:
        logger.warning("YOLO-World load failed (%s), falling back to YOLOv8s...", exc)
        model = YOLO("yolov8s.pt")
        _WORLD_MODEL = model
        _MODEL_NAME_USED = "YOLOv8s (Fallback)"
        return _WORLD_MODEL


def get_model_label() -> str:
    return _MODEL_NAME_USED


def _box_iou(a: Tuple[int, int, int, int], b: Tuple[int, int, int, int]) -> float:
    x1 = max(a[0], b[0])
    y1 = max(a[1], b[1])
    x2 = min(a[2], b[2])
    y2 = min(a[3], b[3])
    inter = max(0, x2 - x1) * max(0, y2 - y1)
    if inter <= 0:
        return 0.0
    area_a = max(1, (a[2] - a[0]) * (a[3] - a[1]))
    area_b = max(1, (b[2] - b[0]) * (b[3] - b[1]))
    return inter / float(area_a + area_b - inter)


def _containment_ratio(inner: Tuple[int, int, int, int], outer: Tuple[int, int, int, int]) -> float:
    x1 = max(inner[0], outer[0])
    y1 = max(inner[1], outer[1])
    x2 = min(inner[2], outer[2])
    y2 = min(inner[3], outer[3])
    inter = max(0, x2 - x1) * max(0, y2 - y1)
    area_inner = max(1, (inner[2] - inner[0]) * (inner[3] - inner[1]))
    return inter / float(area_inner)


def _run_yolo_pass(model, img_bgr, conf: float, imgsz: int) -> List[Tuple[int, int, int, int, float, str]]:
    results = model.predict(
        source=img_bgr,
        conf=conf,
        iou=0.45,
        imgsz=imgsz,
        max_det=250,
        verbose=False,
    )
    boxes_out: List[Tuple[int, int, int, int, float, str]] = []
    if not results:
        return boxes_out
    r = results[0]
    names = r.names or {}
    if r.boxes is None:
        return boxes_out
    xyxy = r.boxes.xyxy.cpu().numpy()
    confs = r.boxes.conf.cpu().numpy()
    clss = r.boxes.cls.cpu().numpy()
    for (x1, y1, x2, y2), c, cls_id in zip(xyxy, confs, clss):
        label = str(names.get(int(cls_id), "product"))
        boxes_out.append((int(x1), int(y1), int(x2), int(y2), float(c), label))
    return boxes_out


def detect_shelf_products(
    image_path: Path,
    conf_threshold: float = 0.10,
) -> Tuple[List[BoundingBox], int, int]:
    """
    Runs multi-scale + tiled YOLO-World detection tailored for dense retail shelves
    so both large bottles and small sachets/roll-ons are cleanly detected.
    """
    import cv2

    img_bgr = cv2.imread(str(image_path))
    if img_bgr is None:
        raise ValueError(f"Could not read image at {image_path}")

    h, w = img_bgr.shape[:2]
    model = _get_model()

    # Pass 1: Full-frame detection at high resolution
    raw_dets = _run_yolo_pass(model, img_bgr, conf=conf_threshold, imgsz=1024)

    # Pass 2: 2x2 overlapping tiles to catch small tightly-packed sachets and roll-ons
    tile_overlap = 0.15
    mid_x = w // 2
    mid_y = h // 2
    ov_x = int(w * tile_overlap)
    ov_y = int(h * tile_overlap)
    tiles = [
        (0, 0, min(w, mid_x + ov_x), min(h, mid_y + ov_y)),
        (max(0, mid_x - ov_x), 0, w, min(h, mid_y + ov_y)),
        (0, max(0, mid_y - ov_y), min(w, mid_x + ov_x), h),
        (max(0, mid_x - ov_x), max(0, mid_y - ov_y), w, h),
    ]
    for tx1, ty1, tx2, ty2 in tiles:
        tile_img = img_bgr[ty1:ty2, tx1:tx2]
        if tile_img.size == 0:
            continue
        tile_dets = _run_yolo_pass(model, tile_img, conf=max(conf_threshold + 0.04, 0.14), imgsz=640)
        for bx1, by1, bx2, by2, c, lbl in tile_dets:
            raw_dets.append((bx1 + tx1, by1 + ty1, bx2 + tx1, by2 + ty1, c, lbl))

    # Filter unrealistic giant shelf-wide boxes or tiny noise specks
    img_area = float(w * h)
    filtered: List[Tuple[int, int, int, int, float, str]] = []
    for x1, y1, x2, y2, c, lbl in raw_dets:
        x1 = max(0, min(w - 1, x1))
        y1 = max(0, min(h - 1, y1))
        x2 = max(x1 + 1, min(w, x2))
        y2 = max(y1 + 1, min(h, y2))
        bw = x2 - x1
        bh = y2 - y1
        area_ratio = (bw * bh) / img_area
        if area_ratio < 0.0012 or area_ratio > 0.16:
            continue
        if bw < 20 or bh < 24:
            continue
        aspect = bw / float(bh)
        # Skip ultra-wide shelf strips or ultra-thin dividers
        if aspect > 3.2 or aspect < 0.18:
            continue
        filtered.append((x1, y1, x2, y2, c, lbl))

    # Class-agnostic NMS + remove outer boxes that enclose multiple smaller products
    filtered.sort(key=lambda d: d[4], reverse=True)
    kept: List[Tuple[int, int, int, int, float, str]] = []
    for cand in filtered:
        cbox = cand[:4]
        duplicate = False
        for existing in kept:
            ebox = existing[:4]
            if _box_iou(cbox, ebox) > 0.45:
                duplicate = True
                break
            # Drop giant box wrapping an already-kept stronger detection
            if _containment_ratio(ebox, cbox) > 0.85 and (
                (cbox[2] - cbox[0]) * (cbox[3] - cbox[1]) > 1.8 * (ebox[2] - ebox[0]) * (ebox[3] - ebox[1])
            ):
                duplicate = True
                break
            if _containment_ratio(cbox, ebox) > 0.85 and (
                (ebox[2] - ebox[0]) * (ebox[3] - ebox[1]) < 1.8 * (cbox[2] - cbox[0]) * (cbox[3] - cbox[1])
            ):
                duplicate = True
                break
        if not duplicate:
            kept.append(cand)

    # Remove any kept box that wraps >= 2 other kept boxes (a multi-product group box)
    final_boxes: List[Tuple[int, int, int, int, float, str]] = []
    for i, b_outer in enumerate(kept):
        outer_area = (b_outer[2] - b_outer[0]) * (b_outer[3] - b_outer[1])
        enclosed_count = 0
        for j, b_inner in enumerate(kept):
            if i == j:
                continue
            inner_area = (b_inner[2] - b_inner[0]) * (b_inner[3] - b_inner[1])
            if inner_area < outer_area * 0.7 and _containment_ratio(b_inner[:4], b_outer[:4]) > 0.72:
                enclosed_count += 1
        if enclosed_count >= 2:
            continue
        final_boxes.append(b_outer)

    result = [
        BoundingBox(
            x1=x1,
            y1=y1,
            x2=x2,
            y2=y2,
            nx1=round(x1 / w, 4),
            ny1=round(y1 / h, 4),
            nx2=round(x2 / w, 4),
            ny2=round(y2 / h, 4),
            confidence=round(c, 3),
            label=lbl,
        )
        for x1, y1, x2, y2, c, lbl in final_boxes
    ]
    return result, w, h


def cluster_into_shelf_rows(boxes: List[BoundingBox], img_height: int) -> List[Tuple[int, BoundingBox]]:
    """
    Assigns each detection a 1-based shelf row from top to bottom and sorts left-to-right.
    """
    if not boxes:
        return []
    # Sort by vertical center first
    sorted_by_y = sorted(boxes, key=lambda b: (b.y1 + b.y2) / 2.0)
    median_h = float(statistics.median([b.y2 - b.y1 for b in boxes]))
    row_gap_threshold = max(median_h * 0.52, img_height * 0.055)

    rows: List[List[BoundingBox]] = []
    for b in sorted_by_y:
        cy = (b.y1 + b.y2) / 2.0
        if not rows:
            rows.append([b])
            continue
        last_row_cy = sum((x.y1 + x.y2) / 2.0 for x in rows[-1]) / float(len(rows[-1]))
        if abs(cy - last_row_cy) <= row_gap_threshold:
            rows[-1].append(b)
        else:
            rows.append([b])

    ordered: List[Tuple[int, BoundingBox]] = []
    for row_idx, row_boxes in enumerate(rows, start=1):
        row_boxes.sort(key=lambda b: b.x1)
        for b in row_boxes:
            ordered.append((row_idx, b))
    return ordered


def _compute_crop_signature(img_bgr, box: BoundingBox):
    """
    Computes a compact HSV color + vertical-zone histogram signature for visual facing deduplication.
    """
    import cv2
    import numpy as np

    crop = img_bgr[box.y1:box.y2, box.x1:box.x2]
    if crop.size == 0:
        return np.zeros(144, dtype=np.float32)
    crop = cv2.resize(crop, (64, 96))
    hsv = cv2.cvtColor(crop, cv2.COLOR_BGR2HSV)
    # Split vertically into top/mid/bottom thirds so cap color + label color + base color all matter
    hists = []
    for part in np.array_split(hsv, 3, axis=0):
        hist = cv2.calcHist([part], [0, 1], None, [12, 4], [0, 180, 0, 256]).flatten()
        norm = np.linalg.norm(hist) + 1e-6
        hists.append(hist / norm)
    vec = np.concatenate(hists).astype(np.float32)
    return vec / (np.linalg.norm(vec) + 1e-6)


def deduplicate_adjacent_facings(
    image_path: Path,
    row_boxes: List[Tuple[int, BoundingBox]],
    similarity_threshold: float = 0.87,
) -> List[Tuple[int, BoundingBox, List[BoundingBox]]]:
    """
    Groups identical side-by-side products on the same shelf row (e.g., 3 identical Nivea cans)
    into a single product SKU with facing_count = len(group).
    """
    if not row_boxes:
        return []
    try:
        import cv2
        import numpy as np
    except ImportError:
        return [(r, b, [b]) for r, b in row_boxes]
    img_bgr = cv2.imread(str(image_path))
    if img_bgr is None:
        return [(r, b, [b]) for r, b in row_boxes]

    sigs = [_compute_crop_signature(img_bgr, b) for _, b in row_boxes]
    groups: List[Tuple[int, List[BoundingBox], list]] = []

    for (row_idx, box), sig in zip(row_boxes, sigs):
        merged = False
        bw = box.x2 - box.x1
        bh = box.y2 - box.y1
        for g_row, g_boxes, g_sigs in groups:
            if g_row != row_idx:
                continue
            last_box = g_boxes[-1]
            # Must be spatially close horizontally (adjacent facings)
            horiz_gap = box.x1 - last_box.x2
            avg_w = ((last_box.x2 - last_box.x1) + bw) / 2.0
            if horiz_gap > avg_w * 0.75:
                continue
            # Similar dimensions
            h_ratio = min(bh, last_box.y2 - last_box.y1) / float(max(bh, last_box.y2 - last_box.y1, 1))
            w_ratio = min(bw, last_box.x2 - last_box.x1) / float(max(bw, last_box.x2 - last_box.x1, 1))
            if h_ratio < 0.72 or w_ratio < 0.65:
                continue
            # High visual similarity
            sim = float(np.dot(sig, g_sigs[-1]))
            if sim >= similarity_threshold:
                g_boxes.append(box)
                g_sigs.append(sig)
                merged = True
                break
        if not merged:
            groups.append((row_idx, [box], [sig]))

    # Choose the clearest (highest-confidence & largest) facing as representative crop
    merged_out: List[Tuple[int, BoundingBox, List[BoundingBox]]] = []
    for row_idx, g_boxes, _ in groups:
        primary = max(g_boxes, key=lambda b: b.confidence * math.sqrt(max(1, (b.x2 - b.x1) * (b.y2 - b.y1))))
        merged_out.append((row_idx, primary, g_boxes))
    return merged_out


def save_product_crops(
    image_path: Path,
    scan_id: str,
    product_id: str,
    box: BoundingBox,
) -> Tuple[str, str]:
    """
    Saves:
    1) Clean tight crop of the product (`{scan_id}_{product_id}.jpg`)
    2) Studio-ready centered white-canvas catalog card (`{scan_id}_{product_id}_studio.png`)
       with gentle shadow & subtle edge-preserving contrast enhancement.
    """
    pil_img = Image.open(image_path).convert("RGB")
    w, h = pil_img.size

    # Slight 4% padding around bounding box
    pad_x = int((box.x2 - box.x1) * 0.04)
    pad_y = int((box.y2 - box.y1) * 0.04)
    x1 = max(0, box.x1 - pad_x)
    y1 = max(0, box.y1 - pad_y)
    x2 = min(w, box.x2 + pad_x)
    y2 = min(h, box.y2 + pad_y)

    crop = pil_img.crop((x1, y1, x2, y2))
    crop_filename = f"{scan_id}_{product_id}.jpg"
    crop_buf = io.BytesIO()
    crop.save(crop_buf, format="JPEG", quality=90)
    crop_url = upload_public_crop_bytes(crop_filename, crop_buf.getvalue(), "image/jpeg")

    # Studio square card (640x640 white background with soft drop shadow & crisp product)
    canvas_size = 640
    canvas = Image.new("RGBA", (canvas_size, canvas_size), (255, 255, 255, 255))

    # Enhance contrast slightly on product crop for catalog look and scale to fill card cleanly
    enhanced = ImageOps.autocontrast(crop, cutoff=1)
    max_inner = int(canvas_size * 0.84)
    enhanced = ImageOps.contain(enhanced, (max_inner, max_inner), method=Image.Resampling.LANCZOS)

    ew, eh = enhanced.size
    ox = (canvas_size - ew) // 2
    oy = (canvas_size - eh) // 2

    # Rounded mask + soft studio shadow
    radius = min(18, ew // 10, eh // 10)
    mask = Image.new("L", (ew, eh), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, ew, eh], radius=radius, fill=255)

    shadow = Image.new("RGBA", (canvas_size, canvas_size), (0, 0, 0, 0))
    shadow_draw = ImageDraw.Draw(shadow)
    shadow_draw.rounded_rectangle(
        [ox + 4, oy + 12, ox + ew + 4, oy + eh + 12],
        radius=radius,
        fill=(15, 23, 42, 42),
    )
    shadow = shadow.filter(ImageFilter.GaussianBlur(14))
    canvas = Image.alpha_composite(canvas, shadow)

    product_rgba = enhanced.convert("RGBA")
    canvas.paste(product_rgba, (ox, oy), mask)

    studio_filename = f"{scan_id}_{product_id}_studio.png"
    studio_buf = io.BytesIO()
    canvas.convert("RGB").save(studio_buf, format="PNG")
    studio_url = upload_public_crop_bytes(studio_filename, studio_buf.getvalue(), "image/png")

    return crop_url, studio_url


def render_annotated_shelf(
    image_path: Path,
    scan_id: str,
    product_boxes: List[Tuple[int, BoundingBox]],
) -> Tuple[str, Path]:
    """
    Renders a numbered bounding-box overlay on the shelf image using pure Pillow (zero OpenCV).
    Used both for visual preview and for sending numbered context to Gemini Vision.
    """
    img = Image.open(image_path).convert("RGB")
    draw = ImageDraw.Draw(img)

    palette = [
        (59, 130, 246),   # Blue RGB
        (16, 185, 129),   # Emerald RGB
        (245, 158, 11),   # Amber RGB
        (139, 92, 246),   # Violet RGB
        (239, 72, 72),    # Rose RGB
        (6, 182, 212),    # Cyan RGB
    ]

    try:
        font = ImageFont.load_default()
    except Exception:
        font = None

    for idx, box in product_boxes:
        color = palette[(idx - 1) % len(palette)]
        draw.rectangle([box.x1, box.y1, box.x2, box.y2], outline=color, width=3)
        tag = f"#{idx}"
        tw = len(tag) * 8 + 10
        th = 18
        ty1 = max(0, box.y1 - th - 2)
        draw.rectangle([box.x1, ty1, box.x1 + tw, ty1 + th], fill=color)
        draw.text((box.x1 + 5, ty1 + 3), tag, fill=(255, 255, 255), font=font)

    out_name = f"{scan_id}_annotated.jpg"
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=88)
    raw = buf.getvalue()

    out_path = CROPS_DIR / out_name
    out_path.write_bytes(raw)
    annotated_url = upload_private_shelf_bytes(out_name, raw, "image/jpeg")
    return annotated_url, out_path
