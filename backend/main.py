import os
import json
import urllib.parse
from datetime import datetime, date, timedelta
from typing import Optional, List, Dict, Any

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import RedirectResponse
from pydantic import BaseModel
from dotenv import load_dotenv

load_dotenv()

app = FastAPI(title="Doctor Secretary SaaS API (سكرتير الدكتور)", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ---------------------------------------------------------------------------
# Preserved Google OAuth Routes for clinicalsteps.com
# ---------------------------------------------------------------------------

@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "product": "Doctor Secretary SaaS",
        "domain": "clinicalsteps.com",
        "google_oauth_configured": bool((os.getenv("GOOGLE_CLIENT_ID") or "").strip()),
        "gemini_configured": bool((os.getenv("GEMINI_API_KEY") or "").strip()),
        "time": datetime.utcnow().isoformat(),
    }


@app.get("/api/auth/google/start")
def google_oauth_start(request: Request):
    """Redirect directly to Google OAuth using clinicalsteps.com callback."""
    client_id = (os.getenv("GOOGLE_CLIENT_ID") or "").strip()
    if not client_id:
        raise HTTPException(
            status_code=503,
            detail="لم يتم ضبط GOOGLE_CLIENT_ID في إعدادات الخادم بعد.",
        )
    base_url = str(request.base_url).rstrip("/")
    if "clinicalsteps.com" in base_url:
        redirect_uri = "https://clinicalsteps.com/api/auth/google/callback"
    else:
        redirect_uri = f"{base_url}/api/auth/google/callback"

    params = urllib.parse.urlencode(
        {
            "client_id": client_id,
            "redirect_uri": redirect_uri,
            "response_type": "code",
            "scope": "openid email profile",
            "access_type": "offline",
            "prompt": "select_account",
        }
    )
    return RedirectResponse(url=f"https://accounts.google.com/o/oauth2/v2/auth?{params}")


@app.get("/api/auth/google/callback")
def google_oauth_callback(code: Optional[str] = None, error: Optional[str] = None):
    """Exchange Google authorization code on clinicalsteps.com and return access_token."""
    if error or not code:
        return RedirectResponse(url="https://clinicalsteps.com/#google_error=cancelled")
    import httpx

    client_id = (os.getenv("GOOGLE_CLIENT_ID") or "").strip()
    client_secret = (os.getenv("GOOGLE_CLIENT_SECRET") or "").strip()
    redirect_uri = "https://clinicalsteps.com/api/auth/google/callback"

    try:
        resp = httpx.post(
            "https://oauth2.googleapis.com/token",
            data={
                "code": code,
                "client_id": client_id,
                "client_secret": client_secret,
                "redirect_uri": redirect_uri,
                "grant_type": "authorization_code",
            },
            timeout=15.0,
        )
        data = resp.json()
        access_token = data.get("access_token", "")
        if not access_token:
            return RedirectResponse(url="https://clinicalsteps.com/#google_error=token_failed")
        return RedirectResponse(
            url=f"https://clinicalsteps.com/#google_access_token={access_token}"
        )
    except Exception:
        return RedirectResponse(url="https://clinicalsteps.com/#google_error=network_error")


class GoogleSyncRequest(BaseModel):
    access_token: str


@app.post("/api/auth/google-sync")
def google_sync(req: GoogleSyncRequest):
    """Verify Google OAuth access_token directly via Google userinfo API."""
    import httpx

    try:
        resp = httpx.get(
            "https://www.googleapis.com/oauth2/v3/userinfo",
            headers={"Authorization": f"Bearer {req.access_token}"},
            timeout=10.0,
        )
        if resp.status_code != 200:
            raise HTTPException(status_code=401, detail="انتهت جلسة Google، يرجى المحاولة مرة أخرى.")
        profile = resp.json()
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(status_code=502, detail="تعذر التحقق من حساب Google حالياً.")

    email = profile.get("email")
    name = profile.get("name") or (email.split("@")[0] if email else "دكتور")
    if not email:
        raise HTTPException(status_code=400, detail="لم يتم استلام البريد الإلكتروني من حساب Google.")

    return {
        "ok": True,
        "doctor": {
            "email": email,
            "name": name,
            "picture": profile.get("picture", ""),
            "clinic_slug": "dr-sayed",
            "plan": "pro",
        },
    }


# ---------------------------------------------------------------------------
# Multi-Tenant SaaS Store (In-memory demo seeded for Dr. Sayed + multi-clinic)
# Ready to plug into Supabase `clinics`, `appointments`, `conversations`, `doctor_alerts`
# ---------------------------------------------------------------------------

TODAY = date.today().isoformat()
TOMORROW = (date.today() + timedelta(days=1)).isoformat()

CLINICS: List[Dict[str, Any]] = [
    {
        "id": 1,
        "slug": "dr-sayed",
        "doctor_name": "د. سيد المنشاوي",
        "specialty": "باطنة وقلب",
        "clinic_name": "عيادة د. سيد التخصصية",
        "address": "المعادي - شارع النصر - برج الأطباء الدور الرابع",
        "consultation_fee": 500,
        "follow_up_fee": 200,
        "working_hours": "السبت - الخميس: 4 م إلى 10 م",
        "whatsapp_number": "+20 100 555 0199",
        "voice_number": "+20 2 2555 0100",
        "secretary_name": "سارة",
        "secretary_tone": "مصري ودود واحترافي",
        "auto_reply_enabled": True,
        "voice_ai_enabled": True,
        "plan": "Pro",
    },
    {
        "id": 2,
        "slug": "dr-mona",
        "doctor_name": "د. منى عبد الرحمن",
        "specialty": "أطفال وحديثي الولادة",
        "clinic_name": "مركز رعاية الطفل - د. منى",
        "address": "مدينة نصر - عباس العقاد - عمارة 18",
        "consultation_fee": 400,
        "follow_up_fee": 150,
        "working_hours": "يومياً ما عدا الجمعة: 1 م إلى 7 م",
        "whatsapp_number": "+20 122 444 0821",
        "voice_number": "+20 2 2444 0821",
        "secretary_name": "نور",
        "secretary_tone": "هادي ومطمئن للأمهات",
        "auto_reply_enabled": True,
        "voice_ai_enabled": True,
        "plan": "Pro",
    },
]

APPOINTMENTS: List[Dict[str, Any]] = [
    {
        "id": 101,
        "clinic_id": 1,
        "patient_name": "أحمد محمد علي",
        "patient_phone": "01012345678",
        "appointment_date": TODAY,
        "appointment_time": "16:30",
        "visit_type": "كشف جديد",
        "complaint_summary": "خفقان بسيط مع مجهود وقياس ضغط",
        "channel": "whatsapp",
        "status": "confirmed",
        "urgency": "normal",
    },
    {
        "id": 102,
        "clinic_id": 1,
        "patient_name": "فاطمة حسن",
        "patient_phone": "01198765432",
        "appointment_date": TODAY,
        "appointment_time": "17:00",
        "visit_type": "طوارئ",
        "complaint_summary": "دوخة وضيق نفس منذ الصباح — تم إبلاغ الدكتور فوراً",
        "channel": "voice",
        "status": "confirmed",
        "urgency": "urgent",
    },
    {
        "id": 103,
        "clinic_id": 1,
        "patient_name": "محمود إبراهيم",
        "patient_phone": "01233445566",
        "appointment_date": TODAY,
        "appointment_time": "18:00",
        "visit_type": "استشارة",
        "complaint_summary": "مراجعة تحاليل السكر التراكمي",
        "channel": "whatsapp",
        "status": "pending",
        "urgency": "normal",
    },
    {
        "id": 104,
        "clinic_id": 1,
        "patient_name": "سلمى خالد",
        "patient_phone": "01055667788",
        "appointment_date": TOMORROW,
        "appointment_time": "19:00",
        "visit_type": "كشف جديد",
        "complaint_summary": "متابعة ضغط الدم",
        "channel": "voice",
        "status": "confirmed",
        "urgency": "normal",
    },
    {
        "id": 201,
        "clinic_id": 2,
        "patient_name": "يوسف (والدته: ريم)",
        "patient_phone": "01099887766",
        "appointment_date": TODAY,
        "appointment_time": "14:00",
        "visit_type": "كشف جديد",
        "complaint_summary": "ارتفاع حرارة خفيف وكحة",
        "channel": "whatsapp",
        "status": "confirmed",
        "urgency": "normal",
    },
]

ALERTS: List[Dict[str, Any]] = [
    {
        "id": 1,
        "clinic_id": 1,
        "title": "حالة مستعجلة تم تحويلها",
        "body": "فاطمة حسن (مكالمة صوتية) ذكرت دوخة وضيق نفس — تم حجز أقرب موعد 5:00 م اليوم.",
        "severity": "urgent",
        "channel": "voice",
        "is_read": False,
        "created_at": "منذ 8 دقائق",
    },
    {
        "id": 2,
        "clinic_id": 1,
        "title": "حجز جديد عبر واتساب",
        "body": "أحمد محمد علي حجز كشف جديد الساعة 4:30 م اليوم.",
        "severity": "info",
        "channel": "whatsapp",
        "is_read": False,
        "created_at": "منذ 25 دقيقة",
    },
    {
        "id": 3,
        "clinic_id": 2,
        "title": "حجز جديد عبر واتساب",
        "body": "الطفل يوسف حجز الساعة 2:00 م اليوم.",
        "severity": "info",
        "channel": "whatsapp",
        "is_read": False,
        "created_at": "منذ ساعة",
    },
]


@app.get("/api/clinics")
def list_clinics():
    return {"clinics": CLINICS}


@app.get("/api/clinics/{clinic_id}/dashboard")
def get_dashboard(clinic_id: int):
    clinic = next((c for c in CLINICS if c["id"] == clinic_id), None)
    if not clinic:
        raise HTTPException(status_code=404, detail="العيادة غير موجودة")
    appts = [a for a in APPOINTMENTS if a["clinic_id"] == clinic_id]
    alerts = [a for a in ALERTS if a["clinic_id"] == clinic_id]
    today_appts = [a for a in appts if a["appointment_date"] == TODAY]
    urgent_count = sum(1 for a in appts if a["urgency"] == "urgent" and a["status"] != "cancelled")
    whatsapp_count = sum(1 for a in appts if a["channel"] == "whatsapp")
    voice_count = sum(1 for a in appts if a["channel"] == "voice")
    return {
        "clinic": clinic,
        "appointments": appts,
        "alerts": alerts,
        "report": {
            "total_appointments": len(appts),
            "today_count": len(today_appts),
            "urgent_count": urgent_count,
            "whatsapp_count": whatsapp_count,
            "voice_count": voice_count,
            "estimated_revenue": len(today_appts) * clinic["consultation_fee"],
            "ai_time_saved_hours": round(len(appts) * 0.25, 1),
        },
    }


class SimulateReplyRequest(BaseModel):
    clinic_id: int
    patient_name: Optional[str] = "مريض جديد"
    patient_phone: Optional[str] = "01000000000"
    channel: str = "whatsapp"  # "whatsapp" | "voice"
    message: str


@app.post("/api/secretary/simulate")
def simulate_secretary_reply(req: SimulateReplyRequest):
    """Smart AI secretary reply (WhatsApp or Voice) that replies in the patient's language (English/NZ default, Arabic if patient writes in Arabic)."""
    import re

    clinic = next((c for c in CLINICS if c["id"] == req.clinic_id), CLINICS[0])
    msg = req.message.strip()
    lower = msg.lower()
    is_arabic = bool(re.search(r"[\u0600-\u06FF]", msg))

    is_urgent = any(
        k in lower
        for k in ["urgent", "emergency", "chest", "breath", "bleeding", "dizzy", "severe", "pain", "طوارئ", "مستعجل", "صدر", "ضيق نفس", "نزيف"]
    )
    is_booking = any(
        k in lower
        for k in ["book", "appointment", "schedule", "visit", "today", "tomorrow", "slot", "حجز", "موعد", "احجز", "كشف"]
    )
    is_price = any(
        k in lower
        for k in ["price", "fee", "cost", "how much", "nzd", "سعر", "بكام", "تكلفة"]
    )
    is_address = any(
        k in lower
        for k in ["address", "where", "location", "directions", "hours", "عنوان", "فين", "مكان"]
    )

    booked_appt = None
    alert_created = None

    if is_arabic:
        if is_urgent:
            reply = f"أهلاً بحضرتك يا {req.patient_name}، أنا المساعد الذكي لعيادة {clinic['doctor_name']}. تم إبلاغ الدكتور فوراً وحجز أقرب أولوية طوارئ اليوم الساعة 5:30 م. لو الأعراض شديدة ياريت تتوجه لأقرب طوارئ فوراً."
        elif is_booking:
            reply = f"أهلاً بحضرتك في {clinic['clinic_name']}. تم تأكيد حجز موعدك مع {clinic['doctor_name']} اليوم الساعة 6:30 م."
        elif is_price:
            reply = f"رسوم الكشف مع {clinic['doctor_name']} هي {clinic['consultation_fee']} NZD. تحب أحجز لك موعد؟"
        elif is_address:
            reply = f"عنوان العيادة: {clinic['address']}. مواعيد العمل: {clinic['working_hours']}."
        else:
            reply = f"أهلاً بحضرتك في {clinic['clinic_name']}. أنا المساعد الذكي للعيادة، أقدر أساعدك في حجز موعد أو معرفة الرسوم والعنوان."
    else:
        if is_urgent:
            reply = (
                f"Kia ora {req.patient_name}, this is the AI Assistant for {clinic['doctor_name']}'s clinic. "
                f"Your symptoms sound urgent — I have alerted the doctor immediately and prioritized an urgent slot for you today at 5:30 PM. "
                f"If this is a medical emergency, please dial 111 or go to the nearest Emergency Department right away."
            )
        elif is_booking:
            reply = (
                f"Kia ora {req.patient_name}! Your appointment with {clinic['doctor_name']} is confirmed for today at 6:30 PM. "
                f"Consultation fee: ${clinic['consultation_fee']} NZD. Location: {clinic['address']}. "
                f"You'll receive a reminder 1 hour before your visit."
            )
        elif is_price:
            reply = (
                f"Kia ora! The consultation fee with {clinic['doctor_name']} ({clinic['specialty']}) is "
                f"${clinic['consultation_fee']} NZD (follow-up: ${clinic['follow_up_fee']} NZD). "
                f"Would you like me to book an appointment for you?"
            )
        elif is_address:
            reply = (
                f"{clinic['clinic_name']} is located at {clinic['address']}. "
                f"Hours: {clinic['working_hours']}. Would you like to book a visit?"
            )
        else:
            reply = (
                f"Kia ora {req.patient_name}! I'm the AI Assistant for {clinic['clinic_name']}. "
                f"I can help you book an appointment, check consultation fees (${clinic['consultation_fee']} NZD), "
                f"share our location, or escalate urgent concerns directly to {clinic['doctor_name']}. How can I help you today?"
            )

    if is_urgent:
        booked_appt = {
            "id": max((a["id"] for a in APPOINTMENTS), default=100) + 1,
            "clinic_id": clinic["id"],
            "patient_name": req.patient_name,
            "patient_phone": req.patient_phone,
            "appointment_date": TODAY,
            "appointment_time": "5:30 PM",
            "visit_type": "Urgent",
            "complaint_summary": msg[:90],
            "channel": req.channel,
            "status": "confirmed",
            "urgency": "urgent",
        }
        APPOINTMENTS.insert(0, booked_appt)
        alert_created = {
            "id": max((a["id"] for a in ALERTS), default=0) + 1,
            "clinic_id": clinic["id"],
            "title": "Urgent alert from Clinic AI Assistant",
            "body": f"{req.patient_name} ({req.channel}): {msg[:100]}",
            "severity": "urgent",
            "channel": req.channel,
            "is_read": False,
            "created_at": "Just now",
        }
        ALERTS.insert(0, alert_created)
    elif is_booking:
        booked_appt = {
            "id": max((a["id"] for a in APPOINTMENTS), default=100) + 1,
            "clinic_id": clinic["id"],
            "patient_name": req.patient_name,
            "patient_phone": req.patient_phone,
            "appointment_date": TODAY,
            "appointment_time": "6:30 PM",
            "visit_type": "New Visit",
            "complaint_summary": msg[:90],
            "channel": req.channel,
            "status": "confirmed",
            "urgency": "normal",
        }
        APPOINTMENTS.insert(0, booked_appt)
        alert_created = {
            "id": max((a["id"] for a in ALERTS), default=0) + 1,
            "clinic_id": clinic["id"],
            "title": "New confirmed booking",
            "body": f"{req.patient_name} booked for 6:30 PM via {req.channel}.",
            "severity": "info",
            "channel": req.channel,
            "is_read": False,
            "created_at": "Just now",
        }
        ALERTS.insert(0, alert_created)

    return {
        "reply": reply,
        "intent": "urgent" if is_urgent else "booking" if is_booking else "price" if is_price else "address" if is_address else "inquiry",
        "language": "ar" if is_arabic else "en-NZ",
        "booked_appointment": booked_appt,
        "alert_created": alert_created,
    }


@app.post("/api/alerts/{alert_id}/read")
def mark_alert_read(alert_id: int):
    for a in ALERTS:
        if a["id"] == alert_id:
            a["is_read"] = True
            return {"ok": True}
    return {"ok": False}


class WhatsAppChatRequest(BaseModel):
    email: Optional[str] = None
    phone: Optional[str] = None
    from_number: Optional[str] = None
    patient_name: Optional[str] = "Patient"
    message: str
    clinic_id: Optional[int] = 1


@app.post("/api/whatsapp/chat")
def whatsapp_chat_webhook(req: WhatsAppChatRequest):
    """Bridge endpoint for the Baileys whatsapp-worker at clinicalsteps.com."""
    sim = SimulateReplyRequest(
        clinic_id=req.clinic_id or 1,
        patient_name=req.patient_name or "WhatsApp Patient",
        patient_phone=req.from_number or req.phone or "01000000000",
        channel="whatsapp",
        message=req.message,
    )
    result = simulate_secretary_reply(sim)
    return {"ok": True, "reply": result["reply"], "intent": result["intent"]}


@app.get("/api/whatsapp/qr")
def whatsapp_get_qr(email: str = "dr.sayed@clinicalsteps.com"):
    """Fetch a real WhatsApp pairing QR code from the Baileys whatsapp-worker."""
    import httpx

    worker_url = (os.getenv("WHATSAPP_WORKER_URL") or "http://35.255.209.249:3001").strip().rstrip("/")
    worker_secret = (os.getenv("WHATSAPP_WORKER_SECRET") or "dn_wa_secret_2026").strip()
    if not worker_url:
        return {
            "ok": False,
            "status": "worker_not_configured",
            "qrDataUrl": None,
            "message": "Set WHATSAPP_WORKER_URL in Vercel env vars to connect your live Baileys WhatsApp worker.",
        }

    try:
        encoded_email = urllib.parse.quote(email, safe="")
        resp = httpx.get(
            f"{worker_url}/session/{encoded_email}/qr",
            headers={"x-worker-secret": worker_secret},
            timeout=15.0,
        )
        data = resp.json()
        return {
            "ok": True,
            "status": data.get("status", "connecting"),
            "qrDataUrl": data.get("qrDataUrl") or data.get("qr"),
        }
    except Exception as exc:
        return {
            "ok": False,
            "status": "worker_unreachable",
            "qrDataUrl": None,
            "message": f"Could not reach WhatsApp worker: {exc}",
        }


