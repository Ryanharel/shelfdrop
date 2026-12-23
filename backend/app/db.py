from __future__ import annotations

import json
import logging
import re as _re
import sqlite3
import threading
import uuid as _uuid
from contextlib import contextmanager
from datetime import datetime, timezone
from typing import Any, Dict, Iterator, List, Optional, Tuple

import httpx

from .config import (
    DATA_DIR,
    get_env_gemini_key,
    get_env_serpapi_key,
    get_supabase_config,
    is_supabase_enabled,
)
from .models import AppSettings, ProductItem, ScanRecord, UserIntegrations

logger = logging.getLogger(__name__)

DB_PATH = DATA_DIR / "shelfdrop.db"
_DB_LOCK = threading.RLock()


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


# ---------------------------------------------------------------------------
# Supabase PostgREST transport (used when SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY are set)
# ---------------------------------------------------------------------------

def _sb_headers(prefer: Optional[str] = None) -> Dict[str, str]:
    _, key = get_supabase_config()
    h = {
        "apikey": key,
        "Authorization": f"Bearer {key}",
        "Content-Type": "application/json",
    }
    if prefer:
        h["Prefer"] = prefer
    return h


def _sb_req(
    method: str,
    path: str,
    params: Optional[Dict[str, str]] = None,
    json_body: Any = None,
    prefer: Optional[str] = None,
) -> Any:
    sb_url, _ = get_supabase_config()
    url = f"{sb_url}/rest/v1/{path.lstrip('/')}"
    with httpx.Client(timeout=15.0) as client:
        resp = client.request(
            method=method,
            url=url,
            params=params,
            json=json_body,
            headers=_sb_headers(prefer=prefer),
        )
    if resp.status_code >= 400:
        logger.error("Supabase REST error %s %s -> %s: %s", method, path, resp.status_code, resp.text[:300])
        raise RuntimeError(f"Supabase error ({resp.status_code}): {resp.text[:200]}")
    if not resp.content:
        return None
    try:
        return resp.json()
    except Exception:
        return None


# ---------------------------------------------------------------------------
# Local SQLite transport (used automatically for local dev when Supabase is not configured)
# ---------------------------------------------------------------------------

@contextmanager
def get_conn() -> Iterator[sqlite3.Connection]:
    with _DB_LOCK:
        conn = sqlite3.connect(str(DB_PATH), check_same_thread=False)
        conn.row_factory = sqlite3.Row
        try:
            yield conn
            conn.commit()
        finally:
            conn.close()


def init_db() -> None:
    if is_supabase_enabled():
        # Tables, indexes, RLS, and RPCs live in Supabase Postgres (supabase/schema.sql)
        return
    with get_conn() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                id TEXT PRIMARY KEY,
                email TEXT UNIQUE NOT NULL,
                display_name TEXT NOT NULL DEFAULT '',
                credits_balance INTEGER NOT NULL DEFAULT 15,
                plan_name TEXT NOT NULL DEFAULT 'free',
                created_at TEXT NOT NULL,
                last_login_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS credit_ledger (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id TEXT NOT NULL,
                delta INTEGER NOT NULL,
                reason TEXT NOT NULL,
                ref_id TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            );
            CREATE INDEX IF NOT EXISTS idx_ledger_user ON credit_ledger(user_id, id DESC);

            CREATE TABLE IF NOT EXISTS otp_codes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                email TEXT NOT NULL,
                code_hash TEXT NOT NULL,
                expires_at TEXT NOT NULL,
                attempts INTEGER NOT NULL DEFAULT 0,
                used INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_otp_email ON otp_codes(email);

            CREATE TABLE IF NOT EXISTS sessions (
                token TEXT PRIMARY KEY,
                user_id TEXT NOT NULL,
                expires_at TEXT NOT NULL,
                created_at TEXT NOT NULL,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            );
            CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

            CREATE TABLE IF NOT EXISTS user_settings (
                user_id TEXT PRIMARY KEY,
                settings_json TEXT NOT NULL,
                integrations_json TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS scans (
                id TEXT PRIMARY KEY,
                user_id TEXT NOT NULL,
                created_at TEXT NOT NULL,
                data_json TEXT NOT NULL,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            );
            CREATE INDEX IF NOT EXISTS idx_scans_user ON scans(user_id, created_at DESC);

            CREATE TABLE IF NOT EXISTS oauth_states (
                state TEXT PRIMARY KEY,
                user_id TEXT NOT NULL,
                provider TEXT NOT NULL,
                shop_domain TEXT NOT NULL DEFAULT '',
                expires_at TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS store_profiles (
                user_id TEXT PRIMARY KEY,
                store_slug TEXT UNIQUE NOT NULL,
                store_name TEXT NOT NULL DEFAULT 'My ShelfDrop Store',
                tagline TEXT NOT NULL DEFAULT 'Curated retail finds • Fast shipping',
                whatsapp_number TEXT NOT NULL DEFAULT '',
                line_id TEXT NOT NULL DEFAULT '',
                promptpay_id TEXT NOT NULL DEFAULT '',
                stripe_payment_link TEXT NOT NULL DEFAULT '',
                currency TEXT NOT NULL DEFAULT 'USD',
                updated_at TEXT NOT NULL,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS product_enrichment_cache (
                cache_key TEXT PRIMARY KEY,
                query_norm TEXT NOT NULL,
                lang TEXT NOT NULL DEFAULT 'en',
                payload_json TEXT NOT NULL,
                hit_count INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL,
                expires_at TEXT NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_enrich_cache_expires ON product_enrichment_cache(expires_at);
            CREATE UNIQUE INDEX IF NOT EXISTS idx_store_slug ON store_profiles(store_slug);

            CREATE TABLE IF NOT EXISTS orders (
                id TEXT PRIMARY KEY,
                seller_user_id TEXT NOT NULL,
                store_slug TEXT NOT NULL,
                buyer_name TEXT NOT NULL,
                buyer_contact TEXT NOT NULL,
                buyer_address TEXT NOT NULL DEFAULT '',
                payment_method TEXT NOT NULL DEFAULT 'whatsapp_line',
                items_json TEXT NOT NULL,
                total_amount REAL NOT NULL DEFAULT 0.0,
                currency TEXT NOT NULL DEFAULT 'USD',
                status TEXT NOT NULL DEFAULT 'new',
                note TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL,
                FOREIGN KEY (seller_user_id) REFERENCES users(id) ON DELETE CASCADE
            );
            CREATE INDEX IF NOT EXISTS idx_orders_seller ON orders(seller_user_id, created_at DESC);
            """
        )
        cols = {r["name"] for r in conn.execute("PRAGMA table_info(users)").fetchall()}
        if "credits_balance" not in cols:
            conn.execute("ALTER TABLE users ADD COLUMN credits_balance INTEGER NOT NULL DEFAULT 15")
        if "plan_name" not in cols:
            conn.execute("ALTER TABLE users ADD COLUMN plan_name TEXT NOT NULL DEFAULT 'free'")


# ---------------------------------------------------------------------------
# Users
# ---------------------------------------------------------------------------

def get_user_by_email(email: str) -> Optional[dict]:
    email_low = email.lower()
    if is_supabase_enabled():
        rows = _sb_req("GET", "users", params={"email": f"eq.{email_low}", "limit": "1"})
        return rows[0] if rows else None
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM users WHERE email = ?", (email_low,)).fetchone()
        return dict(row) if row else None


def get_user_by_id(user_id: str) -> Optional[dict]:
    if is_supabase_enabled():
        rows = _sb_req("GET", "users", params={"id": f"eq.{user_id}", "limit": "1"})
        return rows[0] if rows else None
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        return dict(row) if row else None


def upsert_user(user_id: str, email: str) -> dict:
    now = _utc_now()
    email_low = email.lower()
    existing = get_user_by_email(email_low)

    if is_supabase_enabled():
        if existing:
            _sb_req("PATCH", "users", params={"id": f"eq.{existing['id']}"}, json_body={"last_login_at": now})
            existing["last_login_at"] = now
            return existing
        display_name = email_low.split("@")[0]
        new_user = {
            "id": user_id,
            "email": email_low,
            "display_name": display_name,
            "credits_balance": 15,
            "plan_name": "free",
            "created_at": now,
            "last_login_at": now,
        }
        _sb_req("POST", "users", json_body=new_user, prefer="return=minimal")
        _sb_req(
            "POST",
            "credit_ledger",
            json_body={
                "user_id": user_id,
                "delta": 15,
                "reason": "Welcome bonus — 15 free starter credits",
                "ref_id": "welcome_bonus",
                "created_at": now,
            },
            prefer="return=minimal",
        )
        return new_user

    with get_conn() as conn:
        if existing:
            conn.execute(
                "UPDATE users SET last_login_at = ? WHERE id = ?",
                (now, existing["id"]),
            )
            existing["last_login_at"] = now
            return existing
        display_name = email_low.split("@")[0]
        conn.execute(
            """
            INSERT INTO users (id, email, display_name, credits_balance, plan_name, created_at, last_login_at)
            VALUES (?, ?, ?, 15, 'free', ?, ?)
            """,
            (user_id, email_low, display_name, now, now),
        )
        conn.execute(
            """
            INSERT INTO credit_ledger (user_id, delta, reason, ref_id, created_at)
            VALUES (?, 15, 'Welcome bonus — 15 free starter credits', 'welcome_bonus', ?)
            """,
            (user_id, now),
        )
        return {
            "id": user_id,
            "email": email_low,
            "display_name": display_name,
            "credits_balance": 15,
            "plan_name": "free",
            "created_at": now,
            "last_login_at": now,
        }


# ---------------------------------------------------------------------------
# Auth: OTP Codes & Sessions
# ---------------------------------------------------------------------------

def create_session(token: str, user_id: str, expires_at: str, created_at: str) -> None:
    if is_supabase_enabled():
        _sb_req(
            "POST",
            "sessions",
            json_body={
                "token": token,
                "user_id": user_id,
                "expires_at": expires_at,
                "created_at": created_at,
            },
            prefer="return=minimal",
        )
        return
    with get_conn() as conn:
        conn.execute(
            "INSERT INTO sessions (token, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)",
            (token, user_id, expires_at, created_at),
        )


def get_session(token: str) -> Optional[dict]:
    if is_supabase_enabled():
        rows = _sb_req("GET", "sessions", params={"token": f"eq.{token}", "limit": "1"})
        return rows[0] if rows else None
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM sessions WHERE token = ?", (token,)).fetchone()
        return dict(row) if row else None


def delete_session(token: str) -> None:
    if is_supabase_enabled():
        _sb_req("DELETE", "sessions", params={"token": f"eq.{token}"})
        return
    with get_conn() as conn:
        conn.execute("DELETE FROM sessions WHERE token = ?", (token,))


def replace_otp_code(email: str, code_hash: str, expires_at: str, created_at: str) -> None:
    email_low = email.lower()
    if is_supabase_enabled():
        _sb_req("PATCH", "otp_codes", params={"email": f"eq.{email_low}", "used": "eq.0"}, json_body={"used": 1})
        _sb_req(
            "POST",
            "otp_codes",
            json_body={
                "email": email_low,
                "code_hash": code_hash,
                "expires_at": expires_at,
                "attempts": 0,
                "used": 0,
                "created_at": created_at,
            },
            prefer="return=minimal",
        )
        return
    with get_conn() as conn:
        conn.execute("UPDATE otp_codes SET used = 1 WHERE email = ? AND used = 0", (email_low,))
        conn.execute(
            """
            INSERT INTO otp_codes (email, code_hash, expires_at, attempts, used, created_at)
            VALUES (?, ?, ?, 0, 0, ?)
            """,
            (email_low, code_hash, expires_at, created_at),
        )


def get_latest_active_otp(email: str) -> Optional[dict]:
    email_low = email.lower()
    if is_supabase_enabled():
        rows = _sb_req(
            "GET",
            "otp_codes",
            params={"email": f"eq.{email_low}", "used": "eq.0", "order": "id.desc", "limit": "1"},
        )
        return rows[0] if rows else None
    with get_conn() as conn:
        row = conn.execute(
            "SELECT * FROM otp_codes WHERE email = ? AND used = 0 ORDER BY id DESC LIMIT 1",
            (email_low,),
        ).fetchone()
        return dict(row) if row else None


def mark_otp_used(otp_id: int) -> None:
    if is_supabase_enabled():
        _sb_req("PATCH", "otp_codes", params={"id": f"eq.{otp_id}"}, json_body={"used": 1})
        return
    with get_conn() as conn:
        conn.execute("UPDATE otp_codes SET used = 1 WHERE id = ?", (otp_id,))


def increment_otp_attempts(otp_id: int, current_attempts: int) -> None:
    if is_supabase_enabled():
        _sb_req(
            "PATCH",
            "otp_codes",
            params={"id": f"eq.{otp_id}"},
            json_body={"attempts": int(current_attempts) + 1},
        )
        return
    with get_conn() as conn:
        conn.execute("UPDATE otp_codes SET attempts = attempts + 1 WHERE id = ?", (otp_id,))


# ---------------------------------------------------------------------------
# OAuth States (Shopify 1-Click)
# ---------------------------------------------------------------------------

def save_oauth_state(state: str, user_id: str, provider: str, shop_domain: str, expires_at: str, created_at: str) -> None:
    if is_supabase_enabled():
        _sb_req(
            "POST",
            "oauth_states",
            json_body={
                "state": state,
                "user_id": user_id,
                "provider": provider,
                "shop_domain": shop_domain,
                "expires_at": expires_at,
                "created_at": created_at,
            },
            prefer="return=minimal",
        )
        return
    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO oauth_states (state, user_id, provider, shop_domain, expires_at, created_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (state, user_id, provider, shop_domain, expires_at, created_at),
        )


def pop_oauth_state(state: str, provider: str) -> Optional[dict]:
    if is_supabase_enabled():
        rows = _sb_req(
            "GET",
            "oauth_states",
            params={"state": f"eq.{state}", "provider": f"eq.{provider}", "limit": "1"},
        )
        if not rows:
            return None
        _sb_req("DELETE", "oauth_states", params={"state": f"eq.{state}"})
        return rows[0]
    with get_conn() as conn:
        row = conn.execute(
            "SELECT * FROM oauth_states WHERE state = ? AND provider = ?",
            (state, provider),
        ).fetchone()
        if not row:
            return None
        conn.execute("DELETE FROM oauth_states WHERE state = ?", (state,))
        return dict(row)


# ---------------------------------------------------------------------------
# Billing & Atomic Credits
# ---------------------------------------------------------------------------

def get_wallet_and_ledger(user_id: str) -> Tuple[int, str, List[dict]]:
    if is_supabase_enabled():
        u_rows = _sb_req(
            "GET",
            "users",
            params={"id": f"eq.{user_id}", "select": "credits_balance,plan_name", "limit": "1"},
        )
        l_rows = _sb_req(
            "GET",
            "credit_ledger",
            params={
                "user_id": f"eq.{user_id}",
                "select": "id,delta,reason,ref_id,created_at",
                "order": "id.desc",
                "limit": "20",
            },
        )
        bal = int(u_rows[0]["credits_balance"]) if u_rows else 0
        plan = str(u_rows[0]["plan_name"]) if u_rows else "free"
        return bal, plan, list(l_rows or [])

    with get_conn() as conn:
        row = conn.execute("SELECT credits_balance, plan_name FROM users WHERE id = ?", (user_id,)).fetchone()
        ledger_rows = conn.execute(
            "SELECT id, delta, reason, ref_id, created_at FROM credit_ledger WHERE user_id = ? ORDER BY id DESC LIMIT 20",
            (user_id,),
        ).fetchall()
    balance = int(row["credits_balance"]) if row else 0
    plan_name = str(row["plan_name"]) if row else "free"
    return balance, plan_name, [dict(r) for r in ledger_rows]


def db_add_credits(user_id: str, amount: int, reason: str, ref_id: str = "", new_plan: Optional[str] = None) -> int:
    now = _utc_now()
    if is_supabase_enabled():
        res = _sb_req(
            "POST",
            "rpc/add_user_credits",
            json_body={
                "p_user_id": user_id,
                "p_amount": int(amount),
                "p_reason": reason,
                "p_ref_id": ref_id,
                "p_new_plan": new_plan,
                "p_now": now,
            },
        )
        return int(res or 0)

    with get_conn() as conn:
        if new_plan:
            conn.execute(
                "UPDATE users SET credits_balance = credits_balance + ?, plan_name = ? WHERE id = ?",
                (amount, new_plan, user_id),
            )
        else:
            conn.execute(
                "UPDATE users SET credits_balance = credits_balance + ? WHERE id = ?",
                (amount, user_id),
            )
        conn.execute(
            "INSERT INTO credit_ledger (user_id, delta, reason, ref_id, created_at) VALUES (?, ?, ?, ?, ?)",
            (user_id, amount, reason, ref_id, now),
        )
        row = conn.execute("SELECT credits_balance FROM users WHERE id = ?", (user_id,)).fetchone()
    return int(row["credits_balance"]) if row else 0


def db_consume_credits(user_id: str, cost: int, reason: str, ref_id: str = "") -> Tuple[bool, int]:
    now = _utc_now()
    if is_supabase_enabled():
        rows = _sb_req(
            "POST",
            "rpc/consume_user_credits",
            json_body={
                "p_user_id": user_id,
                "p_cost": int(cost),
                "p_reason": reason,
                "p_ref_id": ref_id,
                "p_now": now,
            },
        )
        if rows and isinstance(rows, list):
            first = rows[0]
            return bool(first.get("ok")), int(first.get("remaining_balance", 0))
        return False, 0

    with get_conn() as conn:
        row = conn.execute("SELECT credits_balance FROM users WHERE id = ?", (user_id,)).fetchone()
        balance = int(row["credits_balance"]) if row else 0
        if cost <= 0:
            return True, balance
        if balance < cost:
            return False, balance
        new_balance = balance - cost
        conn.execute("UPDATE users SET credits_balance = ? WHERE id = ?", (new_balance, user_id))
        conn.execute(
            "INSERT INTO credit_ledger (user_id, delta, reason, ref_id, created_at) VALUES (?, ?, ?, ?, ?)",
            (user_id, -cost, reason, ref_id, now),
        )
    return True, new_balance


# ---------------------------------------------------------------------------
# Settings & Integrations (strictly per user)
# ---------------------------------------------------------------------------

def _get_user_settings_row(user_id: str) -> Optional[dict]:
    if is_supabase_enabled():
        rows = _sb_req("GET", "user_settings", params={"user_id": f"eq.{user_id}", "limit": "1"})
        return rows[0] if rows else None
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM user_settings WHERE user_id = ?", (user_id,)).fetchone()
        return dict(row) if row else None


def load_user_settings(user_id: str) -> AppSettings:
    row = _get_user_settings_row(user_id)
    if row:
        try:
            settings = AppSettings(**json.loads(row["settings_json"]))
        except Exception:
            settings = AppSettings()
    else:
        settings = AppSettings()

    if settings.gemini_model in ("gemini-2.5-flash", "gemini-2.5-pro", "gemini-3.5-flash", ""):
        settings.gemini_model = "gemini-3.1-flash-lite"
    if not settings.gemini_api_key:
        env_key = get_env_gemini_key()
        if env_key:
            settings.gemini_api_key = env_key
    return settings


def load_user_integrations(user_id: str) -> UserIntegrations:
    row = _get_user_settings_row(user_id)
    if row:
        try:
            integ = UserIntegrations(**json.loads(row["integrations_json"]))
        except Exception:
            integ = UserIntegrations()
    else:
        integ = UserIntegrations()

    if integ.gemini_model in ("gemini-2.5-flash", "gemini-2.5-pro", "gemini-3.5-flash", ""):
        integ.gemini_model = "gemini-3.1-flash-lite"
    if not integ.gemini_api_key:
        settings = load_user_settings(user_id)
        if settings.gemini_api_key:
            integ.gemini_api_key = settings.gemini_api_key
    if not integ.serpapi_api_key:
        env_serp = get_env_serpapi_key()
        if env_serp:
            integ.serpapi_api_key = env_serp
    return integ


def save_user_config(
    user_id: str,
    settings: Optional[AppSettings] = None,
    integrations: Optional[UserIntegrations] = None,
) -> Tuple[AppSettings, UserIntegrations]:
    cur_settings = settings or load_user_settings(user_id)
    cur_integ = integrations or load_user_integrations(user_id)

    if integrations is not None:
        cur_settings.gemini_api_key = cur_integ.gemini_api_key
        cur_settings.gemini_model = cur_integ.gemini_model
    elif settings is not None:
        cur_integ.gemini_api_key = cur_settings.gemini_api_key
        cur_integ.gemini_model = cur_settings.gemini_model

    now = _utc_now()
    if is_supabase_enabled():
        _sb_req(
            "POST",
            "user_settings",
            params={"on_conflict": "user_id"},
            json_body={
                "user_id": user_id,
                "settings_json": cur_settings.model_dump_json(),
                "integrations_json": cur_integ.model_dump_json(),
                "updated_at": now,
            },
            prefer="resolution=merge-duplicates,return=minimal",
        )
        return cur_settings, cur_integ

    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO user_settings (user_id, settings_json, integrations_json, updated_at)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(user_id) DO UPDATE SET
                settings_json = excluded.settings_json,
                integrations_json = excluded.integrations_json,
                updated_at = excluded.updated_at
            """,
            (
                user_id,
                cur_settings.model_dump_json(),
                cur_integ.model_dump_json(),
                now,
            ),
        )
    return cur_settings, cur_integ


# ---------------------------------------------------------------------------
# Scans (strictly isolated by user_id)
# ---------------------------------------------------------------------------

def save_user_scan(user_id: str, scan: ScanRecord) -> ScanRecord:
    scan.user_id = user_id
    scan.product_count = len(scan.products)
    payload_str = scan.model_dump_json()

    if is_supabase_enabled():
        # Update only if owned by user_id; otherwise insert new row
        updated = _sb_req(
            "PATCH",
            "scans",
            params={"id": f"eq.{scan.id}", "user_id": f"eq.{user_id}"},
            json_body={"data_json": payload_str},
            prefer="return=representation",
        )
        if not updated:
            _sb_req(
                "POST",
                "scans",
                json_body={
                    "id": scan.id,
                    "user_id": user_id,
                    "created_at": scan.created_at,
                    "data_json": payload_str,
                },
                prefer="return=minimal",
            )
        return scan

    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO scans (id, user_id, created_at, data_json)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
                data_json = excluded.data_json
            WHERE scans.user_id = excluded.user_id
            """,
            (scan.id, user_id, scan.created_at, payload_str),
        )
    return scan


def list_user_scans(user_id: str) -> List[ScanRecord]:
    if is_supabase_enabled():
        rows = _sb_req(
            "GET",
            "scans",
            params={"user_id": f"eq.{user_id}", "select": "data_json", "order": "created_at.desc"},
        )
    else:
        with get_conn() as conn:
            rows = conn.execute(
                "SELECT data_json FROM scans WHERE user_id = ? ORDER BY created_at DESC",
                (user_id,),
            ).fetchall()

    scans: List[ScanRecord] = []
    for r in rows or []:
        try:
            scans.append(ScanRecord(**json.loads(r["data_json"])))
        except Exception:
            continue
    return scans


def get_user_scan(user_id: str, scan_id: str) -> Optional[ScanRecord]:
    if is_supabase_enabled():
        rows = _sb_req(
            "GET",
            "scans",
            params={"id": f"eq.{scan_id}", "user_id": f"eq.{user_id}", "select": "data_json", "limit": "1"},
        )
        row = rows[0] if rows else None
    else:
        with get_conn() as conn:
            row = conn.execute(
                "SELECT data_json FROM scans WHERE id = ? AND user_id = ?",
                (scan_id, user_id),
            ).fetchone()
    if not row:
        return None
    return ScanRecord(**json.loads(row["data_json"]))


def get_public_scan(scan_id: str) -> Optional[ScanRecord]:
    """Read-only lookup for public shareable storefront links (/store/{id})."""
    if is_supabase_enabled():
        rows = _sb_req("GET", "scans", params={"id": f"eq.{scan_id}", "select": "data_json", "limit": "1"})
        row = rows[0] if rows else None
    else:
        with get_conn() as conn:
            row = conn.execute("SELECT data_json FROM scans WHERE id = ?", (scan_id,)).fetchone()
    if not row:
        return None
    return ScanRecord(**json.loads(row["data_json"]))


def delete_user_scan(user_id: str, scan_id: str) -> bool:
    if is_supabase_enabled():
        deleted = _sb_req(
            "DELETE",
            "scans",
            params={"id": f"eq.{scan_id}", "user_id": f"eq.{user_id}"},
            prefer="return=representation",
        )
        return bool(deleted)
    with get_conn() as conn:
        cur = conn.execute("DELETE FROM scans WHERE id = ? AND user_id = ?", (scan_id, user_id))
        return cur.rowcount > 0


def find_user_product(user_id: str, product_id: str) -> Optional[Tuple[ScanRecord, ProductItem]]:
    for scan in list_user_scans(user_id):
        for p in scan.products:
            if p.id == product_id:
                return scan, p
    return None


def find_public_product(product_id: str) -> Optional[Tuple[ScanRecord, ProductItem]]:
    """Read-only lookup for public shareable product links (/p/{id})."""
    if is_supabase_enabled():
        rows = _sb_req("GET", "scans", params={"select": "data_json", "order": "created_at.desc", "limit": "200"})
    else:
        with get_conn() as conn:
            rows = conn.execute("SELECT data_json FROM scans ORDER BY created_at DESC").fetchall()
    for r in rows or []:
        try:
            scan = ScanRecord(**json.loads(r["data_json"]))
        except Exception:
            continue
        for p in scan.products:
            if p.id == product_id and p.published:
                return scan, p
    return None


# ---------------------------------------------------------------------------
# Instant Storefront Profiles & Incoming Orders (per seller)
# ---------------------------------------------------------------------------

def _clean_slug(raw: str, fallback: str) -> str:
    slug = _re.sub(r"[^a-z0-9]+", "-", (raw or "").lower()).strip("-")
    return slug[:40] or fallback


def get_store_profile_by_slug(slug: str) -> Optional[dict]:
    clean = (slug or "").strip().lower()
    if is_supabase_enabled():
        rows = _sb_req("GET", "store_profiles", params={"store_slug": f"eq.{clean}", "limit": "1"})
        return rows[0] if rows else None
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM store_profiles WHERE store_slug = ?", (clean,)).fetchone()
        return dict(row) if row else None


def get_or_create_store_profile(user: dict) -> dict:
    user_id = user["id"]
    if is_supabase_enabled():
        rows = _sb_req("GET", "store_profiles", params={"user_id": f"eq.{user_id}", "limit": "1"})
        if rows:
            return rows[0]
        base_name = (user.get("display_name") or user.get("email", "shop").split("@")[0]).strip()
        base_slug = _clean_slug(base_name, f"shop-{user_id[-6:]}")
        slug = base_slug
        suffix = 1
        while get_store_profile_by_slug(slug):
            slug = f"{base_slug}-{suffix}"
            suffix += 1
        now = _utc_now()
        profile = {
            "user_id": user_id,
            "store_slug": slug,
            "store_name": f"{base_name.title()} Store",
            "tagline": "Curated retail finds • Direct order",
            "whatsapp_number": "",
            "line_id": "",
            "promptpay_id": "",
            "stripe_payment_link": "",
            "currency": "USD",
            "updated_at": now,
        }
        _sb_req("POST", "store_profiles", json_body=profile, prefer="return=minimal")
        return profile

    with get_conn() as conn:
        row = conn.execute("SELECT * FROM store_profiles WHERE user_id = ?", (user_id,)).fetchone()
        if row:
            return dict(row)

        base_name = (user.get("display_name") or user.get("email", "shop").split("@")[0]).strip()
        base_slug = _clean_slug(base_name, f"shop-{user_id[-6:]}")
        slug = base_slug
        suffix = 1
        while conn.execute("SELECT 1 FROM store_profiles WHERE store_slug = ?", (slug,)).fetchone():
            slug = f"{base_slug}-{suffix}"
            suffix += 1

        now = _utc_now()
        store_name = f"{base_name.title()} Store"
        conn.execute(
            """
            INSERT INTO store_profiles (
                user_id, store_slug, store_name, tagline,
                whatsapp_number, line_id, promptpay_id, stripe_payment_link, currency, updated_at
            ) VALUES (?, ?, ?, ?, '', '', '', '', 'USD', ?)
            """,
            (user_id, slug, store_name, "Curated retail finds • Direct order", now),
        )
        return dict(conn.execute("SELECT * FROM store_profiles WHERE user_id = ?", (user_id,)).fetchone())


def update_store_profile(user: dict, updates: dict) -> dict:
    current = get_or_create_store_profile(user)
    user_id = user["id"]
    new_slug = current["store_slug"]
    if "store_slug" in updates and updates["store_slug"] is not None:
        candidate = _clean_slug(str(updates["store_slug"]), current["store_slug"])
        existing_slug = get_store_profile_by_slug(candidate)
        if existing_slug and existing_slug["user_id"] != user_id:
            raise ValueError("Store URL slug is already taken by another seller.")
        new_slug = candidate

    merged = {
        "store_slug": new_slug,
        "store_name": str(updates.get("store_name", current["store_name"]) or current["store_name"]).strip(),
        "tagline": str(updates.get("tagline", current["tagline"]) if updates.get("tagline") is not None else current["tagline"]).strip(),
        "whatsapp_number": str(updates.get("whatsapp_number", current["whatsapp_number"]) if updates.get("whatsapp_number") is not None else current["whatsapp_number"]).strip(),
        "line_id": str(updates.get("line_id", current["line_id"]) if updates.get("line_id") is not None else current["line_id"]).strip(),
        "promptpay_id": str(updates.get("promptpay_id", current["promptpay_id"]) if updates.get("promptpay_id") is not None else current["promptpay_id"]).strip(),
        "stripe_payment_link": str(updates.get("stripe_payment_link", current["stripe_payment_link"]) if updates.get("stripe_payment_link") is not None else current["stripe_payment_link"]).strip(),
        "currency": str(updates.get("currency", current["currency"]) or current["currency"]).strip().upper(),
        "updated_at": _utc_now(),
    }

    if is_supabase_enabled():
        rows = _sb_req(
            "PATCH",
            "store_profiles",
            params={"user_id": f"eq.{user_id}"},
            json_body=merged,
            prefer="return=representation",
        )
        return rows[0] if rows else {**current, **merged}

    with get_conn() as conn:
        conn.execute(
            """
            UPDATE store_profiles SET
                store_slug = ?, store_name = ?, tagline = ?,
                whatsapp_number = ?, line_id = ?, promptpay_id = ?,
                stripe_payment_link = ?, currency = ?, updated_at = ?
            WHERE user_id = ?
            """,
            (
                merged["store_slug"],
                merged["store_name"],
                merged["tagline"],
                merged["whatsapp_number"],
                merged["line_id"],
                merged["promptpay_id"],
                merged["stripe_payment_link"],
                merged["currency"],
                merged["updated_at"],
                user_id,
            ),
        )
        row = conn.execute("SELECT * FROM store_profiles WHERE user_id = ?", (user_id,)).fetchone()
    return dict(row)


def create_store_order(
    seller_user_id: str,
    store_slug: str,
    buyer_name: str,
    buyer_contact: str,
    buyer_address: str,
    payment_method: str,
    items: List[dict],
    total_amount: float,
    currency: str,
    note: str = "",
) -> dict:
    order_id = f"ORD-{_uuid.uuid4().hex[:8].upper()}"
    now = _utc_now()
    row_data = {
        "id": order_id,
        "seller_user_id": seller_user_id,
        "store_slug": store_slug,
        "buyer_name": buyer_name.strip(),
        "buyer_contact": buyer_contact.strip(),
        "buyer_address": buyer_address.strip(),
        "payment_method": payment_method.strip(),
        "items_json": json.dumps(items, ensure_ascii=False),
        "total_amount": round(float(total_amount), 2),
        "currency": currency,
        "status": "new",
        "note": note.strip(),
        "created_at": now,
    }
    if is_supabase_enabled():
        _sb_req("POST", "orders", json_body=row_data, prefer="return=minimal")
        out = dict(row_data)
        out["items"] = json.loads(out.pop("items_json"))
        return out

    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO orders (
                id, seller_user_id, store_slug, buyer_name, buyer_contact, buyer_address,
                payment_method, items_json, total_amount, currency, status, note, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'new', ?, ?)
            """,
            (
                row_data["id"],
                row_data["seller_user_id"],
                row_data["store_slug"],
                row_data["buyer_name"],
                row_data["buyer_contact"],
                row_data["buyer_address"],
                row_data["payment_method"],
                row_data["items_json"],
                row_data["total_amount"],
                row_data["currency"],
                row_data["note"],
                row_data["created_at"],
            ),
        )
        row = conn.execute("SELECT * FROM orders WHERE id = ?", (order_id,)).fetchone()
    out = dict(row)
    out["items"] = json.loads(out.pop("items_json"))
    return out


def list_seller_orders(seller_user_id: str) -> List[dict]:
    if is_supabase_enabled():
        rows = _sb_req(
            "GET",
            "orders",
            params={"seller_user_id": f"eq.{seller_user_id}", "order": "created_at.desc", "limit": "100"},
        )
    else:
        with get_conn() as conn:
            rows = conn.execute(
                "SELECT * FROM orders WHERE seller_user_id = ? ORDER BY created_at DESC LIMIT 100",
                (seller_user_id,),
            ).fetchall()
    result = []
    for r in rows or []:
        d = dict(r)
        try:
            d["items"] = json.loads(d.pop("items_json"))
        except Exception:
            d["items"] = []
        result.append(d)
    return result


def update_seller_order_status(seller_user_id: str, order_id: str, status: str) -> Optional[dict]:
    allowed = {"new", "paid", "shipped", "completed", "cancelled"}
    st = (status or "").strip().lower()
    if st not in allowed:
        raise ValueError("Invalid order status")
    if is_supabase_enabled():
        rows = _sb_req(
            "PATCH",
            "orders",
            params={"id": f"eq.{order_id}", "seller_user_id": f"eq.{seller_user_id}"},
            json_body={"status": st},
            prefer="return=representation",
        )
        if not rows:
            return None
        d = dict(rows[0])
        d["items"] = json.loads(d.pop("items_json"))
        return d

    with get_conn() as conn:
        cur = conn.execute(
            "UPDATE orders SET status = ? WHERE id = ? AND seller_user_id = ?",
            (st, order_id, seller_user_id),
        )
        if cur.rowcount == 0:
            return None
        row = conn.execute("SELECT * FROM orders WHERE id = ?", (order_id,)).fetchone()
    d = dict(row)
    d["items"] = json.loads(d.pop("items_json"))
    return d


# ---------------------------------------------------------------------------
# Shared Public Web-Enrichment Cache (14-day TTL — reduces SerpAPI cost ~80%)
# ---------------------------------------------------------------------------

_MEM_ENRICH_CACHE: Dict[str, Tuple[str, dict]] = {}


def get_enrichment_cache(cache_key: str) -> Optional[dict]:
    """
    3-tier zero-downtime shared enrichment cache (14-day TTL):
      1) In-process memory (<0.1ms)
      2) Supabase Postgres `product_enrichment_cache` table (or SQLite locally)
      3) Private Supabase Storage JSON fallback (`cache/enrich/{key}.json`) so cloud caching
         works immediately across all Vercel serverless instances even before SQL migration!
    """
    if not cache_key:
        return None
    now = _utc_now()
    mem_hit = _MEM_ENRICH_CACHE.get(cache_key)
    if mem_hit and mem_hit[0] >= now:
        return mem_hit[1]

    try:
        if is_supabase_enabled():
            try:
                rows = _sb_req(
                    "GET",
                    "product_enrichment_cache",
                    params={"cache_key": f"eq.{cache_key}", "limit": "1"},
                )
                row = rows[0] if rows else None
                if row and str(row.get("expires_at") or "") >= now:
                    payload = json.loads(row["payload_json"])
                    _MEM_ENRICH_CACHE[cache_key] = (row["expires_at"], payload)
                    return payload
            except Exception:
                # Fallback to private Supabase Storage JSON object (works zero-migration!)
                from .cloud_storage import PRIVATE_BUCKET, download_storage_object
                raw = download_storage_object(PRIVATE_BUCKET, f"cache/enrich/{cache_key}.json")
                if raw:
                    obj = json.loads(raw.decode("utf-8"))
                    if str(obj.get("expires_at") or "") >= now and obj.get("payload"):
                        _MEM_ENRICH_CACHE[cache_key] = (obj["expires_at"], obj["payload"])
                        return obj["payload"]
            return None

        with get_conn() as conn:
            r = conn.execute(
                "SELECT * FROM product_enrichment_cache WHERE cache_key = ?",
                (cache_key,),
            ).fetchone()
            row = dict(r) if r else None
        if not row or str(row.get("expires_at") or "") < now:
            return None
        payload = json.loads(row["payload_json"])
        _MEM_ENRICH_CACHE[cache_key] = (row["expires_at"], payload)
        try:
            with get_conn() as conn:
                conn.execute(
                    "UPDATE product_enrichment_cache SET hit_count = hit_count + 1 WHERE cache_key = ?",
                    (cache_key,),
                )
        except Exception:
            pass
        return payload
    except Exception as exc:
        logger.debug("Enrichment cache read skipped (%s): %s", cache_key, exc)
        return None


def set_enrichment_cache(
    cache_key: str,
    query_norm: str,
    lang: str,
    payload: dict,
    ttl_days: int = 14,
) -> None:
    """Stores public catalog enrichment data (images, matches, market price) for ttl_days."""
    if not cache_key or not payload:
        return
    from datetime import timedelta

    now_dt = datetime.now(timezone.utc)
    now = now_dt.isoformat()
    expires = (now_dt + timedelta(days=max(1, ttl_days))).isoformat()
    _MEM_ENRICH_CACHE[cache_key] = (expires, payload)
    payload_str = json.dumps(payload, ensure_ascii=False)
    try:
        if is_supabase_enabled():
            try:
                _sb_req(
                    "POST",
                    "product_enrichment_cache",
                    params={"on_conflict": "cache_key"},
                    json_body={
                        "cache_key": cache_key,
                        "query_norm": query_norm[:200],
                        "lang": lang[:8],
                        "payload_json": payload_str,
                        "hit_count": 0,
                        "created_at": now,
                        "expires_at": expires,
                    },
                    prefer="resolution=merge-duplicates,return=minimal",
                )
                return
            except Exception:
                from .cloud_storage import PRIVATE_BUCKET, upload_storage_object
                blob = json.dumps(
                    {"query_norm": query_norm[:200], "lang": lang[:8], "expires_at": expires, "payload": payload},
                    ensure_ascii=False,
                ).encode("utf-8")
                upload_storage_object(PRIVATE_BUCKET, f"cache/enrich/{cache_key}.json", blob, "application/json")
                return
        with get_conn() as conn:
            conn.execute(
                """
                INSERT INTO product_enrichment_cache
                    (cache_key, query_norm, lang, payload_json, hit_count, created_at, expires_at)
                VALUES (?, ?, ?, ?, 0, ?, ?)
                ON CONFLICT(cache_key) DO UPDATE SET
                    query_norm = excluded.query_norm,
                    lang = excluded.lang,
                    payload_json = excluded.payload_json,
                    created_at = excluded.created_at,
                    expires_at = excluded.expires_at
                """,
                (cache_key, query_norm[:200], lang[:8], payload_str, now, expires),
            )
    except Exception as exc:
        logger.debug("Enrichment cache write skipped (%s): %s", cache_key, exc)
