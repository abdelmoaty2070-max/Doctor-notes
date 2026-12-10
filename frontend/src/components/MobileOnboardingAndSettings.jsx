import { useState } from 'react'
import {
  Mic,
  X,
  Lock,
  ArrowLeft,
  ArrowRight,
  Globe,
  Check,
  ShieldCheck,
  Sun,
  FileText,
  LogOut,
  ChevronRight,
  ChevronLeft,
  Languages,
  Sliders,
  Sparkles,
  User,
} from 'lucide-react'
import { SPECIALTIES } from '../data/clinicalCatalog'

export function MobileWalkthrough({ lang, onToggleLang, onFinish }) {
  const isAr = lang === 'ar'
  const [slide, setSlide] = useState(0)
  const [showPinSetup, setShowPinSetup] = useState(false)
  const [pinInput, setPinInput] = useState('')
  const [doctorName, setDoctorName] = useState(isAr ? 'د. السيد إبراهيم' : 'Dr. El-Sayed Ibrahim')
  const [clinicName, setClinicName] = useState(isAr ? 'عيادة الرعاية الذكية' : 'Smart Care Clinic')
  const [specialty, setSpecialty] = useState(SPECIALTIES[0][lang])

  const slides = isAr
    ? [
        {
          title: 'مرحباً بك في تطبيق Doctor Notes الجديد',
          desc: 'أعدنا تصميم التطبيق ليكون أداة خفيفة وسريعة بين يديك أثناء الحركة في العيادة أو المستشفى — تركيز أعلى وبدون أي تعقيد.',
        },
        {
          title: 'إنتاجية كاملة أينما كنت',
          desc: 'وثّق الكشف الطبي، أملِ ملاحظاتك، وعدّل تقاريرك مباشرة من هاتفك في ثوانٍ مع مزامنة فورية.',
        },
        {
          title: 'عمل متواصل بدون انقطاع',
          desc: 'قفل الشاشة أو التنقل أثناء الكشف لن يوقف جلستك، مع ميزة إبقاء الشاشة مضاءة وحفظ التسجيل تلقائياً.',
        },
        {
          title: 'إملاء طبي مباشر وسريع',
          desc: 'انتقل بلمسة واحدة بين توثيق الحوار الكامل (SOAP) والإملاء الطبي المباشر الجاهز للنسخ لأي نظام.',
        },
      ]
    : [
        {
          title: 'Welcome to the new Doctor Notes app',
          desc: "We've designed a lightweight clinical tool for work on the go. Less clutter, more focus — capture notes anywhere you see patients.",
        },
        {
          title: 'Unlock productivity on the go',
          desc: 'Transcribe consultations, dictate letters, and edit structured notes right on your phone.',
        },
        {
          title: 'Work without interruption',
          desc: 'Keep your screen awake automatically during consultations and preserve audio safely until your note is ready.',
        },
        {
          title: 'Dictate directly into your notes',
          desc: 'Switch effortlessly between full ambient consultation scribing and fast hands-free smart dictation.',
        },
      ]

  const completeLogin = (pinCode = '') => {
    if (pinCode) {
      try {
        localStorage.setItem('dn_mobile_pin', pinCode)
      } catch {
        // ignore
      }
    }
    onFinish({
      name: doctorName.trim() || (isAr ? 'د. السيد إبراهيم' : 'Dr. El-Sayed Ibrahim'),
      specialty,
      clinic: clinicName.trim() || (isAr ? 'عيادة الرعاية الذكية' : 'Smart Care Clinic'),
      country: isAr ? 'مصر' : 'Egypt',
      region: isAr ? 'القاهرة' : 'Cairo',
    })
  }

  return (
    <div className="min-h-screen bg-[#FCF9F6] flex flex-col justify-between p-6 relative overflow-hidden">
      {/* Subtle decorative curves like Heidi mobile walkthrough */}
      <div className="absolute -top-24 -end-24 w-72 h-72 rounded-full border-[22px] border-[#DFC9BF]/45 pointer-events-none" />
      <div className="absolute -bottom-28 -start-20 w-80 h-80 rounded-full border-[22px] border-[#DFC9BF]/45 pointer-events-none" />

      {/* Top Row: Brand Emblem + Language + Skip (X) */}
      <div className="relative z-10 flex items-center justify-between">
        <div className="w-10 h-10 rounded-2xl bg-[#F1E5DF] text-[#6E2B35] flex items-center justify-center font-extrabold text-sm border border-[#DFC9BF]">
          DN
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleLang}
            className="px-3 py-1.5 rounded-full bg-white border border-slate-200 text-xs font-bold text-[#6E2B35] flex items-center gap-1 cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5" />
            <span>{isAr ? 'EN' : 'عربي'}</span>
          </button>

          <button
            type="button"
            onClick={() => setSlide(4)}
            className="w-9 h-9 rounded-full bg-slate-200/80 text-slate-600 flex items-center justify-center cursor-pointer"
            title={isAr ? 'تخطي' : 'Skip'}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Center Content: 4 Walkthrough Slides -> Final Profile & Security Slide (Matches Photo 1-5) */}
      {slide < 4 ? (
        <div className="relative z-10 my-auto py-8 max-w-md mx-auto w-full">
          <div className="w-14 h-14 rounded-full bg-[#6E2B35] text-white flex items-center justify-center mb-7 shadow-lg shadow-[#6E2B35]/15">
            <Mic className="w-6 h-6" />
          </div>

          <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 leading-tight tracking-tight">
            {slides[slide].title}
          </h1>

          <p className="text-sm sm:text-base text-slate-600 mt-4 leading-relaxed">
            {slides[slide].desc}
          </p>

          {/* 4 Dots Indicator */}
          <div className="flex items-center gap-2.5 mt-8">
            {slides.map((_, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setSlide(idx)}
                className={`w-2.5 h-2.5 rounded-full transition-all cursor-pointer ${
                  slide === idx ? 'bg-[#6E2B35] scale-110' : 'bg-slate-300'
                }`}
              />
            ))}
          </div>
        </div>
      ) : (
        <div className="relative z-10 my-auto py-4 max-w-md mx-auto w-full">
          <div className="w-14 h-14 rounded-2xl bg-[#F1E5DF] text-[#6E2B35] flex items-center justify-center mb-5">
            <Lock className="w-7 h-7" />
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 leading-tight">
            {isAr ? 'دخول سريع وآمن للعيادة' : 'Log in quickly and securely'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1.5 mb-5">
            {isAr
              ? 'اضبط اسمك وتخصصك، ويمكنك تفعيل رمز PIN سريع لحماية التطبيق على هاتفك.'
              : 'Confirm your clinician profile and optionally set a quick PIN lock.'}
          </p>

          <div className="space-y-3 bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs">
            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                {isAr ? 'اسم الطبيب' : 'Clinician Name'}
              </label>
              <input
                type="text"
                value={doctorName}
                onChange={(e) => setDoctorName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-sm font-bold outline-none focus:border-[#6E2B35]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">
                  {isAr ? 'التخصص' : 'Specialty'}
                </label>
                <select
                  value={specialty}
                  onChange={(e) => setSpecialty(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold outline-none"
                >
                  {SPECIALTIES.map((s, i) => (
                    <option key={i} value={s[lang]}>
                      {s[lang]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">
                  {isAr ? 'العيادة / المستشفى' : 'Clinic'}
                </label>
                <input
                  type="text"
                  value={clinicName}
                  onChange={(e) => setClinicName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold outline-none"
                />
              </div>
            </div>

            {showPinSetup && (
              <div className="pt-2">
                <label className="block text-[11px] font-bold text-[#6E2B35] mb-1">
                  {isAr ? 'اختر رمز مرور من 4 أرقام (PIN):' : 'Set 4-digit PIN passcode:'}
                </label>
                <input
                  type="password"
                  maxLength={4}
                  inputMode="numeric"
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ''))}
                  placeholder="••••"
                  className="w-full px-3 py-2 rounded-xl bg-[#F6EEEA] border border-[#DFC9BF] text-center tracking-[0.5em] font-mono text-base font-extrabold outline-none"
                />
              </div>
            )}
          </div>
        </div>
      )}

      {/* Bottom CTA Buttons */}
      <div className="relative z-10 max-w-md mx-auto w-full space-y-2.5">
        {slide < 4 ? (
          <button
            type="button"
            onClick={() => setSlide(slide + 1)}
            className="w-full py-4 rounded-2xl bg-[#6E2B35] hover:bg-[#582029] text-white font-extrabold text-base shadow-lg shadow-[#6E2B35]/15 transition cursor-pointer"
          >
            {slide === 3
              ? isAr
                ? 'البدء مع Doctor Notes'
                : 'Begin with Doctor Notes'
              : isAr
              ? 'التالي'
              : 'Next'}
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={() => completeLogin(pinInput)}
              className="w-full py-4 rounded-2xl bg-[#6E2B35] hover:bg-[#582029] text-white font-extrabold text-sm shadow-lg shadow-[#6E2B35]/15 transition cursor-pointer"
            >
              {isAr ? 'الدخول السريع إلى الجلسات' : 'Enter Clinical Sessions'}
            </button>

            {!showPinSetup && (
              <button
                type="button"
                onClick={() => setShowPinSetup(true)}
                className="w-full py-3.5 rounded-2xl bg-[#F1E5DF]/90 hover:bg-[#EBDAD2] text-[#6E2B35] font-bold text-sm transition cursor-pointer"
              >
                {isAr ? 'تعيين رمز قفل سريع (PIN)' : 'Set passcode'}
              </button>
            )}
          </>
        )}
      </div>
    </div>
  )
}

export function MobileSettingsScreen({
  doctor,
  lang,
  onToggleLang,
  keepAwake,
  setKeepAwake,
  defaultDialect,
  setDefaultDialect,
  defaultTemplateTitle,
  onOpenPrivacy,
  onLogout,
  onBack,
}) {
  const isAr = lang === 'ar'
  const [pinEnabled, setPinEnabled] = useState(() => {
    try {
      return Boolean(localStorage.getItem('dn_mobile_pin'))
    } catch {
      return false
    }
  })
  const [voiceStyle, setVoiceStyle] = useState('Balanced')

  const ChevronIcon = isAr ? ChevronLeft : ChevronRight
  const BackIcon = isAr ? ArrowRight : ArrowLeft
  const initials = (doctor.name || 'DR')
    .replace(/^د\.\s*|^Dr\.\s*/i, '')
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()

  const togglePin = () => {
    if (pinEnabled) {
      try {
        localStorage.removeItem('dn_mobile_pin')
      } catch {
        // ignore
      }
      setPinEnabled(false)
    } else {
      try {
        localStorage.setItem('dn_mobile_pin', '1234')
      } catch {
        // ignore
      }
      setPinEnabled(true)
    }
  }

  return (
    <div className="min-h-screen bg-[#FCF9F6] pb-10">
      {/* Top Bar matching Photo 7 */}
      <div className="sticky top-0 z-20 bg-[#FCF9F6]/90 backdrop-blur-md px-5 py-4 flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className="p-2 -ms-2 rounded-full hover:bg-slate-200/60 text-slate-800 cursor-pointer"
        >
          <BackIcon className="w-5 h-5" />
        </button>
        <h1 className="text-2xl font-extrabold text-slate-900">
          {isAr ? 'الإعدادات' : 'Settings'}
        </h1>
      </div>

      <div className="px-5 space-y-6 max-w-lg mx-auto">
        {/* Doctor Profile Card */}
        <div className="bg-white rounded-3xl p-4 border border-slate-200/70 shadow-2xs space-y-3">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-full bg-[#F1E5DF] text-[#6E2B35] font-extrabold text-sm flex items-center justify-center">
              {initials || 'DR'}
            </div>
            <div>
              <h2 className="font-extrabold text-slate-900 text-base">{doctor.name}</h2>
              <p className="text-xs text-slate-500">{doctor.clinic}</p>
            </div>
          </div>
          <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="text-slate-400 font-semibold">{isAr ? 'التخصص' : 'Specialty'}</span>
            <span className="font-bold text-slate-700">{doctor.specialty}</span>
          </div>
        </div>

        {/* System Section matching Photo 7 & 10 */}
        <div>
          <h3 className="text-xs font-extrabold text-slate-500 px-1 mb-2">
            {isAr ? 'النظام والأمان' : 'System'}
          </h3>
          <div className="bg-white rounded-3xl border border-slate-200/70 divide-y divide-slate-100 overflow-hidden">
            <div className="p-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Mic className="w-4 h-4 text-[#6E2B35]" />
                <div>
                  <p className="text-sm font-bold text-slate-800">
                    {isAr ? 'صلاحية الميكروفون' : 'Microphone permissions'}
                  </p>
                  <p className="text-[11px] text-emerald-600 font-semibold">
                    {isAr ? 'مفعّل وجاهز للتسجيل' : 'Active & ready'}
                  </p>
                </div>
              </div>
              <Check className="w-4 h-4 text-emerald-600" />
            </div>

            <div className="p-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Lock className="w-4 h-4 text-[#6E2B35]" />
                <div>
                  <p className="text-sm font-bold text-slate-800">
                    {isAr ? 'قفل التطبيق برمز سري (PIN)' : 'PIN unlock'}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    {isAr ? 'حماية سريعة لجلسات العيادة على الهاتف' : 'Quick local session lock'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={togglePin}
                className={`w-12 h-7 rounded-full p-1 transition cursor-pointer ${
                  pinEnabled ? 'bg-[#6E2B35]' : 'bg-slate-200'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                    pinEnabled ? (isAr ? '-translate-x-5' : 'translate-x-5') : ''
                  }`}
                />
              </button>
            </div>

            <div className="p-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Sun className="w-4 h-4 text-[#6E2B35]" />
                <div>
                  <p className="text-sm font-bold text-slate-800">
                    {isAr ? 'إبقاء الشاشة مضاءة' : 'Keep screen awake'}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    {isAr
                      ? 'يمنع انطفاء شاشة الهاتف أثناء تسجيل الجلسة'
                      : 'Prevents display from sleeping during sessions'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setKeepAwake(!keepAwake)}
                className={`w-12 h-7 rounded-full p-1 transition cursor-pointer ${
                  keepAwake ? 'bg-[#6E2B35]' : 'bg-slate-200'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                    keepAwake ? (isAr ? '-translate-x-5' : 'translate-x-5') : ''
                  }`}
                />
              </button>
            </div>
          </div>
        </div>

        {/* Defaults Section matching Photo 9 & 10 */}
        <div>
          <h3 className="text-xs font-extrabold text-slate-500 px-1 mb-2">
            {isAr ? 'إعدادات التوثيق الافتراضية' : 'Defaults'}
          </h3>
          <div className="bg-white rounded-3xl border border-slate-200/70 divide-y divide-slate-100 overflow-hidden">
            <div className="p-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <FileText className="w-4 h-4 text-[#6E2B35]" />
                <div>
                  <p className="text-sm font-bold text-slate-800">
                    {isAr ? 'القالب الافتراضي' : 'Note template'}
                  </p>
                  <p className="text-xs text-slate-500">{defaultTemplateTitle}</p>
                </div>
              </div>
            </div>

            <div className="p-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Sliders className="w-4 h-4 text-[#6E2B35]" />
                <div>
                  <p className="text-sm font-bold text-slate-800">
                    {isAr ? 'أسلوب الصياغة (Voice)' : 'Clinical Voice'}
                  </p>
                  <p className="text-xs text-slate-500">
                    {voiceStyle === 'Balanced'
                      ? isAr
                        ? 'متوازن ودقيق (Goldilocks)'
                        : 'Goldilocks (Balanced)'
                      : isAr
                      ? 'مختصر ومركز'
                      : 'Concise'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setVoiceStyle((v) => (v === 'Balanced' ? 'Concise' : 'Balanced'))}
                className="text-xs font-bold text-[#6E2B35] cursor-pointer"
              >
                {isAr ? 'تبديل' : 'Switch'}
              </button>
            </div>

            <div className="p-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Sparkles className="w-4 h-4 text-[#6E2B35]" />
                <div>
                  <p className="text-sm font-bold text-slate-800">
                    {isAr ? 'محرك المعالجة' : 'Scribe Engine'}
                  </p>
                  <p className="text-xs text-slate-500">
                    محرك ذكاء اصطناعي على لاب توب سعيد العراقي
                  </p>
                </div>
              </div>
            </div>

            <div className="p-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Languages className="w-4 h-4 text-[#6E2B35]" />
                <div>
                  <p className="text-sm font-bold text-slate-800">
                    {isAr ? 'لهجة الحوار الافتراضية' : 'Input dialect'}
                  </p>
                  <select
                    value={defaultDialect}
                    onChange={(e) => setDefaultDialect(e.target.value)}
                    className="text-xs text-[#6E2B35] font-bold bg-transparent outline-none mt-0.5"
                  >
                    {['المصرية', 'العراقية', 'السعودية', 'الخليجية', 'الشامية', 'العربية الفصحى', 'English'].map(
                      (d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      )
                    )}
                  </select>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onToggleLang}
              className="w-full p-4 flex items-center justify-between text-start cursor-pointer hover:bg-slate-50"
            >
              <div className="flex items-center gap-3">
                <Globe className="w-4 h-4 text-[#6E2B35]" />
                <div>
                  <p className="text-sm font-bold text-slate-800">
                    {isAr ? 'لغة واجهة التطبيق' : 'App interface language'}
                  </p>
                  <p className="text-xs text-slate-500">{isAr ? 'العربية' : 'English'}</p>
                </div>
              </div>
              <ChevronIcon className="w-4 h-4 text-slate-400" />
            </button>
          </div>
        </div>

        {/* Legal & Policies matching Photo 8 */}
        <div>
          <h3 className="text-xs font-extrabold text-slate-500 px-1 mb-2">
            {isAr ? 'السياسات والامتثال القانوني' : 'Legal & Policies'}
          </h3>
          <div className="bg-white rounded-3xl border border-slate-200/70 divide-y divide-slate-100 overflow-hidden">
            <button
              type="button"
              onClick={onOpenPrivacy}
              className="w-full p-4 flex items-center justify-between text-start cursor-pointer hover:bg-slate-50"
            >
              <div className="flex items-center gap-3">
                <ShieldCheck className="w-4 h-4 text-[#6E2B35]" />
                <div>
                  <p className="text-sm font-bold text-slate-800">
                    {isAr ? 'سياسة الخصوصية وحذف الجلسات (14 يوماً)' : 'Privacy Policy (14-Day Auto-Delete)'}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    {isAr ? 'متوافق مع GDPR — بدون بيانات شخصية للمرضى' : 'GDPR compliant — Zero-PII identifiers'}
                  </p>
                </div>
              </div>
              <ChevronIcon className="w-4 h-4 text-slate-400" />
            </button>
          </div>
        </div>

        {/* Account Section matching Photo 8 */}
        <div>
          <h3 className="text-xs font-extrabold text-slate-500 px-1 mb-2">
            {isAr ? 'الحساب' : 'Account'}
          </h3>
          <div className="bg-white rounded-3xl border border-slate-200/70 overflow-hidden">
            <button
              type="button"
              onClick={onLogout}
              className="w-full p-4 flex items-center gap-3 text-rose-600 font-bold text-sm hover:bg-rose-50 transition cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>{isAr ? 'تسجيل الخروج' : 'Log out'}</span>
            </button>
          </div>
        </div>

        <p className="text-center text-[11px] text-slate-400 pb-4">
          Doctor Notes Mobile v2.4 (Build 20261210)
        </p>
      </div>
    </div>
  )
}
