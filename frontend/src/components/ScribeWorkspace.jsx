import { useState, useRef, useEffect } from 'react'
import {
  Mic,
  Pause,
  Play,
  CheckCircle2,
  Plus,
  Search,
  Upload,
  Copy,
  Check,
  Save,
  Printer,
  SlidersHorizontal,
  Sparkles,
  Loader2,
  FileText,
  AlignLeft,
  ClipboardList,
  Pill,
  Trash2,
  Send,
  HeartPulse,
  Brain,
  Zap,
  Calendar,
  Globe2,
  X,
} from 'lucide-react'
import { UI_TEXT } from '../data/clinicalCatalog'

const DIALECTS = [
  'المصرية',
  'العراقية',
  'السعودية',
  'الخليجية',
  'الإماراتية',
  'الشامية',
  'العربية الفصحى',
  'English',
]

function getSupportedRecordingFormat() {
  if (typeof MediaRecorder === 'undefined') {
    return { mimeType: '', ext: 'webm', cleanMime: 'audio/webm' }
  }
  const candidates = [
    { mimeType: 'audio/webm;codecs=opus', ext: 'webm', cleanMime: 'audio/webm' },
    { mimeType: 'audio/webm', ext: 'webm', cleanMime: 'audio/webm' },
    { mimeType: 'audio/mp4', ext: 'mp4', cleanMime: 'audio/mp4' },
    { mimeType: 'audio/ogg;codecs=opus', ext: 'ogg', cleanMime: 'audio/ogg' },
  ]
  for (const c of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(c.mimeType)) return c
    } catch {
      // ignore
    }
  }
  return { mimeType: '', ext: 'webm', cleanMime: 'audio/webm' }
}

function encodeCompactWav(audioBuffer) {
  const targetRate = 8000
  const offlineLength = Math.floor(audioBuffer.duration * targetRate)
  const mono = new Float32Array(offlineLength)
  const ratio = audioBuffer.sampleRate / targetRate
  const ch0 = audioBuffer.getChannelData(0)

  for (let i = 0; i < offlineLength; i++) {
    mono[i] = ch0[Math.min(ch0.length - 1, Math.floor(i * ratio))]
  }

  const buffer = new ArrayBuffer(44 + mono.length)
  const view = new DataView(buffer)
  const writeStr = (offset, str) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i))
  }

  writeStr(0, 'RIFF')
  view.setUint32(4, 36 + mono.length, true)
  writeStr(8, 'WAVE')
  writeStr(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, targetRate, true)
  view.setUint32(28, targetRate, true)
  view.setUint16(32, 1, true)
  view.setUint16(34, 8, true)
  writeStr(36, 'data')
  view.setUint32(40, mono.length, true)

  for (let i = 0; i < mono.length; i++) {
    const clamped = Math.max(-1, Math.min(1, mono[i]))
    view.setUint8(44 + i, Math.round((clamped + 1) * 127.5))
  }
  return new Blob([buffer], { type: 'audio/wav' })
}

async function compressLargeAudioFileIfNeeded(file) {
  const MAX_DIRECT_BYTES = 4.1 * 1024 * 1024
  if (file.size <= MAX_DIRECT_BYTES) {
    return { blob: file, filename: file.name || 'uploaded_audio.mp3' }
  }
  const AudioContextClass = window.AudioContext || window.webkitAudioContext
  if (!AudioContextClass) {
    throw new Error('حجم الملف كبير جداً؛ يرجى اختيار مقطع أقل من 4 ميجابايت.')
  }
  const arrayBuffer = await file.arrayBuffer()
  const tempCtx = new AudioContextClass()
  let decoded
  try {
    decoded = await tempCtx.decodeAudioData(arrayBuffer)
  } finally {
    tempCtx.close().catch(() => {})
  }
  const wavBlob = encodeCompactWav(decoded)
  if (wavBlob.size > 4.4 * 1024 * 1024) {
    throw new Error('مدة الملف الصوتي كبيرة جداً؛ يرجى استخدام التسجيل المباشر.')
  }
  return { blob: wavBlob, filename: 'compressed_session.wav' }
}

const EMPTY_SOAP = {
  transcript: '',
  subjective: '',
  objective: '',
  assessment: '',
  plan: '',
  medications: [],
  follow_up_tasks: [],
  clinical_summary: '',
}

export default function ScribeWorkspace({
  doctor,
  lang,
  sessions,
  onSessionSaved,
  onTasksExtracted,
  templates,
  pendingTemplate,
  clearPendingTemplate,
  initialPatient,
  onOpenPrivacy,
}) {
  const isAr = lang === 'ar'
  const t = UI_TEXT[lang]

  const [activeSessionId, setActiveSessionId] = useState('current')
  const [patientName, setPatientName] = useState(initialPatient?.name || '')
  const [dialect, setDialect] = useState('المصرية')
  const [contextNotes, setContextNotes] = useState(initialPatient?.notes || '')
  const [soap, setSoap] = useState(EMPTY_SOAP)
  const [hasOutput, setHasOutput] = useState(false)
  const [activeTab, setActiveTab] = useState('soap') // 'transcript' | 'context' | 'soap' | docId
  const [extraDocs, setExtraDocs] = useState([]) // [{ id, title, content }]
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [templateSearch, setTemplateSearch] = useState('')
  const [generatingDoc, setGeneratingDoc] = useState(false)

  // Audio & Processing states
  const [status, setStatus] = useState('idle') // idle | recording | paused | processing
  const [seconds, setSeconds] = useState(0)
  const [micBars, setMicBars] = useState([25, 45, 70, 50, 30])
  const [error, setError] = useState('')
  const [processingSeconds, setProcessingSeconds] = useState(null)

  // Editor & Refinement states
  const [newMed, setNewMed] = useState('')
  const [aiCommand, setAiCommand] = useState('')
  const [refining, setRefining] = useState(false)
  const [copied, setCopied] = useState(false)
  const [saved, setSaved] = useState(false)
  const [saving, setSaving] = useState(false)
  const [showMargins, setShowMargins] = useState(false)
  const [topMargin, setTopMargin] = useState(20)
  const [bottomMargin, setBottomMargin] = useState(15)
  const [sessionSearch, setSessionSearch] = useState('')

  const mediaRecorderRef = useRef(null)
  const chunksRef = useRef([])
  const lastAudioRef = useRef(null)
  const formatRef = useRef({ mimeType: '', ext: 'webm', cleanMime: 'audio/webm' })
  const timerRef = useRef(null)
  const audioCtxRef = useRef(null)
  const animFrameRef = useRef(null)
  const streamRef = useRef(null)
  const fileInputRef = useRef(null)

  useEffect(() => {
    if (initialPatient?.name) {
      startBlankSession(initialPatient.name, initialPatient.notes || '')
    }
  }, [initialPatient])

  useEffect(() => {
    if (pendingTemplate) {
      if (hasOutput) {
        handleGenerateDocFromTemplate(pendingTemplate)
      } else {
        setShowCreateModal(true)
      }
      clearPendingTemplate()
    }
  }, [pendingTemplate])

  useEffect(() => {
    return () => cleanupAudio()
  }, [])

  const cleanupAudio = () => {
    clearInterval(timerRef.current)
    cancelAnimationFrame(animFrameRef.current)
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop())
      streamRef.current = null
    }
    if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
      audioCtxRef.current.close().catch(() => {})
    }
  }

  const formatTime = (secs) => {
    const m = String(Math.floor(secs / 60)).padStart(2, '0')
    const s = String(secs % 60).padStart(2, '0')
    return `${m}:${s}`
  }

  const startBlankSession = (pName = '', pNotes = '') => {
    cleanupAudio()
    setActiveSessionId('current')
    setPatientName(pName)
    setContextNotes(pNotes)
    setSoap(EMPTY_SOAP)
    setHasOutput(false)
    setExtraDocs([])
    setActiveTab('soap')
    setSeconds(0)
    setStatus('idle')
    setError('')
    setSaved(false)
    setProcessingSeconds(null)
  }

  const loadSavedSession = (s) => {
    cleanupAudio()
    setActiveSessionId(s.id)
    setPatientName(s.patient_name || '')
    setDialect(s.dialect || 'المصرية')
    setSoap({ ...EMPTY_SOAP, ...s.soap })
    setHasOutput(true)
    setExtraDocs([])
    setActiveTab('soap')
    setStatus('idle')
    setError('')
    setSaved(true)
  }

  const startMicMeter = (stream) => {
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext
      if (!AudioContextClass) return
      const audioCtx = new AudioContextClass()
      audioCtxRef.current = audioCtx
      const source = audioCtx.createMediaStreamSource(stream)
      const analyser = audioCtx.createAnalyser()
      analyser.fftSize = 32
      source.connect(analyser)
      const dataArray = new Uint8Array(analyser.frequencyBinCount)

      const update = () => {
        analyser.getByteFrequencyData(dataArray)
        const next = [0, 1, 2, 3, 4].map((i) =>
          Math.max(22, Math.min(100, Math.round(((dataArray[i] || 0) / 255) * 100)))
        )
        setMicBars(next)
        animFrameRef.current = requestAnimationFrame(update)
      }
      update()
    } catch {
      // optional meter
    }
  }

  const handleStartRecording = async () => {
    setError('')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          sampleRate: 16000,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      })
      streamRef.current = stream
      const fmt = getSupportedRecordingFormat()
      formatRef.current = fmt
      const opts = { audioBitsPerSecond: 16000 }
      if (fmt.mimeType) opts.mimeType = fmt.mimeType

      const recorder = new MediaRecorder(stream, opts)
      mediaRecorderRef.current = recorder
      chunksRef.current = []
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data)
      }

      recorder.start(1000)
      setStatus('recording')
      setSeconds(0)
      timerRef.current = setInterval(() => setSeconds((s) => s + 1), 1000)
      startMicMeter(stream)
    } catch {
      setError(
        isAr
          ? 'تعذر الوصول للميكروفون. يمكنك رفع ملف صوتي أو تشغيل المحاكاة الفورية أدناه.'
          : 'Microphone unavailable. You can upload an audio file or run an instant simulation below.'
      )
    }
  }

  const handlePause = () => {
    if (mediaRecorderRef.current && status === 'recording') {
      mediaRecorderRef.current.pause()
      clearInterval(timerRef.current)
      cancelAnimationFrame(animFrameRef.current)
      setStatus('paused')
    }
  }

  const handleResume = () => {
    if (mediaRecorderRef.current && status === 'paused') {
      mediaRecorderRef.current.resume()
      timerRef.current = setInterval(() => setSeconds((s) => s + 1), 1000)
      if (streamRef.current) startMicMeter(streamRef.current)
      setStatus('recording')
    }
  }

  const submitAudio = async ({ isDemo = false, demoScenario = 'cardiology', audioPayload = null }) => {
    setStatus('processing')
    setError('')

    const formData = new FormData()
    formData.append('doctor_name', doctor.name)
    formData.append('specialty', doctor.specialty)
    formData.append('dialect', dialect)
    formData.append('context_notes', contextNotes)
    formData.append('demo_mode', String(isDemo))
    formData.append('demo_scenario', demoScenario)
    if (audioPayload?.blob) {
      formData.append('audio', audioPayload.blob, audioPayload.filename)
    }

    try {
      const res = await fetch('/api/sessions/process', {
        method: 'POST',
        body: formData,
      })
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}))
        throw new Error(errData.detail || `Error (${res.status})`)
      }
      const data = await res.json()
      const autoCode = `PT-${1000 + sessions.length + 1}`
      const resolvedPatient =
        patientName.trim() || data.suggested_patient || autoCode
      setPatientName(resolvedPatient)
      setSoap({ ...EMPTY_SOAP, ...data.soap })
      setHasOutput(true)
      setActiveTab('soap')
      setProcessingSeconds(data.processing_seconds)
      setSaved(false)
      setStatus('idle')

      if (data.soap?.follow_up_tasks?.length) {
        onTasksExtracted(data.soap.follow_up_tasks, resolvedPatient)
      }
    } catch (err) {
      setError(err.message || (isAr ? 'تعذرت معالجة الصوت' : 'Audio processing failed'))
      setStatus('idle')
    }
  }

  const handleFinishRecording = async () => {
    if (seconds < 2) {
      setError(isAr ? 'يرجى التحدث لمدة ثانيتين على الأقل قبل الإنهاء.' : 'Please record at least 2 seconds.')
      return
    }
    let payload = null
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      await new Promise((resolve) => {
        mediaRecorderRef.current.onstop = resolve
        try {
          mediaRecorderRef.current.requestData()
        } catch {
          // ignore
        }
        mediaRecorderRef.current.stop()
      })
      cleanupAudio()
      const fmt = formatRef.current
      const actualMime = (mediaRecorderRef.current.mimeType || fmt.cleanMime || 'audio/webm').split(';')[0]
      const blob = new Blob(chunksRef.current, { type: actualMime })
      payload = { blob, filename: `session.${fmt.ext || 'webm'}` }
      lastAudioRef.current = payload
    }
    if (!payload || payload.blob.size < 200) {
      setError(isAr ? 'لم يتم التقاط صوت واضح.' : 'No clear audio captured.')
      setStatus('idle')
      return
    }
    await submitAudio({ isDemo: false, audioPayload: payload })
  }

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setStatus('processing')
    setError('')
    try {
      const payload = await compressLargeAudioFileIfNeeded(file)
      lastAudioRef.current = payload
      await submitAudio({ isDemo: false, audioPayload: payload })
    } catch (err) {
      setError(err.message)
      setStatus('idle')
    }
  }

  const handleGenerateDocFromTemplate = async (tpl) => {
    setShowCreateModal(false)
    if (tpl.id === 'soap') {
      setActiveTab('soap')
      return
    }
    const existing = extraDocs.find((d) => d.templateId === tpl.id)
    if (existing) {
      setActiveTab(existing.id)
      return
    }

    setGeneratingDoc(true)
    const title = isAr ? tpl.titleAr : tpl.titleEn
    const newDocId = `doc_${tpl.id}_${Date.now()}`
    try {
      const res = await fetch('/api/sessions/generate-document', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          template_id: tpl.id,
          template_title: title,
          template_prompt: tpl.prompt,
          doctor_name: doctor.name,
          specialty: doctor.specialty,
          clinic: doctor.clinic,
          patient_name: patientName || `PT-${1000 + sessions.length + 1}`,
          context_notes: contextNotes,
          transcript: soap.transcript,
          soap,
          lang,
        }),
      })
      const data = await res.json()
      const created = { id: newDocId, templateId: tpl.id, title, content: data.content || '' }
      setExtraDocs((prev) => [...prev, created])
      setActiveTab(newDocId)
    } catch {
      // ignore
    } finally {
      setGeneratingDoc(false)
    }
  }

  const handleRefineCommand = async (e) => {
    e.preventDefault()
    if (!aiCommand.trim() || refining || !hasOutput) return
    const cmd = aiCommand.trim()
    setAiCommand('')
    setRefining(true)

    const currentExtraDoc = extraDocs.find((d) => d.id === activeTab)
    try {
      const res = await fetch('/api/sessions/refine', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          instruction: cmd,
          soap,
          current_doc_text: currentExtraDoc?.content || '',
          target: currentExtraDoc ? 'doc' : 'soap',
          lang,
        }),
      })
      if (res.ok) {
        const data = await res.json()
        if (currentExtraDoc && data.doc_text) {
          setExtraDocs((prev) =>
            prev.map((d) => (d.id === currentExtraDoc.id ? { ...d, content: data.doc_text } : d))
          )
        } else if (data.soap) {
          setSoap((prev) => ({ ...prev, ...data.soap }))
          setActiveTab('soap')
        }
        setSaved(false)
      }
    } catch {
      // ignore
    } finally {
      setRefining(false)
    }
  }

  const handleSave = async () => {
    setSaving(true)
    const finalPatient = patientName.trim() || `PT-${1000 + sessions.length + 1}`
    try {
      const res = await fetch('/api/sessions/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          doctor_name: doctor.name,
          specialty: doctor.specialty,
          dialect,
          patient_name: finalPatient,
          context_notes: contextNotes,
          soap,
        }),
      })
      const data = await res.json().catch(() => ({}))
      setSaved(true)
      onSessionSaved({
        id: data.id || Date.now(),
        doctor_name: doctor.name,
        specialty: doctor.specialty,
        dialect,
        patient_name: finalPatient,
        soap,
        created_at: data.created_at || new Date().toISOString(),
      })
    } catch {
      setSaved(true)
    } finally {
      setSaving(false)
    }
  }

  const handleCopy = async () => {
    const currentExtraDoc = extraDocs.find((d) => d.id === activeTab)
    const text = currentExtraDoc
      ? currentExtraDoc.content
      : [
          `${doctor.name} (${doctor.specialty}) — ${doctor.clinic}`,
          `${isAr ? 'كود المريض' : 'Patient ID'}: ${patientName || 'PT-101'}`,
          `${t.summaryLabel}: ${soap.clinical_summary}`,
          `\n[S] ${soap.subjective}`,
          `\n[O] ${soap.objective}`,
          `\n[A] ${soap.assessment}`,
          `\n[P] ${soap.plan}`,
          soap.medications?.length
            ? `\nRx:\n${soap.medications.map((m, i) => `${i + 1}. ${m}`).join('\n')}`
            : '',
        ]
          .filter(Boolean)
          .join('\n')

    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // ignore
    }
  }

  const updateSoapField = (key, val) => {
    setSoap((prev) => ({ ...prev, [key]: val }))
    setSaved(false)
  }

  const filteredSessions = sessions.filter((s) =>
    (s.patient_name || '').toLowerCase().includes(sessionSearch.toLowerCase())
  )

  const filteredModalTemplates = templates.filter((tp) => {
    const title = isAr ? tp.titleAr : tp.titleEn
    return title.toLowerCase().includes(templateSearch.toLowerCase())
  })

  const activeExtraDoc = extraDocs.find((d) => d.id === activeTab)

  return (
    <div className="flex-1 flex flex-col lg:flex-row gap-3 h-full min-h-0">
      {/* Column 2: Heidi-style Sessions List Panel */}
      <aside className="no-print w-full lg:w-68 shrink-0 bg-white rounded-3xl border border-slate-200/80 shadow-xs p-4 flex flex-col max-h-60 lg:max-h-none">
        <div className="flex items-center justify-between mb-3 px-1">
          <span className="text-xs font-extrabold text-slate-800">{t.mySessions}</span>
          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-sky-50 text-[#0369A1]">
            {sessions.length}
          </span>
        </div>

        <button
          type="button"
          onClick={() => startBlankSession()}
          className="w-full py-2.5 px-3.5 rounded-xl bg-[#0369A1] hover:bg-[#075985] text-white font-bold text-xs flex items-center justify-center gap-2 shadow-xs transition cursor-pointer mb-3"
        >
          <Plus className="w-4 h-4" />
          <span>+ {t.newSession}</span>
        </button>

        <div className="relative mb-3">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3" />
          <input
            type="text"
            value={sessionSearch}
            onChange={(e) => setSessionSearch(e.target.value)}
            placeholder={isAr ? 'بحث في الجلسات...' : 'Search sessions...'}
            className="w-full ps-8 pe-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200/70 text-xs outline-none focus:border-[#0369A1]"
          />
        </div>

        <div className="text-[11px] font-bold text-slate-400 px-1 mb-1.5">{t.today}</div>

        <div className="flex-1 overflow-y-auto space-y-1.5 pe-0.5">
          {/* Active draft item */}
          <button
            type="button"
            onClick={() => setActiveSessionId('current')}
            className={`w-full text-start p-2.5 rounded-xl border transition cursor-pointer ${
              activeSessionId === 'current'
                ? 'bg-sky-50/90 border-sky-200 text-slate-900'
                : 'bg-white border-transparent hover:bg-slate-50 text-slate-600'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold truncate">
                {patientName || t.untitledSession}
              </span>
              <span className="w-2 h-2 rounded-full bg-[#0284C7] shrink-0" />
            </div>
            <p className="text-[11px] text-slate-500 truncate mt-0.5">
              {soap.clinical_summary || (isAr ? 'جلسة نشطة حالياً' : 'Active workspace')}
            </p>
          </button>

          {filteredSessions.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => loadSavedSession(s)}
              className={`w-full text-start p-2.5 rounded-xl border transition cursor-pointer ${
                activeSessionId === s.id
                  ? 'bg-sky-50/90 border-sky-200 text-slate-900'
                  : 'bg-white border-transparent hover:bg-slate-50 text-slate-600'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-bold truncate">
                  {s.patient_name || t.untitledSession}
                </span>
                <span className="text-[10px] text-slate-400 shrink-0">
                  {new Date(s.created_at).toLocaleTimeString(isAr ? 'ar-EG' : 'en-US', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 truncate mt-0.5">
                {s.soap?.clinical_summary || s.specialty}
              </p>
            </button>
          ))}
        </div>
      </aside>

      {/* Column 3: Main Clinical Encounter Workspace (Heidi Top Bar + Tabs + Canvas + AI Bar) */}
      <section className="relative flex-1 bg-white rounded-3xl border border-slate-200/80 shadow-xs flex flex-col min-h-0 overflow-hidden">
        {/* "+ Create" Template Picker Popover Modal (Matches Heidi Screenshot 1) */}
        {showCreateModal && (
          <div className="no-print absolute inset-0 z-30 bg-slate-900/35 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden">
              <div className="p-4 border-b border-slate-100 flex items-center gap-2.5">
                <Search className="w-4 h-4 text-[#0369A1]" />
                <input
                  type="text"
                  autoFocus
                  value={templateSearch}
                  onChange={(e) => setTemplateSearch(e.target.value)}
                  placeholder={
                    isAr
                      ? 'ابحث عن قالب مستند لتوليده من هذه الجلسة...'
                      : 'Search or generate clinical document...'
                  }
                  className="flex-1 text-sm outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="p-1 rounded-lg hover:bg-slate-100 text-slate-400 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="max-h-72 overflow-y-auto p-2 divide-y divide-slate-50">
                {filteredModalTemplates.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    disabled={!hasOutput}
                    onClick={() => handleGenerateDocFromTemplate(tpl)}
                    className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl hover:bg-sky-50/70 text-start transition cursor-pointer disabled:opacity-50"
                  >
                    <div className="flex items-center gap-2.5">
                      <FileText className="w-4 h-4 text-[#0369A1]" />
                      <span className="text-xs sm:text-sm font-bold text-slate-800">
                        {isAr ? tpl.titleAr : tpl.titleEn}
                      </span>
                    </div>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-sky-100/70 text-[#0369A1]">
                      {tpl.type}
                    </span>
                  </button>
                ))}
              </div>

              {!hasOutput && (
                <div className="px-4 py-2.5 bg-amber-50 text-amber-800 text-xs font-semibold text-center">
                  {isAr
                    ? 'سجّل الجلسة أولاً أو شغّل المحاكاة الفورية لتوليد المستندات الإضافية.'
                    : 'Record or run a simulation first to generate documents.'}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Hidden Audio File Upload Input */}
        <input
          ref={fileInputRef}
          type="file"
          accept="audio/*,.mp3,.wav,.m4a,.webm,.ogg"
          onChange={handleFileUpload}
          className="hidden"
        />

        {/* Top Encounter Header Bar */}
        <div className="no-print px-5 pt-4 pb-3 border-b border-slate-100">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Patient Identifier Input */}
            <div className="flex items-center gap-2.5 flex-1 min-w-[210px]">
              <div className="w-8 h-8 rounded-xl bg-sky-50 text-[#0369A1] border border-sky-100 flex items-center justify-center font-extrabold text-xs">
                ID
              </div>
              <input
                type="text"
                value={patientName}
                onChange={(e) => setPatientName(e.target.value)}
                placeholder={t.addPatientPlaceholder}
                className="text-base sm:text-lg font-extrabold text-slate-900 placeholder:text-slate-400 outline-none bg-transparent w-full"
              />
            </div>

            {/* Right Audio & Document Controls (Matches Heidi Top-Right Bar) */}
            <div className="flex flex-wrap items-center gap-2">
              {/* Timer + Green Live Mic Bars */}
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200/70 text-xs font-mono font-bold text-slate-700">
                <span
                  className={`w-2 h-2 rounded-full ${
                    status === 'recording'
                      ? 'bg-rose-500 animate-pulse'
                      : status === 'paused'
                      ? 'bg-amber-500'
                      : 'bg-emerald-500'
                  }`}
                />
                <span>{formatTime(seconds)}</span>
                <div className="flex items-end gap-0.5 h-3.5 ms-1">
                  {micBars.map((h, i) => (
                    <span
                      key={i}
                      style={{ height: `${status === 'recording' ? h : 35}%` }}
                      className={`w-1 rounded-full transition-all ${
                        status === 'recording' ? 'bg-emerald-500' : 'bg-emerald-400/60'
                      }`}
                    />
                  ))}
                </div>
              </div>

              {/* Upload Button */}
              {status === 'idle' && (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 hover:border-sky-300 bg-white text-slate-700 text-xs font-bold transition cursor-pointer"
                  title={t.uploadAudio}
                >
                  <Upload className="w-3.5 h-3.5 text-[#0369A1]" />
                  <span className="hidden sm:inline">{t.uploadAudio}</span>
                </button>
              )}

              {/* + Create Document Button */}
              <button
                type="button"
                onClick={() => setShowCreateModal(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-50 hover:bg-sky-100 text-[#0369A1] border border-sky-200/80 text-xs font-extrabold transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t.createDoc}</span>
              </button>

              {/* Primary Start / Pause / Finish Recording Pill */}
              {status === 'idle' && (
                <button
                  type="button"
                  onClick={handleStartRecording}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0369A1] hover:bg-[#075985] text-white text-xs font-extrabold shadow-sm shadow-sky-900/15 transition cursor-pointer"
                >
                  <Mic className="w-3.5 h-3.5" />
                  <span>{t.startRecording}</span>
                </button>
              )}

              {(status === 'recording' || status === 'paused') && (
                <>
                  <button
                    type="button"
                    onClick={status === 'recording' ? handlePause : handleResume}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-50 text-amber-800 border border-amber-200 text-xs font-bold cursor-pointer"
                  >
                    {status === 'recording' ? (
                      <>
                        <Pause className="w-3.5 h-3.5" />
                        <span>{t.pauseRecording}</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5" />
                        <span>{t.resumeRecording}</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleFinishRecording}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shadow-sm cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{t.finishRecording}</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Sub-row Metadata: Date + Dialect + Processing Speed Badge */}
          <div className="flex flex-wrap items-center justify-between gap-3 mt-2.5 text-xs text-slate-500">
            <div className="flex flex-wrap items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                {new Date().toLocaleDateString(isAr ? 'ar-EG' : 'en-US', {
                  month: 'short',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>

              <label className="inline-flex items-center gap-1.5">
                <Globe2 className="w-3.5 h-3.5 text-[#0369A1]" />
                <select
                  value={dialect}
                  onChange={(e) => setDialect(e.target.value)}
                  disabled={status === 'recording'}
                  className="bg-transparent font-bold text-slate-700 outline-none cursor-pointer"
                >
                  {DIALECTS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </label>

              {processingSeconds !== null && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold">
                  <Zap className="w-3 h-3" />
                  {isAr ? `تم التحليل في ${processingSeconds} ث` : `Processed in ${processingSeconds}s`}
                </span>
              )}
            </div>

            {/* Quick Copy / Save / Print Toolbar when output exists */}
            {hasOutput && (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowMargins(!showMargins)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600 text-[11px] font-bold cursor-pointer"
                >
                  <SlidersHorizontal className="w-3 h-3" />
                  <span>{t.marginsBtn}</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 text-[11px] font-bold cursor-pointer"
                >
                  {copied ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                  <span>{copied ? t.copiedBtn : t.copyBtn}</span>
                </button>
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={saving}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold cursor-pointer"
                >
                  {saved ? <Check className="w-3 h-3 text-emerald-400" /> : <Save className="w-3 h-3" />}
                  <span>{saved ? t.savedBtn : t.saveBtn}</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-[#0369A1] hover:bg-[#075985] text-white text-[11px] font-bold cursor-pointer"
                >
                  <Printer className="w-3 h-3" />
                  <span>{t.printBtn}</span>
                </button>
              </div>
            )}
          </div>

          {/* Heidi-style Dynamic Tabs Row: Transcript | Context | SOAP Note | + Extra Generated Docs */}
          <div className="flex items-center gap-1.5 mt-3.5 overflow-x-auto pb-0.5">
            <button
              type="button"
              onClick={() => setActiveTab('transcript')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer shrink-0 ${
                activeTab === 'transcript'
                  ? 'bg-sky-100/90 text-[#0369A1]'
                  : 'text-slate-500 hover:bg-slate-100'
              }`}
            >
              <AlignLeft className="w-3.5 h-3.5" />
              <span>{t.tabTranscript}</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('context')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer shrink-0 ${
                activeTab === 'context'
                  ? 'bg-sky-100/90 text-[#0369A1]'
                  : 'text-slate-500 hover:bg-slate-100'
              }`}
            >
              <ClipboardList className="w-3.5 h-3.5" />
              <span>{t.tabContext}</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('soap')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer shrink-0 ${
                activeTab === 'soap'
                  ? 'bg-sky-100/90 text-[#0369A1]'
                  : 'text-slate-500 hover:bg-slate-100'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>{t.tabSoap}</span>
            </button>

            {extraDocs.map((doc) => (
              <button
                key={doc.id}
                type="button"
                onClick={() => setActiveTab(doc.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer shrink-0 ${
                  activeTab === doc.id
                    ? 'bg-sky-100/90 text-[#0369A1]'
                    : 'text-slate-500 hover:bg-slate-100'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{doc.title}</span>
              </button>
            ))}

            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-[#0369A1] hover:bg-sky-50 transition cursor-pointer"
              title={t.createDoc}
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Optional Print Letterhead Margin Sliders */}
        {showMargins && (
          <div className="no-print px-5 py-2.5 bg-sky-50/80 border-b border-sky-200 flex flex-wrap items-center gap-6 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-bold text-sky-900">{isAr ? 'هامش الترويسة العلوي:' : 'Top Margin:'}</span>
              <input
                type="range"
                min="0"
                max="65"
                value={topMargin}
                onChange={(e) => setTopMargin(Number(e.target.value))}
                className="accent-[#0369A1]"
              />
              <span className="font-mono font-bold text-[#0369A1]">{topMargin}mm</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-sky-900">{isAr ? 'الهامش السفلي:' : 'Bottom Margin:'}</span>
              <input
                type="range"
                min="0"
                max="45"
                value={bottomMargin}
                onChange={(e) => setBottomMargin(Number(e.target.value))}
                className="accent-[#0369A1]"
              />
              <span className="font-mono font-bold text-[#0369A1]">{bottomMargin}mm</span>
            </div>
          </div>
        )}

        {/* Main Workspace Body */}
        <div className="flex-1 overflow-y-auto p-5 md:p-7">
          {error && (
            <div className="no-print mb-5 p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold">{error}</span>
              {lastAudioRef.current && (
                <button
                  type="button"
                  onClick={() => submitAudio({ isDemo: false, audioPayload: lastAudioRef.current })}
                  className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-bold cursor-pointer"
                >
                  {isAr ? 'إعادة المحاولة' : 'Retry'}
                </button>
              )}
            </div>
          )}

          {/* Processing Overlay State (Preserving Saeed Al-Iraqi Custom Engine Branding!) */}
          {(status === 'processing' || generatingDoc) && (
            <div className="no-print py-16 text-center flex flex-col items-center justify-center gap-3">
              <div className="w-16 h-16 rounded-2xl bg-sky-50 text-[#0369A1] flex items-center justify-center">
                <Loader2 className="w-8 h-8 animate-spin" />
              </div>
              <h3 className="text-lg font-extrabold text-slate-900">
                {generatingDoc
                  ? isAr
                    ? 'جاري صياغة المستند الطبي من بيانات الجلسة...'
                    : 'Generating clinical document...'
                  : isAr
                  ? 'جاري تفريغ الحوار وبناء تقرير SOAP والروشتة...'
                  : 'Transcribing dialogue & structuring clinical SOAP note...'}
              </h3>
              <p className="text-xs font-semibold text-slate-500">{t.engineLabel}</p>
            </div>
          )}

          {/* TAB 1: CONTEXT */}
          {status !== 'processing' && !generatingDoc && activeTab === 'context' && (
            <div className="max-w-3xl mx-auto">
              <h3 className="text-sm font-extrabold text-slate-900 mb-1">{t.contextTitle}</h3>
              <p className="text-xs text-slate-500 mb-4">{t.contextHint}</p>
              <textarea
                rows={9}
                value={contextNotes}
                onChange={(e) => setContextNotes(e.target.value)}
                placeholder={
                  isAr
                    ? 'مثال: مريض 58 سنة، تاريخ ارتفاع ضغط دم، حساسية من البنسلين، ضغط الدم الحالي 145/90...'
                    : 'e.g. 58yo male, HTN history, Penicillin allergy, BP 145/90...'
                }
                className="w-full p-4 rounded-2xl border border-slate-200 bg-slate-50/50 focus:bg-white focus:border-[#0369A1] text-sm leading-relaxed outline-none"
              />
            </div>
          )}

          {/* TAB 2: TRANSCRIPT */}
          {status !== 'processing' && !generatingDoc && activeTab === 'transcript' && (
            <div className="max-w-3xl mx-auto">
              {soap.transcript ? (
                <div className="p-5 rounded-2xl bg-slate-50/70 border border-slate-200/80">
                  <div className="text-xs font-extrabold text-[#0369A1] mb-3">
                    {isAr ? 'النص المفرّغ للحوار الطبي:' : 'Consultation Dialogue Transcript:'}
                  </div>
                  <textarea
                    rows={12}
                    value={soap.transcript}
                    onChange={(e) => updateSoapField('transcript', e.target.value)}
                    className="w-full bg-transparent text-sm text-slate-700 leading-loose outline-none resize-y"
                  />
                </div>
              ) : (
                <div className="py-16 text-center text-slate-400 text-sm">{t.transcriptEmpty}</div>
              )}
            </div>
          )}

          {/* TAB 3+: EXTRA GENERATED TEMPLATE DOCUMENT */}
          {status !== 'processing' && !generatingDoc && activeExtraDoc && (
            <div
              className="print-sheet max-w-3xl mx-auto bg-white rounded-2xl border border-slate-200/80 p-6"
              style={{ paddingTop: `${topMargin}mm`, paddingBottom: `${bottomMargin}mm` }}
            >
              <h2 className="text-lg font-extrabold text-slate-900 pb-3 mb-4 border-b border-slate-100">
                {activeExtraDoc.title}
              </h2>
              <textarea
                rows={14}
                value={activeExtraDoc.content}
                onChange={(e) =>
                  setExtraDocs((prev) =>
                    prev.map((d) =>
                      d.id === activeExtraDoc.id ? { ...d, content: e.target.value } : d
                    )
                  )
                }
                className="w-full text-sm text-slate-800 leading-relaxed outline-none bg-transparent resize-y"
              />
            </div>
          )}

          {/* TAB 3: SOAP NOTE (Empty Ready State OR Editable Structured Clinical Report) */}
          {status !== 'processing' && !generatingDoc && activeTab === 'soap' && (
            <>
              {!hasOutput ? (
                <div className="no-print max-w-xl mx-auto py-10 text-center">
                  <button
                    type="button"
                    onClick={status === 'idle' ? handleStartRecording : handleFinishRecording}
                    className={`w-20 h-20 rounded-full mx-auto flex items-center justify-center text-white shadow-xl transition-transform hover:scale-105 cursor-pointer mb-4 ${
                      status === 'recording'
                        ? 'bg-rose-500 animate-pulse'
                        : 'bg-gradient-to-br from-[#0284C7] to-[#0369A1]'
                    }`}
                  >
                    <Mic className="w-9 h-9" />
                  </button>
                  <h3 className="text-lg font-extrabold text-slate-900">
                    {status === 'recording'
                      ? isAr
                        ? 'جاري الاستماع للحوار الطبي...'
                        : 'Listening to consultation...'
                      : isAr
                      ? 'جاهز لتوثيق الكشف الطبي (حتى 30 دقيقة متواصلة)'
                      : 'Ready to scribe consultation (up to 30 continuous minutes)'}
                  </h3>
                  <p className="text-xs text-slate-500 mt-1.5">
                    {isAr
                      ? 'اضغط لبدء التسجيل الصوتي أو ارفع ملفاً جاهزاً، وسيقوم النظام بتفريغ الحوار وبناء تقرير SOAP والروشتة تلقائياً.'
                      : 'Start recording or upload audio to generate verbatim transcript, SOAP note, and Rx.'}
                  </p>

                  {/* Instant Demo Scenarios for Investor Pitch */}
                  <div className="mt-8 pt-6 border-t border-slate-100">
                    <p className="text-xs font-bold text-slate-400 mb-3 flex items-center justify-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-[#0284C7]" />
                      <span>{t.demoTitle}</span>
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => submitAudio({ isDemo: true, demoScenario: 'cardiology' })}
                        className="flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-sky-50/80 hover:bg-sky-100 text-[#0369A1] border border-sky-200/80 text-xs font-extrabold transition cursor-pointer"
                      >
                        <HeartPulse className="w-4 h-4 text-rose-500 shrink-0" />
                        <span>{t.demoCardio}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => submitAudio({ isDemo: true, demoScenario: 'migraine' })}
                        className="flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-extrabold transition cursor-pointer"
                      >
                        <Brain className="w-4 h-4 text-indigo-500 shrink-0" />
                        <span>{t.demoNeuro}</span>
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div
                  className="print-sheet max-w-3xl mx-auto space-y-4"
                  style={{ paddingTop: `${topMargin}mm`, paddingBottom: `${bottomMargin}mm` }}
                >
                  {/* Print-Only Formal Clinic Header */}
                  <div className="hidden print-only pb-4 mb-4 border-b border-slate-300">
                    <div className="flex justify-between items-start">
                      <div>
                        <h1 className="text-xl font-extrabold">{doctor.clinic}</h1>
                        <p className="text-sm font-bold">{doctor.name} — {doctor.specialty}</p>
                      </div>
                      <div className="text-sm">
                        <p><strong>{isAr ? 'كود الملف:' : 'Patient ID:'}</strong> {patientName}</p>
                        <p><strong>{isAr ? 'التاريخ:' : 'Date:'}</strong> {new Date().toLocaleDateString(isAr ? 'ar-EG' : 'en-US')}</p>
                      </div>
                    </div>
                  </div>

                  {/* Quick Clinical Summary Banner */}
                  <div className="p-4 rounded-2xl bg-sky-50/60 border border-sky-200/70">
                    <div className="text-[11px] font-extrabold text-[#0369A1] mb-1">
                      {t.summaryLabel}
                    </div>
                    <input
                      type="text"
                      value={soap.clinical_summary}
                      onChange={(e) => updateSoapField('clinical_summary', e.target.value)}
                      className="w-full bg-transparent text-sm font-bold text-slate-900 outline-none"
                    />
                  </div>

                  {/* S / O / A / P Editable Cards */}
                  {[
                    {
                      key: 'subjective',
                      badge: 'S',
                      label: isAr ? 'الشكوى والتاريخ المرضي (Subjective)' : 'Subjective (History & Symptoms)',
                    },
                    {
                      key: 'objective',
                      badge: 'O',
                      label: isAr ? 'الفحص السريري والعلامات الحيوية (Objective)' : 'Objective (Vitals & Exam)',
                    },
                    {
                      key: 'assessment',
                      badge: 'A',
                      label: isAr ? 'التقييم والانطباع الطبي (Assessment)' : 'Assessment / Impression',
                    },
                    {
                      key: 'plan',
                      badge: 'P',
                      label: isAr ? 'الخطة والفحوصات والمتابعة (Plan)' : 'Plan & Follow-up',
                    },
                  ].map((sec) => (
                    <div
                      key={sec.key}
                      className="p-4 rounded-2xl border border-slate-200/80 hover:border-sky-300 transition bg-white"
                    >
                      <div className="flex items-center gap-2 mb-2">
                        <span className="w-6 h-6 rounded-lg bg-sky-100 text-[#0369A1] text-xs font-extrabold flex items-center justify-center">
                          {sec.badge}
                        </span>
                        <h4 className="text-xs sm:text-sm font-extrabold text-slate-800">{sec.label}</h4>
                      </div>
                      <textarea
                        rows={3}
                        value={soap[sec.key]}
                        onChange={(e) => updateSoapField(sec.key, e.target.value)}
                        className="w-full text-sm text-slate-700 leading-relaxed bg-transparent outline-none resize-y"
                      />
                    </div>
                  ))}

                  {/* Medications Rx Block */}
                  <div className="p-4 rounded-2xl border border-sky-200/80 bg-sky-50/30">
                    <div className="flex items-center gap-2 mb-3">
                      <Pill className="w-4 h-4 text-[#0369A1]" />
                      <h4 className="text-sm font-extrabold text-slate-900">{t.medsTitle}</h4>
                    </div>

                    <div className="space-y-2">
                      {(soap.medications || []).map((med, idx) => (
                        <div
                          key={idx}
                          className="flex items-center gap-2 bg-white px-3 py-2 rounded-xl border border-slate-200/80"
                        >
                          <span className="w-5 h-5 rounded-full bg-sky-100 text-[#0369A1] text-[11px] font-bold flex items-center justify-center shrink-0">
                            {idx + 1}
                          </span>
                          <input
                            type="text"
                            value={med}
                            onChange={(e) => {
                              const next = [...soap.medications]
                              next[idx] = e.target.value
                              updateSoapField('medications', next)
                            }}
                            className="w-full text-xs sm:text-sm font-semibold text-slate-800 bg-transparent outline-none"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              updateSoapField(
                                'medications',
                                soap.medications.filter((_, i) => i !== idx)
                              )
                            }
                            className="no-print text-slate-400 hover:text-rose-600 p-1 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>

                    <div className="no-print mt-2.5 flex gap-2">
                      <input
                        type="text"
                        value={newMed}
                        onChange={(e) => setNewMed(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && newMed.trim()) {
                            e.preventDefault()
                            updateSoapField('medications', [...(soap.medications || []), newMed.trim()])
                            setNewMed('')
                          }
                        }}
                        placeholder={t.addMedPlaceholder}
                        className="flex-1 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs outline-none focus:border-[#0369A1]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!newMed.trim()) return
                          updateSoapField('medications', [...(soap.medications || []), newMed.trim()])
                          setNewMed('')
                        }}
                        className="px-3.5 py-2 rounded-xl bg-[#0369A1] hover:bg-[#075985] text-white text-xs font-bold cursor-pointer"
                      >
                        {t.addBtn}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Bottom Floating "Ask AI to refine" Command Bar + Zero-Liability Footnote (Matches Heidi Bottom Bar) */}
        <div className="no-print px-5 pt-2.5 pb-3 border-t border-slate-100 bg-slate-50/60">
          <form
            onSubmit={handleRefineCommand}
            className="max-w-3xl mx-auto flex items-center gap-2 bg-white border border-slate-200/90 rounded-2xl px-3.5 py-1.5 shadow-xs focus-within:border-[#0369A1]"
          >
            <Sparkles className="w-4 h-4 text-[#0284C7] shrink-0" />
            <input
              type="text"
              disabled={!hasOutput || refining}
              value={aiCommand}
              onChange={(e) => setAiCommand(e.target.value)}
              placeholder={t.askAiPlaceholder}
              className="flex-1 text-xs sm:text-sm outline-none bg-transparent py-1.5 disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={!hasOutput || refining || !aiCommand.trim()}
              className="p-2 rounded-xl bg-[#0369A1] hover:bg-[#075985] text-white disabled:opacity-40 transition cursor-pointer"
            >
              {refining ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            </button>
          </form>

          <p className="text-[11px] text-slate-400 text-center mt-2 font-medium">
            {t.disclaimerFooter}{' '}
            <button
              type="button"
              onClick={onOpenPrivacy}
              className="underline hover:text-[#0369A1] cursor-pointer ms-1"
            >
              {isAr ? 'سياسة الخصوصية' : 'Privacy Policy'}
            </button>
          </p>
        </div>
      </section>
    </div>
  )
}
