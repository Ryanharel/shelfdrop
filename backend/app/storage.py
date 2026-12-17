from __future__ import annotations

import json
import threading
from typing import Dict, List, Optional

from .config import SCANS_DB_PATH, SETTINGS_PATH, get_env_gemini_key
from .models import AppSettings, ProductItem, ScanRecord

_LOCK = threading.RLock()


def load_settings() -> AppSettings:
    with _LOCK:
        if SETTINGS_PATH.exists():
            try:
                data = json.loads(SETTINGS_PATH.read_text(encoding="utf-8"))
                settings = AppSettings(**data)
            except Exception:
                settings = AppSettings()
        else:
            settings = AppSettings()

        # Fallback to environment variable if not explicitly set in settings.json
        if not settings.gemini_api_key:
            env_key = get_env_gemini_key()
            if env_key:
                settings.gemini_api_key = env_key
        return settings


def save_settings(settings: AppSettings) -> AppSettings:
    with _LOCK:
        SETTINGS_PATH.write_text(
            settings.model_dump_json(indent=2),
            encoding="utf-8",
        )
        return settings


def _load_scans_map() -> Dict[str, dict]:
    if not SCANS_DB_PATH.exists():
        return {}
    try:
        raw = json.loads(SCANS_DB_PATH.read_text(encoding="utf-8"))
        if isinstance(raw, dict):
            return raw
    except Exception:
        pass
    return {}


def _save_scans_map(data: Dict[str, dict]) -> None:
    SCANS_DB_PATH.write_text(
        json.dumps(data, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )


def save_scan(scan: ScanRecord) -> ScanRecord:
    with _LOCK:
        data = _load_scans_map()
        scan.product_count = len(scan.products)
        data[scan.id] = scan.model_dump()
        _save_scans_map(data)
        return scan


def list_scans() -> List[ScanRecord]:
    with _LOCK:
        data = _load_scans_map()
        scans = []
        for item in data.values():
            try:
                scans.append(ScanRecord(**item))
            except Exception:
                continue
        scans.sort(key=lambda s: s.created_at, reverse=True)
        return scans


def get_scan(scan_id: str) -> Optional[ScanRecord]:
    with _LOCK:
        data = _load_scans_map()
        raw = data.get(scan_id)
        if not raw:
            return None
        return ScanRecord(**raw)


def delete_scan(scan_id: str) -> bool:
    with _LOCK:
        data = _load_scans_map()
        if scan_id in data:
            del data[scan_id]
            _save_scans_map(data)
            return True
        return False


def find_product(product_id: str) -> Optional[tuple[ScanRecord, ProductItem]]:
    with _LOCK:
        for scan in list_scans():
            for product in scan.products:
                if product.id == product_id:
                    return scan, product
    return None
