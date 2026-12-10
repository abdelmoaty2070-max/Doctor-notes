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
import { getDeviceIdentity, startGoogleOAuthLogin } from '../utils/deviceAuth'

export function MobileWalkthrough({ lang, onToggleLang, onFinish }) {
  const isAr = lang === 'ar'
  const [slide, setSlide] = useState(0)
  const [authMode, setAuthMode] = useState('register') // 'register' | 'login'
  const [doctorName, setDoctorName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [clinicName, setClinicName] = useState('')
  const [specialty, setSpecialty] = useState(SPECIALTIES[0][lang])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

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

  const handleAuthSubmit = async (e) => {
    if (e) e.preventDefault()
    setError('')

    if (authMode === 'register') {
      if (!doctorName.trim() || !phone.trim() || !email.trim() || !clinicName.trim() || password.length < 4) {
        setError(
          isAr
            ? 'يرجى إكمال جميع الحقول المطلوبة (الاسم، الهاتف، التخصص، العيادة، البريد الإلكتروني، وكلمة المرور 4 أحرف على الأقل) ثم الضغط على زر إتمام التسجيل.'
            : 'Please complete all required fields before clicking Complete Registration.'
        )
        return
      }
    } else if (!email.trim() || !password) {
      setError(isAr ? 'يرجى إدخال البريد الإلكتروني وكلمة المرور.' : 'Please enter email and password.')
      return
    }

    setLoading(true)
    const { deviceId, deviceType, deviceLabel } = getDeviceIdentity()

    try {
      const endpoint = authMode === 'register' ? '/api/auth/register' : '/api/auth/login'
      const body =
        authMode === 'register'
          ? {
              name: doctorName.trim(),
              email: email.trim(),
              phone: phone.trim(),
              password,
              specialty,
              clinic: clinicName.trim() || (isAr ? 'عيادة خاصة' : 'Private Clinic'),
              country: isAr ? 'مصر' : 'Egypt',
              region: '',
              device_id: deviceId,
              device_type: deviceType,
              device_label: deviceLabel,
            }
          : {
              email: email.trim(),
              password,
              device_id: deviceId,
              device_type: deviceType,
              device_label: deviceLabel,
            }

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data.detail || (isAr ? 'تعذر إتمام العملية' : 'Authentication failed'))
      }
      onFinish(data.doctor)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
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
        <div className="relative z-10 my-auto py-3 max-w-md mx-auto w-full">
          <div className="w-12 h-12 rounded-2xl bg-[#F1E5DF] text-[#6E2B35] flex items-center justify-center mb-4">
            <Lock className="w-6 h-6" />
          </div>

          <h1 className="text-2xl font-extrabold text-slate-900 leading-tight">
            {authMode === 'register'
              ? isAr
                ? 'إنشاء حساب طبيب جديد'
                : 'Create Clinician Account'
              : isAr
              ? 'تسجيل الدخول لحسابك'
              : 'Sign in to your account'}
          </h1>
          <p className="text-xs text-slate-500 mt-1 mb-4">
            {isAr
              ? 'يُربط الحساب تلقائياً بجهازك الحالي فقط لمنع مشاركة الحسابات ولن تظهر شاشات البداية مجدداً.'
              : 'Your account binds automatically to this device for security and stays signed in.'}
          </p>

          {/* Official Continue with Google Button */}
          <button
            type="button"
            onClick={startGoogleOAuthLogin}
            className="w-full mb-3 py-3 px-4 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 font-extrabold text-xs flex items-center justify-center gap-2.5 shadow-2xs transition cursor-pointer"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24">
              <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"/>
              <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"/>
              <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"/>
              <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"/>
            </svg>
            <span>{isAr ? 'المتابعة بحساب Google (الأسرع)' : 'Continue with Google'}</span>
          </button>

          {/* Toggle Register / Login */}
          <div className="grid grid-cols-2 bg-[#EFE7E1] p-1 rounded-xl mb-4 text-xs font-extrabold">
            <button
              type="button"
              onClick={() => {
                setAuthMode('register')
                setError('')
              }}
              className={`py-2 rounded-lg transition cursor-pointer ${
                authMode === 'register' ? 'bg-[#6E2B35] text-white shadow-xs' : 'text-slate-600'
              }`}
            >
              {isAr ? 'حساب جديد' : 'Register'}
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode('login')
                setError('')
              }}
              className={`py-2 rounded-lg transition cursor-pointer ${
                authMode === 'login' ? 'bg-[#6E2B35] text-white shadow-xs' : 'text-slate-600'
              }`}
            >
              {isAr ? 'تسجيل الدخول' : 'Sign In'}
            </button>
          </div>

          <div className="space-y-3 bg-white p-4 rounded-2xl border border-[#DFC9BF]/80 shadow-2xs">
            {authMode === 'register' && (
              <>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    {isAr ? 'اسم الطبيب بالكامل *' : 'Full Name *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={doctorName}
                    onChange={(e) => setDoctorName(e.target.value)}
                    placeholder={isAr ? 'مثال: د. أحمد محمد' : 'e.g. Dr. Ahmed Mohamed'}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm font-bold outline-none focus:border-[#6E2B35]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      {isAr ? 'رقم الهاتف / واتساب *' : 'Phone / WhatsApp *'}
                    </label>
                    <input
                      type="tel"
                      required
                      dir="ltr"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+2010..."
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono font-bold outline-none focus:border-[#6E2B35]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      {isAr ? 'التخصص الطبي *' : 'Specialty *'}
                    </label>
                    <select
                      value={specialty}
                      onChange={(e) => setSpecialty(e.target.value)}
                      className="w-full px-2.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold outline-none"
                    >
                      {SPECIALTIES.map((s, i) => (
                        <option key={i} value={s[lang]}>
                          {s[lang]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    {isAr ? 'اسم العيادة أو المستشفى *' : 'Clinic / Hospital *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={clinicName}
                    onChange={(e) => setClinicName(e.target.value)}
                    placeholder={isAr ? 'مثال: عيادة الرعاية الذكية' : 'Smart Care Clinic'}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold outline-none focus:border-[#6E2B35]"
                  />
                </div>
              </>
            )}

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                {isAr ? 'البريد الإلكتروني *' : 'Email Address *'}
              </label>
              <input
                type="email"
                required
                dir="ltr"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="doctor@clinic.com"
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono outline-none focus:border-[#6E2B35]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                {isAr ? 'كلمة المرور *' : 'Password *'}
              </label>
              <input
                type="password"
                required
                minLength={4}
                dir="ltr"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••"
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm outline-none focus:border-[#6E2B35]"
              />
            </div>

            {error && (
              <p className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 p-2.5 rounded-xl">
                {error}
              </p>
            )}

            <button
              type="button"
              disabled={loading}
              onClick={handleAuthSubmit}
              className="w-full py-3.5 rounded-xl bg-[#6E2B35] hover:bg-[#582029] text-white font-extrabold text-sm shadow-md transition cursor-pointer disabled:opacity-60"
            >
              {loading
                ? isAr
                  ? 'جاري التحقق وربط الجهاز...'
                  : 'Verifying device...'
                : authMode === 'register'
                ? isAr
                  ? 'إتمام التسجيل وربط الجهاز'
                  : 'Complete Registration'
                : isAr
                ? 'دخول آمن'
                : 'Sign In'}
            </button>
          </div>
        </div>
      )}

      {/* Bottom CTA Button only for slides 0..3 */}
      {slide < 4 && (
        <div className="relative z-10 max-w-md mx-auto w-full">
          <button
            type="button"
            onClick={() => setSlide(slide + 1)}
            className="w-full py-4 rounded-2xl bg-[#6E2B35] hover:bg-[#582029] text-white font-extrabold text-base shadow-lg shadow-[#6E2B35]/15 transition cursor-pointer"
          >
            {slide === 3
              ? isAr
                ? 'متابعة للتسجيل'
                : 'Continue to Sign Up'
              : isAr
              ? 'التالي'
              : 'Next'}
          </button>
        </div>
      )}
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
