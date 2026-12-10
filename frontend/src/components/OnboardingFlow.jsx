import { useState } from 'react'
import {
  Stethoscope,
  Globe,
  ShieldCheck,
  Sparkles,
  CheckCircle2,
} from 'lucide-react'
import { startGoogleOAuthLogin } from '../utils/deviceAuth'

export default function OnboardingFlow({ lang, onToggleLang, onPreviewMobile }) {
  const isAr = lang === 'ar'

  return (
    <div className="min-h-screen bg-[#FCF9F6] flex flex-col">
      {/* Minimal Clean Top Header */}
      <div className="max-w-6xl w-full mx-auto px-6 pt-6 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-2xl bg-[#6E2B35] text-white flex items-center justify-center shadow-sm">
            <Stethoscope className="w-5 h-5" />
          </div>
          <span className="font-extrabold text-slate-900 text-xl tracking-tight">
            ClinicalSteps
          </span>
        </div>

        <div className="flex items-center gap-2">
          {onPreviewMobile && (
            <button
              type="button"
              onClick={onPreviewMobile}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-[#F5ECE8] text-slate-700 border border-[#DFC9BF] text-xs font-bold transition cursor-pointer"
            >
              <span>📱 {isAr ? 'واجهة الجوال' : 'Mobile App'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onToggleLang}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-[#F5ECE8] text-[#6E2B35] border border-[#DFC9BF] text-xs font-bold transition cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5" />
            <span>{isAr ? 'English' : 'عربي'}</span>
          </button>
        </div>
      </div>

      {/* Executive Split-Screen: Clean Google-Only Auth Card + Live Visual Preview */}
      <div className="flex-1 max-w-6xl w-full mx-auto px-6 py-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
        {/* Left: Clean Spacious Google Sign-in */}
        <div className="lg:col-span-6 max-w-md w-full mx-auto">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#F1E5DF] text-[#6E2B35] text-xs font-extrabold mb-5">
            <Sparkles className="w-3.5 h-3.5" />
            <span>{isAr ? 'مساعدك الذكي للتوثيق الطبي الفوري' : 'AI Clinical Documentation Scribe'}</span>
          </div>

          <h1 className="text-4xl font-extrabold text-slate-900 leading-tight tracking-tight">
            {isAr
              ? 'ركّز مع مريضك، واترك كتابة التقارير علينا'
              : 'Focus on your patient, leave the notes to us'}
          </h1>

          <p className="text-slate-600 text-sm sm:text-base mt-4 leading-relaxed">
            {isAr
              ? 'حوّل حوار العيادة الصوتي باللهجات العربية إلى تقرير SOAP طبي احترافي وروشتة جاهزة للطباعة خلال ثوانٍ.'
              : 'Turn natural clinical consultations into structured SOAP notes, referrals, and prescriptions in seconds.'}
          </p>

          {/* Large Prominent Official Google Button (Only Login Option) */}
          <div className="mt-8">
            <button
              type="button"
              onClick={startGoogleOAuthLogin}
              className="w-full py-4 px-6 rounded-2xl bg-white hover:bg-[#FAF5F2] active:scale-[0.99] border-2 border-[#DFC9BF] hover:border-[#6E2B35] text-slate-900 font-extrabold text-base flex items-center justify-center gap-3.5 shadow-lg shadow-[#6E2B35]/10 transition-all cursor-pointer"
            >
              <svg className="w-6 h-6 shrink-0" viewBox="0 0 24 24">
                <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"/>
                <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"/>
                <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"/>
                <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"/>
              </svg>
              <span>{isAr ? 'المتابعة بحساب Google' : 'Continue with Google'}</span>
            </button>
          </div>

          {/* 3 Clean Trust Highlights */}
          <div className="mt-8 pt-6 border-t border-[#EADCD5] space-y-2.5 text-xs font-semibold text-slate-600">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#6E2B35] shrink-0" />
              <span>
                {isAr
                  ? 'مزامنة فورية بين موبايلك ولابتوب العيادة بحساب واحد آمن'
                  : 'Instant sync between your mobile phone and clinic laptop'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#6E2B35] shrink-0" />
              <span>
                {isAr
                  ? 'خصوصية طبية كاملة بأكواد الحالات وحذف تلقائي للمسودات بعد 14 يوماً'
                  : 'Zero-PII patient identifiers with 14-day automatic retention'}
              </span>
            </div>
          </div>
        </div>

        {/* Right: Warm Executive Clinician Card Backdrop (Matches Heidi Aesthetic) */}
        <div className="lg:col-span-6">
          <div className="relative rounded-[2.2rem] bg-gradient-to-br from-[#E9E4F5] via-[#F2E7E3] to-[#EAD8D2] p-10 min-h-[460px] flex items-center justify-center overflow-hidden border border-[#DFC9BF]/80 shadow-inner">
            <div className="absolute -top-20 -right-20 w-72 h-72 rounded-full border-[26px] border-[#6E2B35]/10 pointer-events-none" />
            <div className="absolute -bottom-24 -left-16 w-80 h-80 rounded-full border-[26px] border-[#6E2B35]/10 pointer-events-none" />

            <div className="relative z-10 w-full max-w-[300px] bg-white/95 backdrop-blur-md rounded-3xl shadow-2xl shadow-[#6E2B35]/15 border border-white px-7 pt-6 pb-9 text-center">
              <div className="w-16 h-3 rounded-full bg-[#F1E5DF] mx-auto mb-7 border border-[#DFC9BF]/60" />
              <div className="w-16 h-16 rounded-full bg-[#6E2B35] text-white font-extrabold text-2xl flex items-center justify-center mx-auto mb-4 shadow-md">
                <Stethoscope className="w-8 h-8" />
              </div>
              <h2 className="text-xl font-extrabold text-slate-900">ClinicalSteps</h2>
              <p className="text-xs font-bold text-[#6E2B35] mt-1">
                {isAr ? 'التوثيق الإكلينيكي الذكي' : 'Ambient Clinical Scribe'}
              </p>
              <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-center gap-2">
                <span className="text-[11px] font-bold px-3 py-1 rounded-full bg-[#F6EEEA] text-[#6E2B35]">
                  SOAP • Rx • Evidence
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
