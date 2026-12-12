import os
import re
import json
import time
from datetime import datetime
from typing import Optional, List
from fastapi import FastAPI, UploadFile, File, Form, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import RedirectResponse
import urllib.parse
from pydantic import BaseModel, Field
from dotenv import load_dotenv
from backend.db import (
    is_supabase_active,
    db_list_patients,
    db_upsert_patient,
    db_save_session,
    db_list_sessions,
    db_find_doctor_by_email,
    db_find_doctor_by_device_id,
    db_find_doctor_by_phone,
    db_register_doctor,
    db_update_doctor_login,
    db_list_all_doctors,
    db_count_doctor_sessions,
    db_set_doctor_plan,
    verify_password,
    _public_doctor_dict,
    parse_device_slots,
    dump_device_slots,
)

load_dotenv()

app = FastAPI(title="Doctor Notes Pro API", version="2.2.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class RegisterRequest(BaseModel):
    name: str
    email: str
    phone: str
    password: str
    specialty: str
    clinic: Optional[str] = "عيادة خاصة"
    country: Optional[str] = "مصر"
    region: Optional[str] = ""
    role: Optional[str] = "طبيب"
    team_size: Optional[str] = "1"
    device_id: str
    device_type: Optional[str] = "mobile"  # "mobile" | "desktop"
    device_label: Optional[str] = ""


class LoginRequest(BaseModel):
    email: str
    password: str
    device_id: str
    device_type: Optional[str] = "mobile"  # "mobile" | "desktop"
    device_label: Optional[str] = ""


class VerifyDeviceRequest(BaseModel):
    email: str
    device_id: str
    device_type: Optional[str] = "mobile"


class AdminUnlockDeviceRequest(BaseModel):
    admin_password: str
    email: str


class AdminSetPlanRequest(BaseModel):
    admin_password: str
    email: str
    plan: str  # "free" | "pro"


FREE_SESSION_LIMIT = 5


class GoogleSyncRequest(BaseModel):
    access_token: str
    device_id: str
    device_type: Optional[str] = "mobile"
    device_label: Optional[str] = ""
    name: Optional[str] = ""
    phone: Optional[str] = ""
    specialty: Optional[str] = ""
    clinic: Optional[str] = ""
    country: Optional[str] = "مصر"
    region: Optional[str] = ""


class SoapNote(BaseModel):
    has_audible_speech: bool = Field(
        default=True,
        description="ضع False إذا كان التسجيل صامتاً أو ضوضاء فقط أو لا يحتوي على كلام بشري واضح ومسموع",
    )
    transcript: str = Field(default="", description="تفريغ نصي حرفي لما قيل فعلياً في التسجيل فقط بدون أي تأليف")
    subjective: str = Field(default="", description="الشكوى الرئيسية المذكورة فعلياً في الصوت فقط")
    objective: str = Field(default="", description="الفحص السريري والعلامات الحيوية المذكورة فعلياً فقط")
    assessment: str = Field(default="", description="التقييم الطبي المذكور في الجلسة فقط")
    plan: str = Field(default="", description="الخطة العلاجية المذكورة في الجلسة فقط")
    medications: List[str] = Field(default_factory=list, description="الأدوية المذكورة صراحة في الصوت فقط")
    follow_up_tasks: List[str] = Field(default_factory=list, description="مهام المتابعة المذكورة صراحة فقط")
    clinical_summary: str = Field(default="", description="ملخص لما قيل فعلياً في سطر واحد")


class SaveSessionRequest(BaseModel):
    doctor_name: str
    specialty: str
    dialect: str
    patient_id: Optional[int] = None
    patient_name: Optional[str] = "PT-1001"
    context_notes: Optional[str] = ""
    soap: dict


class GenerateDocRequest(BaseModel):
    template_id: str
    template_title: str
    template_prompt: Optional[str] = ""
    doctor_name: str
    specialty: str
    clinic: Optional[str] = "عيادة الرعاية الذكية"
    patient_name: str
    context_notes: Optional[str] = ""
    transcript: Optional[str] = ""
    soap: dict
    lang: Optional[str] = "ar"


class RefineNoteRequest(BaseModel):
    instruction: str
    soap: dict
    current_doc_text: Optional[str] = ""
    target: str = "soap"  # "soap" | "doc"
    lang: Optional[str] = "ar"


class EvidenceQueryRequest(BaseModel):
    question: str
    specialty: Optional[str] = "طب عام"
    country: Optional[str] = "مصر"
    region: Optional[str] = ""
    lang: Optional[str] = "ar"


class PatientCreateRequest(BaseModel):
    identifier: Optional[str] = ""
    name: Optional[str] = ""
    context_notes: Optional[str] = ""
    notes: Optional[str] = ""
    doctor_name: Optional[str] = ""


MAX_AUDIO_BYTES = 4_500_000


def validate_microphone_stream_bytes(data: bytes) -> bool:
    """Verify binary magic headers so only genuine browser MediaRecorder streams (WebM/EBML, MP4/ftyp, OGG) pass."""
    if len(data) < 16 or len(data) > MAX_AUDIO_BYTES:
        return False
    # WebM / Matroska EBML magic: 1A 45 DF A3
    if data[:4] == b"\x1a\x45\xdf\xa3":
        return True
    # OGG Opus magic: 'OggS'
    if data[:4] == b"OggS":
        return True
    # MP4 / M4A ISO Base Media magic: 'ftyp' at offset 4
    if data[4:8] == b"ftyp":
        return True
    return False


CANDIDATE_MODELS = [
    ("gemini-2.5-flash", "zero"),
    ("gemini-3-flash-preview", "low"),
    ("gemini-2.5-flash", "none"),
]


def normalize_audio_mime(content_type: Optional[str], filename: Optional[str]) -> str:
    raw = (content_type or "").split(";")[0].strip().lower()
    mapping = {
        "audio/webm": "audio/webm",
        "video/webm": "audio/webm",
        "audio/mp4": "audio/mp4",
        "video/mp4": "audio/mp4",
        "audio/x-m4a": "audio/mp4",
        "audio/m4a": "audio/m4a",
        "audio/aac": "audio/aac",
        "audio/ogg": "audio/ogg",
        "application/ogg": "audio/ogg",
        "audio/opus": "audio/ogg",
        "audio/mpeg": "audio/mp3",
        "audio/mp3": "audio/mp3",
        "audio/wav": "audio/wav",
        "audio/x-wav": "audio/wav",
        "audio/wave": "audio/wav",
    }
    if raw in mapping:
        return mapping[raw]

    ext = os.path.splitext(filename or "")[1].lower()
    ext_map = {
        ".webm": "audio/webm",
        ".mp4": "audio/mp4",
        ".m4a": "audio/mp4",
        ".ogg": "audio/ogg",
        ".opus": "audio/ogg",
        ".mp3": "audio/mp3",
        ".wav": "audio/wav",
    }
    return ext_map.get(ext, "audio/webm")


def sanitize_public_error(text: str) -> str:
    cleaned = re.sub(r"(?i)gemini[-\w.]*", "local-med-engine", text or "")
    cleaned = re.sub(r"(?i)google|googleapis|vertex", "engine-node", cleaned)
    return cleaned


def run_engine_generation(contents, schema=None, json_mode=False, timeout_ms=42_000) -> Optional[str]:
    """Unified fast multi-model helper with zero-thinking fast path and automatic fallback."""
    api_key = (os.getenv("GEMINI_API_KEY") or "").strip()
    if not api_key or api_key == "your_gemini_api_key_here":
        return None

    from google import genai
    from google.genai import types

    try:
        client = genai.Client(api_key=api_key, http_options=types.HttpOptions(timeout=timeout_ms))
    except Exception:
        client = genai.Client(api_key=api_key)

    start_ts = time.time()
    last_err = None
    for model_name, thinking_mode in CANDIDATE_MODELS:
        if time.time() - start_ts > 52:
            break

        config_kwargs = {}
        if json_mode:
            config_kwargs["response_mime_type"] = "application/json"

        if thinking_mode == "zero" and hasattr(types, "ThinkingConfig"):
            try:
                config_kwargs["thinking_config"] = types.ThinkingConfig(thinking_budget=0)
            except Exception:
                pass
        elif thinking_mode == "low" and hasattr(types, "ThinkingConfig"):
            try:
                config_kwargs["thinking_config"] = types.ThinkingConfig(thinking_level="low")
            except Exception:
                pass

        try:
            gen_config = types.GenerateContentConfig(**config_kwargs)
        except Exception:
            gen_config = types.GenerateContentConfig(
                response_mime_type="application/json" if json_mode else "text/plain"
            )

        try:
            res = client.models.generate_content(
                model=model_name,
                contents=contents,
                config=gen_config,
            )
            if res and getattr(res, "text", None):
                return res.text
        except Exception as err:
            last_err = err
            err_str = str(err)
            if "thinking" in err_str.lower() or "INVALID_ARGUMENT" in err_str or "400" in err_str:
                try:
                    plain_cfg = types.GenerateContentConfig(
                        response_mime_type="application/json" if json_mode else "text/plain"
                    )
                    res = client.models.generate_content(
                        model=model_name,
                        contents=contents,
                        config=plain_cfg,
                    )
                    if res and getattr(res, "text", None):
                        return res.text
                except Exception as retry_err:
                    last_err = retry_err
            continue
    raise RuntimeError(f"تعذر معالجة الصوت مؤقتاً ({str(last_err)[:80] if last_err else 'timeout'})")


def parse_soap_json(raw_text: str) -> dict:
    cleaned = (raw_text or "").strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned, flags=re.IGNORECASE)
        cleaned = re.sub(r"\s*```$", "", cleaned)

    try:
        data = json.loads(cleaned)
    except json.JSONDecodeError:
        match = re.search(r"\{[\s\S]*\}", cleaned)
        if not match:
            raise ValueError("لم يتمكن المحرك من إرجاع بيانات منظمة صالحة")
        data = json.loads(match.group(0))

    if isinstance(data, list) and data:
        data = data[0]
    if not isinstance(data, dict):
        raise ValueError("صيغة الاستجابة غير متوقعة")

    def clean_list(val):
        if not val:
            return []
        if isinstance(val, str):
            return [x.strip(" -•*") for x in val.split("\n") if x.strip()]
        if isinstance(val, list):
            return [str(x).strip() for x in val if str(x).strip()]
        return []

    def clean_str(val, fallback="غير مذكور في التسجيل"):
        if val is None:
            return fallback
        if isinstance(val, list):
            joined = "\n".join(str(x).strip() for x in val if str(x).strip())
            return joined or fallback
        s = str(val).strip()
        return s or fallback

    return {
        "has_audible_speech": bool(data.get("has_audible_speech", True)),
        "transcript": str(data.get("transcript") or "").strip(),
        "subjective": clean_str(data.get("subjective")),
        "objective": clean_str(data.get("objective")),
        "assessment": clean_str(data.get("assessment")),
        "plan": clean_str(data.get("plan")),
        "medications": clean_list(data.get("medications")),
        "follow_up_tasks": clean_list(data.get("follow_up_tasks")),
        "clinical_summary": clean_str(data.get("clinical_summary"), "تم توثيق الجلسة الطبية."),
    }


@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "service": "Doctor Notes Pro API",
        "engine": "saeed-aliraqi-laptop-node",
        "database": "supabase" if is_supabase_active() else "local-sqlite",
        "version": "2.2.0",
        "engine_ready": bool(os.getenv("GEMINI_API_KEY") and os.getenv("GEMINI_API_KEY") != "your_gemini_api_key_here"),
    }


ADMIN_SECRET = (os.getenv("ADMIN_PASSWORD") or "Saeed2026!").strip()
SESSION_SIGNING_KEY = (
    os.getenv("SESSION_SECRET")
    or os.getenv("GOOGLE_CLIENT_SECRET")
    or ADMIN_SECRET
).encode("utf-8")


def create_session_token(email: str, name: str) -> str:
    import base64 as _b64
    import hashlib as _hl
    import hmac as _hmac
    import time as _time

    payload = json.dumps(
        {"email": (email or "").strip().lower(), "name": (name or "").strip(), "iat": int(_time.time())},
        ensure_ascii=False,
        separators=(",", ":"),
    ).encode("utf-8")
    p_b64 = _b64.urlsafe_b64encode(payload).decode("ascii").rstrip("=")
    sig = _hmac.new(SESSION_SIGNING_KEY, p_b64.encode("ascii"), _hl.sha256).digest()
    s_b64 = _b64.urlsafe_b64encode(sig).decode("ascii").rstrip("=")
    return f"{p_b64}.{s_b64}"


def verify_session_token_from_request(request: Request) -> Optional[dict]:
    import base64 as _b64
    import hashlib as _hl
    import hmac as _hmac

    auth = (request.headers.get("authorization") or "").strip()
    if not auth.lower().startswith("bearer "):
        return None
    token = auth[7:].strip()
    if "." not in token:
        raise HTTPException(status_code=401, detail="جلسة غير صالحة، يرجى إعادة تسجيل الدخول.")
    p_b64, s_b64 = token.split(".", 1)
    expected_sig = _hmac.new(SESSION_SIGNING_KEY, p_b64.encode("ascii"), _hl.sha256).digest()
    expected_b64 = _b64.urlsafe_b64encode(expected_sig).decode("ascii").rstrip("=")
    if not _hmac.compare_digest(s_b64, expected_b64):
        raise HTTPException(status_code=401, detail="توقيع الجلسة غير صالح، يرجى إعادة تسجيل الدخول.")
    try:
        padded = p_b64 + "=" * (-len(p_b64) % 4)
        return json.loads(_b64.urlsafe_b64decode(padded.encode("ascii")).decode("utf-8"))
    except Exception:
        raise HTTPException(status_code=401, detail="تعذر قراءة بيانات الجلسة.")


@app.post("/api/auth/register")
def register(req: RegisterRequest):
    if not req.name.strip() or not req.email.strip() or not req.phone.strip() or len(req.password) < 4:
        raise HTTPException(
            status_code=400,
            detail="يرجى إدخال الاسم والبريد الإلكتروني ورقم الهاتف وكلمة مرور (4 أحرف على الأقل).",
        )
    existing = db_find_doctor_by_email(req.email)
    if existing:
        raise HTTPException(
            status_code=409,
            detail="هذا البريد الإلكتروني مسجل مسبقاً. يرجى استخدام تبويب (تسجيل الدخول).",
        )
    existing_phone = db_find_doctor_by_phone(req.phone)
    if existing_phone:
        raise HTTPException(
            status_code=409,
            detail="رقم الهاتف هذا مسجل مسبقاً لحساب آخر. يرجى تسجيل الدخول بحسابك.",
        )
    existing_device = db_find_doctor_by_device_id(req.device_id)
    if existing_device:
        raise HTTPException(
            status_code=409,
            detail="هذا الجهاز مسجل عليه حساب مسبقاً. يُسمح بحساب واحد فقط لكل جهاز؛ يرجى تسجيل الدخول بحسابك المسجل.",
        )
    doctor = db_register_doctor(req.model_dump())
    return {"token": f"dn-auth-{doctor['id']}", "doctor": doctor}


@app.post("/api/auth/login")
def login(req: LoginRequest):
    if not req.email.strip() or not req.password:
        raise HTTPException(status_code=400, detail="يرجى إدخال البريد الإلكتروني وكلمة المرور.")

    existing = db_find_doctor_by_email(req.email)
    if not existing or not verify_password(req.password, existing.get("password_hash", "")):
        raise HTTPException(status_code=401, detail="البريد الإلكتروني أو كلمة المرور غير صحيحة.")

    slots = parse_device_slots(existing.get("device_id"))
    dtype = "desktop" if (req.device_type or "").lower() == "desktop" else "mobile"
    incoming_device = req.device_id.strip()

    # Seamless Single-Active-Device-Per-Slot (1 active mobile + 1 active desktop):
    # Never falsely lock out the legitimate clinician on browser/PWA/cache refresh;
    # instead, bind the active slot to this device and invalidate any other device in that slot.
    if slots.get(dtype, "") != incoming_device:
        slots[dtype] = incoming_device
        existing_lbl = (existing.get("device_label") or "").strip()
        new_lbl = (req.device_label or dtype).strip()
        combined_lbl = new_lbl if not existing_lbl or new_lbl in existing_lbl else f"{existing_lbl} + {new_lbl}"
        db_update_doctor_login(req.email, device_id=dump_device_slots(slots), device_label=combined_lbl)
    else:
        db_update_doctor_login(req.email)

    return {
        "token": f"dn-auth-{existing.get('id')}",
        "doctor": _public_doctor_dict(existing),
        "synced_slots": {"mobile": bool(slots["mobile"]), "desktop": bool(slots["desktop"])},
    }


@app.post("/api/auth/verify-device")
def verify_device(req: VerifyDeviceRequest):
    existing = db_find_doctor_by_email(req.email)
    if not existing:
        return {"valid": False}
    slots = parse_device_slots(existing.get("device_id"))
    dtype = "desktop" if (req.device_type or "").lower() == "desktop" else "mobile"
    bound = slots.get(dtype, "")
    if bound and bound != req.device_id.strip():
        return {"valid": False, "reason": "device_mismatch"}
    return {
        "valid": True,
        "doctor": _public_doctor_dict(existing),
        "synced_slots": {"mobile": bool(slots["mobile"]), "desktop": bool(slots["desktop"])},
    }


@app.get("/api/auth/google/start")
def google_oauth_start(request: Request):
    """Redirect directly to Google OAuth using clinicalsteps.com callback (zero Supabase branding)."""
    client_id = (os.getenv("GOOGLE_CLIENT_ID") or "").strip()
    if not client_id:
        raise HTTPException(status_code=503, detail="لم يتم ضبط GOOGLE_CLIENT_ID في إعدادات الخادم بعد.")
    base_url = "https://clinicalsteps.com"
    redirect_uri = f"{base_url}/api/auth/google/callback"
    params = urllib.parse.urlencode(
        {
            "client_id": client_id,
            "redirect_uri": redirect_uri,
            "response_type": "code",
            "scope": "openid email profile",
            "prompt": "select_account",
        }
    )
    return RedirectResponse(url=f"https://accounts.google.com/o/oauth2/v2/auth?{params}")


@app.get("/api/auth/google/callback")
def google_oauth_callback(code: Optional[str] = None, error: Optional[str] = None):
    """Exchange Google authorization code directly on clinicalsteps.com and return access_token to app."""
    if error or not code:
        return RedirectResponse(url="https://clinicalsteps.com/?auth_error=cancelled")

    client_id = (os.getenv("GOOGLE_CLIENT_ID") or "").strip()
    client_secret = (os.getenv("GOOGLE_CLIENT_SECRET") or "").strip()
    redirect_uri = "https://clinicalsteps.com/api/auth/google/callback"

    import httpx as _httpx

    try:
        tok_res = _httpx.post(
            "https://oauth2.googleapis.com/token",
            data={
                "code": code,
                "client_id": client_id,
                "client_secret": client_secret,
                "redirect_uri": redirect_uri,
                "grant_type": "authorization_code",
            },
            timeout=12.0,
        )
        if tok_res.status_code != 200:
            return RedirectResponse(url="https://clinicalsteps.com/?auth_error=token_failed")
        access_token = tok_res.json().get("access_token", "")
        if not access_token:
            return RedirectResponse(url="https://clinicalsteps.com/?auth_error=no_token")
        return RedirectResponse(url=f"https://clinicalsteps.com/#google_access_token={access_token}")
    except Exception:
        return RedirectResponse(url="https://clinicalsteps.com/?auth_error=network")


@app.post("/api/auth/google-sync")
def google_sync(req: GoogleSyncRequest):
    """Verify Google OAuth access_token directly via Google userinfo API, enforce dual-device sync, and sync doctor profile."""
    import httpx as _httpx

    try:
        r = _httpx.get(
            "https://www.googleapis.com/oauth2/v3/userinfo",
            headers={"Authorization": f"Bearer {req.access_token}"},
            timeout=10.0,
        )
        if r.status_code != 200:
            raise HTTPException(status_code=401, detail="انتهت جلسة Google، يرجى المحاولة مرة أخرى.")
        g_user = r.json()
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(status_code=502, detail="تعذر التحقق من حساب Google حالياً.")

    g_email = (g_user.get("email") or "").strip().lower()
    if not g_email:
        raise HTTPException(status_code=400, detail="لم يتم استلام البريد الإلكتروني من حساب Google.")

    g_name = (req.name or g_user.get("name") or g_email.split("@")[0]).strip()
    dtype = "desktop" if (req.device_type or "").lower() == "desktop" else "mobile"
    incoming_device = req.device_id.strip()

    existing = db_find_doctor_by_email(g_email)
    if existing:
        slots = parse_device_slots(existing.get("device_id"))
        if slots.get(dtype, "") != incoming_device:
            slots[dtype] = incoming_device
            existing_lbl = (existing.get("device_label") or "").strip()
            new_lbl = (req.device_label or dtype).strip()
            combined_lbl = new_lbl if not existing_lbl or new_lbl in existing_lbl else f"{existing_lbl} + {new_lbl}"
            db_update_doctor_login(g_email, device_id=dump_device_slots(slots), device_label=combined_lbl)
        else:
            db_update_doctor_login(g_email)
        pub_doc = _public_doctor_dict(existing)
        pub_doc["session_token"] = create_session_token(pub_doc.get("email", g_email), pub_doc.get("name", g_name))
        return {"status": "authenticated", "doctor": pub_doc}

    # New Google user: if phone & specialty not provided yet, ask frontend to collect them once
    if not (req.phone or "").strip() or not (req.specialty or "").strip():
        existing_device = db_find_doctor_by_device_id(incoming_device)
        if existing_device:
            raise HTTPException(
                status_code=409,
                detail="هذا الجهاز مسجل عليه حساب مسبقاً. يُسمح بحساب واحد فقط لكل جهاز؛ يرجى الدخول بحسابك المسجل.",
            )
        return {
            "status": "needs_profile",
            "google_profile": {"email": g_email, "name": g_name},
        }

    # Complete registration for new Google user
    existing_phone = db_find_doctor_by_phone(req.phone)
    if existing_phone:
        raise HTTPException(status_code=409, detail="رقم الهاتف هذا مسجل مسبقاً لحساب آخر.")
    existing_device = db_find_doctor_by_device_id(incoming_device)
    if existing_device:
        raise HTTPException(
            status_code=409,
            detail="هذا الجهاز مسجل عليه حساب مسبقاً. يُسمح بحساب واحد فقط لكل جهاز.",
        )

    doctor = db_register_doctor(
        {
            "name": g_name,
            "email": g_email,
            "phone": req.phone.strip(),
            "password": f"google_oauth_{incoming_device}",
            "specialty": req.specialty.strip(),
            "clinic": (req.clinic or "عيادة خاصة").strip(),
            "country": (req.country or "مصر").strip(),
            "region": (req.region or "").strip(),
            "role": "طبيب",
            "team_size": "1",
            "device_id": incoming_device,
            "device_type": dtype,
            "device_label": req.device_label or "",
        }
    )
    return {"status": "authenticated", "doctor": doctor}


@app.get("/api/admin/subscribers")
def admin_list_subscribers(admin_password: str):
    if admin_password.strip() != ADMIN_SECRET:
        raise HTTPException(status_code=401, detail="كلمة مرور الإدارة غير صحيحة")
    doctors = db_list_all_doctors()
    return {"total": len(doctors), "subscribers": doctors}


@app.post("/api/admin/unlock-device")
def admin_unlock_device(req: AdminUnlockDeviceRequest):
    if req.admin_password.strip() != ADMIN_SECRET:
        raise HTTPException(status_code=401, detail="كلمة مرور الإدارة غير صحيحة")
    db_update_doctor_login(req.email, device_id="UNLOCKED", device_label="تم فك القفل بواسطة الإدارة")
    return {"status": "unlocked", "email": req.email}


@app.post("/api/admin/set-plan")
def admin_set_plan(req: AdminSetPlanRequest):
    if req.admin_password.strip() != ADMIN_SECRET:
        raise HTTPException(status_code=401, detail="كلمة مرور الإدارة غير صحيحة")
    db_set_doctor_plan(req.email, req.plan)
    return {"status": "updated", "email": req.email, "plan": req.plan}


@app.get("/api/usage")
def get_usage(email: Optional[str] = None, doctor_name: Optional[str] = None):
    plan = "free"
    resolved_name = doctor_name or ""
    if email:
        doc = db_find_doctor_by_email(email)
        if doc:
            plan = "pro" if (doc.get("role") or "").upper().startswith("PRO") else "free"
            resolved_name = resolved_name or doc.get("name", "")
    used = db_count_doctor_sessions(resolved_name)
    return {
        "plan": plan,
        "used": used,
        "limit": None if plan == "pro" else FREE_SESSION_LIMIT,
        "remaining": None if plan == "pro" else max(0, FREE_SESSION_LIMIT - used),
    }


@app.post("/api/sessions/process")
async def process_audio(
    audio: UploadFile = File(...),
    doctor_name: str = Form("د. السيد إبراهيم"),
    doctor_email: str = Form(""),
    specialty: str = Form("جراحة قلب وأوعية دموية"),
    dialect: str = Form("المصرية"),
    context_notes: str = Form(""),
):
    start_ts = time.time()

    # Enforce 5 free sessions cap for Free plan clinicians
    is_pro = False
    if doctor_email.strip():
        doc = db_find_doctor_by_email(doctor_email)
        if doc and (doc.get("role") or "").upper().startswith("PRO"):
            is_pro = True
    if not is_pro:
        used_count = db_count_doctor_sessions(doctor_name)
        if used_count >= FREE_SESSION_LIMIT:
            raise HTTPException(
                status_code=402,
                detail=f"لقد استنفدت حد الباقة المجانية ({FREE_SESSION_LIMIT} جلسات مجانية). يرجى الترقية إلى الباقة الاحترافية (Pro) للاستمرار بعدد جلسات غير محدود.",
            )

    api_key = (os.getenv("GEMINI_API_KEY") or "").strip()
    if not api_key or api_key == "your_gemini_api_key_here":
        raise HTTPException(
            status_code=503,
            detail="خادم المعالجة غير متصل حالياً. يرجى التحقق من إعدادات الاتصال.",
        )

    audio_bytes = await audio.read()
    if not audio_bytes or len(audio_bytes) < 200:
        raise HTTPException(
            status_code=400,
            detail="التسجيل الصوتي قصير جداً أو فارغ. يرجى التحدث لبضع ثوانٍ ثم المحاولة مرة أخرى.",
        )
    if not validate_microphone_stream_bytes(audio_bytes):
        raise HTTPException(
            status_code=415,
            detail="يُسمح فقط بالتسجيل الصوتي المباشر عبر ميكروفون التطبيق المعتمد.",
        )

    mime_type = normalize_audio_mime(audio.content_type, audio.filename)
    audio_size_mb = len(audio_bytes) / (1024 * 1024)
    timeout_ms = 30_000 if audio_size_mb > 0.8 else 20_000

    try:
        from google.genai import types

        context_clause = f"\nمعطيات وملاحظات أولية مسجلة مسبقاً عن الحالة: {context_notes}\n" if context_notes.strip() else ""
        prompt = (
            f"أنت موثق طبي صوتي صارم الدقة (Strict Verbatim AI Medical Scribe). "
            f"مهمتك تفريغ وتوثيق ما يُنطق فعلياً في هذا الملف الصوتي بين الطبيب ({doctor_name}، تخصص: {specialty}) والمريض باللهجة {dialect}. "
            f"{context_clause}\n"
            "قواعد صارمة جداً لمنع الاختلاق (Zero Hallucination Rules):\n"
            "1. إذا كان الملف الصوتي صامتاً، أو به هواء/وش/ضوضاء خلفية فقط، أو نقرات بدون كلام بشري واضح ومفهوم، "
            "يجب حتماً أن تجعل \"has_audible_speech\": false وتترك \"transcript\": \"\" وجميع الحقول الأخرى فارغة تماماً — إياك أن تؤلف أو تخترع أي مريض أو أعراض أو صداع أو ضغط أو أدوية من خيالك!\n"
            "2. حتى لو وُجد كلام قصير غير طبي (مثل تجربة الميكروفون: ألو، واحد اثنين)، اجعل \"has_audible_speech\": false ولا تؤلف تقريراً طبياً.\n"
            "3. عند وجود حوار طبي حقيقي مسموع فقط، اجعل \"has_audible_speech\": true ووثّق فقط ما ذُكر صراحةً في الصوت دون إضافة أي رقم أو تشخيص أو دواء لم يُنطق (وأي قسم لم يُذكر اكتب فيه 'غير مذكور في التسجيل'). لا تسجل أسماء شخصية للمريض.\n"
            "أرجع JSON فقط بالمفاتيح التالية:\n"
            '{"has_audible_speech":true,"transcript":"","subjective":"","objective":"","assessment":"","plan":"","medications":[],"follow_up_tasks":[],"clinical_summary":""}'
        )

        audio_part = types.Part.from_bytes(data=audio_bytes, mime_type=mime_type)
        raw_text = run_engine_generation(
            contents=[audio_part, prompt],
            schema=SoapNote,
            json_mode=True,
            timeout_ms=timeout_ms,
        )
        soap_data = parse_soap_json(raw_text)
        transcript_clean = soap_data.get("transcript", "").strip()
        no_speech_markers = ["لا يوجد صوت", "صامت", "لا يوجد كلام", "لا يوجد حوار", "no speech", "silence", "silent"]
        is_silent_transcript = (
            len(transcript_clean) < 6
            or any(m in transcript_clean.lower() for m in no_speech_markers)
        )
        if not soap_data.get("has_audible_speech") or is_silent_transcript:
            raise HTTPException(
                status_code=422,
                detail="لم يتم رصد أي حديث طبي مسموع في التسجيل (التسجيل صامت أو غير واضح). يرجى التحدث بوضوح أمام الميكروفون ثم إعادة المحاولة.",
            )

        elapsed = round(time.time() - start_ts, 2)
        return {
            "soap": soap_data,
            "mode": "ai",
            "engine": "saeed-local-node",
            "processing_seconds": elapsed,
        }
    except HTTPException:
        raise
    except Exception as e:
        safe_msg = sanitize_public_error(str(e)[:140])
        raise HTTPException(
            status_code=502,
            detail=f"تعذر إتمام التحليل عبر الخادم المؤقت حالياً ({safe_msg}). يرجى الضغط على إعادة المحاولة.",
        )


@app.post("/api/sessions/generate-document")
def generate_document(req: GenerateDocRequest):
    """Transform the current session SOAP + transcript into any clinical template (Referral, Patient Letter, H&P, Discharge, etc.)."""
    lang_note = "باللغة الإنجليزية الطبية المهنية" if req.lang == "en" else "باللغة العربية الطبية المهنية الواضحة"
    fallback_doc = (
        f"{req.template_title}\n"
        f"التاريخ: {datetime.now().strftime('%Y-%m-%d')}\n"
        f"الطبيب: {req.doctor_name} ({req.specialty}) — {req.clinic}\n"
        f"المريض: {req.patient_name}\n"
        f"----------------------------------------\n"
        f"الملخص الإكلينيكي:\n{req.soap.get('clinical_summary', '')}\n\n"
        f"التفاصيل الطبية والتاريخ المرضي:\n{req.soap.get('subjective', '')}\n\n"
        f"الفحص والعلامات الحيوية:\n{req.soap.get('objective', '')}\n\n"
        f"التقييم الطبي:\n{req.soap.get('assessment', '')}\n\n"
        f"التوصيات والخطة:\n{req.soap.get('plan', '')}\n"
    )

    try:
        prompt = (
            f"أنت مساعد توثيق طبي إداري. حوّل بيانات الجلسة الطبية التالية إلى مستند رسمي بعنوان «{req.template_title}» {lang_note}.\n"
            f"تعليمات القالب: {req.template_prompt or 'صياغة طبية رسمية منظمة وجاهزة للطباعة.'}\n"
            f"الطبيب: {req.doctor_name} ({req.specialty}) - {req.clinic}\n"
            f"المريض: {req.patient_name}\n"
            f"سياق إضافي: {req.context_notes or 'لا يوجد'}\n"
            f"بيانات SOAP المعتمدة:\n{json.dumps(req.soap, ensure_ascii=False)}\n"
            "أخرج نص المستند النهائي مباشرة بتنسيق واضح وعناوين فرعية نظيفة بدون علامات برمجية."
        )
        out = run_engine_generation(contents=prompt, json_mode=False, timeout_ms=24_000)
        return {"content": (out or fallback_doc).strip(), "engine": "saeed-local-node"}
    except Exception:
        return {"content": fallback_doc, "engine": "saeed-local-node"}


@app.post("/api/sessions/refine")
def refine_note(req: RefineNoteRequest):
    """Apply natural-language clinician commands (e.g. shorten, translate to English, add sick leave note) via bottom bar."""
    try:
        if req.target == "doc" and req.current_doc_text:
            prompt = (
                f"عدّل المستند الطبي التالي بناءً على طلب الطبيب: «{req.instruction}».\n"
                f"المستند الحالي:\n{req.current_doc_text}\n"
                "أعد المستند المعدّل فقط بدون أي مقدمات."
            )
            out = run_engine_generation(contents=prompt, json_mode=False, timeout_ms=22_000)
            return {"doc_text": (out or req.current_doc_text).strip()}

        prompt = (
            f"عدّل تقرير SOAP الطبي التالي بناءً على توجيه الطبيب المعالج: «{req.instruction}».\n"
            f"التقرير الحالي:\n{json.dumps(req.soap, ensure_ascii=False)}\n"
            "أرجع JSON فقط بنفس المفاتيح (transcript, subjective, objective, assessment, plan, medications, follow_up_tasks, clinical_summary)."
        )
        out = run_engine_generation(contents=prompt, schema=SoapNote, json_mode=True, timeout_ms=24_000)
        if not out:
            return {"soap": req.soap}
        updated = parse_soap_json(out)
        # Preserve original transcript if refinement omitted it
        if not updated.get("transcript") or updated["transcript"] == "تم تفريغ الحوار الصوتي واستخلاص الملاحظات الإكلينيكية.":
            updated["transcript"] = req.soap.get("transcript", "")
        return {"soap": updated}
    except Exception as e:
        raise HTTPException(status_code=502, detail=sanitize_public_error(str(e)[:120]))


@app.post("/api/evidence/ask")
def ask_evidence(req: EvidenceQueryRequest):
    """Educational medical literature & guideline reference assistant (Zero patient data / Non-diagnostic)."""
    lang_inst = "Answer in clear clinical English." if req.lang == "en" else "أجب باللغة العربية الطبية الواضحة مع ذكر المصطلحات العلمية الإنجليزية بين قوسين."
    fallback_answer = (
        "ملخص مرجعي تعليمي (وفق الإرشادات الإكلينيكية القياسية):\n"
        "• يُنصح بمراجعة التاريخ المرضي والعلامات الحيوية والفحوصات المعملية الأولية وفق البروتوكولات المعتمدة.\n"
        "• تُحدد الجرعات والخطة العلاجية بواسطة الطبيب المعالج بعد استبعاد موانع الاستعمال والتداخلات الدوائية.\n\n"
        "تنبيه تنظيمي: هذه المعلومات مرجعية تعليمية عامة ولا تُعد تشخيصاً أو وصفة طبية لمريض محدد."
    )
    try:
        prompt = (
            "أنت مساعد مراجع وأدلة إكلينيكية تعليمية للأطباء فقط (Medical Literature & Guidelines Reference Tool — Not a Medical Device). "
            f"تخصص الطبيب السائل: {req.specialty}، النطاق الجغرافي للبروتوكولات: {req.country} {req.region}. "
            f"{lang_inst}\n"
            "لخّص الإرشادات العلمية المعتمدة عالمياً ومحلياً بشكل منظم في نقاط واضحة (الخلفية العلمية، المعايير الإرشادية، المراجع العامة مثل ESC/AHA/NICE/WHO)، "
            "واختم بسطر قصير يذكّر بأن الملخص مرجعي تعليمي والقرار الإكلينيكي للطبيب المعالج.\n"
            f"السؤال العلمي: {req.question}"
        )
        out = run_engine_generation(contents=prompt, json_mode=False, timeout_ms=25_000)
        return {"answer": (out or fallback_answer).strip(), "engine": "saeed-local-node"}
    except Exception:
        return {"answer": fallback_answer, "engine": "saeed-local-node"}


@app.post("/api/sessions/save")
def save_session(req: SaveSessionRequest):
    return db_save_session(
        doctor_name=req.doctor_name,
        specialty=req.specialty,
        dialect=req.dialect,
        patient_identifier=req.patient_name or "PT-1001",
        context_notes=req.context_notes or "",
        soap=req.soap,
        patient_id=req.patient_id,
    )


@app.get("/api/sessions")
def list_sessions(request: Request, doctor_name: Optional[str] = None):
    claims = verify_session_token_from_request(request)
    effective_name = (claims.get("name") if claims else doctor_name) or ""
    if not effective_name.strip():
        return {"sessions": []}
    return {"sessions": db_list_sessions(doctor_name=effective_name)}


@app.get("/api/patients")
def list_patients(request: Request, doctor_name: Optional[str] = None):
    claims = verify_session_token_from_request(request)
    effective_name = (claims.get("name") if claims else doctor_name) or ""
    if not effective_name.strip():
        return {"patients": []}
    return {"patients": db_list_patients(doctor_name=effective_name)}


@app.post("/api/patients")
def create_patient(request: Request, req: PatientCreateRequest):
    claims = verify_session_token_from_request(request)
    ident = (req.identifier or req.name or "").strip()
    if not ident:
        raise HTTPException(status_code=400, detail="يرجى إدخال كود الحالة المرجعي")
    ctx = (req.context_notes or req.notes or "").strip()
    effective_doc = (claims.get("name") if claims else (req.doctor_name or "")) or ""
    return db_upsert_patient(identifier=ident, context_notes=ctx, doctor_name=effective_doc)
