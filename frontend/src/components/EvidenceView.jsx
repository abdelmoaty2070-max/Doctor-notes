import { useState } from 'react'
import {
  ShieldAlert,
  CheckCircle2,
  Send,
  BookOpen,
  MapPin,
  Loader2,
  Sparkles,
} from 'lucide-react'
import { SPECIALTIES, COUNTRIES } from '../data/clinicalCatalog'

export default function EvidenceView({ doctor, lang }) {
  const isAr = lang === 'ar'
  const [acceptedDisclaimer, setAcceptedDisclaimer] = useState(false)
  const [showPrefs, setShowPrefs] = useState(false)
  const [specialty, setSpecialty] = useState(doctor.specialty || SPECIALTIES[0][lang])
  const [region, setRegion] = useState(doctor.region || 'القاهرة')
  const [question, setQuestion] = useState('')
  const [loading, setLoading] = useState(false)
  const [messages, setMessages] = useState([])

  const quickPrompts = isAr
    ? [
        'ما أحدث الإرشادات القياسية لتقييم ألم الصدر الحاد واستبعاد المتلازمة التاجية؟',
        'ما بروتوكول المتابعة الدورية لمريض ارتفاع ضغط الدم مع السكري من النوع الثاني؟',
        'ما معايير الإحالة الطارئة في حالات الصداع النصفي المصحوب بأعراض عصبية؟',
      ]
    : [
        'Latest clinical guidelines for risk stratification of stable chest pain?',
        'First-line antihypertensive combinations in patients with Type 2 Diabetes?',
        'Red flag symptoms requiring urgent neuroimaging in acute headache?',
      ]

  const allRegions = COUNTRIES.flatMap((c) => c.regions.map((r) => `${c.flag} ${r}`))

  const askQuestion = async (qText) => {
    const q = (qText || question).trim()
    if (!q || loading) return
    setQuestion('')
    setMessages((prev) => [...prev, { role: 'user', text: q }])
    setLoading(true)

    try {
      const res = await fetch('/api/evidence/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: q,
          specialty,
          country: doctor.country || 'مصر',
          region,
          lang,
        }),
      })
      const data = await res.json()
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', text: data.answer || (isAr ? 'تم استرجاع الملخص العلمي.' : 'Summary retrieved.') },
      ])
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: isAr
            ? 'تعذر الاتصال بخادم المراجع حالياً. يرجى المحاولة بعد لحظات.'
            : 'Unable to reach evidence engine right now. Please retry.',
        },
      ])
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="relative flex-1 flex flex-col h-full bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
      {/* Legal & Non-Diagnostic Modal (Inspired by Heidi "Using Evidence" Modal) */}
      {!acceptedDisclaimer && (
        <div className="absolute inset-0 z-30 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-7 shadow-2xl border border-slate-100 text-center">
            <div className="w-12 h-12 rounded-2xl bg-[#F6EEEA] text-[#6E2B35] flex items-center justify-center mx-auto mb-4">
              <BookOpen className="w-6 h-6" />
            </div>
            <h2 className="text-2xl font-extrabold text-slate-900">
              {isAr ? 'استخدام الدليل الطبي المرجعي' : 'Using Clinical Evidence'}
            </h2>
            <p className="text-xs text-slate-500 mt-2 leading-relaxed">
              {isAr
                ? 'أداة مرجعية للتعليم الطبي والبحث في الإرشادات الإكلينيكية المعتمدة لدعم الاطلاع العلمي للطبيب.'
                : 'A medical education and literature reference tool designed solely to summarize clinical guidelines.'}
            </p>

            <div className="mt-5 space-y-3 text-start bg-slate-50 p-4 rounded-2xl border border-slate-200/60">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#6E2B35] shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-extrabold text-slate-900">
                    {isAr ? 'بدون بيانات شخصية للمرضى (No Patient Data)' : 'No Patient Data'}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {isAr
                      ? 'لا تُدخل أسماء أو بيانات تعريفية خاصة بمريض محدد داخل الباحث العلمي.'
                      : 'Do not enter identifiable patient-specific information into this reference tool.'}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <ShieldAlert className="w-4 h-4 text-[#6E2B35] shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-extrabold text-slate-900">
                    {isAr ? 'ليس جهازاً طبياً تشخيصياً (Not a Medical Device)' : 'Not a Medical Device'}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {isAr
                      ? 'لا يقدم تشخيصاً أو قراراً علاجياً مستقلاً؛ المسؤولية الإكلينيكية والقرار النهائي للطبيب المعالج.'
                      : 'Does not provide autonomous diagnosis or patient-specific treatment decisions.'}
                  </p>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setAcceptedDisclaimer(true)
                setShowPrefs(true)
              }}
              className="w-full mt-6 py-3 rounded-xl bg-[#6E2B35] hover:bg-[#582029] text-white font-bold text-sm transition cursor-pointer shadow-md shadow-[#6E2B35]/15"
            >
              {isAr ? 'موافق ومتابعة' : 'Agree and continue'}
            </button>
          </div>
        </div>
      )}

      {/* Tailor Specialty & Governorate Modal (Inspired by Heidi Tailor Evidence Modal) */}
      {acceptedDisclaimer && showPrefs && (
        <div className="absolute inset-0 z-30 bg-slate-900/35 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-7 shadow-2xl border border-slate-100">
            <h3 className="text-xl font-extrabold text-slate-900">
              {isAr ? 'تخصيص المراجع حسب ممارستك الطبية' : 'Tailor evidence to your practice'}
            </h3>
            <p className="text-xs text-slate-500 mt-1.5">
              {isAr
                ? 'حدد تخصصك والمنطقة لإعطاء الأولوية للإرشادات والبروتوكولات المحلية المعتمدة.'
                : 'Select your specialty and region to prioritize relevant clinical guidelines.'}
            </p>

            <div className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  {isAr ? 'التخصص الطبي' : 'Specialty'}
                </label>
                <select
                  value={specialty}
                  onChange={(e) => setSpecialty(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-medium outline-none focus:border-[#6E2B35]"
                >
                  {SPECIALTIES.map((s, i) => (
                    <option key={i} value={s[lang]}>
                      {s[lang]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  {isAr ? 'المحافظة / المنطقة' : 'State / Governorate'}
                </label>
                <select
                  value={region}
                  onChange={(e) => setRegion(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-medium outline-none focus:border-[#6E2B35]"
                >
                  {allRegions.map((r, i) => (
                    <option key={i} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowPrefs(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                {isAr ? 'تخطي الآن' : 'Skip for now'}
              </button>
              <button
                type="button"
                onClick={() => setShowPrefs(false)}
                className="px-5 py-2.5 rounded-xl bg-[#6E2B35] hover:bg-[#582029] text-white text-xs font-bold cursor-pointer"
              >
                {isAr ? 'حفظ التفضيلات' : 'Save preferences'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Header */}
      <div className="px-6 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-[#6E2B35]" />
            <span>{isAr ? 'الدليل الطبي والمراجع الإكلينيكية' : 'Clinical Evidence & Guidelines'}</span>
          </h2>
          <p className="text-xs text-slate-500">
            {isAr
              ? 'بحث علمي سريع في البروتوكولات الطبية العالمية والمحلية (مرجعي فقط - بدون مسؤولية تشخيصية)'
              : 'Authoritative medical literature & guideline reference assistant'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowPrefs(true)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F6EEEA] text-[#6E2B35] border border-[#DFC9BF]/80 text-xs font-bold cursor-pointer hover:bg-[#F1E5DF]"
        >
          <MapPin className="w-3.5 h-3.5" />
          <span>{specialty} • {region}</span>
        </button>
      </div>

      {/* Chat Body */}
      <div className="flex-1 overflow-y-auto p-6 space-y-4">
        {messages.length === 0 ? (
          <div className="max-w-2xl mx-auto text-center py-10">
            <div className="w-14 h-14 rounded-2xl bg-[#F6EEEA] text-[#6E2B35] flex items-center justify-center mx-auto mb-4">
              <Sparkles className="w-7 h-7" />
            </div>
            <h3 className="text-xl font-extrabold text-slate-900">
              {isAr ? `كيف يمكنني دعم اطلاعك العلمي اليوم، ${doctor.name}؟` : `How can I support your clinical research, ${doctor.name}?`}
            </h3>
            <p className="text-xs text-slate-500 mt-1.5 mb-6">
              {isAr
                ? 'اسأل عن أي بروتوكول علاجي، تداخلات دوائية، أو معايير إرشادية قياسية.'
                : 'Ask about clinical guidelines, standard dosing protocols, or differential criteria.'}
            </p>
            <div className="grid grid-cols-1 gap-2.5 text-start">
              {quickPrompts.map((qp, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => askQuestion(qp)}
                  className="p-3.5 rounded-2xl border border-slate-200/80 hover:border-[#6E2B35] hover:bg-[#F5ECE8]/50 text-xs font-semibold text-slate-700 transition cursor-pointer text-start"
                >
                  {qp}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((m, idx) => (
            <div
              key={idx}
              className={`max-w-3xl rounded-2xl p-4 text-sm leading-relaxed whitespace-pre-wrap ${
                m.role === 'user'
                  ? 'bg-[#6E2B35] text-white ms-auto font-semibold'
                  : 'bg-slate-50 border border-slate-200/80 text-slate-800 me-auto'
              }`}
            >
              {m.text}
            </div>
          ))
        )}

        {loading && (
          <div className="inline-flex items-center gap-2 px-4 py-3 rounded-2xl bg-[#F6EEEA] text-[#6E2B35] text-xs font-bold">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>{isAr ? 'جاري مراجعة الإرشادات الإكلينيكية...' : 'Searching clinical guidelines...'}</span>
          </div>
        )}
      </div>

      {/* Bottom Input */}
      <div className="p-4 border-t border-slate-100 bg-slate-50/50">
        <form
          onSubmit={(e) => {
            e.preventDefault()
            askQuestion()
          }}
          className="max-w-3xl mx-auto flex items-center gap-2 bg-white border border-slate-200 rounded-2xl px-4 py-2 shadow-xs focus-within:border-[#6E2B35]"
        >
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={
              isAr
                ? 'اكتب سؤالك العلمي أو البروتوكول المطلوب (بدون أسماء مرضى)...'
                : 'Ask a clinical guideline or pharmacology question (no patient names)...'
            }
            className="flex-1 text-sm outline-none bg-transparent py-1"
          />
          <button
            type="submit"
            disabled={loading || !question.trim()}
            className="p-2.5 rounded-xl bg-[#6E2B35] hover:bg-[#582029] text-white disabled:opacity-50 cursor-pointer transition"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  )
}
