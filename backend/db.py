import os
import json
import sqlite3
import hashlib
import secrets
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
        CREATE TABLE IF NOT EXISTS doctors (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            email TEXT NOT NULL UNIQUE,
            phone TEXT NOT NULL,
            specialty TEXT NOT NULL,
            clinic TEXT DEFAULT '',
            country TEXT DEFAULT '',
            region TEXT DEFAULT '',
            role TEXT DEFAULT '',
            team_size TEXT DEFAULT '1',
            password_hash TEXT NOT NULL,
            device_id TEXT NOT NULL,
            device_label TEXT DEFAULT '',
            created_at TEXT NOT NULL,
            last_login_at TEXT NOT NULL
        )
        """
    )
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


def db_list_patients(doctor_name: Optional[str] = None) -> List[Dict[str, Any]]:
    clean_doc = (doctor_name or "").strip()
    url, key = get_supabase_config()
    if url and key:
        try:
            params = {"select": "*", "order": "id.desc", "limit": "100"}
            if clean_doc:
                params["doctor_name"] = f"eq.{clean_doc}"
            with httpx.Client(timeout=8.0) as client:
                r = client.get(
                    f"{url}/rest/v1/patients",
                    params=params,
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
    if clean_doc:
        rows = conn.execute(
            "SELECT * FROM patients WHERE doctor_name = ? ORDER BY id DESC LIMIT 100",
            (clean_doc,),
        ).fetchall()
    else:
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


def hash_password(password: str, salt: Optional[str] = None) -> str:
    salt_val = salt or secrets.token_hex(12)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt_val.encode("utf-8"), 60_000)
    return f"{salt_val}${dk.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        salt_val, _ = stored_hash.split("$", 1)
        return secrets.compare_digest(hash_password(password, salt_val), stored_hash)
    except Exception:
        return False


def _public_doctor_dict(row: Dict[str, Any]) -> Dict[str, Any]:
    plan = (row.get("role") or "").strip()
    is_pro = plan.upper().startswith("PRO")
    return {
        "id": row.get("id"),
        "name": row.get("name") or "",
        "email": row.get("email") or "",
        "phone": row.get("phone") or "",
        "specialty": row.get("specialty") or "",
        "clinic": row.get("clinic") or "",
        "country": row.get("country") or "",
        "region": row.get("region") or "",
        "role": plan or "FREE",
        "plan": "pro" if is_pro else "free",
        "team_size": row.get("team_size") or "1",
        "device_label": row.get("device_label") or "",
        "created_at": row.get("created_at") or "",
        "last_login_at": row.get("last_login_at") or "",
    }


def db_count_doctor_sessions(doctor_name: str) -> int:
    clean_name = (doctor_name or "").strip()
    if not clean_name:
        return 0
    url, key = get_supabase_config()
    if url and key:
        try:
            with httpx.Client(timeout=8.0) as client:
                r = client.get(
                    f"{url}/rest/v1/sessions",
                    params={"doctor_name": f"eq.{clean_name}", "select": "id"},
                    headers=_sb_headers(key),
                )
                if r.status_code == 200:
                    return len(r.json())
        except Exception:
            pass

    conn = sqlite3.connect(DB_PATH)
    cnt = conn.execute("SELECT COUNT(*) FROM sessions WHERE doctor_name = ?", (clean_name,)).fetchone()[0]
    conn.close()
    return int(cnt or 0)


def db_set_doctor_plan(email: str, plan: str):
    clean_email = email.strip().lower()
    role_val = "PRO" if plan.lower() == "pro" else "FREE"
    url, key = get_supabase_config()
    if url and key:
        try:
            with httpx.Client(timeout=8.0) as client:
                client.patch(
                    f"{url}/rest/v1/doctors",
                    params={"email": f"eq.{clean_email}"},
                    headers=_sb_headers(key),
                    json={"role": role_val},
                )
            return
        except Exception:
            pass

    conn = sqlite3.connect(DB_PATH)
    conn.execute("UPDATE doctors SET role = ? WHERE email = ?", (role_val, clean_email))
    conn.commit()
    conn.close()


def db_find_doctor_by_email(email: str) -> Optional[Dict[str, Any]]:
    clean_email = email.strip().lower()
    url, key = get_supabase_config()
    if url and key:
        try:
            with httpx.Client(timeout=8.0) as client:
                r = client.get(
                    f"{url}/rest/v1/doctors",
                    params={"email": f"eq.{clean_email}", "select": "*", "limit": "1"},
                    headers=_sb_headers(key),
                )
                if r.status_code == 200 and r.json():
                    return r.json()[0]
        except Exception:
            pass

    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    row = conn.execute("SELECT * FROM doctors WHERE email = ? LIMIT 1", (clean_email,)).fetchone()
    conn.close()
    return dict(row) if row else None


def parse_device_slots(raw_device_id: Optional[str]) -> Dict[str, str]:
    """Supports both legacy single string device_id and dual-slot JSON {'mobile': ..., 'desktop': ...}."""
    val = (raw_device_id or "").strip()
    if not val or val == "UNLOCKED":
        return {"mobile": "", "desktop": ""}
    if val.startswith("{"):
        try:
            parsed = json.loads(val)
            if isinstance(parsed, dict):
                return {
                    "mobile": str(parsed.get("mobile") or "").strip(),
                    "desktop": str(parsed.get("desktop") or "").strip(),
                }
        except Exception:
            pass
    # Legacy single ID -> treat as mobile slot if Android/iPhone or general mobile slot
    return {"mobile": val, "desktop": ""}


def dump_device_slots(slots: Dict[str, str]) -> str:
    return json.dumps(
        {"mobile": slots.get("mobile", ""), "desktop": slots.get("desktop", "")},
        ensure_ascii=False,
    )


def db_find_doctor_by_device_id(device_id: str) -> Optional[Dict[str, Any]]:
    clean_dev = device_id.strip()
    if not clean_dev or clean_dev == "UNLOCKED":
        return None
    url, key = get_supabase_config()
    if url and key:
        try:
            with httpx.Client(timeout=8.0) as client:
                # Match either exact legacy ID or JSON-embedded slot ID
                r = client.get(
                    f"{url}/rest/v1/doctors",
                    params={"device_id": f"ilike.*{clean_dev}*", "select": "*", "limit": "1"},
                    headers=_sb_headers(key),
                )
                if r.status_code == 200 and r.json():
                    return r.json()[0]
        except Exception:
            pass

    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    row = conn.execute("SELECT * FROM doctors WHERE device_id LIKE ? LIMIT 1", (f"%{clean_dev}%",)).fetchone()
    conn.close()
    return dict(row) if row else None


def db_find_doctor_by_phone(phone: str) -> Optional[Dict[str, Any]]:
    clean_phone = phone.strip()
    if not clean_phone:
        return None
    url, key = get_supabase_config()
    if url and key:
        try:
            with httpx.Client(timeout=8.0) as client:
                r = client.get(
                    f"{url}/rest/v1/doctors",
                    params={"phone": f"eq.{clean_phone}", "select": "*", "limit": "1"},
                    headers=_sb_headers(key),
                )
                if r.status_code == 200 and r.json():
                    return r.json()[0]
        except Exception:
            pass

    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    row = conn.execute("SELECT * FROM doctors WHERE phone = ? LIMIT 1", (clean_phone,)).fetchone()
    conn.close()
    return dict(row) if row else None


def db_register_doctor(data: Dict[str, Any]) -> Dict[str, Any]:
    clean_email = data["email"].strip().lower()
    now_iso = datetime.now(timezone.utc).isoformat()
    pw_hash = hash_password(data["password"])
    dtype = "desktop" if (data.get("device_type") or "").lower() == "desktop" else "mobile"
    slots = {"mobile": "", "desktop": ""}
    slots[dtype] = data["device_id"].strip()

    payload = {
        "name": data["name"].strip(),
        "email": clean_email,
        "phone": data["phone"].strip(),
        "specialty": data["specialty"].strip(),
        "clinic": (data.get("clinic") or "").strip(),
        "country": (data.get("country") or "").strip(),
        "region": (data.get("region") or "").strip(),
        "role": (data.get("role") or "").strip(),
        "team_size": (data.get("team_size") or "1").strip(),
        "password_hash": pw_hash,
        "device_id": dump_device_slots(slots),
        "device_label": (data.get("device_label") or "Mobile / Web").strip()[:120],
        "created_at": now_iso,
        "last_login_at": now_iso,
    }

    url, key = get_supabase_config()
    if url and key:
        try:
            with httpx.Client(timeout=8.0) as client:
                r = client.post(
                    f"{url}/rest/v1/doctors",
                    headers=_sb_headers(key),
                    json=payload,
                )
                if r.status_code in (200, 201) and r.json():
                    return _public_doctor_dict(r.json()[0])
        except Exception:
            pass

    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    c.execute(
        """
        INSERT INTO doctors (name, email, phone, specialty, clinic, country, region, role, team_size, password_hash, device_id, device_label, created_at, last_login_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            payload["name"], payload["email"], payload["phone"], payload["specialty"],
            payload["clinic"], payload["country"], payload["region"], payload["role"],
            payload["team_size"], payload["password_hash"], payload["device_id"],
            payload["device_label"], now_iso, now_iso,
        ),
    )
    doc_id = c.lastrowid
    conn.commit()
    conn.close()
    payload["id"] = doc_id
    return _public_doctor_dict(payload)


def db_update_doctor_login(email: str, device_id: Optional[str] = None, device_label: Optional[str] = None):
    clean_email = email.strip().lower()
    now_iso = datetime.now(timezone.utc).isoformat()
    patch = {"last_login_at": now_iso}
    if device_id is not None:
        patch["device_id"] = device_id
    if device_label is not None:
        patch["device_label"] = device_label[:120]

    url, key = get_supabase_config()
    if url and key:
        try:
            with httpx.Client(timeout=8.0) as client:
                client.patch(
                    f"{url}/rest/v1/doctors",
                    params={"email": f"eq.{clean_email}"},
                    headers=_sb_headers(key),
                    json=patch,
                )
            return
        except Exception:
            pass

    conn = sqlite3.connect(DB_PATH)
    if device_id is not None:
        conn.execute(
            "UPDATE doctors SET last_login_at = ?, device_id = ?, device_label = ? WHERE email = ?",
            (now_iso, device_id, device_label or "", clean_email),
        )
    else:
        conn.execute("UPDATE doctors SET last_login_at = ? WHERE email = ?", (now_iso, clean_email))
    conn.commit()
    conn.close()


def db_list_all_doctors() -> List[Dict[str, Any]]:
    url, key = get_supabase_config()
    if url and key:
        try:
            with httpx.Client(timeout=8.0) as client:
                r = client.get(
                    f"{url}/rest/v1/doctors",
                    params={"select": "*", "order": "created_at.desc", "limit": "500"},
                    headers=_sb_headers(key),
                )
                if r.status_code == 200:
                    return [_public_doctor_dict(row) for row in r.json()]
        except Exception:
            pass

    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    rows = conn.execute("SELECT * FROM doctors ORDER BY id DESC LIMIT 500").fetchall()
    conn.close()
    return [_public_doctor_dict(dict(r)) for r in rows]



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


def db_list_sessions(doctor_name: Optional[str] = None) -> List[Dict[str, Any]]:
    db_purge_expired_sessions()
    clean_doc = (doctor_name or "").strip()
    url, key = get_supabase_config()
    if url and key:
        try:
            params = {"select": "*", "order": "id.desc", "limit": "100"}
            if clean_doc:
                params["doctor_name"] = f"ilike.{clean_doc}"
            with httpx.Client(timeout=8.0) as client:
                r = client.get(
                    f"{url}/rest/v1/sessions",
                    params=params,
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
    if clean_doc:
        rows = conn.execute(
            "SELECT * FROM sessions WHERE doctor_name = ? ORDER BY id DESC LIMIT 40",
            (clean_doc,),
        ).fetchall()
    else:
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


def hash_password(password: str, salt: Optional[str] = None) -> str:
    salt_val = salt or secrets.token_hex(12)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt_val.encode("utf-8"), 60_000)
    return f"{salt_val}${dk.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        salt_val, _ = stored_hash.split("$", 1)
        return secrets.compare_digest(hash_password(password, salt_val), stored_hash)
    except Exception:
        return False


def _public_doctor_dict(row: Dict[str, Any]) -> Dict[str, Any]:
    plan = (row.get("role") or "").strip()
    is_pro = plan.upper().startswith("PRO")
    return {
        "id": row.get("id"),
        "name": row.get("name") or "",
        "email": row.get("email") or "",
        "phone": row.get("phone") or "",
        "specialty": row.get("specialty") or "",
        "clinic": row.get("clinic") or "",
        "country": row.get("country") or "",
        "region": row.get("region") or "",
        "role": plan or "FREE",
        "plan": "pro" if is_pro else "free",
        "team_size": row.get("team_size") or "1",
        "device_label": row.get("device_label") or "",
        "created_at": row.get("created_at") or "",
        "last_login_at": row.get("last_login_at") or "",
    }


def db_count_doctor_sessions(doctor_name: str) -> int:
    clean_name = (doctor_name or "").strip()
    if not clean_name:
        return 0
    url, key = get_supabase_config()
    if url and key:
        try:
            with httpx.Client(timeout=8.0) as client:
                r = client.get(
                    f"{url}/rest/v1/sessions",
                    params={"doctor_name": f"eq.{clean_name}", "select": "id"},
                    headers=_sb_headers(key),
                )
                if r.status_code == 200:
                    return len(r.json())
        except Exception:
            pass

    conn = sqlite3.connect(DB_PATH)
    cnt = conn.execute("SELECT COUNT(*) FROM sessions WHERE doctor_name = ?", (clean_name,)).fetchone()[0]
    conn.close()
    return int(cnt or 0)


def db_set_doctor_plan(email: str, plan: str):
    clean_email = email.strip().lower()
    role_val = "PRO" if plan.lower() == "pro" else "FREE"
    url, key = get_supabase_config()
    if url and key:
        try:
            with httpx.Client(timeout=8.0) as client:
                client.patch(
                    f"{url}/rest/v1/doctors",
                    params={"email": f"eq.{clean_email}"},
                    headers=_sb_headers(key),
                    json={"role": role_val},
                )
            return
        except Exception:
            pass

    conn = sqlite3.connect(DB_PATH)
    conn.execute("UPDATE doctors SET role = ? WHERE email = ?", (role_val, clean_email))
    conn.commit()
    conn.close()


def db_find_doctor_by_email(email: str) -> Optional[Dict[str, Any]]:
    clean_email = email.strip().lower()
    url, key = get_supabase_config()
    if url and key:
        try:
            with httpx.Client(timeout=8.0) as client:
                r = client.get(
                    f"{url}/rest/v1/doctors",
                    params={"email": f"eq.{clean_email}", "select": "*", "limit": "1"},
                    headers=_sb_headers(key),
                )
                if r.status_code == 200 and r.json():
                    return r.json()[0]
        except Exception:
            pass

    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    row = conn.execute("SELECT * FROM doctors WHERE email = ? LIMIT 1", (clean_email,)).fetchone()
    conn.close()
    return dict(row) if row else None


def parse_device_slots(raw_device_id: Optional[str]) -> Dict[str, str]:
    """Supports both legacy single string device_id and dual-slot JSON {'mobile': ..., 'desktop': ...}."""
    val = (raw_device_id or "").strip()
    if not val or val == "UNLOCKED":
        return {"mobile": "", "desktop": ""}
    if val.startswith("{"):
        try:
            parsed = json.loads(val)
            if isinstance(parsed, dict):
                return {
                    "mobile": str(parsed.get("mobile") or "").strip(),
                    "desktop": str(parsed.get("desktop") or "").strip(),
                }
        except Exception:
            pass
    # Legacy single ID -> treat as mobile slot if Android/iPhone or general mobile slot
    return {"mobile": val, "desktop": ""}


def dump_device_slots(slots: Dict[str, str]) -> str:
    return json.dumps(
        {"mobile": slots.get("mobile", ""), "desktop": slots.get("desktop", "")},
        ensure_ascii=False,
    )


def db_find_doctor_by_device_id(device_id: str) -> Optional[Dict[str, Any]]:
    clean_dev = device_id.strip()
    if not clean_dev or clean_dev == "UNLOCKED":
        return None
    url, key = get_supabase_config()
    if url and key:
        try:
            with httpx.Client(timeout=8.0) as client:
                # Match either exact legacy ID or JSON-embedded slot ID
                r = client.get(
                    f"{url}/rest/v1/doctors",
                    params={"device_id": f"ilike.*{clean_dev}*", "select": "*", "limit": "1"},
                    headers=_sb_headers(key),
                )
                if r.status_code == 200 and r.json():
                    return r.json()[0]
        except Exception:
            pass

    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    row = conn.execute("SELECT * FROM doctors WHERE device_id LIKE ? LIMIT 1", (f"%{clean_dev}%",)).fetchone()
    conn.close()
    return dict(row) if row else None


def db_find_doctor_by_phone(phone: str) -> Optional[Dict[str, Any]]:
    clean_phone = phone.strip()
    if not clean_phone:
        return None
    url, key = get_supabase_config()
    if url and key:
        try:
            with httpx.Client(timeout=8.0) as client:
                r = client.get(
                    f"{url}/rest/v1/doctors",
                    params={"phone": f"eq.{clean_phone}", "select": "*", "limit": "1"},
                    headers=_sb_headers(key),
                )
                if r.status_code == 200 and r.json():
                    return r.json()[0]
        except Exception:
            pass

    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    row = conn.execute("SELECT * FROM doctors WHERE phone = ? LIMIT 1", (clean_phone,)).fetchone()
    conn.close()
    return dict(row) if row else None


def db_register_doctor(data: Dict[str, Any]) -> Dict[str, Any]:
    clean_email = data["email"].strip().lower()
    now_iso = datetime.now(timezone.utc).isoformat()
    pw_hash = hash_password(data["password"])
    dtype = "desktop" if (data.get("device_type") or "").lower() == "desktop" else "mobile"
    slots = {"mobile": "", "desktop": ""}
    slots[dtype] = data["device_id"].strip()

    payload = {
        "name": data["name"].strip(),
        "email": clean_email,
        "phone": data["phone"].strip(),
        "specialty": data["specialty"].strip(),
        "clinic": (data.get("clinic") or "").strip(),
        "country": (data.get("country") or "").strip(),
        "region": (data.get("region") or "").strip(),
        "role": (data.get("role") or "").strip(),
        "team_size": (data.get("team_size") or "1").strip(),
        "password_hash": pw_hash,
        "device_id": dump_device_slots(slots),
        "device_label": (data.get("device_label") or "Mobile / Web").strip()[:120],
        "created_at": now_iso,
        "last_login_at": now_iso,
    }

    url, key = get_supabase_config()
    if url and key:
        try:
            with httpx.Client(timeout=8.0) as client:
                r = client.post(
                    f"{url}/rest/v1/doctors",
                    headers=_sb_headers(key),
                    json=payload,
                )
                if r.status_code in (200, 201) and r.json():
                    return _public_doctor_dict(r.json()[0])
        except Exception:
            pass

    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    c.execute(
        """
        INSERT INTO doctors (name, email, phone, specialty, clinic, country, region, role, team_size, password_hash, device_id, device_label, created_at, last_login_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            payload["name"], payload["email"], payload["phone"], payload["specialty"],
            payload["clinic"], payload["country"], payload["region"], payload["role"],
            payload["team_size"], payload["password_hash"], payload["device_id"],
            payload["device_label"], now_iso, now_iso,
        ),
    )
    doc_id = c.lastrowid
    conn.commit()
    conn.close()
    payload["id"] = doc_id
    return _public_doctor_dict(payload)


def db_update_doctor_login(email: str, device_id: Optional[str] = None, device_label: Optional[str] = None):
    clean_email = email.strip().lower()
    now_iso = datetime.now(timezone.utc).isoformat()
    patch = {"last_login_at": now_iso}
    if device_id is not None:
        patch["device_id"] = device_id
    if device_label is not None:
        patch["device_label"] = device_label[:120]

    url, key = get_supabase_config()
    if url and key:
        try:
            with httpx.Client(timeout=8.0) as client:
                client.patch(
                    f"{url}/rest/v1/doctors",
                    params={"email": f"eq.{clean_email}"},
                    headers=_sb_headers(key),
                    json=patch,
                )
            return
        except Exception:
            pass

    conn = sqlite3.connect(DB_PATH)
    if device_id is not None:
        conn.execute(
            "UPDATE doctors SET last_login_at = ?, device_id = ?, device_label = ? WHERE email = ?",
            (now_iso, device_id, device_label or "", clean_email),
        )
    else:
        conn.execute("UPDATE doctors SET last_login_at = ? WHERE email = ?", (now_iso, clean_email))
    conn.commit()
    conn.close()


def db_list_all_doctors() -> List[Dict[str, Any]]:
    url, key = get_supabase_config()
    if url and key:
        try:
            with httpx.Client(timeout=8.0) as client:
                r = client.get(
                    f"{url}/rest/v1/doctors",
                    params={"select": "*", "order": "created_at.desc", "limit": "500"},
                    headers=_sb_headers(key),
                )
                if r.status_code == 200:
                    return [_public_doctor_dict(row) for row in r.json()]
        except Exception:
            pass

    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    rows = conn.execute("SELECT * FROM doctors ORDER BY id DESC LIMIT 500").fetchall()
    conn.close()
    return [_public_doctor_dict(dict(r)) for r in rows]

