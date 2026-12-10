import { useState } from 'react'
import {
  Stethoscope,
  Search,
  ArrowLeft,
  ArrowRight,
  Building2,
  ShieldCheck,
  Globe,
  Zap,
} from 'lucide-react'
import {
  SPECIALTIES,
  COUNTRIES,
  ROLES,
  TEAM_SIZES,
} from '../data/clinicalCatalog'
import { getDeviceIdentity, startGoogleOAuthLogin } from '../utils/deviceAuth'

export default function OnboardingFlow({ lang, onToggleLang, onComplete, onPreviewMobile }) {
  const isAr = lang === 'ar'
  const [authMode, setAuthMode] = useState('register') // 'register' | 'login'
  const [step, setStep] = useState(1)
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [countryCode, setCountryCode] = useState('EG')
  const [role, setRole] = useState(ROLES[0][lang])
  const [specialty, setSpecialty] = useState(SPECIALTIES[0][lang])
  const [specQuery, setSpecQuery] = useState('')
  const [specOpen, setSpecOpen] = useState(false)
  const [clinicName, setClinicName] = useState('')
  const [region, setRegion] = useState('القاهرة')
  const [teamSize, setTeamSize] = useState('2-10')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const selectedCountry = COUNTRIES.find((c) => c.code === countryCode) || COUNTRIES[0]
  const fullName = `${firstName.trim()} ${lastName.trim()}`.trim() || (isAr ? 'اسم الطبيب' : 'Clinician Name')
  const avatarLetter = (firstName.replace(/^د\.\s*|^Dr\.\s*/i, '').trim().charAt(0) || 'D').toUpperCase()

  const filteredSpecs = SPECIALTIES.filter(
    (s) =>
      s.ar.toLowerCase().includes(specQuery.toLowerCase()) ||
      s.en.toLowerCase().includes(specQuery.toLowerCase())
  )

  const finishOnboarding = async (e) => {
    if (e) e.preventDefault()
    setError('')
    if (authMode === 'register') {
      if (!firstName.trim() || !email.trim() || !phone.trim() || !clinicName.trim() || password.length < 4) {
        setError(
          isAr
            ? 'يرجى إكمال جميع الحقول المطلوبة (الاسم، البريد، الهاتف، العيادة، وكلمة المرور) قبل إتمام التسجيل.'
            : 'Please complete all required fields before completing registration.'
        )
        return
      }
    } else if (!email.trim() || !password) {
      setError(isAr ? 'يرجى إدخال البريد الإلكتروني وكلمة المرور.' : 'Please enter email and password.')
      return
    }
    setSubmitting(true)
    const { deviceId, deviceType, deviceLabel } = getDeviceIdentity()

    try {
      const endpoint = authMode === 'register' ? '/api/auth/register' : '/api/auth/login'
      const payload =
        authMode === 'register'
          ? {
              name: `${firstName.trim()} ${lastName.trim()}`.trim(),
              email: email.trim(),
              phone: phone.trim(),
              password,
              specialty,
              clinic: clinicName.trim() || (isAr ? 'عيادة خاصة' : 'Private Clinic'),
              country: selectedCountry[lang],
              region,
              role,
              team_size: teamSize,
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
        body: JSON.stringify(payload),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data.detail || (isAr ? 'تعذر إتمام التسجيل' : 'Authentication failed'))
      }
      onComplete(data.doctor)
    } catch (err) {
      setError(err.message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#FCF9F6] flex flex-col">
      {/* Top Minimal Header */}
      <div className="max-w-6xl w-full mx-auto px-6 pt-5 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#6E2B35] text-white flex items-center justify-center shadow-sm">
            <Stethoscope className="w-5 h-5" />
          </div>
          <span className="font-extrabold text-slate-900 text-lg tracking-tight">
            Doctor Notes
          </span>
          <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#F1E5DF] text-[#6E2B35]">
            PRO
          </span>
        </div>

        <div className="flex items-center gap-2">
          {onPreviewMobile && (
            <button
              type="button"
              onClick={onPreviewMobile}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-[#F5ECE8] text-slate-700 border border-slate-200 text-xs font-bold transition cursor-pointer"
            >
              <span>📱 {isAr ? 'واجهة الجوال' : 'Mobile App'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setAuthMode((m) => (m === 'register' ? 'login' : 'register'))
              setError('')
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white hover:bg-[#F5ECE8] text-[#6E2B35] border border-[#DFC9BF] text-xs font-bold transition cursor-pointer shadow-xs"
          >
            <Zap className="w-3.5 h-3.5" />
            <span>
              {authMode === 'register'
                ? isAr
                  ? 'لدي حساب بالفعل (دخول)'
                  : 'Existing Account (Sign In)'
                : isAr
                ? 'إنشاء حساب طبيب جديد'
                : 'Create New Account'}
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleLang}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-bold transition cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5 text-[#6E2B35]" />
            <span>{isAr ? 'English' : 'عربي'}</span>
          </button>
        </div>
      </div>

      {/* Main Split-Screen Inspired by Heidi Onboarding */}
      <div className="flex-1 max-w-6xl w-full mx-auto px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        {/* Form Side */}
        <div className="lg:col-span-6 max-w-lg w-full mx-auto">
          {/* Progress Bar */}
          <div className="flex items-center gap-2 mb-7">
            {step === 2 && (
              <button
                type="button"
                onClick={() => setStep(1)}
                className="p-1.5 rounded-lg hover:bg-slate-200/60 text-slate-600 transition cursor-pointer"
                title={isAr ? 'رجوع' : 'Back'}
              >
                {isAr ? <ArrowRight className="w-4 h-4" /> : <ArrowLeft className="w-4 h-4" />}
              </button>
            )}
            <div className="h-2 w-20 rounded-full bg-[#6E2B35] transition-all" />
            <div
              className={`h-2 w-20 rounded-full transition-all ${
                step === 2 ? 'bg-[#6E2B35]' : 'bg-[#EBDAD2]/80'
              }`}
            />
          </div>

          {/* Official Continue with Google Button */}
          <button
            type="button"
            onClick={startGoogleOAuthLogin}
            className="w-full mb-5 py-3 px-4 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 font-extrabold text-sm flex items-center justify-center gap-2.5 shadow-2xs transition cursor-pointer"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24">
              <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"/>
              <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"/>
              <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"/>
              <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"/>
            </svg>
            <span>{isAr ? 'المتابعة السريعة بحساب Google' : 'Continue with Google'}</span>
          </button>

          {authMode === 'login' ? (
            <div className="space-y-4">
              <h1 className="text-3xl font-extrabold text-slate-900 leading-tight">
                {isAr ? 'تسجيل الدخول الآمن' : 'Secure Clinician Sign In'}
              </h1>
              <p className="text-slate-500 text-sm">
                {isAr
                  ? 'يعمل الحساب على جهازك المسجل فقط لمنع مشاركة الحسابات.'
                  : 'Accounts are bound to your registered device to prevent sharing.'}
              </p>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  {isAr ? 'البريد الإلكتروني' : 'Email'}
                </label>
                <input
                  type="email"
                  required
                  dir="ltr"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 focus:border-[#6E2B35] outline-none text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  {isAr ? 'كلمة المرور' : 'Password'}
                </label>
                <input
                  type="password"
                  required
                  dir="ltr"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 focus:border-[#6E2B35] outline-none text-sm"
                />
              </div>
              {error && (
                <p className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 p-3 rounded-xl">
                  {error}
                </p>
              )}
              <button
                type="button"
                disabled={submitting}
                onClick={finishOnboarding}
                className="w-full py-3.5 px-6 rounded-xl bg-[#6E2B35] hover:bg-[#582029] text-white font-bold text-sm shadow-lg transition cursor-pointer disabled:opacity-60"
              >
                {submitting ? (isAr ? 'جاري الدخول...' : 'Signing in...') : isAr ? 'تسجيل الدخول' : 'Sign In'}
              </button>
            </div>
          ) : step === 1 ? (
            <div>
              <h1 className="text-3xl font-extrabold text-slate-900 leading-tight">
                {isAr ? 'لنخصّص تجربتك الإكلينيكية' : "Let's personalise your experience"}
              </h1>
              <p className="text-slate-500 text-sm mt-2 mb-6">
                {isAr
                  ? 'أقل من دقيقة لضبط قوالب التوثيق الطبي والبروتوكولات المناسبة لتخصصك.'
                  : 'Spend less than a minute to tailor clinical templates to your specialty.'}
              </p>

              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      {isAr ? 'الاسم الأول واللقب' : 'First name'}
                    </label>
                    <input
                      type="text"
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 focus:border-[#6E2B35] focus:ring-3 focus:ring-[#6E2B35]/15 outline-none text-sm font-medium"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      {isAr ? 'اسم العائلة' : 'Last name'}
                    </label>
                    <input
                      type="text"
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 focus:border-[#6E2B35] focus:ring-3 focus:ring-[#6E2B35]/15 outline-none text-sm font-medium"
                    />
                  </div>
                </div>

                {/* Country */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    {isAr ? 'الدولة' : 'Country'}
                  </label>
                  <select
                    value={countryCode}
                    onChange={(e) => {
                      const next = e.target.value
                      setCountryCode(next)
                      const c = COUNTRIES.find((x) => x.code === next)
                      if (c?.regions?.[0]) setRegion(c.regions[0])
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 focus:border-[#6E2B35] outline-none text-sm font-medium"
                  >
                    {COUNTRIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.flag} {c[lang]}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Role */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    {isAr ? 'الدور الوظيفي' : 'Role'}
                  </label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 focus:border-[#6E2B35] outline-none text-sm font-medium"
                  >
                    {ROLES.map((r, idx) => (
                      <option key={idx} value={r[lang]}>
                        {r[lang]}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Searchable Specialty Selector */}
                <div className="relative">
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    {isAr ? 'التخصص الطبي الدقيق' : 'Clinician Specialty'}
                  </label>
                  <div
                    onClick={() => setSpecOpen(!specOpen)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 hover:border-[#6E2B35] text-sm font-semibold text-slate-800 flex items-center justify-between cursor-pointer"
                  >
                    <span>{specialty}</span>
                    <Search className="w-4 h-4 text-slate-400" />
                  </div>

                  {specOpen && (
                    <div className="absolute z-30 mt-1.5 w-full bg-white rounded-2xl shadow-xl border border-slate-200 p-2 max-h-56 overflow-y-auto">
                      <div className="flex items-center gap-2 px-2.5 py-1.5 border-b border-slate-100 mb-1">
                        <Search className="w-4 h-4 text-slate-400" />
                        <input
                          type="text"
                          autoFocus
                          placeholder={isAr ? 'ابحث عن التخصص...' : 'Search specialty...'}
                          value={specQuery}
                          onChange={(e) => setSpecQuery(e.target.value)}
                          className="w-full text-xs outline-none py-1"
                        />
                      </div>
                      {filteredSpecs.map((s, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => {
                            setSpecialty(s[lang])
                            setSpecOpen(false)
                            setSpecQuery('')
                          }}
                          className="w-full text-start px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-[#F5ECE8] hover:text-[#6E2B35] transition cursor-pointer"
                        >
                          {s[lang]}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      {isAr ? 'البريد الإلكتروني *' : 'Email *'}
                    </label>
                    <input
                      type="email"
                      required
                      dir="ltr"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="dr@clinic.com"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 focus:border-[#6E2B35] outline-none text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      {isAr ? 'رقم الهاتف / واتساب *' : 'Phone / WhatsApp *'}
                    </label>
                    <input
                      type="tel"
                      required
                      dir="ltr"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+2010..."
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 focus:border-[#6E2B35] outline-none text-xs font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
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
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 focus:border-[#6E2B35] outline-none text-sm"
                  />
                </div>

                {error && (
                  <p className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 p-2.5 rounded-xl">
                    {error}
                  </p>
                )}

                <button
                  type="button"
                  onClick={() => {
                    if (!firstName.trim() || !email.trim() || !phone.trim() || password.length < 4) {
                      setError(
                        isAr
                          ? 'يرجى تعبئة الاسم والبريد الإلكتروني ورقم الهاتف وكلمة المرور (4 أحرف على الأقل).'
                          : 'Please fill name, email, phone, and password (min 4 chars).'
                      )
                      return
                    }
                    setError('')
                    setStep(2)
                  }}
                  className="w-full mt-2 py-3.5 px-6 rounded-xl bg-[#6E2B35] hover:bg-[#582029] text-white font-bold text-sm shadow-lg shadow-[#6E2B35]/15 transition flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>{isAr ? 'متابعة لإعداد العيادة' : 'Continue'}</span>
                  {isAr ? <ArrowLeft className="w-4 h-4" /> : <ArrowRight className="w-4 h-4" />}
                </button>
              </div>
            </div>
          ) : (
            <div>
              <h1 className="text-3xl font-extrabold text-slate-900 leading-tight">
                {isAr ? 'أخبرنا عن عيادتك أو مركزك الطبي' : 'Tell us about your clinic'}
              </h1>
              <p className="text-slate-500 text-sm mt-2 mb-6">
                {isAr
                  ? 'يساعدنا هذا في ضبط ترويسة الروشتة المطبوعة والمراجع الطبية المحلية.'
                  : 'This helps us configure your printed letterhead and regional clinical guidelines.'}
              </p>

              <div className="space-y-5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    {isAr ? 'اسم العيادة أو المستشفى' : 'Organization / Clinic name'}
                  </label>
                  <div className="relative">
                    <Building2 className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 end-3.5" />
                    <input
                      type="text"
                      value={clinicName}
                      onChange={(e) => setClinicName(e.target.value)}
                      placeholder={isAr ? 'مثال: عيادة الرعاية الذكية' : 'e.g. Smart Care Clinic'}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 focus:border-[#6E2B35] outline-none text-sm font-medium"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    {isAr ? 'المحافظة / المنطقة' : 'State / Governorate'}
                  </label>
                  <select
                    value={region}
                    onChange={(e) => setRegion(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 focus:border-[#6E2B35] outline-none text-sm font-medium"
                  >
                    {selectedCountry.regions.map((reg) => (
                      <option key={reg} value={reg}>
                        {reg}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-2">
                    {isAr ? 'كم عدد الأطباء العاملين في المركز؟' : 'How many clinicians do you work with?'}
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {TEAM_SIZES.map((sz) => (
                      <button
                        key={sz.id}
                        type="button"
                        onClick={() => setTeamSize(sz.id)}
                        className={`px-4 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                          teamSize === sz.id
                            ? 'bg-[#6E2B35] text-white border-[#6E2B35] shadow-sm'
                            : 'bg-white text-slate-700 border-slate-200 hover:border-[#C29B8D]'
                        }`}
                      >
                        {sz[lang]}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bg-[#F5ECE8]/90 border border-[#DFC9BF]/80 flex items-start gap-2.5 text-xs text-slate-600">
                  <ShieldCheck className="w-4 h-4 text-[#6E2B35] shrink-0 mt-0.5" />
                  <span>
                    {isAr
                      ? 'تُربط الجلسات بأكواد مرجعية للعيادة فقط دون تخزين بيانات تعريفية للمرضى وفقاً لسياسة الخصوصية.'
                      : 'Sessions use clinic reference identifiers only without storing patient PII per our Privacy Policy.'}
                  </span>
                </div>

                {error && (
                  <p className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 p-2.5 rounded-xl">
                    {error}
                  </p>
                )}

                <button
                  type="button"
                  disabled={submitting}
                  onClick={finishOnboarding}
                  className="w-full py-3.5 px-6 rounded-xl bg-[#6E2B35] hover:bg-[#582029] text-white font-bold text-sm shadow-lg shadow-[#6E2B35]/15 transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  <span>
                    {submitting
                      ? isAr
                        ? 'جاري تجهيز مساحة العمل...'
                        : 'Launching workspace...'
                      : isAr
                      ? 'إتمام التسجيل والدخول للمنصة'
                      : 'Complete Registration'}
                  </span>
                  {isAr ? <ArrowLeft className="w-4 h-4" /> : <ArrowRight className="w-4 h-4" />}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Live Clinician ID Badge Preview Side (Deep Sky Blue Artistic Backdrop) */}
        <div className="lg:col-span-6">
          <div className="relative rounded-[2rem] bg-gradient-to-br from-[#E9E4F5] via-[#F2E7E3] to-[#EAD8D2] p-8 sm:p-12 min-h-[470px] flex items-center justify-center overflow-hidden border border-[#DFC9BF] shadow-inner">
            {/* Decorative Stethoscope-inspired Curves */}
            <div className="absolute -top-20 -right-20 w-72 h-72 rounded-full border-[26px] border-[#6E2B35]/10 pointer-events-none" />
            <div className="absolute -bottom-24 -left-16 w-80 h-80 rounded-full border-[26px] border-[#6E2B35]/10 pointer-events-none" />

            {/* Live Clinician Badge Card */}
            <div className="relative z-10 w-full max-w-[300px] bg-white/95 backdrop-blur-md rounded-3xl shadow-2xl shadow-[#6E2B35]/15 border border-white px-7 pt-6 pb-9 text-center transition-all duration-300">
              {/* Badge Lanyard Slot */}
              <div className="w-16 h-3 rounded-full bg-[#F1E5DF] mx-auto mb-7 border border-[#DFC9BF]/70" />

              {/* Avatar Circle */}
              <div className="w-16 h-16 rounded-full bg-[#6E2B35] text-white font-extrabold text-2xl flex items-center justify-center mx-auto mb-4 shadow-md shadow-[#6E2B35]/25">
                {avatarLetter}
              </div>

              {/* Live Name & Specialty */}
              <h2 className="text-xl font-extrabold text-slate-900 leading-snug">
                {fullName}
              </h2>
              <p className="text-xs font-bold text-[#6E2B35] mt-1.5 px-2">
                {specialty}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {clinicName || (isAr ? 'عيادة الرعاية الذكية' : 'Smart Care Clinic')}
              </p>

              {/* Country & Team Pill */}
              <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-center gap-2 flex-wrap">
                <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700">
                  {selectedCountry.flag} {region}
                </span>
                <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[#F6EEEA] text-[#6E2B35]">
                  {isAr ? `فريق: ${teamSize}` : `Team: ${teamSize}`}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
