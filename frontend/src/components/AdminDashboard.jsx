import { useState } from 'react'
import {
  Users,
  Download,
  Lock,
  Unlock,
  Search,
  Smartphone,
  Mail,
  Phone,
  Stethoscope,
  RefreshCw,
  ArrowRight,
  MessageCircle,
} from 'lucide-react'

export default function AdminDashboard({ onExit }) {
  const [adminPassword, setAdminPassword] = useState('')
  const [unlocked, setUnlocked] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [subscribers, setSubscribers] = useState([])
  const [query, setQuery] = useState('')
  const [unlockingEmail, setUnlockingEmail] = useState('')
  const [updatingPlanEmail, setUpdatingPlanEmail] = useState('')

  const handleTogglePlan = async (email, currentPlan) => {
    setUpdatingPlanEmail(email)
    const nextPlan = currentPlan === 'pro' ? 'free' : 'pro'
    try {
      const res = await fetch('/api/admin/set-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ admin_password: adminPassword, email, plan: nextPlan }),
      })
      if (res.ok) {
        await fetchSubscribers(adminPassword)
      }
    } finally {
      setUpdatingPlanEmail('')
    }
  }

  const fetchSubscribers = async (pw) => {
    setLoading(true)
    setError('')
    try {
      const res = await fetch(
        `/api/admin/subscribers?admin_password=${encodeURIComponent(pw || adminPassword)}`
      )
      if (!res.ok) {
        const d = await res.json().catch(() => ({}))
        throw new Error(d.detail || 'كلمة مرور الإدارة غير صحيحة')
      }
      const data = await res.json()
      setSubscribers(data.subscribers || [])
      setUnlocked(true)
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  const handleUnlockDevice = async (email) => {
    setUnlockingEmail(email)
    try {
      const res = await fetch('/api/admin/unlock-device', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ admin_password: adminPassword, email }),
      })
      if (res.ok) {
        await fetchSubscribers(adminPassword)
      }
    } finally {
      setUnlockingEmail('')
    }
  }

  const exportCsv = () => {
    const headers = ['ID', 'Name', 'Email', 'Phone', 'Specialty', 'Clinic', 'Country', 'Device', 'Registered At']
    const rows = subscribers.map((s) => [
      s.id,
      s.name,
      s.email,
      s.phone,
      s.specialty,
      s.clinic,
      s.country,
      s.device_label,
      s.created_at,
    ])
    const csvContent =
      '\uFEFF' +
      [headers, ...rows]
        .map((r) => r.map((v) => `"${String(v || '').replace(/"/g, '""')}"`).join(','))
        .join('\n')
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = `clinicalsteps_subscribers_${new Date().toISOString().slice(0, 10)}.csv`
    link.click()
  }

  const filtered = subscribers.filter((s) => {
    const q = query.toLowerCase()
    return (
      (s.name || '').toLowerCase().includes(q) ||
      (s.email || '').toLowerCase().includes(q) ||
      (s.phone || '').toLowerCase().includes(q) ||
      (s.specialty || '').toLowerCase().includes(q)
    )
  })

  if (!unlocked) {
    return (
      <div className="min-h-screen bg-[#FCF9F6] flex items-center justify-center p-4" dir="rtl">
        <form
          onSubmit={(e) => {
            e.preventDefault()
            fetchSubscribers()
          }}
          className="bg-white rounded-3xl shadow-xl border border-[#DFC9BF] max-w-sm w-full p-7 text-center space-y-4"
        >
          <div className="w-14 h-14 rounded-2xl bg-[#F1E5DF] text-[#6E2B35] flex items-center justify-center mx-auto">
            <Lock className="w-7 h-7" />
          </div>
          <h1 className="text-xl font-extrabold text-slate-900">لوحة إدارة المشتركين</h1>
          <p className="text-xs text-slate-500">
            أدخل كلمة مرور الإدارة لعرض قائمة الأطباء المشتركين وتصدير بيانات التواصل
          </p>
          <input
            type="password"
            autoFocus
            value={adminPassword}
            onChange={(e) => setAdminPassword(e.target.value)}
            placeholder="كلمة مرور الإدارة..."
            className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:border-[#6E2B35] text-sm outline-none text-center"
          />
          {error && <p className="text-xs font-bold text-rose-600">{error}</p>}
          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-xl bg-[#6E2B35] hover:bg-[#582029] text-white font-bold text-sm cursor-pointer disabled:opacity-60"
          >
            {loading ? 'جاري التحقق...' : 'دخول لوحة الإدارة'}
          </button>
          <button
            type="button"
            onClick={onExit}
            className="text-xs font-bold text-slate-500 hover:text-[#6E2B35] cursor-pointer"
          >
            العودة للتطبيق
          </button>
        </form>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#FCF9F6] p-4 md:p-8" dir="rtl">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <div className="bg-white rounded-3xl border border-[#DFC9BF]/70 p-6 flex flex-wrap items-center justify-between gap-4 shadow-2xs">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onExit}
              className="p-2 rounded-xl bg-[#F6EEEA] text-[#6E2B35] cursor-pointer"
            >
              <ArrowRight className="w-5 h-5" />
            </button>
            <div>
              <h1 className="text-2xl font-extrabold text-slate-900">
                لوحة إدارة المشتركين والأطباء
              </h1>
              <p className="text-xs text-slate-500">
                بيانات الأطباء المسجلين للتواصل والعروض والاشتراكات + التحكم في قفل الأجهزة
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => fetchSubscribers(adminPassword)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>تحديث</span>
            </button>

            <button
              type="button"
              onClick={exportCsv}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#6E2B35] hover:bg-[#582029] text-white text-xs font-bold shadow-sm cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>تصدير Excel / CSV</span>
            </button>
          </div>
        </div>

        {/* Summary KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white rounded-2xl border border-[#DFC9BF]/70 p-5">
            <div className="text-xs font-bold text-slate-500 flex items-center gap-1.5">
              <Users className="w-4 h-4 text-[#6E2B35]" />
              <span>إجمالي الأطباء المشتركين</span>
            </div>
            <p className="text-3xl font-extrabold text-slate-900 mt-1">{subscribers.length}</p>
          </div>

          <div className="bg-white rounded-2xl border border-[#DFC9BF]/70 p-5">
            <div className="text-xs font-bold text-slate-500 flex items-center gap-1.5">
              <Stethoscope className="w-4 h-4 text-[#6E2B35]" />
              <span>عدد التخصصات المسجلة</span>
            </div>
            <p className="text-3xl font-extrabold text-slate-900 mt-1">
              {new Set(subscribers.map((s) => s.specialty).filter(Boolean)).size}
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-[#DFC9BF]/70 p-5">
            <div className="text-xs font-bold text-slate-500 flex items-center gap-1.5">
              <Smartphone className="w-4 h-4 text-[#6E2B35]" />
              <span>الحسابات المحمية بقفل جهاز واحد</span>
            </div>
            <p className="text-3xl font-extrabold text-emerald-700 mt-1">{subscribers.length}</p>
          </div>
        </div>

        {/* Search & Subscribers Table */}
        <div className="bg-white rounded-3xl border border-[#DFC9BF]/70 p-6 shadow-2xs">
          <div className="relative max-w-md mb-4">
            <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3.5" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="بحث بالاسم، البريد، رقم الهاتف، أو التخصص..."
              className="w-full ps-10 pe-4 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs outline-none focus:border-[#6E2B35]"
            />
          </div>

          {filtered.length === 0 ? (
            <p className="py-12 text-center text-sm text-slate-400">
              لا يوجد مشتركون مسجلون بعد.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-right">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-400">
                    <th className="py-3 px-2">الطبيب والعيادة</th>
                    <th className="py-3 px-2">التخصص</th>
                    <th className="py-3 px-2">البريد الإلكتروني</th>
                    <th className="py-3 px-2">الهاتف / واتساب</th>
                    <th className="py-3 px-2">الجهاز المربوط</th>
                    <th className="py-3 px-2">الباقة</th>
                    <th className="py-3 px-2 text-center">التحكم</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((s) => {
                    const waDigits = (s.phone || '').replace(/[^\d]/g, '')
                    return (
                      <tr key={s.id || s.email} className="hover:bg-[#FCF9F6]">
                        <td className="py-3.5 px-2">
                          <p className="font-extrabold text-slate-900">{s.name}</p>
                          <p className="text-[11px] text-slate-500">{s.clinic}</p>
                        </td>
                        <td className="py-3.5 px-2 font-bold text-[#6E2B35]">{s.specialty}</td>
                        <td className="py-3.5 px-2 font-mono text-slate-700">
                          <a href={`mailto:${s.email}`} className="inline-flex items-center gap-1 hover:underline">
                            <Mail className="w-3 h-3 text-slate-400" />
                            {s.email}
                          </a>
                        </td>
                        <td className="py-3.5 px-2 font-mono text-slate-700">
                          <div className="flex items-center gap-2">
                            <span className="inline-flex items-center gap-1">
                              <Phone className="w-3 h-3 text-slate-400" />
                              {s.phone}
                            </span>
                            {waDigits && (
                              <a
                                href={`https://wa.me/${waDigits}`}
                                target="_blank"
                                rel="noreferrer"
                                className="p-1 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                                title="تواصل واتساب"
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                              </a>
                            )}
                          </div>
                        </td>
                        <td className="py-3.5 px-2 text-[11px] text-slate-600">
                          {s.device_label || 'غير محدد'}
                        </td>
                        <td className="py-3.5 px-2">
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                              s.plan === 'pro'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {s.plan === 'pro' ? 'PRO (غير محدود)' : 'FREE (5 جلسات)'}
                          </span>
                        </td>
                        <td className="py-3.5 px-2 text-center">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              type="button"
                              disabled={updatingPlanEmail === s.email}
                              onClick={() => handleTogglePlan(s.email, s.plan)}
                              className="px-2.5 py-1.5 rounded-lg bg-[#6E2B35] hover:bg-[#582029] text-white font-bold text-[11px] cursor-pointer"
                            >
                              {updatingPlanEmail === s.email
                                ? '...'
                                : s.plan === 'pro'
                                ? 'إرجاع مجاني'
                                : 'تفعيل PRO'}
                            </button>
                            <button
                              type="button"
                              disabled={unlockingEmail === s.email}
                              onClick={() => handleUnlockDevice(s.email)}
                              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-[#F6EEEA] hover:bg-[#F1E5DF] text-[#6E2B35] font-bold text-[11px] cursor-pointer"
                              title="فك قفل الجهاز"
                            >
                              <Unlock className="w-3 h-3" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
