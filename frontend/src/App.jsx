import { useState, useEffect } from 'react'
import {
  AudioLines,
  BookOpen,
  CheckSquare,
  Users,
  LayoutTemplate,
  Plus,
  Globe,
  LogOut,
  MicVocal,
  Blocks,
  History,
  Monitor,
} from 'lucide-react'
import OnboardingFlow from './components/OnboardingFlow'
import ScribeWorkspace from './components/ScribeWorkspace'
import EvidenceView from './components/EvidenceView'
import { TemplatesView, PatientsView, TasksView } from './components/DirectoryViews'
import { DictateView, SettingsIntegrationsModal } from './components/DictateAndIntegrations'
import { MobileWalkthrough, MobileSettingsScreen } from './components/MobileOnboardingAndSettings'
import MobileClinicalApp from './components/MobileClinicalApp'
import AdminDashboard from './components/AdminDashboard'
import { DEFAULT_TEMPLATES, SPECIALTIES, UI_TEXT } from './data/clinicalCatalog'
import {
  getDeviceIdentity,
  loadSavedDoctorSession,
  saveDoctorSession,
  clearDoctorSession,
  extractGoogleOAuthTokenFromHash,
} from './utils/deviceAuth'

export default function App() {
  const [lang, setLang] = useState('ar')
  const [showAdmin, setShowAdmin] = useState(() =>
    typeof window !== 'undefined' && window.location.search.includes('admin=1')
  )
  // Restore saved doctor session immediately so onboarding NEVER repeats after first registration!
  const [doctor, setDoctor] = useState(() => loadSavedDoctorSession())
  const [pendingGoogleAuth, setPendingGoogleAuth] = useState(null) // { accessToken, email, name }
  const [googleVerifying, setGoogleVerifying] = useState(false)
  const [gPhone, setGPhone] = useState('')
  const [gSpecialty, setGSpecialty] = useState(SPECIALTIES[0].ar)
  const [gClinic, setGClinic] = useState('')
  const [gError, setGError] = useState('')
  const [gSubmitting, setGSubmitting] = useState(false)

  useEffect(() => {
    const token = extractGoogleOAuthTokenFromHash()
    if (!token) return
    setGoogleVerifying(true)
    setGError('')
    const { deviceId, deviceType, deviceLabel } = getDeviceIdentity()
    fetch('/api/auth/google-sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        access_token: token,
        device_id: deviceId,
        device_type: deviceType,
        device_label: deviceLabel,
      }),
    })
      .then(async (r) => {
        const d = await r.json().catch(() => ({}))
        if (!r.ok) throw new Error(d.detail || `تعذر الدخول بحساب Google (${r.status})`)
        return d
      })
      .then((d) => {
        if (d.status === 'authenticated' && d.doctor) {
          saveDoctorSession(d.doctor)
          setDoctor(d.doctor)
        } else if (d.status === 'needs_profile' && d.google_profile) {
          setPendingGoogleAuth({
            accessToken: token,
            email: d.google_profile.email,
            name: d.google_profile.name,
          })
        }
      })
      .catch((err) => {
        setGError(err.message)
      })
      .finally(() => {
        setGoogleVerifying(false)
      })
  }, [])
  const [isMobileViewport, setIsMobileViewport] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  )
  // Allow desktop user/investor to also preview the sleek Android layout in a centered phone frame!
  const [mobilePreviewOnDesktop, setMobilePreviewOnDesktop] = useState(false)
  const [showMobileSettings, setShowMobileSettings] = useState(false)
  const [keepAwake, setKeepAwake] = useState(true)
  const [defaultDialect, setDefaultDialect] = useState('المصرية')

  const [activeNav, setActiveNav] = useState('scribe')
  const [settingsModalTab, setSettingsModalTab] = useState(null)
  const [sessions, setSessions] = useState([])
  const [patients, setPatients] = useState([])
  const [templates, setTemplates] = useState(DEFAULT_TEMPLATES)
  const [pendingTemplate, setPendingTemplate] = useState(null)
  const [selectedPatient, setSelectedPatient] = useState(null)
  const [selectedSession, setSelectedSession] = useState(null)
  const [tasks, setTasks] = useState([])

  useEffect(() => {
    if (!doctor?.email) {
      setTasks([])
      setSessions([])
      return
    }
    try {
      const savedTasks = localStorage.getItem(`cs_tasks_${doctor.email}`)
      setTasks(savedTasks ? JSON.parse(savedTasks) : [])
    } catch {
      setTasks([])
    }
    try {
      const cachedSessions = localStorage.getItem(`cs_sessions_${doctor.email || doctor.name}`)
      if (cachedSessions) {
        const parsed = JSON.parse(cachedSessions)
        if (Array.isArray(parsed) && parsed.length > 0) setSessions(parsed)
      }
    } catch {}
  }, [doctor?.email])

  useEffect(() => {
    if (!doctor?.email) return
    try {
      localStorage.setItem(`cs_tasks_${doctor.email}`, JSON.stringify(tasks))
    } catch {
      // ignore storage quota errors
    }
  }, [tasks, doctor?.email])

  useEffect(() => {
    const onResize = () => setIsMobileViewport(window.innerWidth < 768)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  useEffect(() => {
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'
    document.documentElement.lang = lang
  }, [lang])

  useEffect(() => {
    if (!doctor) return
    saveDoctorSession(doctor)

    const docQuery = encodeURIComponent(doctor.name || '')
    let lastSyncTs = 0

    const syncFromCloud = (force = false) => {
      const now = Date.now()
      // Throttle sync to at most once every 30s on window focus (saves ~98% of Vercel serverless invocations)
      if (!force && now - lastSyncTs < 30_000) return
      lastSyncTs = now

      const authHeaders = doctor.session_token
        ? { Authorization: `Bearer ${doctor.session_token}` }
        : {}

      fetch(`/api/sessions?doctor_name=${docQuery}`, { headers: authHeaders })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d && Array.isArray(d.sessions)) {
            setSessions(d.sessions)
            try {
              localStorage.setItem(`cs_sessions_${doctor.email || doctor.name}`, JSON.stringify(d.sessions))
            } catch {}
          }
        })
        .catch(() => {})

      fetch(`/api/patients?doctor_name=${docQuery}`, { headers: authHeaders })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d && Array.isArray(d.patients)) {
            setPatients(d.patients)
          }
        })
        .catch(() => {})
    }

    // Silently verify dual-slot (1 mobile + 1 desktop) binding once per session mount
    if (doctor.email) {
      const { deviceId, deviceType } = getDeviceIdentity()
      fetch('/api/auth/verify-device', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: doctor.email, device_id: deviceId, device_type: deviceType }),
      })
        .then((r) => (r.ok ? r.json() : { valid: true }))
        .then((d) => {
          if (d && d.valid === false && d.reason === 'device_mismatch') {
            clearDoctorSession()
            setDoctor(null)
          }
        })
        .catch(() => {})
    }

    syncFromCloud(true)
    const onFocus = () => syncFromCloud(false)
    window.addEventListener('focus', onFocus)
    return () => {
      window.removeEventListener('focus', onFocus)
    }
  }, [doctor])

  const handleLogout = () => {
    clearDoctorSession()
    setShowMobileSettings(false)
    setDoctor(null)
  }

  if (showAdmin) {
    return (
      <AdminDashboard
        onExit={() => {
          setShowAdmin(false)
          if (window.history && window.location.search.includes('admin=1')) {
            window.history.replaceState({}, '', window.location.pathname)
          }
        }}
      />
    )
  }

  const toggleLang = () => setLang((prev) => (prev === 'ar' ? 'en' : 'ar'))

  const handleSessionSaved = (savedSession) => {
    setSessions((prev) => [savedSession, ...prev])
    if (savedSession.patient_name) {
      setPatients((prev) => {
        const exists = prev.some((p) => p.name === savedSession.patient_name)
        if (exists) return prev
        return [
          {
            id: Date.now(),
            name: savedSession.patient_name,
            notes: savedSession.soap?.clinical_summary || '',
          },
          ...prev,
        ]
      })
    }
  }

  const handleTasksExtracted = (newTaskStrings, pName) => {
    const mapped = newTaskStrings.map((txt, idx) => ({
      id: Date.now() + idx,
      text: txt,
      patient: pName,
      done: false,
    }))
    setTasks((prev) => [...mapped, ...prev])
  }

  const handleAddPatient = async (pData) => {
    const payload = { ...pData, doctor_name: doctor?.name || '' }
    try {
      const res = await fetch('/api/patients', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (res.ok) {
        const created = await res.json()
        setPatients((prev) => {
          const filtered = prev.filter((x) => (x.identifier || x.name) !== (created.identifier || created.name))
          return [created, ...filtered]
        })
        return created
      }
    } catch {
      // fallback
    }
    const localItem = { id: Date.now(), ...payload }
    setPatients((prev) => [localItem, ...prev])
    return localItem
  }

  const useMobileExperience = isMobileViewport || mobilePreviewOnDesktop

  if (googleVerifying) {
    return (
      <div className="min-h-screen bg-[#FCF9F6] flex flex-col items-center justify-center p-6 text-center gap-3">
        <div className="w-12 h-12 rounded-full border-4 border-[#F1E5DF] border-t-[#6E2B35] animate-spin" />
        <p className="text-sm font-extrabold text-slate-800">
          {lang === 'ar' ? 'جاري تأكيد حساب Google والدخول...' : 'Verifying Google account...'}
        </p>
      </div>
    )
  }

  if (pendingGoogleAuth) {
    const isAr = lang === 'ar'
    const submitGoogleProfile = async () => {
      if (!gPhone.trim() || !gClinic.trim()) {
        setGError(isAr ? 'يرجى إدخال رقم الهاتف واسم العيادة لإتمام التسجيل.' : 'Please enter phone and clinic name.')
        return
      }
      setGSubmitting(true)
      setGError('')
      const { deviceId, deviceType, deviceLabel } = getDeviceIdentity()
      try {
        const res = await fetch('/api/auth/google-sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            access_token: pendingGoogleAuth.accessToken,
            device_id: deviceId,
            device_type: deviceType,
            device_label: deviceLabel,
            name: pendingGoogleAuth.name,
            phone: gPhone.trim(),
            specialty: gSpecialty,
            clinic: gClinic.trim(),
          }),
        })
        const data = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(data.detail || 'تعذر حفظ الحساب')
        setPendingGoogleAuth(null)
        setDoctor(data.doctor)
      } catch (err) {
        setGError(err.message)
      } finally {
        setGSubmitting(false)
      }
    }

    return (
      <div className="min-h-screen bg-[#FCF9F6] flex items-center justify-center p-4">
        <div className="bg-white rounded-3xl shadow-xl border border-[#DFC9BF] max-w-md w-full p-7 space-y-4">
          <h2 className="text-xl font-extrabold text-slate-900">
            {isAr ? `أهلاً بك، ${pendingGoogleAuth.name}` : `Welcome, ${pendingGoogleAuth.name}`}
          </h2>
          <p className="text-xs text-slate-500">
            {isAr
              ? `تم توثيق بريدك (${pendingGoogleAuth.email}). أكمل هذه البيانات مرة واحدة فقط لإتمام التسجيل:`
              : `Email verified (${pendingGoogleAuth.email}). Complete once to finish setup:`}
          </p>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              {isAr ? 'رقم الهاتف / واتساب *' : 'Phone / WhatsApp *'}
            </label>
            <input
              type="tel"
              dir="ltr"
              value={gPhone}
              onChange={(e) => setGPhone(e.target.value)}
              placeholder="+2010..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm font-mono outline-none focus:border-[#6E2B35]"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              {isAr ? 'التخصص الطبي *' : 'Specialty *'}
            </label>
            <select
              value={gSpecialty}
              onChange={(e) => setGSpecialty(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold outline-none"
            >
              {SPECIALTIES.map((s, i) => (
                <option key={i} value={s[lang]}>
                  {s[lang]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              {isAr ? 'اسم العيادة أو المستشفى *' : 'Clinic / Hospital *'}
            </label>
            <input
              type="text"
              value={gClinic}
              onChange={(e) => setGClinic(e.target.value)}
              placeholder={isAr ? 'مثال: عيادة الرعاية الذكية' : 'Smart Care Clinic'}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm outline-none focus:border-[#6E2B35]"
            />
          </div>
          {gError && <p className="text-xs font-bold text-rose-600">{gError}</p>}
          <button
            type="button"
            disabled={gSubmitting}
            onClick={submitGoogleProfile}
            className="w-full py-3.5 rounded-xl bg-[#6E2B35] hover:bg-[#582029] text-white font-extrabold text-sm cursor-pointer disabled:opacity-60"
          >
            {gSubmitting
              ? isAr
                ? 'جاري إتمام التسجيل...'
                : 'Completing...'
              : isAr
              ? 'إتمام التسجيل والدخول'
              : 'Complete Registration'}
          </button>
        </div>
      </div>
    )
  }

  // 1. ONBOARDING PHASE (Mobile 4-Slide Walkthrough on phones, Split-Screen Live Badge on desktop)
  if (!doctor) {
    const oauthErrorBanner = gError ? (
      <div className="fixed top-4 inset-x-4 z-50 max-w-md mx-auto bg-rose-50 border-2 border-rose-300 text-rose-800 px-4 py-3 rounded-2xl shadow-lg text-xs font-bold flex items-center justify-between gap-2">
        <span>{gError}</span>
        <button
          type="button"
          onClick={() => setGError('')}
          className="px-2 py-0.5 rounded-lg bg-rose-200/70 text-rose-900 cursor-pointer"
        >
          ✕
        </button>
      </div>
    ) : null

    if (useMobileExperience) {
      return (
        <div className={mobilePreviewOnDesktop ? 'min-h-screen bg-slate-900 py-6 flex flex-col items-center justify-center' : ''}>
          {oauthErrorBanner}
          {mobilePreviewOnDesktop && (
            <button
              type="button"
              onClick={() => setMobilePreviewOnDesktop(false)}
              className="mb-3 inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white text-xs font-bold cursor-pointer"
            >
              <Monitor className="w-3.5 h-3.5" />
              <span>{lang === 'ar' ? 'العودة لعرض سطح المكتب' : 'Back to Desktop View'}</span>
            </button>
          )}
          <div className={mobilePreviewOnDesktop ? 'w-[390px] max-h-[820px] rounded-[2.5rem] border-[8px] border-slate-800 overflow-y-auto shadow-2xl bg-[#FCF9F6]' : ''}>
            <MobileWalkthrough
              lang={lang}
              onToggleLang={toggleLang}
              onFinish={(profile) => setDoctor(profile)}
            />
          </div>
        </div>
      )
    }

    return (
      <>
        {oauthErrorBanner}
        <OnboardingFlow
          lang={lang}
          onToggleLang={toggleLang}
          onComplete={(docProfile) => setDoctor(docProfile)}
        />
      </>
    )
  }

  // 2. NATIVE ANDROID / MOBILE EXPERIENCE (Matches the 22 Heidi Android Screenshots!)
  if (useMobileExperience) {
    const mobileTree = showMobileSettings ? (
      <MobileSettingsScreen
        doctor={doctor}
        lang={lang}
        onToggleLang={toggleLang}
        keepAwake={keepAwake}
        setKeepAwake={setKeepAwake}
        defaultDialect={defaultDialect}
        setDefaultDialect={setDefaultDialect}
        defaultTemplateTitle={lang === 'ar' ? templates[0].titleAr : templates[0].titleEn}
        onOpenPrivacy={() => setSettingsModalTab('privacy')}
        onLogout={handleLogout}
        onBack={() => setShowMobileSettings(false)}
      />
    ) : (
      <MobileClinicalApp
        doctor={doctor}
        lang={lang}
        sessions={sessions}
        patients={patients}
        onAddPatient={handleAddPatient}
        onSessionSaved={handleSessionSaved}
        onTasksExtracted={handleTasksExtracted}
        templates={templates}
        evidenceComponent={<EvidenceView doctor={doctor} lang={lang} />}
        keepAwake={keepAwake}
        defaultDialect={defaultDialect}
        onOpenSettings={() => setShowMobileSettings(true)}
        onOpenPrivacy={() => setSettingsModalTab('privacy')}
      />
    )

    return (
      <div className={mobilePreviewOnDesktop ? 'min-h-screen bg-slate-900 py-5 flex flex-col items-center justify-center' : ''}>
        {mobilePreviewOnDesktop && (
          <div className="mb-3 flex items-center gap-3">
            <span className="text-xs font-bold text-[#F1E5DF]">
              {lang === 'ar' ? 'معاينة تطبيق الأندرويد / الجوال' : 'Android Mobile App Preview'}
            </span>
            <button
              type="button"
              onClick={() => setMobilePreviewOnDesktop(false)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white text-slate-900 text-xs font-extrabold cursor-pointer shadow-sm"
            >
              <Monitor className="w-3.5 h-3.5 text-[#6E2B35]" />
              <span>{lang === 'ar' ? 'عرض سطح المكتب الكامل' : 'Full Desktop Workspace'}</span>
            </button>
          </div>
        )}

        <div
          className={
            mobilePreviewOnDesktop
              ? 'w-[395px] h-[810px] rounded-[2.6rem] border-[10px] border-slate-800 overflow-y-auto shadow-2xl bg-[#FCF9F6] relative [transform:translateZ(0)]'
              : ''
          }
        >
          {mobileTree}
        </div>

        {settingsModalTab && (
          <SettingsIntegrationsModal
            doctor={doctor}
            lang={lang}
            initialTab={settingsModalTab}
            onClose={() => setSettingsModalTab(null)}
          />
        )}
      </div>
    )
  }

  // 3. DESKTOP MULTI-PANE WORKSPACE
  const t = UI_TEXT[lang]
  const avatarChar = (doctor.name || 'D').replace(/^د\.\s*|^Dr\.\s*/i, '').trim().charAt(0) || 'D'

  const navItems = [
    { id: 'scribe', label: t.navScribe, icon: AudioLines },
    { id: 'history', label: lang === 'ar' ? 'السجل' : 'History', icon: History, badge: sessions.length },
    { id: 'evidence', label: t.navEvidence, icon: BookOpen },
    { id: 'tasks', label: t.navTasks, icon: CheckSquare, badge: tasks.filter((x) => !x.done).length },
    { id: 'patients', label: t.navPatients, icon: Users },
    { id: 'templates', label: t.navTemplates, icon: LayoutTemplate },
    { id: 'dictate', label: lang === 'ar' ? 'إملاء' : 'Dictate', icon: MicVocal },
  ]

  return (
    <div className="h-screen bg-[#FCF9F6] flex flex-col md:flex-row overflow-hidden">
      {/* Column 1: Slim Icon Rail */}
      <nav className="no-print w-full md:w-20 bg-[#F7F0EA] border-b md:border-b-0 md:border-e border-[#DFC9BF]/70 px-3 py-3 flex md:flex-col items-center justify-between gap-2 shrink-0">
        <div className="flex md:flex-col items-center gap-2.5">
          <div
            title={`${doctor.name} — ${doctor.clinic}`}
            className="w-10 h-10 rounded-full bg-[#EBDAD2] text-[#6E2B35] font-extrabold text-sm flex items-center justify-center border border-[#CFAFA3]/70 shadow-2xs"
          >
            {avatarChar}
          </div>

          <button
            type="button"
            onClick={() => {
              setSelectedPatient({ name: '', notes: '', ts: Date.now() })
              setActiveNav('scribe')
            }}
            title={t.newSession}
            className="w-10 h-10 rounded-xl bg-[#6E2B35] hover:bg-[#582029] text-white flex items-center justify-center shadow-sm transition cursor-pointer"
          >
            <Plus className="w-5 h-5" />
          </button>
        </div>

        <div className="flex md:flex-col items-center gap-1.5 overflow-x-auto">
          {navItems.map((item) => {
            const Icon = item.icon
            const active = activeNav === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveNav(item.id)}
                className={`relative w-14 py-2 rounded-2xl flex flex-col items-center justify-center gap-1 transition cursor-pointer ${
                  active
                    ? 'bg-[#6E2B35] text-white shadow-sm shadow-[#6E2B35]/15'
                    : 'text-slate-600 hover:bg-[#F1E5DF]/80 hover:text-[#6E2B35]'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span className="text-[10px] font-bold leading-none">{item.label}</span>
                {item.badge > 0 && (
                  <span
                    className={`absolute top-1 end-1.5 min-w-4 h-4 px-1 rounded-full text-[9px] font-extrabold flex items-center justify-center ${
                      active ? 'bg-white text-[#6E2B35]' : 'bg-[#8C3B47] text-white'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            )
          })}
        </div>

        {/* Bottom Controls: EMR Integrations + Language + Logout */}
        <div className="flex md:flex-col items-center gap-2">
          <button
            type="button"
            onClick={() => setSettingsModalTab('emr')}
            title={lang === 'ar' ? 'الربط مع أنظمة المستشفيات EMR والإعدادات' : 'EMR Integrations & Settings'}
            className="p-2 rounded-xl bg-white hover:bg-[#F5ECE8] text-[#6E2B35] border border-[#DFC9BF] transition cursor-pointer shadow-2xs"
          >
            <Blocks className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={toggleLang}
            title="Switch Language / تغيير اللغة"
            className="px-2.5 py-1.5 rounded-xl bg-white hover:bg-[#F5ECE8] text-[#6E2B35] border border-[#DFC9BF] text-[10px] font-extrabold flex items-center gap-1 cursor-pointer shadow-2xs"
          >
            <Globe className="w-3 h-3" />
            <span>{lang === 'ar' ? 'EN' : 'ع'}</span>
          </button>

          <button
            type="button"
            onClick={handleLogout}
            title={lang === 'ar' ? 'تغيير ملف الطبيب / خروج' : 'Switch Clinician Profile'}
            className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </nav>

      {/* Main Content Area */}
      <main className="flex-1 p-2.5 md:p-3.5 flex min-h-0 overflow-hidden">
        {activeNav === 'scribe' && (
          <ScribeWorkspace
            doctor={doctor}
            lang={lang}
            sessions={sessions}
            patients={patients}
            onAddPatient={handleAddPatient}
            onSessionSaved={handleSessionSaved}
            onTasksExtracted={handleTasksExtracted}
            templates={templates}
            pendingTemplate={pendingTemplate}
            clearPendingTemplate={() => setPendingTemplate(null)}
            initialPatient={selectedPatient}
            initialSession={selectedSession}
            onOpenPrivacy={() => setSettingsModalTab('privacy')}
          />
        )}

        {activeNav === 'history' && (
          <div className="flex-1 bg-white rounded-3xl border border-[#DFC9BF]/80 shadow-xs p-6 flex flex-col min-h-0 overflow-hidden">
            <div className="flex items-center justify-between gap-3 pb-4 border-b border-[#EADCD5]">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-[#F5ECE8] text-[#6E2B35] flex items-center justify-center">
                  <History className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-extrabold text-slate-900">
                    {lang === 'ar' ? 'سجل الجلسات والتقارير (History)' : 'Sessions History'}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {lang === 'ar'
                      ? `إجمالي الجلسات المحفوظة والمتزامنة مع الجوال: ${sessions.length}`
                      : `Total synced sessions across mobile & desktop: ${sessions.length}`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveNav('scribe')}
                className="px-4 py-2 rounded-xl bg-[#6E2B35] hover:bg-[#582029] text-white text-xs font-extrabold cursor-pointer"
              >
                {lang === 'ar' ? '+ جلسة جديدة' : '+ New Session'}
              </button>
            </div>

            <div className="flex-1 overflow-y-auto mt-4 space-y-3 pe-1">
              {sessions.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center text-slate-400 py-16">
                  <History className="w-10 h-10 mb-2 opacity-40" />
                  <p className="text-sm font-bold">
                    {lang === 'ar' ? 'لا توجد جلسات مسجلة حتى الآن' : 'No recorded sessions yet'}
                  </p>
                </div>
              ) : (
                sessions.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      setSelectedSession({ ...s, ts: Date.now() })
                      setActiveNav('scribe')
                    }}
                    className="w-full text-start p-4 rounded-2xl bg-[#FCF9F6] border border-[#EADCD5] hover:border-[#6E2B35] hover:bg-[#FAF3EE] transition space-y-2 cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2">
                        <span className="px-2.5 py-1 rounded-lg bg-[#6E2B35] text-white text-xs font-extrabold">
                          {s.patient_name || s.patient_identifier || (lang === 'ar' ? 'حالة بدون كود' : 'Untitled')}
                        </span>
                        {s.specialty && (
                          <span className="text-xs font-bold text-slate-600">{s.specialty}</span>
                        )}
                      </div>
                      <span className="text-[11px] font-semibold text-slate-400" dir="ltr">
                        {s.created_at ? new Date(s.created_at).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-US') : ''}
                      </span>
                    </div>
                    {(s.soap?.clinical_summary || s.soap?.assessment || s.soap?.subjective) && (
                      <p className="text-xs text-slate-700 leading-relaxed line-clamp-3">
                        {s.soap?.clinical_summary || s.soap?.assessment || s.soap?.subjective}
                      </p>
                    )}
                    {s.soap?.plan && (
                      <p className="text-[11px] text-[#6E2B35] font-semibold line-clamp-2">
                        {lang === 'ar' ? 'الخطة: ' : 'Plan: '}
                        {s.soap.plan}
                      </p>
                    )}
                  </button>
                ))
              )}
            </div>
          </div>
        )}

        {activeNav === 'evidence' && <EvidenceView doctor={doctor} lang={lang} />}

        {activeNav === 'tasks' && <TasksView tasks={tasks} setTasks={setTasks} lang={lang} />}

        {activeNav === 'patients' && (
          <PatientsView
            patients={patients}
            onAddPatient={handleAddPatient}
            onStartSessionForPatient={(p) => {
              setSelectedPatient({ ...p, ts: Date.now() })
              setActiveNav('scribe')
            }}
            lang={lang}
          />
        )}

        {activeNav === 'templates' && (
          <TemplatesView
            templates={templates}
            setTemplates={setTemplates}
            onUseTemplate={(tpl) => {
              setPendingTemplate(tpl)
              setActiveNav('scribe')
            }}
            lang={lang}
          />
        )}

        {activeNav === 'dictate' && <DictateView doctor={doctor} lang={lang} />}
      </main>

      {settingsModalTab && (
        <SettingsIntegrationsModal
          doctor={doctor}
          lang={lang}
          initialTab={settingsModalTab}
          onClose={() => setSettingsModalTab(null)}
        />
      )}
    </div>
  )
}
