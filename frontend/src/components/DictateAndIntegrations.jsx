import { useState, useRef } from 'react'
import {
  Mic,
  Square,
  Copy,
  Check,
  Search,
  Sparkles,
  Loader2,
  Blocks,
  X,
  User,
  Database,
  Monitor,
  ExternalLink,
  Zap,
  Clock,
  Gauge,
  FileCheck2,
} from 'lucide-react'

export function DictateView({ doctor, lang }) {
  const isAr = lang === 'ar'
  const [activeSubTab, setActiveSubTab] = useState('history') // history | snippets | tone
  const [recording, setRecording] = useState(false)
  const [processing, setProcessing] = useState(false)
  const [dictations, setDictations] = useState([])
  const [copiedId, setCopiedId] = useState(null)
  const [query, setQuery] = useState('')
  const [tone, setTone] = useState('formal')
  const [snippets, setSnippets] = useState([
    {
      trigger: isAr ? '/فحص_طبيعي' : '/normal_exam',
      expansion: isAr
        ? 'المريض واعٍ ومدرك، العلامات الحيوية مستقرة، فحص الصدر والقلب والبطن ضمن الحدود الطبيعية.'
        : 'Patient alert and oriented x3, vitals stable, cardiopulmonary and abdominal exams unremarkable.',
    },
    {
      trigger: isAr ? '/إرشادات_ضغط' : '/htn_advice',
      expansion: isAr
        ? 'الالتزام بتقليل الصوديوم في الطعام، المشي 30 دقيقة يومياً، وقياس الضغط صباحاً ومساءً.'
        : 'Low-sodium diet advised, 30 mins daily brisk walking, twice-daily home BP monitoring.',
    },
  ])
  const [newTrigger, setNewTrigger] = useState('')
  const [newExpansion, setNewExpansion] = useState('')

  const recorderRef = useRef(null)
  const chunksRef = useRef([])
  const streamRef = useRef(null)
  const startTsRef = useRef(0)

  const totalWords = dictations.reduce(
    (acc, d) => acc + (d.text ? d.text.trim().split(/\s+/).length : 0),
    0
  )
  const minsSaved = Math.round((totalWords / 40) * 10) / 10
  const avgWpm = dictations.length > 0 ? 145 : 0

  const startDictation = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      streamRef.current = stream
      const rec = new MediaRecorder(stream, { audioBitsPerSecond: 16000 })
      recorderRef.current = rec
      chunksRef.current = []
      rec.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data)
      }
      rec.start(500)
      startTsRef.current = Date.now()
      setRecording(true)
    } catch {
      // Demo fallback dictation if no mic connected
      setDictations((prev) => [
        {
          id: Date.now(),
          time: new Date().toLocaleTimeString(isAr ? 'ar-EG' : 'en-US', {
            hour: '2-digit',
            minute: '2-digit',
          }),
          text: isAr
            ? 'حضر المريض للمتابعة الدورية بعد أسبوعين من بدء العلاج، مع تحسن ملحوظ في الأعراض وانتظام قراءات ضغط الدم عند 125/80 مم زئبق؛ يُستمر على نفس الخطة الدوائية.'
            : 'Patient returned for 2-week follow-up with marked symptomatic improvement and home BP readings averaging 125/80 mmHg; continue current regimen.',
        },
        ...prev,
      ])
    }
  }

  const stopDictation = async () => {
    if (!recorderRef.current) return
    setRecording(false)
    setProcessing(true)

    await new Promise((resolve) => {
      recorderRef.current.onstop = resolve
      recorderRef.current.stop()
    })
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop())
    }

    const blob = new Blob(chunksRef.current, {
      type: (recorderRef.current.mimeType || 'audio/webm').split(';')[0],
    })

    const formData = new FormData()
    formData.append('doctor_name', doctor.name)
    formData.append('specialty', doctor.specialty)
    formData.append('dialect', isAr ? 'العربية الفصحى' : 'English')
    formData.append('audio', blob, 'dictation.webm')

    try {
      const res = await fetch('/api/sessions/process', { method: 'POST', body: formData })
      const data = await res.json()
      const dictatedText =
        data.soap?.transcript ||
        data.soap?.subjective ||
        data.soap?.clinical_summary ||
        ''
      if (dictatedText) {
        setDictations((prev) => [
          {
            id: Date.now(),
            time: new Date().toLocaleTimeString(isAr ? 'ar-EG' : 'en-US', {
              hour: '2-digit',
              minute: '2-digit',
            }),
            text: dictatedText,
          },
          ...prev,
        ])
      }
    } catch {
      // ignore
    } finally {
      setProcessing(false)
    }
  }

  const copyItem = async (item) => {
    try {
      await navigator.clipboard.writeText(item.text)
      setCopiedId(item.id)
      setTimeout(() => setCopiedId(null), 1800)
    } catch {
      // ignore
    }
  }

  const filtered = dictations.filter((d) =>
    d.text.toLowerCase().includes(query.toLowerCase())
  )

  return (
    <div className="flex-1 bg-white rounded-3xl border border-slate-200/80 shadow-xs p-6 md:p-8 overflow-y-auto">
      {/* Header matching Heidi Dictate */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div className="flex items-baseline gap-3 flex-wrap">
          <h1 className="text-2xl font-extrabold text-slate-900">
            {isAr ? 'الإملاء الطبي السريع (Dictate)' : 'Dictate'}
          </h1>
          <span className="text-xs text-slate-500">
            {isAr ? 'اكتب 3x أسرع بصوتك للصق المباشر في أي نظام مستشفى' : 'Write 3x faster into any EMR'}
          </span>
        </div>

        <button
          type="button"
          onClick={recording ? stopDictation : startDictation}
          disabled={processing}
          className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-extrabold text-xs text-white shadow-sm transition cursor-pointer ${
            recording
              ? 'bg-rose-600 hover:bg-rose-700 animate-pulse'
              : 'bg-[#0369A1] hover:bg-[#075985]'
          }`}
        >
          {processing ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : recording ? (
            <Square className="w-3.5 h-3.5 fill-white" />
          ) : (
            <Mic className="w-4 h-4" />
          )}
          <span>
            {processing
              ? isAr
                ? 'جاري تحويل الإملاء...'
                : 'Transcribing...'
              : recording
              ? isAr
                ? 'إيقاف الإملاء والنسخ'
                : 'Stop Dictating'
              : isAr
              ? 'بدء إملاء صوتي فوري'
              : 'Start Dictation'}
          </span>
        </button>
      </div>

      {/* Hero Banner matching Heidi Dictate Sky Banner */}
      <div className="rounded-3xl bg-gradient-to-r from-[#0369A1] via-[#0284C7] to-[#38BDF8] text-white p-6 mb-6 flex flex-wrap items-center justify-between gap-6 shadow-md shadow-sky-900/10">
        <div className="max-w-md">
          <span className="inline-block text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-white/20 mb-2">
            EMR Direct Paste
          </span>
          <h2 className="text-lg sm:text-xl font-extrabold">
            {isAr
              ? 'أملِ ملاحظاتك الطبية بسرعة 3 أضعاف الكتابة اليدوية'
              : "Write 3x faster, wherever you're working"}
          </h2>
          <p className="text-xs text-sky-100 mt-1">
            {isAr
              ? 'سجّل فقرة إكلينيكية أو خطاب أشعة/تحاليل وانسخها بنقرة واحدة إلى نظام المستشفى.'
              : 'Dictate clinical paragraphs, radiology impressions, or letters and copy straight to your EMR.'}
          </p>
        </div>

        <div className="bg-white/95 text-slate-800 rounded-2xl p-3.5 w-full sm:w-72 shadow-lg text-xs">
          <div className="flex items-center justify-between mb-1.5">
            <span className="font-extrabold text-[#0369A1]">Your EMR</span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              Dictating
            </span>
          </div>
          <p className="text-[11px] text-slate-600 leading-relaxed">
            {isAr
              ? 'مريض 45 سنة حضر بألم أسفل الظهر منذ يومين بدون أعراض عصبية...'
              : '45yo patient presented with 2-day lower back pain without neurological deficit...'}
          </p>
        </div>
      </div>

      {/* 3 Stats Cards (Dictated words | Time saved | Speed) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 mb-6">
        <div className="p-4 rounded-2xl border border-slate-200/80 bg-slate-50/40">
          <div className="text-xs text-slate-500 font-semibold flex items-center gap-1.5">
            <Zap className="w-3.5 h-3.5 text-[#0369A1]" />
            <span>{isAr ? 'الكلمات المملاة' : 'Dictated words'}</span>
          </div>
          <p className="text-2xl font-extrabold text-slate-900 mt-1">{totalWords}</p>
        </div>
        <div className="p-4 rounded-2xl border border-slate-200/80 bg-slate-50/40">
          <div className="text-xs text-slate-500 font-semibold flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-[#0369A1]" />
            <span>{isAr ? 'الوقت الموفَّر للطبيب' : 'Time saved'}</span>
          </div>
          <p className="text-2xl font-extrabold text-slate-900 mt-1">
            {minsSaved} {isAr ? 'دقيقة' : 'mins'}
          </p>
        </div>
        <div className="p-4 rounded-2xl border border-slate-200/80 bg-slate-50/40">
          <div className="text-xs text-slate-500 font-semibold flex items-center gap-1.5">
            <Gauge className="w-3.5 h-3.5 text-[#0369A1]" />
            <span>{isAr ? 'معدل السرعة' : 'Speed'}</span>
          </div>
          <p className="text-2xl font-extrabold text-slate-900 mt-1">{avgWpm} wpm</p>
        </div>
      </div>

      {/* Sub-Tabs: History | Snippets | Tone */}
      <div className="flex items-center gap-4 border-b border-slate-200 mb-4 text-xs font-extrabold">
        {[
          { id: 'history', ar: 'سجل الإملاء', en: 'History' },
          { id: 'snippets', ar: 'الاختصارات السريعة', en: 'Snippets' },
          { id: 'tone', ar: 'نبرة الصياغة', en: 'Tone' },
        ].map((tb) => (
          <button
            key={tb.id}
            type="button"
            onClick={() => setActiveSubTab(tb.id)}
            className={`pb-2.5 border-b-2 transition cursor-pointer ${
              activeSubTab === tb.id
                ? 'border-[#0369A1] text-[#0369A1]'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            {tb[lang]}
          </button>
        ))}
      </div>

      {activeSubTab === 'history' && (
        <div>
          <div className="relative max-w-xs mb-4">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={isAr ? 'بحث في الإملاءات...' : 'Search dictations...'}
              className="w-full ps-8 pe-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs outline-none"
            />
          </div>

          {filtered.length === 0 ? (
            <div className="py-12 text-center border border-dashed border-slate-200 rounded-2xl">
              <Mic className="w-7 h-7 text-slate-400 mx-auto mb-2" />
              <p className="text-sm font-bold text-slate-700">
                {isAr ? 'لا توجد إملاءات صوتية بعد' : 'No dictations yet'}
              </p>
              <p className="text-xs text-slate-400 mt-0.5">
                {isAr
                  ? 'اضغط "بدء إملاء صوتي فوري" بالأعلى لتجربة الإملاء السريع.'
                  : 'Click Start Dictation above to see your history appear here.'}
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {filtered.map((d) => (
                <div
                  key={d.id}
                  className="p-4 rounded-2xl border border-slate-200/80 hover:border-sky-300 flex items-start justify-between gap-3 bg-slate-50/40"
                >
                  <div>
                    <span className="text-[10px] font-bold text-[#0369A1]">{d.time}</span>
                    <p className="text-xs sm:text-sm text-slate-800 mt-1 leading-relaxed">{d.text}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyItem(d)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-700 hover:border-[#0369A1] shrink-0 cursor-pointer"
                  >
                    {copiedId === d.id ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedId === d.id ? (isAr ? 'تم' : 'Copied') : isAr ? 'نسخ' : 'Copy'}</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeSubTab === 'snippets' && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={newTrigger}
              onChange={(e) => setNewTrigger(e.target.value)}
              placeholder={isAr ? 'الاختصار (مثال: /باطنة)' : 'Shortcut (e.g. /exam)'}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs outline-none w-40"
            />
            <input
              type="text"
              value={newExpansion}
              onChange={(e) => setNewExpansion(e.target.value)}
              placeholder={isAr ? 'النص الطبي الكامل...' : 'Full clinical phrase...'}
              className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-xs outline-none"
            />
            <button
              type="button"
              onClick={() => {
                if (!newTrigger.trim() || !newExpansion.trim()) return
                setSnippets((p) => [{ trigger: newTrigger.trim(), expansion: newExpansion.trim() }, ...p])
                setNewTrigger('')
                setNewExpansion('')
              }}
              className="px-4 py-2 rounded-xl bg-[#0369A1] text-white text-xs font-bold cursor-pointer"
            >
              {isAr ? 'إضافة' : 'Add'}
            </button>
          </div>
          {snippets.map((s, idx) => (
            <div key={idx} className="p-3.5 rounded-2xl border border-slate-200/80 bg-slate-50/50">
              <span className="text-xs font-mono font-extrabold text-[#0369A1]">{s.trigger}</span>
              <p className="text-xs text-slate-700 mt-1">{s.expansion}</p>
            </div>
          ))}
        </div>
      )}

      {activeSubTab === 'tone' && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {[
            { id: 'formal', ar: 'طبي رسمي مفصل', en: 'Formal Comprehensive Clinical' },
            { id: 'concise', ar: 'مختصر ومركز (نقاط سريعة)', en: 'Concise Bullet-Point Style' },
            { id: 'patient', ar: 'مبسط وواضح للمريض', en: 'Patient-Friendly Plain Language' },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setTone(opt.id)}
              className={`p-4 rounded-2xl border text-start transition cursor-pointer ${
                tone === opt.id
                  ? 'border-[#0369A1] bg-sky-50 text-[#0369A1]'
                  : 'border-slate-200 bg-white text-slate-700'
              }`}
            >
              <Sparkles className="w-4 h-4 mb-2" />
              <p className="text-xs font-extrabold">{opt[lang]}</p>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

const EMR_SYSTEMS = [
  { name: 'Google Drive', tag: 'Cloud Storage', badge: 'Ready', color: 'bg-emerald-50 text-emerald-700' },
  { name: 'Microsoft SharePoint', tag: 'Enterprise Docs', badge: 'Ready', color: 'bg-sky-50 text-[#0369A1]' },
  { name: 'Epic / Cerner HL7 FHIR', tag: 'Hospital EHR', badge: 'Scribe Sync', color: 'bg-indigo-50 text-indigo-700' },
  { name: 'Vezeeta Clinic / فيزيتا', tag: 'MENA Practice', badge: 'Scribe Sync', color: 'bg-rose-50 text-rose-700' },
  { name: 'Cliniko', tag: 'Practice Mgmt', badge: 'Scribe Sync', color: 'bg-cyan-50 text-cyan-700' },
  { name: 'Athenahealth', tag: 'Cloud EMR', badge: 'Scribe Sync', color: 'bg-emerald-50 text-emerald-700' },
  { name: 'CareStack', tag: 'Clinic Suite', badge: 'API', color: 'bg-amber-50 text-amber-700' },
  { name: 'Best Practice / Altera', tag: 'Clinical EHR', badge: 'Scribe Sync', color: 'bg-purple-50 text-purple-700' },
]

export function SettingsIntegrationsModal({ doctor, lang, initialTab = 'emr', onClose }) {
  const isAr = lang === 'ar'
  const [tab, setTab] = useState(initialTab) // emr | profile | engine | privacy
  const [search, setSearch] = useState('')
  const [connected, setConnected] = useState({ 'Google Drive': true })

  const filtered = EMR_SYSTEMS.filter((s) =>
    s.name.toLowerCase().includes(search.toLowerCase())
  )

  return (
    <div className="no-print fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl max-w-4xl w-full h-[540px] shadow-2xl border border-slate-200 flex overflow-hidden">
        {/* Left Settings Sidebar matching Heidi Settings Modal */}
        <div className="w-56 bg-[#EEF5FA] border-e border-sky-200/70 p-4 flex flex-col justify-between shrink-0">
          <div className="space-y-4">
            <h3 className="text-sm font-extrabold text-slate-900 px-2">
              {isAr ? 'الإعدادات والربط' : 'Settings'}
            </h3>

            <div className="space-y-1">
              <p className="text-[10px] font-bold text-slate-400 px-2 uppercase">
                {doctor.name}
              </p>
              <button
                type="button"
                onClick={() => setTab('profile')}
                className={`w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                  tab === 'profile'
                    ? 'bg-[#0369A1] text-white'
                    : 'text-slate-700 hover:bg-sky-100/70'
                }`}
              >
                <User className="w-3.5 h-3.5" />
                <span>{isAr ? 'ملف الطبيب والعيادة' : 'Clinician Profile'}</span>
              </button>

              <button
                type="button"
                onClick={() => setTab('engine')}
                className={`w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                  tab === 'engine'
                    ? 'bg-[#0369A1] text-white'
                    : 'text-slate-700 hover:bg-sky-100/70'
                }`}
              >
                <Monitor className="w-3.5 h-3.5" />
                <span>{isAr ? 'خادم المعالجة والبيانات' : 'Server & Data'}</span>
              </button>
            </div>

            <div className="space-y-1 pt-2 border-t border-sky-200/60">
              <p className="text-[10px] font-bold text-slate-400 px-2 uppercase">
                {isAr ? 'التكامل مع المستشفيات' : 'Integrations'}
              </p>
              <button
                type="button"
                onClick={() => setTab('emr')}
                className={`w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                  tab === 'emr'
                    ? 'bg-[#0369A1] text-white'
                    : 'text-slate-700 hover:bg-sky-100/70'
                }`}
              >
                <Blocks className="w-3.5 h-3.5" />
                <span>{isAr ? 'ربط أنظمة EMR' : 'EMR integrations'}</span>
              </button>

              <button
                type="button"
                onClick={() => setTab('privacy')}
                className={`w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                  tab === 'privacy'
                    ? 'bg-[#0369A1] text-white'
                    : 'text-slate-700 hover:bg-sky-100/70'
                }`}
              >
                <FileCheck2 className="w-3.5 h-3.5" />
                <span>{isAr ? 'سياسة الخصوصية' : 'Privacy Policy'}</span>
              </button>
            </div>
          </div>

          <div className="text-[10px] text-slate-400 px-2">
            Doctor Notes Pro v2.0
          </div>
        </div>

        {/* Right Body */}
        <div className="flex-1 p-6 md:p-8 overflow-y-auto relative">
          <button
            type="button"
            onClick={onClose}
            className="absolute top-5 end-5 p-1.5 rounded-xl hover:bg-slate-100 text-slate-500 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>

          {tab === 'emr' && (
            <div>
              <span className="text-[11px] font-bold text-[#0369A1]">
                {isAr ? 'التكامل المؤسسي' : 'Integrations'}
              </span>
              <h2 className="text-2xl font-extrabold text-slate-900 mb-4">
                {isAr ? 'الربط مع أنظمة المستشفيات (EMR Integrations)' : 'EMR integrations'}
              </h2>

              <div className="relative mb-5">
                <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3.5" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={
                    isAr
                      ? 'ابحث عن نظام السجل الطبي الإلكتروني (Electronic Medical Record)...'
                      : 'Search for an Electronic Medical Record...'
                  }
                  className="w-full ps-10 pe-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-xs outline-none focus:border-[#0369A1]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5">
                {filtered.map((sys) => {
                  const isConn = !!connected[sys.name]
                  return (
                    <div
                      key={sys.name}
                      className="p-4 rounded-2xl border border-slate-200/80 hover:border-sky-300 bg-white flex flex-col justify-between gap-3 transition"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-md ${sys.color}`}>
                            {sys.badge}
                          </span>
                          <Database className="w-4 h-4 text-slate-300" />
                        </div>
                        <h4 className="font-extrabold text-slate-900 text-sm">{sys.name}</h4>
                        <p className="text-[11px] text-slate-500 mt-0.5">{sys.tag}</p>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          setConnected((prev) => ({ ...prev, [sys.name]: !prev[sys.name] }))
                        }
                        className={`w-full py-1.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1 transition cursor-pointer ${
                          isConn
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-slate-50 hover:bg-sky-50 text-[#0369A1] border border-slate-200'
                        }`}
                      >
                        <span>
                          {isConn
                            ? isAr
                              ? 'متصل ✓'
                              : 'Connected ✓'
                            : isAr
                            ? 'تفعيل الربط'
                            : 'Connect'}
                        </span>
                        {!isConn && <ExternalLink className="w-3 h-3" />}
                      </button>
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {tab === 'profile' && (
            <div className="space-y-4">
              <h2 className="text-xl font-extrabold text-slate-900">
                {isAr ? 'بيانات الطبيب والمركز الطبي' : 'Clinician & Clinic Profile'}
              </h2>
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/70 space-y-2 text-xs">
                <p><strong>{isAr ? 'الاسم:' : 'Name:'}</strong> {doctor.name}</p>
                <p><strong>{isAr ? 'التخصص:' : 'Specialty:'}</strong> {doctor.specialty}</p>
                <p><strong>{isAr ? 'العيادة / المستشفى:' : 'Clinic:'}</strong> {doctor.clinic}</p>
                <p><strong>{isAr ? 'النطاق:' : 'Region:'}</strong> {doctor.country} — {doctor.region}</p>
              </div>
            </div>
          )}

          {tab === 'engine' && (
            <div className="space-y-4">
              <h2 className="text-xl font-extrabold text-slate-900">
                {isAr ? 'حالة خادم المعالجة الصوتية' : 'Audio Processing Node Status'}
              </h2>
              <div className="p-5 rounded-2xl bg-sky-50/70 border border-sky-200 space-y-2">
                <div className="flex items-center gap-2 text-emerald-700 font-extrabold text-xs">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                  <span>محرك ذكاء اصطناعي على لاب توب سعيد العراقي — متصل ونشط</span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {isAr
                    ? 'يدعم ضغط الصوت الذكي للجلسات الطويلة حتى 30 دقيقة متواصلة، مع دورة احتفاظ آمنة تحذف مسودات الجلسات تلقائياً بعد 14 يوماً.'
                    : 'Supports 30-minute continuous speech compression with automatic 14-day session draft deletion.'}
                </p>
              </div>
            </div>
          )}

          {tab === 'privacy' && (
            <div className="space-y-4">
              <div>
                <span className="text-[11px] font-bold text-[#0369A1]">
                  {isAr ? 'الامتثال وحوكمة البيانات' : 'Data Governance & Compliance'}
                </span>
                <h2 className="text-xl font-extrabold text-slate-900">
                  {isAr ? 'سياسة الخصوصية وحماية البيانات (GDPR & PII Policy)' : 'Privacy & Data Protection Policy (GDPR)'}
                </h2>
              </div>

              <div className="space-y-3 text-xs text-slate-700 leading-relaxed">
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80">
                  <h4 className="font-extrabold text-slate-900 mb-1">
                    {isAr
                      ? '1. عدم جمع بيانات التعريف الشخصية (Zero-PII & Data Minimization)'
                      : '1. Zero-PII & Patient Reference Identifiers'}
                  </h4>
                  <p>
                    {isAr
                      ? 'وفقاً لمبادئ اللائحة العامة لحماية البيانات (GDPR - المادة 5 المتعلقة بتقليل البيانات)، لا يطلب النظام ولا يخزن أسماء المرضى أو أرقام هواتفهم أو بيانات هويتهم الشخصية. يتم ربط الجلسات حصرياً عبر كود مرجعي داخلي (Patient Identifier مثل PT-1042) يعرفه الطبيب أو نظام استقبال العيادة المحلي فقط.'
                      : 'In accordance with GDPR data minimization principles, Doctor Notes does not collect or store patient names, phone numbers, or national IDs. Sessions are organized strictly by non-identifying clinic reference codes (e.g. PT-1042) mapped only within the clinic.'}
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80">
                  <h4 className="font-extrabold text-slate-900 mb-1">
                    {isAr
                      ? '2. عدم تخزين الصوت والحذف التلقائي للمسودات بعد 14 يوماً (14-Day Auto-Deletion)'
                      : '2. Zero Audio Storage & 14-Day Automatic Note Deletion'}
                  </h4>
                  <p>
                    {isAr
                      ? 'تُعالج الموجات الصوتية لحظياً ولا يتم تخزين أي ملفات صوتية إطلاقاً. أما المسودات النصية وتقارير الجلسات فتُحفظ مؤقتاً لمدة 14 يوماً فقط لتمكين الطبيب من مراجعتها ونقلها لسجل العيادة، ثم يتم حذفها تلقائياً ونهائياً من الخوادم بعد مرور 14 يوماً.'
                      : 'Audio streams are processed transiently and never stored. Generated text transcripts and clinical note drafts are retained temporarily for 14 days to allow clinician review and EMR transfer, after which they are permanently and automatically purged.'}
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80">
                  <h4 className="font-extrabold text-slate-900 mb-1">
                    {isAr
                      ? '3. الطبيعة الإدارية للأداة والمسؤولية الطبية (Administrative Scribe Scope)'
                      : '3. Administrative Documentation Scope'}
                  </h4>
                  <p>
                    {isAr
                      ? 'يعمل النظام كمساعد توثيق إداري لتوفير وقت الكتابة للطبيب، ولا يُصنف كجهاز طبي تشخيصي مستقل. تقع مراجعة المسودة النهائية واعتمادها الطبي على عاتق الطبيب المعالج قبل الطباعة أو الإرفاق بسجل العيادة.'
                      : 'Doctor Notes operates strictly as an administrative documentation scribe and not an autonomous diagnostic medical device. Final review and clinical sign-off remain with the treating clinician.'}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
