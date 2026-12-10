import { useState } from 'react'
import {
  Star,
  Plus,
  Search,
  FileText,
  Sparkles,
  CheckSquare,
  Square,
  UserPlus,
  Users,
  Phone,
  Calendar,
  ArrowUpRight,
} from 'lucide-react'

export function TemplatesView({ templates, setTemplates, onUseTemplate, lang }) {
  const isAr = lang === 'ar'
  const [filter, setFilter] = useState('All')
  const [query, setQuery] = useState('')
  const [showCreate, setShowCreate] = useState(false)
  const [newTitle, setNewTitle] = useState('')
  const [newType, setNewType] = useState('Note')
  const [newPrompt, setNewPrompt] = useState('')

  const tabs = [
    { id: 'All', ar: 'الكل', en: 'All' },
    { id: 'Note', ar: 'تقارير كشف', en: 'Notes' },
    { id: 'Document', ar: 'خطابات ومستندات', en: 'Docs' },
    { id: 'Form', ar: 'نماذج وشهادات', en: 'Forms' },
  ]

  const filtered = templates.filter((t) => {
    const matchType = filter === 'All' || t.type === filter
    const title = isAr ? t.titleAr : t.titleEn
    const matchQ = title.toLowerCase().includes(query.toLowerCase())
    return matchType && matchQ
  })

  const toggleFav = (id) => {
    setTemplates((prev) => prev.map((t) => (t.id === id ? { ...t, fav: !t.fav } : t)))
  }

  const handleCreateTemplate = (e) => {
    e.preventDefault()
    if (!newTitle.trim()) return
    const item = {
      id: `custom_${Date.now()}`,
      type: newType,
      fav: true,
      titleAr: newTitle.trim(),
      titleEn: newTitle.trim(),
      creator: isAr ? 'قالب العيادة' : 'My Clinic',
      prompt: newPrompt.trim() || 'صياغة طبية رسمية منظمة حسب عنوان القالب.',
    }
    setTemplates((prev) => [item, ...prev])
    setNewTitle('')
    setNewPrompt('')
    setShowCreate(false)
  }

  return (
    <div className="flex-1 bg-white rounded-3xl border border-slate-200/80 shadow-xs p-6 md:p-8 overflow-y-auto">
      {/* Header like Heidi "My Templates" */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            {isAr ? 'مكتبة القوالب الطبية' : 'My Templates'}
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            {isAr
              ? 'اختر أي قالب لتحويل جلسة الكشف الصوتي فوراً إلى تقرير أو خطاب رسمي جاهز للطباعة'
              : 'Transform any consultation into structured clinical notes, letters, or forms'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCreate(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0369A1] hover:bg-[#075985] text-white text-xs font-bold shadow-sm transition cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{isAr ? 'إنشاء قالب مخصص' : 'Create template'}</span>
        </button>
      </div>

      {/* Filter Pills + Search */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-5 border-b border-slate-100">
        <div className="flex items-center gap-1.5">
          {tabs.map((tb) => (
            <button
              key={tb.id}
              type="button"
              onClick={() => setFilter(tb.id)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                filter === tb.id
                  ? 'bg-sky-100 text-[#0369A1]'
                  : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
              }`}
            >
              {tb[lang]}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={isAr ? 'بحث في القوالب...' : 'Search templates...'}
            className="w-full ps-9 pe-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#0369A1] text-xs outline-none"
          />
        </div>
      </div>

      {/* Create Template Modal */}
      {showCreate && (
        <form
          onSubmit={handleCreateTemplate}
          className="my-5 p-5 rounded-2xl bg-sky-50/60 border border-sky-200 space-y-3"
        >
          <h3 className="text-sm font-extrabold text-slate-900">
            {isAr ? 'تصميم قالب طبي جديد للعيادة' : 'Create Custom Clinical Template'}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder={isAr ? 'اسم القالب (مثال: تقرير متابعة قسطرة قلب)' : 'Template title'}
              className="sm:col-span-2 px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold outline-none focus:border-[#0369A1]"
            />
            <select
              value={newType}
              onChange={(e) => setNewType(e.target.value)}
              className="px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold outline-none"
            >
              <option value="Note">{isAr ? 'تقرير كشف (Note)' : 'Note'}</option>
              <option value="Document">{isAr ? 'خطاب / مستند (Document)' : 'Document'}</option>
              <option value="Form">{isAr ? 'نموذج / شهادة (Form)' : 'Form'}</option>
            </select>
          </div>
          <textarea
            rows={2}
            value={newPrompt}
            onChange={(e) => setNewPrompt(e.target.value)}
            placeholder={
              isAr
                ? 'تعليمات القالب للمحرك الذكي (الأقسام المطلوبة، طريقة الصياغة...)'
                : 'Instructions for AI formatting and sections...'
            }
            className="w-full px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs outline-none focus:border-[#0369A1]"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="px-3.5 py-1.5 rounded-lg text-xs font-bold text-slate-600 hover:bg-slate-200/60 cursor-pointer"
            >
              {isAr ? 'إلغاء' : 'Cancel'}
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-lg bg-[#0369A1] text-white text-xs font-bold cursor-pointer"
            >
              {isAr ? 'حفظ القالب' : 'Save Template'}
            </button>
          </div>
        </form>
      )}

      {/* Table matching Heidi's clean rows */}
      <div className="mt-4 divide-y divide-slate-100">
        <div className="grid grid-cols-12 py-2.5 px-3 text-[11px] font-bold text-slate-400">
          <div className="col-span-6">{isAr ? 'اسم القالب' : 'Template name'}</div>
          <div className="col-span-2">{isAr ? 'النوع' : 'Type'}</div>
          <div className="col-span-2">{isAr ? 'المصدر' : 'Creator'}</div>
          <div className="col-span-2 text-end">{isAr ? 'إجراء' : 'Action'}</div>
        </div>

        {filtered.map((t) => (
          <div
            key={t.id}
            className="grid grid-cols-12 items-center py-3.5 px-3 hover:bg-sky-50/40 rounded-xl transition group"
          >
            <div className="col-span-6 flex items-center gap-2.5 pe-2">
              <FileText className="w-4 h-4 text-[#0369A1] shrink-0" />
              <span className="text-xs sm:text-sm font-bold text-slate-800">
                {isAr ? t.titleAr : t.titleEn}
              </span>
            </div>
            <div className="col-span-2">
              <span
                className={`inline-block text-[11px] font-bold px-2.5 py-0.5 rounded-md ${
                  t.type === 'Document'
                    ? 'bg-indigo-50 text-indigo-700'
                    : t.type === 'Form'
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-sky-100/80 text-[#0369A1]'
                }`}
              >
                {t.type}
              </span>
            </div>
            <div className="col-span-2">
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                {t.creator}
              </span>
            </div>
            <div className="col-span-2 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => toggleFav(t.id)}
                className="p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer"
                title={isAr ? 'مفضلة' : 'Favourite'}
              >
                <Star
                  className={`w-4 h-4 ${
                    t.fav ? 'fill-amber-400 text-amber-400' : 'text-slate-300'
                  }`}
                />
              </button>
              <button
                type="button"
                onClick={() => onUseTemplate(t)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-50 hover:bg-[#0369A1] text-[#0369A1] hover:text-white text-[11px] font-bold transition cursor-pointer"
              >
                <Sparkles className="w-3 h-3" />
                <span>{isAr ? 'استخدام' : 'Use'}</span>
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

export function PatientsView({ patients, onAddPatient, onStartSessionForPatient, lang }) {
  const isAr = lang === 'ar'
  const [showAdd, setShowAdd] = useState(false)
  const [query, setQuery] = useState('')
  const [name, setName] = useState('')
  const [age, setAge] = useState('')
  const [phone, setPhone] = useState('')
  const [notes, setNotes] = useState('')

  const filtered = patients.filter((p) =>
    p.name.toLowerCase().includes(query.toLowerCase())
  )

  const handleCreate = async (e) => {
    e.preventDefault()
    if (!name.trim()) return
    await onAddPatient({ name: name.trim(), age, phone, notes })
    setName('')
    setAge('')
    setPhone('')
    setNotes('')
    setShowAdd(false)
  }

  return (
    <div className="flex-1 bg-white rounded-3xl border border-slate-200/80 shadow-xs p-6 md:p-8 overflow-y-auto">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            {isAr ? 'سجل المرضى' : 'Patients'}
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            {isAr
              ? 'إدارة ملفات المرضى وبدء جلسات التوثيق الصوتي المرتبطة بكل مريض'
              : 'Manage patient records and launch linked clinical scribing sessions'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowAdd(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0369A1] hover:bg-[#075985] text-white text-xs font-bold shadow-sm transition cursor-pointer"
        >
          <UserPlus className="w-4 h-4" />
          <span>{isAr ? '+ مريض جديد' : '+ New patient'}</span>
        </button>
      </div>

      <div className="flex items-center justify-between gap-3 pb-5 border-b border-slate-100">
        <span className="px-3 py-1.5 rounded-xl bg-sky-100 text-[#0369A1] text-xs font-bold">
          {isAr ? `جميع المرضى (${patients.length})` : `All patients (${patients.length})`}
        </span>
        <div className="relative w-60">
          <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={isAr ? 'بحث باسم المريض...' : 'Search patients...'}
            className="w-full ps-9 pe-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-xs outline-none"
          />
        </div>
      </div>

      {showAdd && (
        <form
          onSubmit={handleCreate}
          className="my-5 p-5 rounded-2xl bg-sky-50/60 border border-sky-200 space-y-3"
        >
          <h3 className="text-sm font-extrabold text-slate-900">
            {isAr ? 'إضافة ملف مريض جديد' : 'Create New Patient Record'}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={isAr ? 'اسم المريض رباعي' : 'Full name'}
              className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold outline-none"
            />
            <input
              type="text"
              value={age}
              onChange={(e) => setAge(e.target.value)}
              placeholder={isAr ? 'العمر (مثال: 54 سنة)' : 'Age'}
              className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs outline-none"
            />
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder={isAr ? 'رقم الهاتف' : 'Phone number'}
              className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs outline-none"
            />
          </div>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={isAr ? 'تاريخ مرضي مزمن / حساسية دوائية (اختياري)...' : 'Chronic history or allergies (optional)...'}
            className="w-full px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs outline-none"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="px-3.5 py-1.5 rounded-lg text-xs font-bold text-slate-600 cursor-pointer"
            >
              {isAr ? 'إلغاء' : 'Cancel'}
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-lg bg-[#0369A1] text-white text-xs font-bold cursor-pointer"
            >
              {isAr ? 'إضافة الملف' : 'Save Patient'}
            </button>
          </div>
        </form>
      )}

      {filtered.length === 0 ? (
        <div className="py-20 text-center">
          <div className="w-14 h-14 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto mb-3">
            <Users className="w-6 h-6" />
          </div>
          <h3 className="font-extrabold text-slate-800 text-base">
            {isAr ? 'لا يوجد مرضى مسجلون بعد' : 'No patients yet'}
          </h3>
          <p className="text-xs text-slate-500 mt-1">
            {isAr
              ? 'أضف أول مريض من زر (+ مريض جديد) أو ابدأ جلسة كشف مباشرة وسيُحفظ تلقائياً.'
              : 'Create your first patient with + New patient, or start a session directly.'}
          </p>
        </div>
      ) : (
        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {filtered.map((p, idx) => (
            <div
              key={p.id || idx}
              className="p-4 rounded-2xl border border-slate-200/80 hover:border-sky-300 bg-slate-50/40 hover:bg-sky-50/30 transition flex items-center justify-between gap-3"
            >
              <div>
                <h4 className="font-extrabold text-slate-900 text-sm">{p.name}</h4>
                <div className="flex flex-wrap items-center gap-3 mt-1 text-[11px] text-slate-500">
                  {p.age && (
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3 h-3" /> {p.age}
                    </span>
                  )}
                  {p.phone && (
                    <span className="inline-flex items-center gap-1">
                      <Phone className="w-3 h-3" /> {p.phone}
                    </span>
                  )}
                </div>
                {p.notes && <p className="text-xs text-slate-600 mt-1.5">{p.notes}</p>}
              </div>

              <button
                type="button"
                onClick={() => onStartSessionForPatient(p)}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#0369A1] hover:bg-[#075985] text-white text-xs font-bold shrink-0 cursor-pointer"
              >
                <span>{isAr ? 'بدء كشف' : 'New Visit'}</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export function TasksView({ tasks, setTasks, lang }) {
  const isAr = lang === 'ar'
  const [newTask, setNewTask] = useState('')

  const toggleTask = (id) => {
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, done: !t.done } : t)))
  }

  const addTask = (e) => {
    e.preventDefault()
    if (!newTask.trim()) return
    setTasks((prev) => [
      {
        id: Date.now(),
        text: newTask.trim(),
        patient: isAr ? 'مهمة عيادة عامة' : 'General Clinic Task',
        done: false,
      },
      ...prev,
    ])
    setNewTask('')
  }

  return (
    <div className="flex-1 bg-white rounded-3xl border border-slate-200/80 shadow-xs p-6 md:p-8 overflow-y-auto">
      <div className="mb-6">
        <h1 className="text-2xl font-extrabold text-slate-900">
          {isAr ? 'مهام المتابعة والفحوصات' : 'Clinical Follow-up Tasks'}
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          {isAr
            ? 'تُستخرج مهام المتابعة والتحاليل تلقائياً من جلسات الكشف الصوتي حتى لا تفوتك أي خطوة'
            : 'Action items, labs, and referrals automatically extracted from your consultations'}
        </p>
      </div>

      <form onSubmit={addTask} className="flex gap-2 mb-6">
        <input
          type="text"
          value={newTask}
          onChange={(e) => setNewTask(e.target.value)}
          placeholder={
            isAr
              ? 'إضافة مهمة متابعة أو طلب فحص جديد...'
              : 'Add a follow-up clinical task or lab order...'
          }
          className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#0369A1] text-xs font-medium outline-none"
        />
        <button
          type="submit"
          className="px-4 py-2.5 rounded-xl bg-[#0369A1] hover:bg-[#075985] text-white text-xs font-bold cursor-pointer"
        >
          {isAr ? 'إضافة مهمة' : 'Add Task'}
        </button>
      </form>

      <div className="space-y-2.5">
        {tasks.map((t) => (
          <div
            key={t.id}
            onClick={() => toggleTask(t.id)}
            className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 cursor-pointer transition ${
              t.done
                ? 'bg-slate-50 border-slate-100 text-slate-400 line-through'
                : 'bg-white border-slate-200/80 hover:border-sky-300 text-slate-800'
            }`}
          >
            <div className="flex items-center gap-3">
              {t.done ? (
                <CheckSquare className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <Square className="w-4 h-4 text-[#0369A1] shrink-0" />
              )}
              <span className="text-xs sm:text-sm font-semibold">{t.text}</span>
            </div>
            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-sky-50 text-[#0369A1] shrink-0">
              {t.patient}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}
