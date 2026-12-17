from __future__ import annotations

import os
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
SAMPLES_DIR = BASE_DIR / "data" / "samples"

# On Vercel Serverless (/var/task is read-only), write ephemeral scratch files under /tmp
if os.getenv("VERCEL") or os.getenv("VERCEL_ENV"):
    DATA_DIR = Path("/tmp/shelfdrop_data")
else:
    DATA_DIR = BASE_DIR / "data"

UPLOADS_DIR = DATA_DIR / "uploads"
CROPS_DIR = DATA_DIR / "crops"
SCANS_DB_PATH = DATA_DIR / "scans.json"
SETTINGS_PATH = DATA_DIR / "settings.json"

for d in (DATA_DIR, UPLOADS_DIR, CROPS_DIR):
    d.mkdir(parents=True, exist_ok=True)
if not (os.getenv("VERCEL") or os.getenv("VERCEL_ENV")):
    SAMPLES_DIR.mkdir(parents=True, exist_ok=True)

load_dotenv(BASE_DIR / ".env")


def get_supabase_config() -> tuple[str, str]:
    url = (os.getenv("SUPABASE_URL") or "").strip().rstrip("/")
    key = (os.getenv("SUPABASE_SERVICE_ROLE_KEY") or "").strip()
    return url, key


def is_supabase_enabled() -> bool:
    url, key = get_supabase_config()
    return bool(url and key)

# Default YOLO-World open-vocabulary retail classes tuned for dense store shelves
RETAIL_PRODUCT_CLASSES = [
    "bottle",
    "can",
    "jar",
    "tube",
    "box",
    "pouch",
    "packet",
    "sachet",
    "container",
    "deodorant",
    "cosmetics",
    "shampoo",
    "product",
]

PRICE_TAG_CLASSES = [
    "yellow price tag",
    "shelf price label",
]

# Default exchange rates to target currencies from THB (Thai Baht)
EXCHANGE_RATES_FROM_THB = {
    "ILS": 0.11,
    "USD": 0.03,
    "EUR": 0.028,
    "THB": 1.0,
}

KNOWN_BRANDS = [
    "NIVEA MEN", "NIVEA", "AXE", "REXONA", "GARNIER MEN", "GARNIER",
    "GATSBY", "TAFT", "SCHWARZKOPF", "GILLETTE", "BIC", "TROS",
    "VASELINE MEN", "VASELINE", "KHAOKHO", "MAYBELLINE", "SRICHAND",
    "CLEAR NOSE", "SMOOTH E", "ROJUKISS", "MEDIHEAL", "CATHY DOLL",
    "GRAVICH", "PROTEX", "SNAKE BRAND", "JABS", "S2S", "LOREAL",
    "DOVE", "PANTENE", "HEAD & SHOULDERS", "OLD SPICE", "COLGATE",
    "BANANA BOAT", "CITRA", "POND'S", "PONDS", "CETAPHIL", "CERAVE",
    "MIZUMI", "HER HYNESS", "BK ACNE", "PLANTNERY", "CHARMISS",
    "LIFEFORD", "DCASH", "EXIT", "TWELVE PLUS", "EVERSENSE",
]


def get_env_gemini_key() -> str:
    return (
        os.getenv("GEMINI_API_KEY")
        or os.getenv("GOOGLE_API_KEY")
        or ""
    ).strip()


def get_env_serpapi_key() -> str:
    return os.getenv("SERPAPI_API_KEY", "").strip()
