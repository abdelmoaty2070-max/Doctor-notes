import { useState, useRef, useEffect } from 'react'
import {
  Plus,
  Search,
  Settings,
  AudioLines,
  BookOpen,
  ArrowLeft,
  ArrowRight,
  Mic,
  Pause,
  Square,
  FileText,
  SlidersHorizontal,
  Copy,
  Check,
  Printer,
  Loader2,
  Sparkles,
  Pill,
  Trash2,
  UserCheck,
  UserPlus,
  X,
  History,
} from 'lucide-react'
import PatientSelectorModal from './PatientSelectorModal'

const DIALECTS = [
  'المصرية',
  'العراقية',
  'السعودية',
  'الخليجية',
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

export default function MobileClinicalApp({
  doctor,
  lang,
  sessions,
  patients,
  onAddPatient,
  onSessionSaved,
  onTasksExtracted,
  templates,
  evidenceComponent,
  keepAwake,
  defaultDialect,
  onOpenSettings,
  onOpenPrivacy,
}) {
  const isAr = lang === 'ar'
  const BackIcon = isAr ? ArrowRight : ArrowLeft

  // Main Mobile Screens: 'home' (Sessions list / Evidence) | 'encounter' (Active Recording & Result)
  const [bottomTab, setBottomTab] = useState('scribe') // 'scribe' | 'evidence'
  const [screen, setScreen] = useState('home')
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')

  // Active Mobile Encounter States
  const [captureMode, setCaptureMode] = useState('transcribe') // 'transcribe' | 'dictate'
  const [showDialectSheet, setShowDialectSheet] = useState(false)
  const [showTemplateSheet, setShowTemplateSheet] = useState(false)
  const [selectedTemplate, setSelectedTemplate] = useState(templates[0])
  const [dialect, setDialect] = useState(defaultDialect || 'المصرية')
  const [patientRecord, setPatientRecord] = useState(null)
  const [patientId, setPatientId] = useState('')
  const [contextNotes, setContextNotes] = useState('')
  const [showPatientSelector, setShowPatientSelector] = useState(false)

  // Audio Recording Lifecycle: 'idle' | 'recording' | 'paused' | 'processing' | 'result'
  const [recState, setRecState] = useState('idle')
  const [seconds, setSeconds] = useState(0)
  const [error, setError] = useState('')
  const [soap, setSoap] = useState(EMPTY_SOAP)
  const [resultTab, setResultTab] = useState('note') // 'transcript' | 'note' | docId
  const [extraDocs, setExtraDocs] = useState([])
  const [generatingDoc, setGeneratingDoc] = useState(false)
  const [copied, setCopied] = useState(false)
  const [saved, setSaved] = useState(false)
  const [newMed, setNewMed] = useState('')

  const mediaRecorderRef = useRef(null)
  const chunksRef = useRef([])
  const lastAudioRef = useRef(null)
  const formatRef = useRef({ mimeType: '', ext: 'webm', cleanMime: 'audio/webm' })
  const timerRef = useRef(null)
  const streamRef = useRef(null)
  const wakeLockRef = useRef(null)
  const audioCtxRef = useRef(null)
  const rafRef = useRef(null)
  const speechFramesRef = useRef(0)

  useEffect(() => {
    setDialect(defaultDialect || 'المصرية')
  }, [defaultDialect])

  useEffect(() => {
    return () => {
      cleanupRecording()
    }
  }, [])

  const acquireWakeLock = async () => {
    if (!keepAwake || !('wakeLock' in navigator)) return
    try {
      wakeLockRef.current = await navigator.wakeLock.request('screen')
    } catch {
      // ignore if browser declines wake lock
    }
  }

  const releaseWakeLock = () => {
    if (wakeLockRef.current) {
      wakeLockRef.current.release().catch(() => {})
      wakeLockRef.current = null
    }
  }

  const cleanupRecording = () => {
    clearInterval(timerRef.current)
    cancelAnimationFrame(rafRef.current)
    releaseWakeLock()
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop())
      streamRef.current = null
    }
    if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
      audioCtxRef.current.close().catch(() => {})
      audioCtxRef.current = null
    }
  }

  const formatTime = (secs) => {
    const m = String(Math.floor(secs / 60)).padStart(2, '0')
    const s = String(secs % 60).padStart(2, '0')
    return `${m}:${s}`
  }

  const openNewEncounter = () => {
    cleanupRecording()
    setPatientRecord(null)
    setPatientId('')
    setContextNotes('')
    setSoap(EMPTY_SOAP)
    setExtraDocs([])
    setSeconds(0)
    setError('')
    setSaved(false)
    setRecState('idle')
    setResultTab('note')
    setScreen('encounter')
  }

  const openExistingSession = (s) => {
    cleanupRecording()
    let parsedSoap = s?.soap || s?.soap_json || {}
    if (typeof parsedSoap === 'string') {
      try {
        parsedSoap = JSON.parse(parsedSoap)
      } catch {
        parsedSoap = {}
      }
    }
    const pCode = s.patient_name || s.patient_identifier || 'PT-101'
    setPatientRecord({
      id: s.patient_id || null,
      identifier: pCode,
      context_notes: s.context_notes || '',
    })
    setPatientId(pCode)
    setContextNotes(s.context_notes || '')
    setDialect(s.dialect || 'المصرية')
    setSoap({
      ...EMPTY_SOAP,
      ...parsedSoap,
      medications: Array.isArray(parsedSoap.medications) ? parsedSoap.medications : [],
      follow_up_tasks: Array.isArray(parsedSoap.follow_up_tasks) ? parsedSoap.follow_up_tasks : [],
    })
    setExtraDocs([])
    setSeconds(0)
    setError('')
    setSaved(true)
    setRecState('result')
    setResultTab('note')
    setScreen('encounter')
  }

  const startRecording = async () => {
    if (!patientId.trim()) {
      setShowPatientSelector(true)
      return
    }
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
      await acquireWakeLock()

      const fmt = getSupportedRecordingFormat()
      formatRef.current = fmt
      const opts = { audioBitsPerSecond: 16000 }
      if (fmt.mimeType) opts.mimeType = fmt.mimeType

      const rec = new MediaRecorder(stream, opts)
      mediaRecorderRef.current = rec
      chunksRef.current = []
      rec.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data)
      }
      rec.start(1000)
      speechFramesRef.current = 0
      try {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext
        if (AudioContextClass) {
          const ctx = new AudioContextClass()
          audioCtxRef.current = ctx
          const src = ctx.createMediaStreamSource(stream)
          const analyser = ctx.createAnalyser()
          analyser.fftSize = 256
          src.connect(analyser)
          const timeDomain = new Uint8Array(analyser.fftSize)
          const monitor = () => {
            analyser.getByteTimeDomainData(timeDomain)
            let sumSq = 0
            for (let i = 0; i < timeDomain.length; i++) {
              const norm = (timeDomain[i] - 128) / 128
              sumSq += norm * norm
            }
            if (Math.sqrt(sumSq / timeDomain.length) > 0.022) {
              speechFramesRef.current += 1
            }
            rafRef.current = requestAnimationFrame(monitor)
          }
          monitor()
        }
      } catch {
        // fallback to server-side silence verification
      }
      setRecState('recording')
      if (seconds === 0) setSeconds(0)
      timerRef.current = setInterval(() => setSeconds((s) => s + 1), 1000)
    } catch {
      setError(
        isAr
          ? 'تعذر فتح الميكروفون. يرجى السماح بصلاحية الميكروفون من إعدادات المتصفح.'
          : 'Microphone unavailable. Please allow microphone permission in your browser settings.'
      )
    }
  }

  const pauseRecording = () => {
    if (mediaRecorderRef.current && recState === 'recording') {
      mediaRecorderRef.current.pause()
      clearInterval(timerRef.current)
      setRecState('paused')
    }
  }

  const resumeRecording = () => {
    if (mediaRecorderRef.current && recState === 'paused') {
      mediaRecorderRef.current.resume()
      timerRef.current = setInterval(() => setSeconds((s) => s + 1), 1000)
      setRecState('recording')
    } else if (recState === 'result') {
      // Allow adding / resuming a fresh recording block as in Heidi Photo 22
      setRecState('idle')
      startRecording()
    }
  }

  const submitForAnalysis = async ({ audioPayload }) => {
    setRecState('processing')
    setError('')

    const formData = new FormData()
    formData.append('doctor_name', doctor.name)
    formData.append('doctor_email', doctor.email || '')
    formData.append('specialty', doctor.specialty)
    formData.append('dialect', dialect)
    formData.append('context_notes', contextNotes)
    if (audioPayload?.blob) {
      formData.append('audio', audioPayload.blob, audioPayload.filename)
    }

    try {
      const res = await fetch('/api/sessions/process', { method: 'POST', body: formData })
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}))
        throw new Error(errData.detail || `Error ${res.status}`)
      }
      const data = await res.json()
      const autoCode = `PT-${1000 + sessions.length + 1}`
      const finalCode = patientId.trim() || data.suggested_patient || autoCode
      setPatientId(finalCode)
      setSoap({ ...EMPTY_SOAP, ...data.soap })
      setResultTab(captureMode === 'dictate' ? 'transcript' : 'note')
      setRecState('result')
      setSaved(false)

      // Auto-save session in background so it immediately appears in mobile Sessions list!
      fetch('/api/sessions/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          doctor_name: doctor.name,
          specialty: doctor.specialty,
          dialect,
          patient_id: patientRecord?.id || null,
          patient_name: finalCode,
          context_notes: contextNotes,
          soap: data.soap,
        }),
      })
        .then((r) => r.json())
        .then((savedRes) => {
          setSaved(true)
          onSessionSaved({
            id: savedRes.id || Date.now(),
            doctor_name: doctor.name,
            specialty: doctor.specialty,
            dialect,
            patient_name: finalCode,
            soap: data.soap,
            created_at: savedRes.created_at || new Date().toISOString(),
          })
        })
        .catch(() => {})

      if (data.soap?.follow_up_tasks?.length) {
        onTasksExtracted(data.soap.follow_up_tasks, finalCode)
      }
    } catch (err) {
      setError(err.message || (isAr ? 'تعذر التحليل الصوتي' : 'Analysis failed'))
      setRecState('paused')
    }
  }

  const stopAndGenerate = async () => {
    if (seconds < 2 && recState !== 'idle') {
      setError(isAr ? 'يرجى التحدث لثانيتين على الأقل.' : 'Please speak for at least 2 seconds.')
      return
    }
    let payload = lastAudioRef.current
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
      cleanupRecording()
      const fmt = formatRef.current
      const actualMime = (mediaRecorderRef.current.mimeType || fmt.cleanMime || 'audio/webm').split(';')[0]
      const blob = new Blob(chunksRef.current, { type: actualMime })
      payload = { blob, filename: `mobile_session.${fmt.ext || 'webm'}` }
      lastAudioRef.current = payload
    }

    if (!payload || payload.blob.size < 200) {
      setError(isAr ? 'لم يتم التقاط صوت واضح.' : 'No audio captured.')
      setRecState('idle')
      return
    }
    if (speechFramesRef.current < 8 && lastAudioRef.current === payload) {
      lastAudioRef.current = null
      setError(
        isAr
          ? 'لم يتم رصد أي حديث مسموع خلال التسجيل. يرجى التحدث بوضوح أمام الميكروفون.'
          : 'No audible speech detected during recording. Please speak clearly.'
      )
      setRecState('idle')
      return
    }
    await submitForAnalysis({ audioPayload: payload })
  }

  const generateExtraTemplateDoc = async (tpl) => {
    setShowTemplateSheet(false)
    setSelectedTemplate(tpl)
    if (recState !== 'result') return
    if (tpl.id === 'soap') {
      setResultTab('note')
      return
    }
    const existing = extraDocs.find((d) => d.templateId === tpl.id)
    if (existing) {
      setResultTab(existing.id)
      return
    }

    setGeneratingDoc(true)
    const title = isAr ? tpl.titleAr : tpl.titleEn
    const docId = `mdoc_${tpl.id}_${Date.now()}`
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
          patient_name: patientId || 'PT-101',
          context_notes: contextNotes,
          transcript: soap.transcript,
          soap,
          lang,
        }),
      })
      const data = await res.json()
      setExtraDocs((prev) => [...prev, { id: docId, templateId: tpl.id, title, content: data.content || '' }])
      setResultTab(docId)
    } catch {
      // ignore
    } finally {
      setGeneratingDoc(false)
    }
  }

  const handleCopyResult = async () => {
    const activeExtra = extraDocs.find((d) => d.id === resultTab)
    const text =
      resultTab === 'transcript'
        ? soap.transcript
        : activeExtra
        ? activeExtra.content
        : [
            `${doctor.name} (${doctor.specialty})`,
            `ID: ${patientId}`,
            soap.clinical_summary,
            `\n[S] ${soap.subjective}`,
            `\n[O] ${soap.objective}`,
            `\n[A] ${soap.assessment}`,
            `\n[P] ${soap.plan}`,
            soap.medications?.length ? `\nRx:\n${soap.medications.join('\n')}` : '',
          ]
            .filter(Boolean)
            .join('\n')

    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      // ignore
    }
  }

  const filteredSessions = sessions.filter((s) =>
    (s.patient_name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
    (s.soap?.clinical_summary || '').toLowerCase().includes(searchQuery.toLowerCase())
  )

  // ============================================================================
  // SCREEN A: ACTIVE MOBILE ENCOUNTER (Matches Heidi Android Photos 12 to 22)
  // ============================================================================
  if (screen === 'encounter') {
    const activeExtra = extraDocs.find((d) => d.id === resultTab)

    return (
      <div className="min-h-screen bg-[#FCF9F6] flex flex-col justify-between relative">
        {/* Top Navigation Bar: Back Arrow + Direct Microphone Badge + Print */}
        <div className="no-print px-4 pt-4 pb-2 flex items-center justify-between relative">
          <button
            type="button"
            onClick={() => {
              cleanupRecording()
              setScreen('home')
            }}
            className="p-2 rounded-full hover:bg-slate-200/60 text-[#6E2B35] cursor-pointer"
          >
            <BackIcon className="w-5 h-5" />
          </button>

          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-[#DFC9BF]/70 text-xs font-bold text-slate-700">
            <Mic className="w-3.5 h-3.5 text-[#6E2B35]" />
            <span>{isAr ? 'تسجيل مباشر عبر الميكروفون' : 'Live Microphone'}</span>
          </div>

          <button
            type="button"
            onClick={() => window.print()}
            disabled={recState !== 'result'}
            className="p-2 rounded-full text-slate-500 disabled:opacity-30 cursor-pointer"
            title={isAr ? 'طباعة' : 'Print'}
          >
            <Printer className="w-4 h-4" />
          </button>
        </div>

        {/* CAPTURE STUDIO VIEW (idle / recording / paused) — Matches Photos 13, 15, 19, 21 */}
        {recState !== 'processing' && recState !== 'result' && (
          <div className="flex-1 flex flex-col justify-between px-5 pb-6">
            {/* Top Segmented Toggle: [ ✓ Transcribe | Dictate ] */}
            <div className="bg-slate-200/75 p-1 rounded-full grid grid-cols-2 max-w-sm mx-auto w-full mt-1">
              <button
                type="button"
                onClick={() => setCaptureMode('transcribe')}
                className={`py-2.5 rounded-full text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  captureMode === 'transcribe'
                    ? 'bg-[#6E2B35] text-white shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                {captureMode === 'transcribe' && <Check className="w-3.5 h-3.5" />}
                <span>{isAr ? 'توثيق حوار' : 'Transcribe'}</span>
              </button>

              <button
                type="button"
                onClick={() => setCaptureMode('dictate')}
                className={`py-2.5 rounded-full text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  captureMode === 'dictate'
                    ? 'bg-[#6E2B35] text-white shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                {captureMode === 'dictate' && <Check className="w-3.5 h-3.5" />}
                <span>{isAr ? 'إملاء مباشر' : 'Dictate'}</span>
              </button>
            </div>

            {/* Paused Banner matching Photo 21 ("Transcribing paused 00:19") */}
            {recState === 'paused' && (
              <div className="-mx-5 mt-3 py-2.5 bg-[#F1E5DF]/90 text-[#6E2B35] text-xs font-extrabold text-center">
                {isAr
                  ? `تم إيقاف التوثيق مؤقتاً ${formatTime(seconds)}`
                  : `Transcribing paused ${formatTime(seconds)}`}
              </div>
            )}

            {/* Center Iconic Circle Controls */}
            <div className="my-auto py-8 flex flex-col items-center justify-center">
              {/* STATE 1: IDLE -> Big Green Waveform Circle + "Tap to start" (Photo 13) */}
              {recState === 'idle' && (
                <>
                  <button
                    type="button"
                    onClick={startRecording}
                    className="w-36 h-36 rounded-full bg-[#16A34A] hover:bg-[#15803D] active:scale-95 text-white shadow-xl shadow-emerald-600/25 flex items-center justify-center transition-transform cursor-pointer"
                  >
                    <AudioLines className="w-14 h-14 stroke-[2.2]" />
                  </button>
                  <p className="mt-6 text-base font-extrabold text-slate-900">
                    {isAr ? 'اضغط للبدء' : 'Tap to start'}
                  </p>
                </>
              )}

              {/* STATE 2: RECORDING -> Concentric Ripple Rings + Stop Circle + Pause Pill (Photo 19) */}
              {recState === 'recording' && (
                <>
                  <div className="relative flex items-center justify-center">
                    <span className="absolute w-56 h-56 rounded-full border border-[#CFAFA3]/55 animate-ping pointer-events-none" />
                    <span className="absolute w-46 h-46 rounded-full border border-[#CFAFA3] pointer-events-none" />
                    <button
                      type="button"
                      onClick={stopAndGenerate}
                      className="relative z-10 w-36 h-36 rounded-full bg-[#6E2B35] active:scale-95 text-white shadow-xl shadow-[#6E2B35]/25 flex items-center justify-center cursor-pointer"
                    >
                      <Square className="w-11 h-11 fill-white rounded-sm" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={pauseRecording}
                    className="mt-7 inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#F1E5DF] text-[#6E2B35] text-xs font-extrabold cursor-pointer"
                  >
                    <Pause className="w-3.5 h-3.5 fill-current" />
                    <span>{isAr ? 'إيقاف مؤقت' : 'Pause'}</span>
                  </button>
                </>
              )}

              {/* STATE 3: PAUSED -> Side-by-Side "Resume" & "Generate" Circles (Photo 21) */}
              {recState === 'paused' && (
                <div className="flex items-center justify-center gap-8">
                  <div className="flex flex-col items-center gap-2.5">
                    <button
                      type="button"
                      onClick={resumeRecording}
                      className="w-26 h-26 rounded-full bg-white border-2 border-slate-200 text-slate-800 flex items-center justify-center shadow-sm active:scale-95 cursor-pointer"
                    >
                      <Mic className="w-9 h-9 text-[#6E2B35]" />
                    </button>
                    <span className="text-sm font-extrabold text-slate-800">
                      {isAr ? 'استئناف' : 'Resume'}
                    </span>
                  </div>

                  <div className="flex flex-col items-center gap-2.5">
                    <button
                      type="button"
                      onClick={stopAndGenerate}
                      className="w-26 h-26 rounded-full bg-[#6E2B35] text-white flex items-center justify-center shadow-lg shadow-[#6E2B35]/20 active:scale-95 cursor-pointer"
                    >
                      <FileText className="w-9 h-9" />
                    </button>
                    <span className="text-sm font-extrabold text-slate-900">
                      {isAr ? 'إصدار التقرير' : 'Generate'}
                    </span>
                  </div>
                </div>
              )}

              {error && (
                <p className="mt-4 text-xs font-bold text-rose-600 bg-rose-50 px-4 py-2 rounded-xl text-center">
                  {error}
                </p>
              )}
            </div>

            {/* Bottom Heidi-style "Add patient details" Trigger Button -> Opens Select/Create DB Modal */}
            <div className="space-y-3 max-w-md mx-auto w-full">
              <div className="flex items-center gap-2 text-xs font-mono font-bold text-slate-500">
                <span>{formatTime(seconds)}</span>
                {recState !== 'idle' && <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse" />}
              </div>

              <button
                type="button"
                onClick={() => setShowPatientSelector(true)}
                className="w-full flex items-center justify-between py-2.5 px-3.5 rounded-2xl bg-white border-2 border-[#DFC9BF] hover:border-[#6E2B35] text-start shadow-2xs transition cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {patientId ? (
                    <UserCheck className="w-5 h-5 text-emerald-600 shrink-0" />
                  ) : (
                    <UserPlus className="w-5 h-5 text-[#6E2B35] shrink-0" />
                  )}
                  <div className="min-w-0">
                    <p className="text-base font-extrabold text-slate-900 truncate">
                      {patientId
                        ? `${isAr ? 'كود الحالة:' : 'Patient ID:'} ${patientId}`
                        : isAr
                        ? 'تحديد أو إنشاء كود الحالة (مطلوب)'
                        : 'Add patient details'}
                    </p>
                    <p className="text-[11px] text-slate-500 truncate">
                      {patientId
                        ? isAr
                          ? 'مرتبط بقاعدة البيانات — اضغط للتغيير'
                          : 'Linked to database — tap to switch'
                        : isAr
                        ? 'اضغط لاختيار كود مسجل أو إنشاء كود جديد في قاعدة البيانات'
                        : 'Tap to select or create a patient identifier in database'}
                    </p>
                  </div>
                </div>
              </button>

              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => setShowTemplateSheet(true)}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-slate-200/90 text-xs font-bold text-slate-800 shadow-2xs cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5 text-[#6E2B35]" />
                  <span>
                    {captureMode === 'dictate'
                      ? isAr
                        ? 'إملاء ذكي مباشر'
                        : 'Smart Dictation'
                      : isAr
                      ? selectedTemplate.titleAr
                      : selectedTemplate.titleEn}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowDialectSheet(!showDialectSheet)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-200/90 text-xs font-bold text-slate-700 shadow-2xs cursor-pointer"
                  title={dialect}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 text-[#6E2B35]" />
                  <span>{dialect}</span>
                </button>
              </div>

              {showDialectSheet && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {DIALECTS.map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => {
                        setDialect(d)
                        setShowDialectSheet(false)
                      }}
                      className={`px-3 py-1 rounded-full text-[11px] font-bold cursor-pointer ${
                        dialect === d
                          ? 'bg-[#6E2B35] text-white'
                          : 'bg-white border border-slate-200 text-slate-600'
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              )}

              <textarea
                rows={2}
                value={contextNotes}
                onChange={(e) => setContextNotes(e.target.value)}
                placeholder={isAr ? 'إضافة معطيات الحالة (Add context)...' : 'Add context...'}
                className="w-full p-3.5 rounded-2xl bg-white border border-slate-200/90 text-xs text-slate-700 outline-none focus:border-[#6E2B35]"
              />
            </div>
          </div>
        )}

        {/* PROCESSING & RESULT VIEW — Matches Heidi Photo 22 */}
        {(recState === 'processing' || recState === 'result') && (
          <div className="flex-1 flex flex-col justify-between px-5 pb-5 min-h-0">
            {/* Patient ID Header + Date + Tabs */}
            <div className="no-print">
              <input
                type="text"
                value={patientId}
                onChange={(e) => setPatientId(e.target.value)}
                placeholder={isAr ? 'أضف كود المريض' : 'Add patient ID'}
                className="w-full text-2xl font-extrabold text-slate-900 border-b border-dashed border-slate-300 pb-1 bg-transparent outline-none"
              />
              <div className="text-[11px] text-slate-500 mt-1.5 flex items-center gap-3">
                <span>{new Date().toLocaleDateString(isAr ? 'ar-EG' : 'en-US')}</span>
                <span>⏱ {formatTime(seconds)}</span>
                <span className="text-[#6E2B35] font-bold">{dialect}</span>
              </div>

              {/* Tabs Row: Transcript | SOAP Note | + */}
              <div className="flex items-center gap-2 mt-3.5 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => setResultTab('transcript')}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition cursor-pointer shrink-0 ${
                    resultTab === 'transcript'
                      ? 'bg-white border border-slate-200 text-slate-900 shadow-2xs'
                      : 'text-slate-500'
                  }`}
                >
                  {isAr ? 'نص الحوار' : 'Transcript'}
                </button>

                <button
                  type="button"
                  onClick={() => setResultTab('note')}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition cursor-pointer shrink-0 ${
                    resultTab === 'note'
                      ? 'bg-white border border-slate-200 text-slate-900 shadow-2xs'
                      : 'text-slate-500'
                  }`}
                >
                  {isAr ? 'تقرير SOAP' : 'SOAP Note'}
                </button>

                {extraDocs.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setResultTab(d.id)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition cursor-pointer shrink-0 ${
                      resultTab === d.id
                        ? 'bg-white border border-slate-200 text-slate-900 shadow-2xs'
                        : 'text-slate-500'
                    }`}
                  >
                    {d.title}
                  </button>
                ))}

                <button
                  type="button"
                  onClick={() => setShowTemplateSheet(true)}
                  className="w-8 h-8 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-slate-700 shrink-0 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Body Content */}
            <div className="flex-1 overflow-y-auto my-4">
              {recState === 'processing' || generatingDoc ? (
                <div className="py-20 text-center flex flex-col items-center justify-center gap-3">
                  <Loader2 className="w-8 h-8 text-[#6E2B35] animate-spin" />
                  <p className="text-sm font-extrabold text-slate-800">
                    {isAr ? 'جاري تحليل الحوار الطبي...' : 'Analysing transcript...'}
                  </p>
                  <p className="text-[11px] font-semibold text-slate-500">
                    {isAr ? 'محرك التوثيق الطبي الذكي' : 'Doctor Notes AI Engine'}
                  </p>
                </div>
              ) : resultTab === 'transcript' ? (
                <div className="bg-white rounded-2xl border border-slate-200/80 p-4">
                  <textarea
                    rows={12}
                    value={soap.transcript}
                    onChange={(e) => setSoap((p) => ({ ...p, transcript: e.target.value }))}
                    className="w-full text-sm text-slate-700 leading-loose bg-transparent outline-none"
                  />
                </div>
              ) : activeExtra ? (
                <div className="print-sheet bg-white rounded-2xl border border-slate-200/80 p-4">
                  <h3 className="font-extrabold text-sm text-slate-900 mb-2">{activeExtra.title}</h3>
                  <textarea
                    rows={12}
                    value={activeExtra.content}
                    onChange={(e) =>
                      setExtraDocs((prev) =>
                        prev.map((x) => (x.id === activeExtra.id ? { ...x, content: e.target.value } : x))
                      )
                    }
                    className="w-full text-sm text-slate-800 leading-relaxed bg-transparent outline-none"
                  />
                </div>
              ) : (
                <div className="print-sheet space-y-3">
                  <div className="p-3.5 rounded-2xl bg-[#F5ECE8]/80 border border-[#DFC9BF]/80">
                    <span className="text-[10px] font-extrabold text-[#6E2B35] block mb-1">
                      {isAr ? 'الملخص الإكلينيكي' : 'Clinical Summary'}
                    </span>
                    <input
                      type="text"
                      value={soap.clinical_summary}
                      onChange={(e) => setSoap((p) => ({ ...p, clinical_summary: e.target.value }))}
                      className="w-full text-xs font-bold text-slate-900 bg-transparent outline-none"
                    />
                  </div>

                  {[
                    { k: 'subjective', b: 'S', t: isAr ? 'الشكوى والتاريخ المرضي' : 'Subjective' },
                    { k: 'objective', b: 'O', t: isAr ? 'الفحص والعلامات الحيوية' : 'Objective' },
                    { k: 'assessment', b: 'A', t: isAr ? 'التقييم الطبي' : 'Assessment' },
                    { k: 'plan', b: 'P', t: isAr ? 'الخطة والمتابعة' : 'Plan' },
                  ].map((sec) => (
                    <div key={sec.k} className="bg-white rounded-2xl border border-slate-200/80 p-3.5">
                      <div className="flex items-center gap-2 mb-1.5">
                        <span className="w-5 h-5 rounded-md bg-[#F1E5DF] text-[#6E2B35] text-[11px] font-extrabold flex items-center justify-center">
                          {sec.b}
                        </span>
                        <span className="text-xs font-extrabold text-slate-800">{sec.t}</span>
                      </div>
                      <textarea
                        rows={3}
                        value={soap[sec.k]}
                        onChange={(e) => setSoap((p) => ({ ...p, [sec.k]: e.target.value }))}
                        className="w-full text-xs sm:text-sm text-slate-700 leading-relaxed bg-transparent outline-none"
                      />
                    </div>
                  ))}

                  {/* Medications Rx */}
                  <div className="bg-white rounded-2xl border border-[#DFC9BF] p-3.5">
                    <div className="flex items-center gap-1.5 mb-2.5 text-xs font-extrabold text-slate-900">
                      <Pill className="w-4 h-4 text-[#6E2B35]" />
                      <span>{isAr ? 'الأدوية الموصوفة (Rx)' : 'Medications (Rx)'}</span>
                    </div>
                    <div className="space-y-1.5">
                      {(soap.medications || []).map((m, idx) => (
                        <div key={idx} className="flex items-center gap-2 bg-slate-50 px-2.5 py-2 rounded-xl">
                          <span className="text-[11px] font-bold text-[#6E2B35]">{idx + 1}.</span>
                          <input
                            type="text"
                            value={m}
                            onChange={(e) => {
                              const next = [...soap.medications]
                              next[idx] = e.target.value
                              setSoap((p) => ({ ...p, medications: next }))
                            }}
                            className="flex-1 text-xs font-semibold bg-transparent outline-none"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setSoap((p) => ({
                                ...p,
                                medications: p.medications.filter((_, i) => i !== idx),
                              }))
                            }
                            className="no-print text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                    <div className="no-print flex gap-1.5 mt-2">
                      <input
                        type="text"
                        value={newMed}
                        onChange={(e) => setNewMed(e.target.value)}
                        placeholder={isAr ? 'إضافة دواء...' : 'Add medication...'}
                        className="flex-1 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!newMed.trim()) return
                          setSoap((p) => ({ ...p, medications: [...(p.medications || []), newMed.trim()] }))
                          setNewMed('')
                        }}
                        className="px-3 py-1.5 rounded-xl bg-[#6E2B35] text-white text-xs font-bold cursor-pointer"
                      >
                        +
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Bottom Action Bar matching Photo 22: Wide [ ||| Resume ] + Square [ Copy ] + Disclaimer */}
            <div className="no-print pt-2">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={resumeRecording}
                  className="flex-1 py-3.5 rounded-2xl bg-[#6E2B35] hover:bg-[#582029] text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-md shadow-[#6E2B35]/15 cursor-pointer"
                >
                  <AudioLines className="w-4 h-4" />
                  <span>{isAr ? 'استئناف التسجيل' : 'Resume'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleCopyResult}
                  className="w-13 h-13 rounded-2xl bg-white border border-slate-200 text-slate-700 flex items-center justify-center shadow-2xs cursor-pointer"
                  title={isAr ? 'نسخ' : 'Copy'}
                >
                  {copied ? <Check className="w-5 h-5 text-emerald-600" /> : <Copy className="w-5 h-5" />}
                </button>
              </div>

              <p className="text-[11px] text-slate-400 text-center mt-2.5">
                {isAr
                  ? 'راجع مسودة التقرير دائماً للتأكد من الدقة قبل الاستخدام.'
                  : 'Always review your note for accuracy before use.'}{' '}
                <button
                  type="button"
                  onClick={onOpenPrivacy}
                  className="underline text-[#6E2B35] cursor-pointer"
                >
                  {isAr ? 'الخصوصية' : 'Privacy'}
                </button>
              </p>
            </div>
          </div>
        )}

        {/* Patient Identifier Selector / Creator Modal (Matches Heidi Photos 1, 3, 4) */}
        {showPatientSelector && (
          <PatientSelectorModal
            patients={patients}
            selectedIdentifier={patientId}
            onSelectPatient={(p) => {
              setPatientRecord(p)
              setPatientId(p.identifier || p.name)
              if ((p.context_notes || p.notes) && !contextNotes) {
                setContextNotes(p.context_notes || p.notes)
              }
            }}
            onCreatePatient={onAddPatient}
            onClose={() => setShowPatientSelector(false)}
            lang={lang}
          />
        )}

        {/* Bottom Sheet for Selecting Clinical Template */}
        {showTemplateSheet && (
          <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-end justify-center">
            <div className="bg-white w-full max-w-lg rounded-t-3xl p-5 max-h-[70vh] overflow-y-auto">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-extrabold text-slate-900 text-sm">
                  {isAr ? 'اختر قالب التقرير أو المستند' : 'Choose Note or Document Template'}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowTemplateSheet(false)}
                  className="p-1 rounded-full bg-slate-100 text-slate-500 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="space-y-1.5">
                {templates.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => generateExtraTemplateDoc(tpl)}
                    className="w-full p-3 rounded-2xl hover:bg-[#F5ECE8] flex items-center justify-between text-start cursor-pointer"
                  >
                    <span className="text-xs font-bold text-slate-800">
                      {isAr ? tpl.titleAr : tpl.titleEn}
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-[#F1E5DF] text-[#6E2B35]">
                      {tpl.type}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    )
  }

  // ============================================================================
  // SCREEN B: MOBILE HOME ("Sessions" List OR "Evidence" Chat + Bottom Nav + FAB)
  // Matches Heidi Android Photo 6 & Photo 11
  // ============================================================================
  return (
    <div className="min-h-screen bg-[#FCF9F6] flex flex-col justify-between pb-20 relative">
      {bottomTab === 'scribe' || bottomTab === 'history' ? (
        <div className="flex-1 px-5 pt-5">
          {/* Top Utility Icons Pill */}
          <div className="flex items-center justify-between mb-5">
            <img
              src="/logo.jpg"
              alt="Doctor Notes"
              className="w-10 h-10 rounded-full object-cover shadow-2xs border border-[#DFC9BF]"
            />

            <div className="inline-flex items-center gap-1 bg-white border border-slate-200/90 rounded-full px-2 py-1 shadow-2xs">
              <button
                type="button"
                onClick={onOpenSettings}
                className="p-1.5 rounded-full hover:bg-slate-100 text-slate-700 cursor-pointer"
                title={isAr ? 'الإعدادات' : 'Settings'}
              >
                <Settings className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setSearchOpen(!searchOpen)}
                className="p-1.5 rounded-full hover:bg-slate-100 text-slate-700 cursor-pointer"
                title={isAr ? 'بحث' : 'Search'}
              >
                <Search className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Large Clean Heading */}
          <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight mb-4">
            {bottomTab === 'history'
              ? isAr
                ? 'سجل الحالات (History)'
                : 'Sessions History'
              : isAr
              ? 'الجلسات'
              : 'Sessions'}
          </h1>

          {(searchOpen || bottomTab === 'history') && (
            <div className="mb-4">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={isAr ? 'بحث بكود المريض أو الملخص...' : 'Search by patient ID or summary...'}
                className="w-full px-4 py-2.5 rounded-2xl bg-white border border-slate-200 text-xs outline-none focus:border-[#6E2B35]"
              />
            </div>
          )}

          <p className="text-xs font-extrabold text-slate-500 mb-2.5">
            {isAr ? `إجمالي الجلسات المحفوظة (${filteredSessions.length})` : `Saved Sessions (${filteredSessions.length})`}
          </p>

          {filteredSessions.length === 0 ? (
            <div
              onClick={openNewEncounter}
              className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-2xs flex items-center gap-3.5 cursor-pointer active:scale-[0.99] transition"
            >
              <div className="w-11 h-11 rounded-full bg-[#F1E5DF] text-[#6E2B35] flex items-center justify-center shrink-0">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-extrabold text-slate-900 text-sm">
                  {isAr ? 'ابدأ جلسة توثيق جديدة' : 'Start New Clinical Session'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {isAr
                    ? 'اضغط هنا أو على زر (+) بالأسفل لبدء التسجيل الفوري'
                    : 'Tap here or the + button below to start scribing'}
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredSessions.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => openExistingSession(s)}
                  className="w-full bg-white rounded-3xl p-4 border border-slate-200/75 shadow-2xs flex items-center gap-3.5 text-start cursor-pointer active:scale-[0.99] transition"
                >
                  <div className="w-11 h-11 rounded-full bg-[#F6EEEA] text-[#6E2B35] border border-[#F1E5DF] font-mono font-extrabold text-[11px] flex items-center justify-center shrink-0">
                    ID
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-extrabold text-slate-900 text-sm truncate">
                      {s.patient_name || s.patient_identifier || (isAr ? 'جلسة بدون كود' : 'Untitled Session')}
                    </h3>
                    <p className="text-xs text-slate-500 truncate mt-0.5">
                      {s.soap?.clinical_summary || s.soap?.assessment || s.specialty}
                    </p>
                    <span className="text-[11px] text-slate-400 mt-0.5 block" dir="ltr">
                      {s.created_at
                        ? new Date(s.created_at).toLocaleString(isAr ? 'ar-EG' : 'en-US', {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : ''}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}

          {/* Floating (+) New Session FAB matching Photo 6 */}
          <button
            type="button"
            onClick={openNewEncounter}
            className="fixed bottom-22 end-6 z-30 w-15 h-15 rounded-full bg-[#6E2B35] hover:bg-[#582029] active:scale-95 text-white shadow-xl shadow-[#6E2B35]/25 flex items-center justify-center transition cursor-pointer"
            title={isAr ? 'جلسة جديدة' : 'New session'}
          >
            <Plus className="w-7 h-7" />
          </button>
        </div>
      ) : (
        /* Mobile Evidence Tab matching Photo 11 */
        <div className="flex-1 flex flex-col p-3 min-h-[calc(100vh-5rem)]">
          {evidenceComponent}
        </div>
      )}

      {/* Clean 3-Item Bottom Navigation Bar (Scribe | History | Evidence) */}
      <nav className="fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200/80 px-4 py-2 grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => setBottomTab('scribe')}
          className="flex flex-col items-center justify-center gap-1 cursor-pointer"
        >
          <div
            className={`px-4 py-1.5 rounded-full transition ${
              bottomTab === 'scribe'
                ? 'bg-[#F1E5DF] text-[#6E2B35]'
                : 'text-slate-500'
            }`}
          >
            <AudioLines className="w-5 h-5" />
          </div>
          <span
            className={`text-[11px] font-extrabold ${
              bottomTab === 'scribe' ? 'text-[#6E2B35]' : 'text-slate-500'
            }`}
          >
            {isAr ? 'الموثّق' : 'Scribe'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setBottomTab('history')}
          className="relative flex flex-col items-center justify-center gap-1 cursor-pointer"
        >
          <div
            className={`relative px-4 py-1.5 rounded-full transition ${
              bottomTab === 'history'
                ? 'bg-[#F1E5DF] text-[#6E2B35]'
                : 'text-slate-500'
            }`}
          >
            <History className="w-5 h-5" />
            {sessions.length > 0 && (
              <span className="absolute -top-1 -end-1 min-w-4 h-4 px-1 rounded-full bg-[#6E2B35] text-white text-[9px] font-extrabold flex items-center justify-center">
                {sessions.length}
              </span>
            )}
          </div>
          <span
            className={`text-[11px] font-extrabold ${
              bottomTab === 'history' ? 'text-[#6E2B35]' : 'text-slate-500'
            }`}
          >
            {isAr ? 'السجل' : 'History'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setBottomTab('evidence')}
          className="flex flex-col items-center justify-center gap-1 cursor-pointer"
        >
          <div
            className={`px-4 py-1.5 rounded-full transition ${
              bottomTab === 'evidence'
                ? 'bg-[#F1E5DF] text-[#6E2B35]'
                : 'text-slate-500'
            }`}
          >
            <BookOpen className="w-5 h-5" />
          </div>
          <span
            className={`text-[11px] font-extrabold ${
              bottomTab === 'evidence' ? 'text-[#6E2B35]' : 'text-slate-500'
            }`}
          >
            {isAr ? 'الدليل الطبي' : 'Evidence'}
          </span>
        </button>
      </nav>
    </div>
  )
}
