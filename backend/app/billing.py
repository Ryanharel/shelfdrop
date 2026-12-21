from __future__ import annotations

import hashlib
import hmac
import json
import os
from datetime import datetime, timezone
from typing import Dict, List, Optional

from .db import db_add_credits, db_consume_credits, get_wallet_and_ledger

STARTER_FREE_CREDITS = 15

PRICING_PLANS: List[dict] = [
    {
        "id": "credits_100",
        "name": "Starter Pack",
        "name_en": "Starter Pack",
        "name_th": "แพ็กเกจ Starter",
        "name_he": "חבילת Starter",
        "subtitle_en": "One-time payment • Credits never expire",
        "subtitle_th": "จ่ายครั้งเดียว • เครดิตไม่มีวันหมดอายุ",
        "subtitle_he": "תשלום חד-פעמי • הקרדיטים לא פגים",
        "subtitle": "One-time payment • Credits never expire",
        "billing_type": "one_time",
        "credits": 100,
        "price_usd": 9.9,
        "price_thb": 349,
        "price_ils": 39,
        "badge": "",
        "badge_en": "",
        "badge_th": "",
        "badge_he": "",
        "features": [
            "100 product uploads to stores / CSV exports",
            "Unlimited free shelf scans — pay only when publishing",
            "Auto web packshots & bulk ±% pricing control",
            "Credits never expire",
        ],
        "features_en": [
            "100 product uploads to stores / CSV exports",
            "Unlimited free shelf scans — pay only when publishing",
            "Auto web packshots & bulk ±% pricing control",
            "Credits never expire",
        ],
        "features_th": [
            "อัปโหลดสินค้า 100 รายการไปยังร้านค้า / ไฟล์ CSV",
            "สแกนชั้นวางฟรีไม่จำกัด จ่ายเฉพาะตอนอัปโหลดขาย",
            "ดึงภาพสินค้าจากเว็บอัตโนมัติ + ปรับราคา ±% ทั้งชั้น",
            "เครดิตไม่มีวันหมดอายุ",
        ],
        "features_he": [
            "100 העלאות מוצרים לפלטפורמות / ייצוא",
            "סריקות מדף ללא הגבלה — תשלום רק בהעלאה",
            "תמונות קטלוג מהרשת ותמחור גורף ±%",
            "הקרדיטים תקפים ללא הגבלת זמן",
        ],
    },
    {
        "id": "credits_500",
        "name": "Business Pack",
        "name_en": "Business Pack",
        "name_th": "แพ็กเกจ Business",
        "name_he": "חבילת Business",
        "subtitle_en": "Best value • Only $0.07 per product",
        "subtitle_th": "คุ้มที่สุด • เฉลี่ยเพียง 2.4 บาท/สินค้า",
        "subtitle_he": "המשתלמת ביותר • 26 אג׳ למוצר",
        "subtitle": "Best value • Only $0.07 per product",
        "billing_type": "one_time",
        "credits": 500,
        "price_usd": 34.9,
        "price_thb": 1190,
        "price_ils": 129,
        "badge": "Most Popular",
        "badge_en": "Most Popular",
        "badge_th": "ยอดนิยม",
        "badge_he": "הכי פופולרי",
        "features": [
            "500 product uploads to Shopify, TikTok, Shopee, Lazada & Woo",
            "Direct 1-click API auto-publishing & batch sync",
            "Studio crops + official web catalog packshots",
            "Instant shareable social storefront (LINE & WhatsApp)",
        ],
        "features_en": [
            "500 product uploads to Shopify, TikTok, Shopee, Lazada & Woo",
            "Direct 1-click API auto-publishing & batch sync",
            "Studio crops + official web catalog packshots",
            "Instant shareable social storefront (LINE & WhatsApp)",
        ],
        "features_th": [
            "อัปโหลดสินค้า 500 รายการ (Shopee, Lazada, TikTok, Shopify)",
            "เชื่อมต่อ API อัปโหลดอัตโนมัติในคลิกเดียว",
            "ภาพสตูดิโอ + ดึงภาพแคตตาล็อกมืออาชีพจากเว็บ",
            "หน้าร้านโซเชียลพร้อมแชร์ผ่าน LINE และ TikTok",
        ],
        "features_he": [
            "500 העלאות מוצרים ל-Shopify, Woo, TikTok, Shopee ו-Lazada",
            "חיבורי API אוטומטיים והעלאה בלחיצה",
            "תמונות סטודיו + העשרה אוטומטית מהרשת",
            "חנות חברתית לשיתוף ב-LINE ובווטסאפ",
        ],
    },
    {
        "id": "pro_monthly",
        "name": "Pro Monthly",
        "name_en": "Pro Monthly",
        "name_th": "แพ็กเกจ Pro รายเดือน",
        "name_he": "מנוי Pro חודשי",
        "subtitle_en": "For high-volume sellers & retail resellers",
        "subtitle_th": "สำหรับร้านค้าที่ลงสินค้าใหม่ทุกสัปดาห์",
        "subtitle_he": "לחנויות פעילות שמעלות סחורה כל שבוע",
        "subtitle": "For high-volume sellers & retail resellers",
        "billing_type": "monthly",
        "credits": 1500,
        "price_usd": 29.9,
        "price_thb": 990,
        "price_ils": 119,
        "badge": "High Volume",
        "badge_en": "High Volume",
        "badge_th": "สำหรับร้านค้าใหญ่",
        "badge_he": "לחנויות פעילות",
        "features": [
            "1,500 product uploads every month",
            "Instant auto-publish straight from mobile camera",
            "Priority Vision AI + web packshot enrichment",
            "Cancel anytime with 1 click",
        ],
        "features_en": [
            "1,500 product uploads every month",
            "Instant auto-publish straight from mobile camera",
            "Priority Vision AI + web packshot enrichment",
            "Cancel anytime with 1 click",
        ],
        "features_th": [
            "อัปโหลดสินค้าได้ 1,500 รายการต่อเดือน",
            "ถ่ายจากมือถือแล้วอัปโหลดเข้าร้านอัตโนมัติทันที",
            "ประมวลผล Vision AI และดึงภาพสินค้าแบบเร่งด่วน",
            "ยกเลิกได้ทุกเมื่อในคลิกเดียว",
        ],
        "features_he": [
            "1,500 העלאות מוצרים מדי חודש",
            "העלאה אוטומטית מיד אחרי צילום מהטלפון",
            "עדיפות בעיבוד Vision AI ושליפת תמונות קטלוג",
            "ביטול בלחיצה בכל עת ללא התחייבות",
        ],
    },
]

PLANS_BY_ID: Dict[str, dict] = {p["id"]: p for p in PRICING_PLANS}


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def get_checkout_url_for_plan(plan_id: str, user_email: str) -> Optional[str]:
    env_map = {
        "credits_100": os.getenv("CHECKOUT_URL_CREDITS_100", "").strip(),
        "credits_500": os.getenv("CHECKOUT_URL_CREDITS_500", "").strip(),
        "pro_monthly": os.getenv("CHECKOUT_URL_PRO_MONTHLY", "").strip(),
    }
    base = env_map.get(plan_id, "")
    if not base:
        return None
    sep = "&" if "?" in base else "?"
    # Support both Stripe Payment Links (prefilled_email + client_reference_id) and Lemon Squeezy (checkout[email])
    if "stripe.com" in base.lower():
        return f"{base}{sep}prefilled_email={user_email}&client_reference_id={plan_id}"
    return f"{base}{sep}checkout[email]={user_email}"


def get_user_wallet(user_id: str) -> dict:
    balance, plan_name, ledger = get_wallet_and_ledger(user_id)
    return {
        "credits_balance": balance,
        "plan_name": plan_name,
        "is_unlimited": plan_name == "unlimited",
        "plans": PRICING_PLANS,
        "ledger": ledger,
        "live_checkout_configured": any(
            bool(os.getenv(k, "").strip())
            for k in ("CHECKOUT_URL_CREDITS_100", "CHECKOUT_URL_CREDITS_500", "CHECKOUT_URL_PRO_MONTHLY")
        ),
    }


def add_credits(user_id: str, amount: int, reason: str, ref_id: str = "", new_plan: Optional[str] = None) -> int:
    return db_add_credits(user_id=user_id, amount=amount, reason=reason, ref_id=ref_id, new_plan=new_plan)


def consume_credits(user_id: str, cost: int, reason: str, ref_id: str = "") -> tuple[bool, int]:
    """
    Atomically deducts `cost` credits if user has sufficient balance.
    Users on the `unlimited` VIP/Premium plan are never charged and always succeed.
    Returns (success, remaining_balance).
    """
    w = get_user_wallet(user_id)
    if w.get("plan_name") == "unlimited" or cost <= 0:
        return True, w["credits_balance"]
    return db_consume_credits(user_id=user_id, cost=cost, reason=reason, ref_id=ref_id)


def verify_lemonsqueezy_signature(raw_body: bytes, signature_header: str) -> bool:
    secret = os.getenv("LEMON_SQUEEZY_WEBHOOK_SECRET", "").strip()
    if not secret or not signature_header:
        return False
    digest = hmac.new(secret.encode("utf-8"), raw_body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(digest, signature_header.strip())


def verify_stripe_signature(raw_body: bytes, sig_header: str) -> bool:
    """Verifies Stripe Webhook HMAC-SHA256 signature (`t=...,v1=...`) without needing stripe SDK."""
    secret = os.getenv("STRIPE_WEBHOOK_SECRET", "").strip()
    if not secret or not sig_header:
        return False
    parts = {}
    for item in sig_header.split(","):
        if "=" in item:
            k, v = item.split("=", 1)
            parts.setdefault(k.strip(), []).append(v.strip())
    ts_list = parts.get("t") or []
    v1_list = parts.get("v1") or []
    if not ts_list or not v1_list:
        return False
    signed_payload = f"{ts_list[0]}.".encode("utf-8") + raw_body
    expected = hmac.new(secret.encode("utf-8"), signed_payload, hashlib.sha256).hexdigest()
    return any(hmac.compare_digest(expected, v1) for v1 in v1_list)
