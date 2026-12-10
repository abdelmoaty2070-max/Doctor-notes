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
} from 'lucide-react'
import OnboardingFlow from './components/OnboardingFlow'
import ScribeWorkspace from './components/ScribeWorkspace'
import EvidenceView from './components/EvidenceView'
import { TemplatesView, PatientsView, TasksView } from './components/DirectoryViews'
import { DictateView, SettingsIntegrationsModal } from './components/DictateAndIntegrations'
import { DEFAULT_TEMPLATES, UI_TEXT } from './data/clinicalCatalog'

export default function App() {
  const [lang, setLang] = useState('ar')
  const [doctor, setDoctor] = useState(null)
  const [activeNav, setActiveNav] = useState('scribe') // scribe | evidence | tasks | patients | templates | dictate
  const [settingsModalTab, setSettingsModalTab] = useState(null) // null | 'emr' | 'privacy'
  const [sessions, setSessions] = useState([])
  const [patients, setPatients] = useState([])
  const [templates, setTemplates] = useState(DEFAULT_TEMPLATES)
  const [pendingTemplate, setPendingTemplate] = useState(null)
  const [selectedPatient, setSelectedPatient] = useState(null)
  const [tasks, setTasks] = useState([
    {
      id: 1,
      text: 'مراجعة نتائج رسم القلب بالمجهود والإيكو',
      patient: 'PT-1042',
      done: false,
    },
    {
      id: 2,
      text: 'متابعة تحليل الدهون الثلاثية والسكر التراكمي HbA1c',
      patient: 'PT-1042',
      done: false,
    },
  ])

  useEffect(() => {
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'
    document.documentElement.lang = lang
  }, [lang])

  useEffect(() => {
    if (!doctor) return
    fetch('/api/sessions')
      .then((r) => (r.ok ? r.json() : { sessions: [] }))
      .then((d) => setSessions(d.sessions || []))
      .catch(() => {})

    fetch('/api/patients')
      .then((r) => (r.ok ? r.json() : { patients: [] }))
      .then((d) => setPatients(d.patients || []))
      .catch(() => {})
  }, [doctor])

  const toggleLang = () => setLang((prev) => (prev === 'ar' ? 'en' : 'ar'))

  if (!doctor) {
    return (
      <OnboardingFlow
        lang={lang}
        onToggleLang={toggleLang}
        onComplete={(docProfile) => setDoctor(docProfile)}
      />
    )
  }

  const t = UI_TEXT[lang]
  const avatarChar = (doctor.name || 'D').replace(/^د\.\s*|^Dr\.\s*/i, '').trim().charAt(0) || 'D'

  const navItems = [
    { id: 'scribe', label: t.navScribe, icon: AudioLines },
    { id: 'evidence', label: t.navEvidence, icon: BookOpen },
    { id: 'tasks', label: t.navTasks, icon: CheckSquare, badge: tasks.filter((x) => !x.done).length },
    { id: 'patients', label: t.navPatients, icon: Users },
    { id: 'templates', label: t.navTemplates, icon: LayoutTemplate },
    { id: 'dictate', label: lang === 'ar' ? 'إملاء' : 'Dictate', icon: MicVocal },
  ]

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
    try {
      const res = await fetch('/api/patients', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(pData),
      })
      if (res.ok) {
        const created = await res.json()
        setPatients((prev) => [created, ...prev])
        return
      }
    } catch {
      // fallback local state
    }
    setPatients((prev) => [{ id: Date.now(), ...pData }, ...prev])
  }

  return (
    <div className="h-screen bg-[#F4F8FB] flex flex-col md:flex-row overflow-hidden">
      {/* Column 1: Heidi-inspired Slim Icon Rail (Deep Sky Blue Active Theme) */}
      <nav className="no-print w-full md:w-20 bg-[#EEF5FA] border-b md:border-b-0 md:border-e border-sky-200/60 px-3 py-3 flex md:flex-col items-center justify-between gap-2 shrink-0">
        {/* Top Doctor Avatar + Quick New Session (+) */}
        <div className="flex md:flex-col items-center gap-2.5">
          <div
            title={`${doctor.name} — ${doctor.clinic}`}
            className="w-10 h-10 rounded-full bg-sky-200/90 text-[#0369A1] font-extrabold text-sm flex items-center justify-center border border-sky-300/60 shadow-2xs"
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
            className="w-10 h-10 rounded-xl bg-[#0369A1] hover:bg-[#075985] text-white flex items-center justify-center shadow-sm transition cursor-pointer"
          >
            <Plus className="w-5 h-5" />
          </button>
        </div>

        {/* Center 5 Primary Clinical Modules */}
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
                    ? 'bg-[#0369A1] text-white shadow-sm shadow-sky-900/15'
                    : 'text-slate-600 hover:bg-sky-100/70 hover:text-[#0369A1]'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span className="text-[10px] font-bold leading-none">{item.label}</span>
                {item.badge > 0 && (
                  <span
                    className={`absolute top-1 end-1.5 min-w-4 h-4 px-1 rounded-full text-[9px] font-extrabold flex items-center justify-center ${
                      active ? 'bg-white text-[#0369A1]' : 'bg-[#0284C7] text-white'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            )
          })}
        </div>

        {/* Bottom Controls: EMR Integrations + Instant AR/EN Switcher + Logout */}
        <div className="flex md:flex-col items-center gap-2">
          <button
            type="button"
            onClick={() => setSettingsModalTab('emr')}
            title={lang === 'ar' ? 'الربط مع أنظمة المستشفيات EMR والإعدادات' : 'EMR Integrations & Settings'}
            className="p-2 rounded-xl bg-white hover:bg-sky-50 text-[#0369A1] border border-sky-200 transition cursor-pointer shadow-2xs"
          >
            <Blocks className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={toggleLang}
            title="Switch Language / تغيير اللغة"
            className="px-2.5 py-1.5 rounded-xl bg-white hover:bg-sky-50 text-[#0369A1] border border-sky-200 text-[10px] font-extrabold flex items-center gap-1 cursor-pointer shadow-2xs"
          >
            <Globe className="w-3 h-3" />
            <span>{lang === 'ar' ? 'EN' : 'ع'}</span>
          </button>

          <button
            type="button"
            onClick={() => setDoctor(null)}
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
            onSessionSaved={handleSessionSaved}
            onTasksExtracted={handleTasksExtracted}
            templates={templates}
            pendingTemplate={pendingTemplate}
            clearPendingTemplate={() => setPendingTemplate(null)}
            initialPatient={selectedPatient}
            onOpenPrivacy={() => setSettingsModalTab('privacy')}
          />
        )}

        {activeNav === 'evidence' && <EvidenceView doctor={doctor} lang={lang} />}

        {activeNav === 'tasks' && (
          <TasksView tasks={tasks} setTasks={setTasks} lang={lang} />
        )}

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
