from __future__ import annotations

import hashlib
import logging
import os
import re
import secrets
import smtplib
import uuid
from datetime import datetime, timedelta, timezone
from email.message import EmailMessage
from typing import Optional, Tuple

import httpx
from fastapi import HTTPException, Request

from .db import (
    create_session,
    delete_session,
    get_latest_active_otp,
    get_session,
    get_user_by_id,
    increment_otp_attempts,
    mark_otp_used,
    replace_otp_code,
    upsert_user,
)

logger = logging.getLogger(__name__)

SESSION_COOKIE_NAME = "shelfdrop_session"
OTP_TTL_MINUTES = 10
SESSION_TTL_DAYS = 14
GMAIL_RE = re.compile(r"^[a-z0-9._%+-]+@(gmail\.com|googlemail\.com)$")


def get_google_client_id() -> str:
    return os.getenv("GOOGLE_CLIENT_ID", "").strip()


def validate_gmail_address(raw_email: str, lang: str = "en") -> str:
    email = (raw_email or "").strip().lower()
    if not GMAIL_RE.match(email):
        msgs = {
            "en": "Please sign in with a Google Mail (@gmail.com) address only.",
            "th": "กรุณาเข้าสู่ระบบด้วยอีเมล Google (@gmail.com) เท่านั้น",
            "he": "ניתן להתחבר באמצעות כתובת מייל של Google בלבד (@gmail.com).",
        }
        raise HTTPException(status_code=400, detail=msgs.get(lang, msgs["en"]))
    return email


def _hash_otp(email: str, code: str) -> str:
    return hashlib.sha256(f"{email.lower()}:{code}:shelfdrop_otp_v1".encode("utf-8")).hexdigest()


def is_smtp_configured() -> bool:
    return bool(os.getenv("SMTP_USER", "").strip() and os.getenv("SMTP_PASS", "").replace(" ", "").strip())


def _build_otp_email_copy(code: str, lang: str) -> Tuple[str, str, str]:
    """Returns (subject, plain_text, html_body) localized for EN (US), TH (Thailand), or HE."""
    if lang == "he":
        subject = f"קוד אימות להתחברות ל-ShelfDrop AI: {code}"
        plain = (
            f"שלום,\n\nקוד האימות החד-פעמי שלך לכניסה לחשבון ShelfDrop AI הוא:\n\n"
            f"    {code}\n\n"
            f"הקוד תקף למשך {OTP_TTL_MINUTES} דקות.\n"
        )
        html = f"""
        <div dir="rtl" style="font-family:Heebo,Arial,sans-serif;max-width:480px;margin:auto;padding:24px;background:#FAF9F6;border:1px solid #E6E3DC;border-radius:14px;">
          <h2 style="color:#111315;margin-top:0;font-size:20px;">ShelfDrop AI — קוד אימות</h2>
          <p style="color:#4B525A;font-size:15px;">השתמש בקוד הבא כדי להיכנס לחשבון האישי שלך:</p>
          <div style="background:#111315;color:#FFFFFF;font-size:32px;font-weight:700;letter-spacing:8px;text-align:center;padding:16px;border-radius:10px;margin:20px 0;font-family:monospace;">
            {code}
          </div>
          <p style="color:#78808A;font-size:12px;">הקוד תקף למשך {OTP_TTL_MINUTES} דקות בלבד.</p>
        </div>
        """
        return subject, plain, html

    if lang == "th":
        subject = f"รหัสยืนยันเข้าสู่ระบบ ShelfDrop AI: {code}"
        plain = (
            f"สวัสดี,\n\nรหัสยืนยันแบบใช้ครั้งเดียวสำหรับเข้าสู่ระบบ ShelfDrop AI ของคุณคือ:\n\n"
            f"    {code}\n\n"
            f"รหัสนี้มีอายุ {OTP_TTL_MINUTES} นาที\n"
        )
        html = f"""
        <div style="font-family:'Noto Sans Thai',Arial,sans-serif;max-width:480px;margin:auto;padding:24px;background:#FAF9F6;border:1px solid #E6E3DC;border-radius:14px;">
          <h2 style="color:#111315;margin-top:0;font-size:20px;">ShelfDrop AI — รหัสยืนยันเข้าสู่ระบบ</h2>
          <p style="color:#4B525A;font-size:15px;">กรอกรหัส 6 หลักด้านล่างเพื่อเข้าสู่บัญชีร้านค้าของคุณ:</p>
          <div style="background:#111315;color:#FFFFFF;font-size:32px;font-weight:700;letter-spacing:8px;text-align:center;padding:16px;border-radius:10px;margin:20px 0;font-family:monospace;">
            {code}
          </div>
          <p style="color:#78808A;font-size:12px;">รหัสนี้ใช้ได้ภายใน {OTP_TTL_MINUTES} นาทีเท่านั้น</p>
        </div>
        """
        return subject, plain, html

    # Default: English (US / Global)
    subject = f"Your ShelfDrop AI Verification Code: {code}"
    plain = (
        f"Hello,\n\nYour one-time sign-in code for ShelfDrop AI is:\n\n"
        f"    {code}\n\n"
        f"This code expires in {OTP_TTL_MINUTES} minutes.\n"
        f"If you did not request this code, you can safely ignore this email.\n"
    )
    html = f"""
    <div style="font-family:'Plus Jakarta Sans',Arial,sans-serif;max-width:480px;margin:auto;padding:24px;background:#FAF9F6;border:1px solid #E6E3DC;border-radius:14px;">
      <h2 style="color:#111315;margin-top:0;font-size:20px;">ShelfDrop AI — Verification Code</h2>
      <p style="color:#4B525A;font-size:15px;">Enter this 6-digit code to sign in to your private seller workspace:</p>
      <div style="background:#111315;color:#FFFFFF;font-size:32px;font-weight:700;letter-spacing:8px;text-align:center;padding:16px;border-radius:10px;margin:20px 0;font-family:monospace;">
        {code}
      </div>
      <p style="color:#78808A;font-size:12px;">This code is valid for {OTP_TTL_MINUTES} minutes.</p>
    </div>
    """
    return subject, plain, html


def _send_otp_via_smtp(recipient_email: str, code: str, lang: str = "en") -> Tuple[bool, Optional[str]]:
    smtp_host = os.getenv("SMTP_HOST", "smtp.gmail.com").strip() or "smtp.gmail.com"
    smtp_port = int(os.getenv("SMTP_PORT", "587") or 587)
    smtp_user = os.getenv("SMTP_USER", "").strip()
    smtp_pass = os.getenv("SMTP_PASS", "").replace(" ", "").strip()
    from_name = os.getenv("SMTP_FROM_NAME", "ShelfDrop AI").strip()

    if not smtp_user or not smtp_pass:
        return False, "SMTP_NOT_CONFIGURED"

    subject, plain, html = _build_otp_email_copy(code, lang)

    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = f"{from_name} <{smtp_user}>"
    msg["To"] = recipient_email
    msg.set_content(plain)
    msg.add_alternative(html, subtype="html")

    try:
        with smtplib.SMTP(smtp_host, smtp_port, timeout=12) as server:
            server.starttls()
            server.login(smtp_user, smtp_pass)
            server.send_message(msg)
        return True, None
    except Exception as exc:
        logger.error("Failed to send OTP email to %s: %s", recipient_email, exc)
        return False, str(exc)


def _issue_session_for_email(email: str, display_name: Optional[str] = None) -> Tuple[dict, str]:
    now = datetime.now(timezone.utc)
    user = upsert_user(user_id=f"usr_{uuid.uuid4().hex[:10]}", email=email)
    if display_name and not user.get("display_name"):
        user["display_name"] = display_name
    token = secrets.token_urlsafe(36)
    sess_expires = (now + timedelta(days=SESSION_TTL_DAYS)).isoformat()
    create_session(token=token, user_id=user["id"], expires_at=sess_expires, created_at=now.isoformat())
    return user, token


def create_and_send_otp(raw_email: str, lang: str = "en") -> dict:
    email = validate_gmail_address(raw_email, lang=lang)
    code = f"{secrets.randbelow(900000) + 100000}"
    now = datetime.now(timezone.utc)
    expires = now + timedelta(minutes=OTP_TTL_MINUTES)

    replace_otp_code(
        email=email,
        code_hash=_hash_otp(email, code),
        expires_at=expires.isoformat(),
        created_at=now.isoformat(),
    )

    sent, err = _send_otp_via_smtp(email, code, lang=lang)
    if sent:
        sent_msgs = {
            "en": f"A 6-digit verification code was sent to {email}",
            "th": f"ส่งรหัสยืนยัน 6 หลักไปยัง {email} เรียบร้อยแล้ว",
            "he": f"קוד אימות בן 6 ספרות נשלח לכתובת {email}",
        }
        return {
            "sent": True,
            "email": email,
            "delivery": "smtp",
            "message": sent_msgs.get(lang, sent_msgs["en"]),
        }

    if err == "SMTP_NOT_CONFIGURED":
        logger.info("[DEV OTP] Gmail login code for %s is: %s", email, code)
        return {
            "sent": True,
            "email": email,
            "delivery": "dev_local",
            "dev_code": code,
            "message": f"Local dev mode (SMTP not configured): code for {email} shown below.",
        }

    raise HTTPException(
        status_code=502,
        detail=f"Failed to send email ({err}). Check SMTP settings in backend/.env.",
    )


def _otp_err(key: str, lang: str) -> str:
    table = {
        "invalid_format": {
            "en": "Please enter a valid 6-digit code.",
            "th": "กรุณากรอกรหัสยืนยัน 6 หลักให้ถูกต้อง",
            "he": "נא להזין קוד תקין בן 6 ספרות.",
        },
        "no_active": {
            "en": "No active verification code found. Please request a new code.",
            "th": "ไม่พบรหัสยืนยันที่ใช้งานได้ กรุณาขอรหัสใหม่อีกครั้ง",
            "he": "לא נמצא קוד אימות פעיל. נא לבקש קוד חדש.",
        },
        "too_many": {
            "en": "Too many incorrect attempts. Please request a new code.",
            "th": "กรอกรหัสผิดหลายครั้งเกินไป กรุณาขอรหัสใหม่",
            "he": "בוצעו יותר מדי ניסיונות שגויים. נא לבקש קוד חדש.",
        },
        "expired": {
            "en": "This verification code has expired. Please request a new code.",
            "th": "รหัสยืนยันหมดอายุแล้ว กรุณาขอรหัสใหม่อีกครั้ง",
            "he": "תוקף הקוד פג. נא ללחוץ על 'שלח קוד שוב'.",
        },
        "invalid_code": {
            "en": "Incorrect verification code. Please check your Gmail and try again.",
            "th": "รหัสยืนยันไม่ถูกต้อง กรุณาตรวจสอบใน Gmail แล้วลองอีกครั้ง",
            "he": "קוד האימות שגוי. בדוק את המייל ונסה שוב.",
        },
    }
    row = table.get(key, {})
    return row.get(lang, row.get("en", "Verification failed."))


def verify_otp_and_create_session(raw_email: str, raw_code: str, lang: str = "en") -> Tuple[dict, str]:
    email = validate_gmail_address(raw_email, lang=lang)
    code = (raw_code or "").strip()
    if not re.fullmatch(r"\d{6}", code):
        raise HTTPException(status_code=400, detail=_otp_err("invalid_format", lang))

    now = datetime.now(timezone.utc)
    row = get_latest_active_otp(email)

    if not row:
        raise HTTPException(status_code=400, detail=_otp_err("no_active", lang))

    if int(row["attempts"]) >= 5:
        mark_otp_used(int(row["id"]))
        raise HTTPException(status_code=429, detail=_otp_err("too_many", lang))

    expires_at = datetime.fromisoformat(row["expires_at"])
    if now > expires_at:
        mark_otp_used(int(row["id"]))
        raise HTTPException(status_code=400, detail=_otp_err("expired", lang))

    if _hash_otp(email, code) != row["code_hash"]:
        increment_otp_attempts(int(row["id"]), int(row["attempts"]))
        raise HTTPException(status_code=401, detail=_otp_err("invalid_code", lang))

    mark_otp_used(int(row["id"]))

    return _issue_session_for_email(email)


def verify_google_id_token_and_login(credential: str, lang: str = "en") -> Tuple[dict, str]:
    """
    Verifies a Google Identity Services (One-Tap / Continue with Google) ID token
    against Google's tokeninfo endpoint and verifies audience matches GOOGLE_CLIENT_ID.
    """
    client_id = get_google_client_id()
    if not client_id:
        raise HTTPException(
            status_code=503,
            detail="Google Sign-In is not configured yet (set GOOGLE_CLIENT_ID in backend/.env).",
        )
    if not credential or len(credential) < 20:
        raise HTTPException(status_code=400, detail="Missing Google ID token.")

    try:
        with httpx.Client(timeout=8.0) as client:
            resp = client.get(
                "https://oauth2.googleapis.com/tokeninfo",
                params={"id_token": credential},
            )
            if resp.status_code != 200:
                raise HTTPException(status_code=401, detail="Invalid or expired Google Sign-In token.")
            info = resp.json()
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Could not verify Google token: {exc}")

    if info.get("aud") != client_id:
        raise HTTPException(status_code=401, detail="Google token audience mismatch.")
    if str(info.get("email_verified", "")).lower() != "true":
        raise HTTPException(status_code=401, detail="Google email is not verified.")

    email = validate_gmail_address(info.get("email", ""), lang=lang)
    display_name = (info.get("name") or "").strip()
    return _issue_session_for_email(email, display_name=display_name)


def revoke_session(token: str) -> None:
    if not token:
        return
    delete_session(token)


def extract_session_token(request: Request) -> Optional[str]:
    auth_header = request.headers.get("Authorization", "")
    if auth_header.lower().startswith("bearer "):
        tok = auth_header[7:].strip()
        if tok:
            return tok
    cookie_tok = request.cookies.get(SESSION_COOKIE_NAME)
    if cookie_tok:
        return cookie_tok.strip()
    return None


def get_optional_user(request: Request) -> Optional[dict]:
    token = extract_session_token(request)
    if not token:
        return None
    now = datetime.now(timezone.utc)
    row = get_session(token)
    if not row:
        return None
    if now > datetime.fromisoformat(row["expires_at"]):
        delete_session(token)
        return None
    return get_user_by_id(row["user_id"])


def require_user(request: Request) -> dict:
    user = get_optional_user(request)
    if not user:
        raise HTTPException(status_code=401, detail="Authentication required.")
    return user
