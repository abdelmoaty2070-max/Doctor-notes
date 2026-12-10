import os
import json
import sqlite3
from datetime import datetime, timedelta, timezone
from typing import Optional, List, Dict, Any
import httpx

DB_DIR = "/tmp" if os.getenv("VERCEL") else os.path.dirname(__file__)
DB_PATH = os.path.join(DB_DIR, "doctor_notes.db")


DEFAULT_SUPABASE_URL = "https://jfcylymbqcbhebcdzdua.supabase.co"
DEFAULT_SUPABASE_KEY = "sb_publishable_9bPiHeXI2eFMg27C_1nkFw_dfKSe-8Q"


def get_supabase_config():
    url = (os.getenv("SUPABASE_URL") or DEFAULT_SUPABASE_URL).strip().rstrip("/")
    key = (
        os.getenv("SUPABASE_SERVICE_ROLE_KEY")
        or os.getenv("SUPABASE_KEY")
        or os.getenv("SUPABASE_ANON_KEY")
        or DEFAULT_SUPABASE_KEY
    ).strip()
    if url and key and url.startswith("http"):
        return url, key
    return None, None


def is_supabase_active() -> bool:
    url, key = get_supabase_config()
    return bool(url and key)


def _sb_headers(key: str) -> Dict[str, str]:
    return {
        "apikey": key,
        "Authorization": f"Bearer {key}",
        "Content-Type": "application/json",
        "Prefer": "return=representation",
    }


def init_local_db():
    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    c.execute(
        """
        CREATE TABLE IF NOT EXISTS patients (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            identifier TEXT NOT NULL UNIQUE,
            context_notes TEXT DEFAULT '',
            doctor_name TEXT DEFAULT '',
            created_at TEXT NOT NULL
        )
        """
    )
    c.execute(
        """
        CREATE TABLE IF NOT EXISTS sessions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            patient_id INTEGER,
            doctor_name TEXT NOT NULL,
            specialty TEXT NOT NULL,
            dialect TEXT NOT NULL,
            patient_name TEXT,
            context_notes TEXT DEFAULT '',
            soap_json TEXT NOT NULL,
            created_at TEXT NOT NULL
        )
        """
    )
    # Migrate older local tables gracefully if needed
    existing_p_cols = [r[1] for r in c.execute("PRAGMA table_info(patients)").fetchall()]
    if "identifier" not in existing_p_cols and "name" in existing_p_cols:
        c.execute("ALTER TABLE patients ADD COLUMN identifier TEXT DEFAULT ''")
        c.execute("UPDATE patients SET identifier = name WHERE identifier = ''")
    if "context_notes" not in existing_p_cols:
        c.execute("ALTER TABLE patients ADD COLUMN context_notes TEXT DEFAULT ''")
        if "notes" in existing_p_cols:
            c.execute("UPDATE patients SET context_notes = notes WHERE context_notes = ''")
    if "doctor_name" not in existing_p_cols:
        c.execute("ALTER TABLE patients ADD COLUMN doctor_name TEXT DEFAULT ''")

    existing_s_cols = [r[1] for r in c.execute("PRAGMA table_info(sessions)").fetchall()]
    if "patient_id" not in existing_s_cols:
        c.execute("ALTER TABLE sessions ADD COLUMN patient_id INTEGER")
    if "context_notes" not in existing_s_cols:
        c.execute("ALTER TABLE sessions ADD COLUMN context_notes TEXT DEFAULT ''")

    conn.commit()
    conn.close()


init_local_db()


def db_purge_expired_sessions():
    """Enforce 14-day auto-deletion retention on both Supabase and local fallback."""
    cutoff_dt = datetime.now(timezone.utc) - timedelta(days=14)
    cutoff_iso = cutoff_dt.isoformat()

    url, key = get_supabase_config()
    if url and key:
        try:
            with httpx.Client(timeout=8.0) as client:
                client.delete(
                    f"{url}/rest/v1/sessions",
                    params={"created_at": f"lt.{cutoff_iso}"},
                    headers=_sb_headers(key),
                )
            return
        except Exception:
            pass

    conn = sqlite3.connect(DB_PATH)
    conn.execute("DELETE FROM sessions WHERE created_at < ?", (cutoff_iso,))
    conn.commit()
    conn.close()


def db_list_patients() -> List[Dict[str, Any]]:
    url, key = get_supabase_config()
    if url and key:
        try:
            with httpx.Client(timeout=8.0) as client:
                r = client.get(
                    f"{url}/rest/v1/patients",
                    params={"select": "*", "order": "id.desc", "limit": "100"},
                    headers=_sb_headers(key),
                )
                if r.status_code == 200:
                    rows = r.json()
                    return [
                        {
                            "id": row["id"],
                            "identifier": row["identifier"],
                            "name": row["identifier"],
                            "context_notes": row.get("context_notes") or "",
                            "notes": row.get("context_notes") or "",
                            "created_at": row.get("created_at"),
                        }
                        for row in rows
                    ]
        except Exception:
            pass

    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    rows = conn.execute("SELECT * FROM patients ORDER BY id DESC LIMIT 100").fetchall()
    conn.close()
    result = []
    for r in rows:
        d = dict(r)
        ident = d.get("identifier") or d.get("name") or ""
        ctx = d.get("context_notes") or d.get("notes") or ""
        result.append(
            {
                "id": d["id"],
                "identifier": ident,
                "name": ident,
                "context_notes": ctx,
                "notes": ctx,
                "created_at": d.get("created_at"),
            }
        )
    return result


def db_upsert_patient(identifier: str, context_notes: str = "", doctor_name: str = "") -> Dict[str, Any]:
    ident = identifier.strip()
    ctx = (context_notes or "").strip()
    now_iso = datetime.now(timezone.utc).isoformat()

    url, key = get_supabase_config()
    if url and key:
        try:
            headers = _sb_headers(key)
            headers["Prefer"] = "resolution=merge-duplicates,return=representation"
            payload = {
                "identifier": ident,
                "context_notes": ctx,
                "doctor_name": doctor_name,
                "updated_at": now_iso,
            }
            with httpx.Client(timeout=8.0) as client:
                r = client.post(
                    f"{url}/rest/v1/patients",
                    params={"on_conflict": "identifier"},
                    headers=headers,
                    json=payload,
                )
                if r.status_code in (200, 201) and r.json():
                    row = r.json()[0]
                    return {
                        "id": row["id"],
                        "identifier": row["identifier"],
                        "name": row["identifier"],
                        "context_notes": row.get("context_notes") or "",
                        "notes": row.get("context_notes") or "",
                        "created_at": row.get("created_at", now_iso),
                    }
        except Exception:
            pass

    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    c = conn.cursor()
    existing = c.execute(
        "SELECT * FROM patients WHERE identifier = ? LIMIT 1", (ident,)
    ).fetchone()
    if existing:
        pid = existing["id"]
        new_ctx = ctx if ctx else (existing["context_notes"] or "")
        c.execute(
            "UPDATE patients SET context_notes = ? WHERE id = ?",
            (new_ctx, pid),
        )
        created_at = existing["created_at"]
    else:
        created_at = now_iso
        c.execute(
            "INSERT INTO patients (identifier, context_notes, doctor_name, created_at) VALUES (?, ?, ?, ?)",
            (ident, ctx, doctor_name, created_at),
        )
        pid = c.lastrowid
        new_ctx = ctx
    conn.commit()
    conn.close()
    return {
        "id": pid,
        "identifier": ident,
        "name": ident,
        "context_notes": new_ctx,
        "notes": new_ctx,
        "created_at": created_at,
    }


def db_save_session(
    doctor_name: str,
    specialty: str,
    dialect: str,
    patient_identifier: str,
    context_notes: str,
    soap: dict,
    patient_id: Optional[int] = None,
) -> Dict[str, Any]:
    db_purge_expired_sessions()
    ident = (patient_identifier or "").strip() or "PT-1001"
    patient_record = db_upsert_patient(ident, context_notes, doctor_name)
    resolved_pid = patient_id or patient_record["id"]
    now_iso = datetime.now(timezone.utc).isoformat()

    url, key = get_supabase_config()
    if url and key:
        try:
            payload = {
                "patient_id": resolved_pid,
                "patient_identifier": ident,
                "doctor_name": doctor_name,
                "specialty": specialty,
                "dialect": dialect,
                "context_notes": context_notes,
                "soap_json": soap,
            }
            with httpx.Client(timeout=8.0) as client:
                r = client.post(
                    f"{url}/rest/v1/sessions",
                    headers=_sb_headers(key),
                    json=payload,
                )
                if r.status_code in (200, 201) and r.json():
                    row = r.json()[0]
                    return {
                        "id": row["id"],
                        "patient_id": row.get("patient_id"),
                        "patient_identifier": ident,
                        "created_at": row.get("created_at", now_iso),
                        "storage": "supabase",
                        "status": "saved",
                    }
        except Exception:
            pass

    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    c.execute(
        """
        INSERT INTO sessions (patient_id, doctor_name, specialty, dialect, patient_name, context_notes, soap_json, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            resolved_pid,
            doctor_name,
            specialty,
            dialect,
            ident,
            context_notes,
            json.dumps(soap, ensure_ascii=False),
            now_iso,
        ),
    )
    sid = c.lastrowid
    conn.commit()
    conn.close()
    return {
        "id": sid,
        "patient_id": resolved_pid,
        "patient_identifier": ident,
        "created_at": now_iso,
        "storage": "local",
        "status": "saved",
    }


def db_list_sessions() -> List[Dict[str, Any]]:
    db_purge_expired_sessions()
    url, key = get_supabase_config()
    if url and key:
        try:
            with httpx.Client(timeout=8.0) as client:
                r = client.get(
                    f"{url}/rest/v1/sessions",
                    params={"select": "*", "order": "id.desc", "limit": "40"},
                    headers=_sb_headers(key),
                )
                if r.status_code == 200:
                    rows = r.json()
                    return [
                        {
                            "id": row["id"],
                            "patient_id": row.get("patient_id"),
                            "patient_name": row.get("patient_identifier") or "PT-1001",
                            "patient_identifier": row.get("patient_identifier") or "PT-1001",
                            "doctor_name": row["doctor_name"],
                            "specialty": row["specialty"],
                            "dialect": row["dialect"],
                            "context_notes": row.get("context_notes") or "",
                            "soap": row["soap_json"] if isinstance(row["soap_json"], dict) else json.loads(row["soap_json"]),
                            "created_at": row["created_at"],
                        }
                        for row in rows
                    ]
        except Exception:
            pass

    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    rows = conn.execute("SELECT * FROM sessions ORDER BY id DESC LIMIT 40").fetchall()
    conn.close()
    result = []
    for r in rows:
        d = dict(r)
        ident = d.get("patient_name") or "PT-1001"
        result.append(
            {
                "id": d["id"],
                "patient_id": d.get("patient_id"),
                "patient_name": ident,
                "patient_identifier": ident,
                "doctor_name": d["doctor_name"],
                "specialty": d["specialty"],
                "dialect": d["dialect"],
                "context_notes": d.get("context_notes") or "",
                "soap": json.loads(d["soap_json"]),
                "created_at": d["created_at"],
            }
        )
    return result
