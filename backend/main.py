import os
import re
import json
import time
import sqlite3
from datetime import datetime, timedelta
from typing import Optional, List
from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from dotenv import load_dotenv

load_dotenv()

app = FastAPI(title="Doctor Notes Pro API", version="2.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

DB_DIR = "/tmp" if os.getenv("VERCEL") else os.path.dirname(__file__)
DB_PATH = os.path.join(DB_DIR, "doctor_notes.db")


def init_db():
    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    c.execute(
        """
        CREATE TABLE IF NOT EXISTS sessions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            doctor_name TEXT NOT NULL,
            specialty TEXT NOT NULL,
            dialect TEXT NOT NULL,
            patient_name TEXT,
            soap_json TEXT NOT NULL,
            created_at TEXT NOT NULL
        )
        """
    )
    c.execute(
        """
        CREATE TABLE IF NOT EXISTS patients (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            age TEXT,
            gender TEXT,
            phone TEXT,
            notes TEXT,
            created_at TEXT NOT NULL
        )
        """
    )
    conn.commit()
    conn.close()


init_db()


class LoginRequest(BaseModel):
    email: Optional[str] = "doctor@clinic.ai"
    password: Optional[str] = "demo"
    name: Optional[str] = "د. السيد إبراهيم"
    specialty: Optional[str] = "جراحة قلب وأوعية دموية"
    clinic: Optional[str] = "عيادة الرعاية الذكية"
    country: Optional[str] = "مصر"
    region: Optional[str] = "القاهرة"
    role: Optional[str] = "مدير عيادة / استشاري"
    team_size: Optional[str] = "2-10"


class SoapNote(BaseModel):
    transcript: str = Field(default="", description="تفريغ نصي منظم للحوار بين الطبيب والمريض")
    subjective: str = Field(default="", description="الشكوى الرئيسية وتاريخ المرض الحالي")
    objective: str = Field(default="", description="الفحص السريري والعلامات الحيوية")
    assessment: str = Field(default="", description="التقييم الطبي والتشخيص المبدئي")
    plan: str = Field(default="", description="الخطة العلاجية والإرشادات والمتابعة")
    medications: List[str] = Field(default_factory=list, description="قائمة الأدوية والجرعات")
    follow_up_tasks: List[str] = Field(default_factory=list, description="مهام المتابعة والفحوصات والتحاليل المطلوبة")
    clinical_summary: str = Field(default="", description="ملخص إكلينيكي مركز في سطر واحد")


class SaveSessionRequest(BaseModel):
    doctor_name: str
    specialty: str
    dialect: str
    patient_name: Optional[str] = "PT-101"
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
    name: str  # Stores Patient Identifier / MRN code only
    age: Optional[str] = ""
    gender: Optional[str] = ""
    phone: Optional[str] = ""
    notes: Optional[str] = ""


DEMO_SCENARIOS = {
    "cardiology": {
        "patient_name": "PT-1042",
        "soap": {
            "transcript": (
                "الطبيب: أهلاً بك، ألف سلامة عليك، احكيلي إيه اللي تاعبك؟\n"
                "المريض: الله يسلمك يا دكتور، بقالي أسبوعين كل ما أطلع السلم أو أمشي مشوار سريع بحس بضغطة وتقل في نص صدري، وساعات بتسمّع في كتفي الشمال، ولما بقعد أرتاح خمس دقايق بتروح.\n"
                "الطبيب: بتحس معاها بنهجان أو عرق بارد؟ وضغطك أخباره إيه؟\n"
                "المريض: أيوه في نهجان خفيف، وأنا عندي ضغط من زمان بس مش منتظم على الدوا، وكنت بدخن وبطلت من سنتين.\n"
                "الطبيب: تمام، بعد الفحص ضغطك حالياً 145 على 90 والنبض 84 منتظم والأكسجين 97%، وصوت القلب والرئة سليم. الأعراض دي ماشية مع ذبحة صدرية مستقرة محتاجة نطمن عليها برسم قلب بالمجهود وإيكو وتحاليل دهون وسكر تراكمي، وهنبدأ أسبرين وبيسوبرولول ودوا كوليسترول مع قرص تحت اللسان عند اللزوم."
            ),
            "subjective": "يشكو المريض (58 سنة، مدخن سابق ومصاب بارتفاع ضغط الدم غير المنتظم على العلاج) من ألم ضاغط في منتصف الصدر يمتد أحياناً إلى الكتف الأيسر عند صعود السلم أو بذل مجهود منذ أسبوعين، ويختفي خلال 5 دقائق من الراحة، مصحوباً بنهجان خفيف.",
            "objective": "المريض واعٍ ومتعاون. العلامات الحيوية: ضغط الدم 145/90 مم زئبق، النبض 84 نبضة/دقيقة منتظم، تشبع الأكسجين 97%. أصوات القلب S1 و S2 منتظمة بدون لغط واضح، والرئتان صافيتان، ولا يوجد تورم بالطرفين السفليين.",
            "assessment": "اشتباه ذبحة صدرية مستقرة (Stable Angina Pectoris) مع ارتفاع ضغط دم غير منضبط.",
            "plan": "1. إجراء رسم قلب بالمجهود (Exercise Stress ECG) وإيكو على القلب (Echocardiography).\n2. تحاليل صورة دم كاملة، ملف الدهون الكامل (Lipid Profile)، والسكر التراكمي HbA1c.\n3. تقليل الملح والدهون المشبعة والامتناع عن المجهود البدني العنيف لحين ظهور الفحوصات.\n4. التوجه للطوارئ فوراً في حال استمرار ألم الصدر أكثر من 15 دقيقة وقت الراحة.",
            "medications": [
                "Aspirin Protect 100mg — قرص واحد يومياً بعد الغداء",
                "Bisoprolol 5mg — قرص واحد صباحاً يومياً",
                "Atorvastatin 40mg — قرص واحد مساءً يومياً",
                "Nitroglycerin 0.5mg تحت اللسان — قرص عند الشعور بألم الصدر"
            ],
            "follow_up_tasks": [
                "مراجعة نتائج الإيكو ورسم القلب بالمجهود خلال أسبوع",
                "متابعة تحليل ملف الدهون (Lipid Profile) والسكر التراكمي HbA1c",
                "قياس ضغط الدم يومياً صباحاً ومساءً وتسجيل القراءات"
            ],
            "clinical_summary": "اشتباه ذبحة صدرية مستقرة لمريض ضغط؛ تم بدء العلاج الدوائي الواقي وطلب إيكو ورسم قلب بالمجهود."
        },
    },
    "migraine": {
        "patient_name": "PT-1089",
        "soap": {
            "transcript": (
                "الطبيب: سلامتك، الصداع بادئ معاك من امتى؟\n"
                "المريض: من 3 أيام يا دكتور، صداع بينبض في الجنب اليمين من راسي، أول ما أبص في النور أو شاشة اللابتوب بيزيد جداً ومعاه غثيان خفيف ومش عارف أنام كويس من ضغط الشغل.\n"
                "الطبيب: في زغللة في العين أو تنميل في الإيد أو سخونية؟\n"
                "المريض: لا الحمد لله مفيش، بس إرهاق جامد والصداع بيعطلني عن الشغل.\n"
                "الطبيب: ضغطك 125/80 ممتاز والنبض 76 والحرارة 36.8 والفحص العصبي سليم تماماً. دي نوبة صداع نصفي حاد بسبب الإجهاد وقلة النوم. هكتبلك سوماتريبتان وقت بداية النوبة وباراسيتامول وميتوكلوبراميد للغثيان، مع راحة في إضاءة هادية وتقليل الكافيين والشاشات يومين."
            ),
            "subjective": "يشكو المريض (42 سنة) من صداع نصفي نابض متكرر في الجانب الأيمن منذ 3 أيام يزداد مع الإضاءة القوية والضوضاء، مصحوباً بغثيان خفيف وإرهاق عام بسبب قلة النوم وضغط العمل.",
            "objective": "المريض واعٍ ومدرك، العلامات الحيوية مستقرة: ضغط الدم 125/80 مم زئبق، النبض 76 نبضة/دقيقة، درجة الحرارة 36.8°م. الفحص العصبي سليم ولا توجد علامات عصبية بؤرية أو تيبس بالرقبة.",
            "assessment": "صداع نصفي حاد بدون هالة (Acute Migraine without Aura) محفّز بالإجهاد وقلة النوم.",
            "plan": "1. الراحة في غرفة هادئة وخافتة الإضاءة عند بدء النوبة.\n2. الإكثار من شرب الماء والسوائل وتنظيم ساعات النوم.\n3. تقليل الكافيين والشاشات لمدة 48 ساعة.\n4. مراجعة العيادة في حال استمرار الصداع أكثر من 5 أيام أو ظهور أعراض بصرية.",
            "medications": [
                "Sumatriptan 50mg — قرص واحد عند بداية النوبة (بحد أقصى قرصين يومياً)",
                "Paracetamol 500mg — قرصان كل 8 ساعات عند اللزوم",
                "Metoclopramide 10mg — قرص قبل الأكل بربع ساعة عند اللزوم للغثيان"
            ],
            "follow_up_tasks": [
                "متابعة استجابة الصداع بعد 5 أيام في حال عدم التحسن",
                "تدوين يوميات نوبات الصداع ومحفزاتها لمدة أسبوعين"
            ],
            "clinical_summary": "حالة صداع نصفي حاد مستقرة؛ تم وصف العلاج الإسعافي والوقائي مع إرشادات الراحة والمتابعة."
        },
    },
}

CANDIDATE_MODELS = [
    ("gemini-3.8-flash", True),
    ("gemini-3.6-flash", True),
    ("gemini-3.5-flash-lite", False),
    ("gemini-2.5-flash", False),
    ("gemini-2.0-flash", False),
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


def run_engine_generation(contents, schema=None, json_mode=False, timeout_ms=28_000) -> Optional[str]:
    """Unified fast multi-model helper with low thinking latency and automatic fallback."""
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
    for model_name, use_low_thinking in CANDIDATE_MODELS:
        if time.time() - start_ts > 50:
            break

        config_kwargs = {"temperature": 0.2}
        if json_mode:
            config_kwargs["response_mime_type"] = "application/json"
            if schema is not None:
                config_kwargs["response_schema"] = schema

        if use_low_thinking and hasattr(types, "ThinkingConfig"):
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
            err_str = str(err)
            if "thinking" in err_str.lower() or "INVALID_ARGUMENT" in err_str:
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
                except Exception:
                    pass
            continue
    raise RuntimeError("الخادم المؤقت مشغول حالياً بمعالجة طلب آخر")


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
        "transcript": clean_str(data.get("transcript"), "تم تفريغ الحوار الصوتي واستخلاص الملاحظات الإكلينيكية."),
        "subjective": clean_str(data.get("subjective")),
        "objective": clean_str(data.get("objective")),
        "assessment": clean_str(data.get("assessment")),
        "plan": clean_str(data.get("plan")),
        "medications": clean_list(data.get("medications")),
        "follow_up_tasks": clean_list(data.get("follow_up_tasks")),
        "clinical_summary": clean_str(data.get("clinical_summary"), "تم توثيق الجلسة الطبية بنجاح."),
    }


@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "service": "Doctor Notes Pro API",
        "engine": "saeed-aliraqi-laptop-node",
        "version": "2.0.0",
        "engine_ready": bool(os.getenv("GEMINI_API_KEY") and os.getenv("GEMINI_API_KEY") != "your_gemini_api_key_here"),
    }


@app.post("/api/auth/login")
def login(req: LoginRequest):
    return {
        "token": "mvp-pro-token-2026",
        "doctor": {
            "name": req.name or "د. السيد إبراهيم",
            "specialty": req.specialty or "جراحة قلب وأوعية دموية",
            "clinic": req.clinic or "عيادة الرعاية الذكية",
            "country": req.country or "مصر",
            "region": req.region or "القاهرة",
            "role": req.role or "مدير عيادة / استشاري",
            "team_size": req.team_size or "2-10",
            "email": req.email or "doctor@clinic.ai",
        },
    }


@app.post("/api/sessions/process")
async def process_audio(
    audio: Optional[UploadFile] = File(None),
    doctor_name: str = Form("د. السيد إبراهيم"),
    specialty: str = Form("جراحة قلب وأوعية دموية"),
    dialect: str = Form("المصرية"),
    context_notes: str = Form(""),
    demo_mode: bool = Form(False),
    demo_scenario: str = Form("cardiology"),
):
    start_ts = time.time()
    scenario = DEMO_SCENARIOS.get(demo_scenario, DEMO_SCENARIOS["cardiology"])

    if demo_mode or audio is None:
        return {
            "soap": scenario["soap"],
            "suggested_patient": scenario["patient_name"],
            "mode": "demo",
            "engine": "saeed-local-node",
            "processing_seconds": round(time.time() - start_ts, 2),
        }

    api_key = (os.getenv("GEMINI_API_KEY") or "").strip()
    if not api_key or api_key == "your_gemini_api_key_here":
        return {
            "soap": scenario["soap"],
            "suggested_patient": scenario["patient_name"],
            "mode": "demo_fallback",
            "engine": "saeed-local-node",
            "notice": "تم استخدام البيانات التجريبية لعدم اتصال خادم المعالجة المؤقت حالياً.",
            "processing_seconds": round(time.time() - start_ts, 2),
        }

    audio_bytes = await audio.read()
    if not audio_bytes or len(audio_bytes) < 200:
        raise HTTPException(
            status_code=400,
            detail="التسجيل الصوتي قصير جداً أو فارغ. يرجى التحدث لبضع ثوانٍ ثم المحاولة مرة أخرى.",
        )

    mime_type = normalize_audio_mime(audio.content_type, audio.filename)
    audio_size_mb = len(audio_bytes) / (1024 * 1024)
    timeout_ms = 45_000 if audio_size_mb > 0.8 else 28_000

    try:
        from google.genai import types

        context_clause = f"\nمعطيات وملاحظات أولية مسجلة مسبقاً عن الحالة: {context_notes}\n" if context_notes.strip() else ""
        prompt = (
            f"أنت موثق طبي إكلينيكي محترف (AI Medical Scribe - أداة توثيق إداري بدون اتخاذ قرارات طبية مستقلة). "
            f"استمع لهذا الحوار الطبي بين الطبيب ({doctor_name}، تخصص: {specialty}) والمريض المتحدث باللهجة {dialect}. "
            f"{context_clause}"
            "وثّق ما ورد في الجلسة بدقة وأمانة دون اختلاق معلومات غير مذكورة، ولا تسجل أي أسماء شخصية أو أرقام هواتف في النص (استخدم كلمة المريض فقط)، وأرجع JSON فقط بالمفاتيح التالية:\n"
            '{"transcript":"تفريغ نصي مرتب للحوار بصيغة الطبيب: ... المريض: ...",'
            '"subjective":"الشكوى الرئيسية وتفاصيل التاريخ المرضي المذكورة",'
            '"objective":"الفحص السريري والعلامات الحيوية المذكورة أو غير مذكور في التسجيل",'
            '"assessment":"التقييم أو الانطباع الطبي المذكور في الجلسة",'
            '"plan":"الخطة العلاجية والفحوصات والإرشادات مرقمة",'
            '"medications":["الدواء والجرعة والتكرار كما ذُكر"],'
            '"follow_up_tasks":["مهام المتابعة أو التحاليل المطلوبة"],'
            '"clinical_summary":"ملخص إكلينيكي مركز في سطر واحد"}'
        )

        audio_part = types.Part.from_bytes(data=audio_bytes, mime_type=mime_type)
        raw_text = run_engine_generation(
            contents=[audio_part, prompt],
            schema=SoapNote,
            json_mode=True,
            timeout_ms=timeout_ms,
        )
        soap_data = parse_soap_json(raw_text)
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


def purge_expired_sessions():
    """Automatically delete clinical session drafts older than 14 days (Heidi-style retention)."""
    cutoff = (datetime.now() - timedelta(days=14)).isoformat()
    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    c.execute("DELETE FROM sessions WHERE created_at < ?", (cutoff,))
    conn.commit()
    conn.close()


@app.post("/api/sessions/save")
def save_session(req: SaveSessionRequest):
    purge_expired_sessions()
    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    created_at = datetime.now().isoformat()
    c.execute(
        """
        INSERT INTO sessions (doctor_name, specialty, dialect, patient_name, soap_json, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
        """,
        (
            req.doctor_name,
            req.specialty,
            req.dialect,
            req.patient_name,
            json.dumps(req.soap, ensure_ascii=False),
            created_at,
        ),
    )
    session_id = c.lastrowid
    conn.commit()
    conn.close()
    return {"id": session_id, "created_at": created_at, "status": "saved"}


@app.get("/api/sessions")
def list_sessions():
    purge_expired_sessions()
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    c = conn.cursor()
    rows = c.execute("SELECT * FROM sessions ORDER BY id DESC LIMIT 30").fetchall()
    conn.close()
    result = []
    for r in rows:
        result.append(
            {
                "id": r["id"],
                "doctor_name": r["doctor_name"],
                "specialty": r["specialty"],
                "dialect": r["dialect"],
                "patient_name": r["patient_name"],
                "soap": json.loads(r["soap_json"]),
                "created_at": r["created_at"],
            }
        )
    return {"sessions": result}


@app.get("/api/patients")
def list_patients():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    c = conn.cursor()
    rows = c.execute("SELECT * FROM patients ORDER BY id DESC LIMIT 50").fetchall()
    conn.close()
    return {"patients": [dict(r) for r in rows]}


@app.post("/api/patients")
def create_patient(req: PatientCreateRequest):
    if not req.name.strip():
        raise HTTPException(status_code=400, detail="يرجى إدخال كود المريض")
    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    created_at = datetime.now().isoformat()
    c.execute(
        """
        INSERT INTO patients (name, age, gender, phone, notes, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
        """,
        (req.name.strip(), req.age, req.gender, req.phone, req.notes, created_at),
    )
    pid = c.lastrowid
    conn.commit()
    conn.close()
    return {
        "id": pid,
        "name": req.name.strip(),
        "age": req.age,
        "gender": req.gender,
        "phone": req.phone,
        "notes": req.notes,
        "created_at": created_at,
    }
