import { useState } from 'react'
import { ArrowLeft, ArrowRight, Search, Plus, User, Check } from 'lucide-react'

/**
 * Full Heidi-style 2-step Patient Identifier selector & creator:
 * Step A: "Select a patient" -> Search DB patients + "+ Create new patient"
 * Step B: "Create new patient" -> "Patient identifier" + "Additional patient context" + "Save patient"
 */
export default function PatientSelectorModal({
  patients,
  selectedIdentifier,
  onSelectPatient,
  onCreatePatient,
  onClose,
  lang,
}) {
  const isAr = lang === 'ar'
  const BackIcon = isAr ? ArrowRight : ArrowLeft

  const [mode, setMode] = useState('select') // 'select' | 'create'
  const [query, setQuery] = useState('')
  const [identifier, setIdentifier] = useState('')
  const [contextNotes, setContextNotes] = useState('')
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState('')

  const filtered = (patients || []).filter((p) => {
    const code = (p.identifier || p.name || '').toLowerCase()
    const ctx = (p.context_notes || p.notes || '').toLowerCase()
    const q = query.toLowerCase()
    return code.includes(q) || ctx.includes(q)
  })

  const handleSaveNewPatient = async (e) => {
    e.preventDefault()
    const cleanCode = identifier.trim()
    if (!cleanCode) {
      setErr(isAr ? 'يرجى إدخال كود الحالة المرجعي' : 'Please enter a patient identifier')
      return
    }
    setSaving(true)
    setErr('')
    try {
      const created = await onCreatePatient({
        identifier: cleanCode,
        name: cleanCode,
        context_notes: contextNotes.trim(),
        notes: contextNotes.trim(),
      })
      onSelectPatient(created)
      onClose()
    } catch {
      setErr(isAr ? 'تعذر حفظ كود الحالة في قاعدة البيانات' : 'Failed to save patient record')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="no-print fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center sm:p-4">
      <div className="bg-[#FCF9F6] w-full h-full sm:h-auto sm:max-h-[86vh] sm:max-w-lg sm:rounded-3xl shadow-2xl border border-[#DFC9BF]/70 flex flex-col overflow-hidden">
        {mode === 'select' ? (
          /* SCREEN 1: SELECT A PATIENT (Matches Heidi Photo 4) */
          <div className="flex-1 flex flex-col p-6 min-h-0">
            <div className="flex items-center gap-3 mb-5">
              <button
                type="button"
                onClick={onClose}
                className="p-2 -ms-2 rounded-full hover:bg-[#F1E5DF] text-slate-800 cursor-pointer"
              >
                <BackIcon className="w-5 h-5" />
              </button>
              <h2 className="text-2xl font-extrabold text-slate-900">
                {isAr ? 'اختيار كود الحالة' : 'Select a patient'}
              </h2>
            </div>

            {/* Rounded Search Pill */}
            <div className="relative mb-4">
              <Search className="w-4 h-4 text-slate-500 absolute top-1/2 -translate-y-1/2 start-4" />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={isAr ? 'ابحث عن كود حالة مسجل...' : 'Search for a patient'}
                className="w-full ps-11 pe-4 py-3.5 rounded-full bg-[#EFE7E1]/80 focus:bg-white border border-transparent focus:border-[#6E2B35] text-sm outline-none transition"
              />
            </div>

            {/* + Create new patient link button */}
            <button
              type="button"
              onClick={() => {
                setIdentifier(query.trim() || '')
                setMode('create')
              }}
              className="inline-flex items-center gap-2.5 px-2 py-2.5 text-sm font-extrabold text-[#6E2B35] hover:opacity-80 cursor-pointer w-fit mb-3"
            >
              <Plus className="w-5 h-5" />
              <span>{isAr ? 'إنشاء ملف حالة جديد (كود جديد)' : 'Create new patient'}</span>
            </button>

            {/* Database Patients List OR Clean Empty State */}
            <div className="flex-1 overflow-y-auto space-y-2 py-2">
              {filtered.length === 0 ? (
                <div className="py-14 text-center flex flex-col items-center justify-center">
                  <div className="w-16 h-16 rounded-2xl bg-[#EFE7E1] text-slate-600 flex items-center justify-center mb-4">
                    <User className="w-7 h-7" />
                  </div>
                  <h3 className="text-base font-extrabold text-slate-900">
                    {isAr ? 'لا توجد أكواد حالات مطابقة' : 'No patients'}
                  </h3>
                  <p className="text-xs text-slate-500 mt-1">
                    {isAr
                      ? 'أنشئ ملف حالة جديد باستخدام الزر بالأعلى لحفظه في قاعدة البيانات'
                      : 'Create a patient using the button above'}
                  </p>
                </div>
              ) : (
                filtered.map((p) => {
                  const code = p.identifier || p.name
                  const ctx = p.context_notes || p.notes
                  const isSelected = selectedIdentifier === code
                  return (
                    <button
                      key={p.id || code}
                      type="button"
                      onClick={() => {
                        onSelectPatient(p)
                        onClose()
                      }}
                      className={`w-full p-4 rounded-2xl border text-start flex items-center justify-between gap-3 transition cursor-pointer ${
                        isSelected
                          ? 'bg-[#F5ECE8] border-[#6E2B35] text-slate-900'
                          : 'bg-white border-[#DFC9BF]/70 hover:border-[#6E2B35]'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="font-mono font-extrabold text-sm text-slate-900">{code}</p>
                        {ctx && (
                          <p className="text-xs text-slate-500 truncate mt-0.5">{ctx}</p>
                        )}
                      </div>
                      {isSelected && <Check className="w-4 h-4 text-[#6E2B35] shrink-0" />}
                    </button>
                  )
                })
              )}
            </div>
          </div>
        ) : (
          /* SCREEN 2: CREATE NEW PATIENT (Matches Heidi Photos 1 & 3) */
          <form onSubmit={handleSaveNewPatient} className="flex-1 flex flex-col justify-between p-6">
            <div className="space-y-4">
              <div className="flex items-center gap-3 mb-2">
                <button
                  type="button"
                  onClick={() => setMode('select')}
                  className="p-2 -ms-2 rounded-full hover:bg-[#F1E5DF] text-slate-800 cursor-pointer"
                >
                  <BackIcon className="w-5 h-5" />
                </button>
                <h2 className="text-2xl font-extrabold text-slate-900">
                  {isAr ? 'تسجيل ملف حالة جديد' : 'Create new patient'}
                </h2>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-bold text-slate-600">
                    {isAr ? 'كود الحالة المرجعي (بدون اسم شخصي)' : 'Patient identifier'}
                  </label>
                  <button
                    type="button"
                    onClick={() => setIdentifier(`PT-${1040 + (patients?.length || 0) + 1}`)}
                    className="text-[11px] font-extrabold text-[#6E2B35] hover:underline cursor-pointer"
                  >
                    {isAr ? 'توليد كود مقترح' : 'Suggest code'}
                  </button>
                </div>
                <input
                  type="text"
                  autoFocus
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder={isAr ? 'مثال: PT-1042 أو MRN-882' : 'Patient identifier (e.g. PT-1042)'}
                  className="w-full px-4 py-3.5 rounded-2xl bg-white border border-[#DFC9BF] focus:border-[#6E2B35] text-sm font-mono font-extrabold text-slate-900 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1.5">
                  {isAr ? 'سياق طبي إضافي ثابت للحالة (اختياري)' : 'Additional patient context'}
                </label>
                <textarea
                  rows={8}
                  value={contextNotes}
                  onChange={(e) => setContextNotes(e.target.value)}
                  placeholder={
                    isAr
                      ? 'سياق طبي مرتبط بهذا الكود في قاعدة البيانات (مثل: أمراض مزمنة، حساسية دوائية، عمليات سابقة)...'
                      : 'Additional patient context (chronic conditions, allergies, baseline notes)...'
                  }
                  className="w-full p-4 rounded-2xl bg-white border border-[#DFC9BF] focus:border-[#6E2B35] text-sm text-slate-800 leading-relaxed outline-none resize-none"
                />
              </div>

              {err && <p className="text-xs font-bold text-rose-600">{err}</p>}
            </div>

            <button
              type="submit"
              disabled={saving || !identifier.trim()}
              className="w-full mt-5 py-4 rounded-2xl bg-[#6E2B35] hover:bg-[#582029] disabled:opacity-45 text-white font-extrabold text-sm shadow-md transition cursor-pointer"
            >
              {saving
                ? isAr
                  ? 'جاري الحفظ في قاعدة البيانات...'
                  : 'Saving...'
                : isAr
                ? 'حفظ ملف الحالة واعتماده للجلسة'
                : 'Save patient'}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
