import {
  ArrowLeft,
  ArrowLeftRight,
  Award,
  CalendarDays,
  CheckCircle2,
  Clock,
  FileText,
  Gift,
  Lock,
  UserCheck,
  Wallet,
} from 'lucide-react';
import {
  formatCurrencyAmount,
  getZoneAvatarUrl,
  type CurrencyMode,
  type PortalConfig,
  type RecruitmentZone,
} from '../types';

interface ZoneDetailPageProps {
  zone: RecruitmentZone;
  portalConfig: PortalConfig;
  currency: CurrencyMode;
  onToggleCurrency: () => void;
  onBack: () => void;
  onOpenCandidateForm: (zone: RecruitmentZone) => void;
}

export function ZoneDetailPage({
  zone,
  portalConfig,
  currency,
  onToggleCurrency,
  onBack,
  onOpenCandidateForm,
}: ZoneDetailPageProps) {
  const formattedRate = new Intl.NumberFormat('vi-VN').format(portalConfig.usdtToVndRate || 25500);
  const requirementLines = (zone.requirements || '')
    .split('\n')
    .map((line) => line.replace(/^[-•*]\s*/, '').trim())
    .filter(Boolean);
  const descriptionLines = (zone.description || '')
    .split('\n')
    .map((line) => line.replace(/^[-•*]\s*/, '').trim())
    .filter(Boolean);

  return (
    <div className="neon-lobby-bg min-h-[calc(100vh-4rem)] pb-20">
      <div className="mx-auto max-w-5xl px-4 pt-6 sm:px-6 lg:px-8 lg:pt-8 space-y-6">
        {/* Back Nav */}
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 rounded-xl border border-sky-200 bg-white/90 px-4 py-2 text-xs font-bold text-[#0f2b5c] shadow-sm transition hover:border-sky-400 hover:bg-sky-50 dark:border-sky-800 dark:bg-[#0d2248] dark:text-sky-200 dark:hover:bg-sky-900/50 cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          Quay lại Sảnh tuyển dụng
        </button>

        {/* Hero Card */}
        <section className="neon-outline-panel overflow-hidden rounded-3xl bg-white/95 dark:bg-[#0d2248]/95">
          <div className="grid grid-cols-1 md:grid-cols-12">
            {/* 3D Avatar Panel */}
            <div className="relative aspect-square md:aspect-auto md:col-span-5 overflow-hidden bg-gradient-to-br from-[#0b234d] via-[#133b7a] to-[#0284c7]">
              <img
                src={getZoneAvatarUrl(zone.avatarKey)}
                alt={`Hình ảnh 3D đại diện khu vực ${zone.name}`}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover object-center"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#061530]/70 via-transparent to-transparent" />
              <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between text-white">
                <span className="font-mono text-xs font-bold uppercase tracking-widest rounded-xl border border-sky-300/50 bg-[#081b3d]/75 px-3 py-1 backdrop-blur-md">
                  {zone.code}
                </span>
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-200">
                  <Lock className="h-3.5 w-3.5" />
                  {portalConfig.recruiterUsername}
                </span>
              </div>
            </div>

            {/* Summary & Currency Control */}
            <div className="flex flex-col justify-between gap-6 p-6 sm:p-8 md:col-span-7">
              <div className="space-y-3">
                <p className="text-xs font-bold uppercase tracking-widest text-sky-600 dark:text-sky-300">
                  Chi tiết khu vực tuyển dụng · HR - CND
                </p>
                <h1 className="text-3xl font-extrabold tracking-tight text-[#0f2b5c] dark:text-white sm:text-4xl">
                  {zone.name}
                </h1>
                <p className="text-sm leading-relaxed text-slate-600 dark:text-sky-100/85">
                  {zone.shortSubtitle}
                </p>
              </div>

              {/* Currency Switcher */}
              <div className="rounded-2xl border border-sky-200 bg-sky-50/80 p-4 space-y-2 dark:border-sky-800/70 dark:bg-sky-950/45">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-slate-600 dark:text-sky-200">
                      Đơn vị hiển thị:
                    </span>
                    <span className="font-mono text-sm font-extrabold text-[#0f2b5c] dark:text-white">
                      {currency}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={onToggleCurrency}
                    className="neon-currency-btn inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-sky-400 active:scale-95 cursor-pointer"
                  >
                    <ArrowLeftRight className="h-3.5 w-3.5" />
                    ({currency === 'USDT' ? 'Đổi sang VND' : 'Đổi sang USDT'})
                  </button>
                </div>
                <p className="font-mono text-[11px] text-slate-500 dark:text-sky-300/80 tabular-nums">
                  Tỷ giá cập nhật bởi Admin: 1 USDT = {formattedRate} VND (Chỉ Admin có quyền chỉnh sửa)
                </p>
              </div>

              {/* Quick Top Highlight */}
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-2xl border border-sky-100 bg-white p-3.5 dark:border-sky-800/50 dark:bg-[#091a38]">
                  <p className="text-[11px] font-semibold uppercase text-slate-500 dark:text-sky-300/75">
                    Lương cơ bản
                  </p>
                  <p className="mt-1 font-mono text-lg font-extrabold text-[#0f2b5c] dark:text-sky-200 tabular-nums">
                    {formatCurrencyAmount(zone.baseSalaryUsdt, currency, portalConfig.usdtToVndRate)}
                  </p>
                </div>
                <div className="rounded-2xl border border-sky-100 bg-white p-3.5 dark:border-sky-800/50 dark:bg-[#091a38]">
                  <p className="text-[11px] font-semibold uppercase text-slate-500 dark:text-sky-300/75">
                    Độ tuổi yêu cầu
                  </p>
                  <p className="mt-1 text-lg font-extrabold text-[#0f2b5c] dark:text-white">
                    {zone.ageRequirement}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Compensation & Schedule Grid */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {/* Age Requirement */}
          <div className="neon-outline-panel rounded-2xl bg-white/95 p-5 dark:bg-[#0d2248]/95">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-sky-700 dark:text-sky-300">
              <UserCheck className="h-4 w-4" />
              Độ tuổi yêu cầu
            </div>
            <p className="mt-2.5 text-lg font-extrabold text-[#0f2b5c] dark:text-white">
              {zone.ageRequirement}
            </p>
          </div>

          {/* Base Salary */}
          <div className="neon-outline-panel rounded-2xl bg-white/95 p-5 dark:bg-[#0d2248]/95">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-sky-700 dark:text-sky-300">
              <Wallet className="h-4 w-4" />
              Mức lương cơ bản
            </div>
            <p className="mt-2.5 font-mono text-xl font-extrabold text-[#0f2b5c] dark:text-sky-200 tabular-nums">
              {formatCurrencyAmount(zone.baseSalaryUsdt, currency, portalConfig.usdtToVndRate)}
            </p>
            {zone.baseSalaryNote && (
              <p className="mt-1 text-xs text-slate-600 dark:text-sky-100/80">{zone.baseSalaryNote}</p>
            )}
          </div>

          {/* Bonus */}
          <div className="neon-outline-panel rounded-2xl bg-white/95 p-5 dark:bg-[#0d2248]/95">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-sky-700 dark:text-sky-300">
              <Award className="h-4 w-4" />
              Tiền thưởng
            </div>
            {zone.bonusUsdt > 0 && (
              <p className="mt-2.5 font-mono text-xl font-extrabold text-emerald-700 dark:text-emerald-300 tabular-nums">
                {formatCurrencyAmount(zone.bonusUsdt, currency, portalConfig.usdtToVndRate)}
              </p>
            )}
            <p className={`${zone.bonusUsdt > 0 ? 'mt-1 text-xs' : 'mt-2.5 text-sm font-semibold'} text-slate-700 dark:text-sky-100/90`}>
              {zone.bonusText || 'Theo KPI và hiệu suất thực tế'}
            </p>
          </div>

          {/* Allowance */}
          <div className="neon-outline-panel rounded-2xl bg-white/95 p-5 dark:bg-[#0d2248]/95">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-sky-700 dark:text-sky-300">
              <Gift className="h-4 w-4" />
              Phụ cấp
            </div>
            {zone.allowanceUsdt > 0 && (
              <p className="mt-2.5 font-mono text-xl font-extrabold text-[#0f2b5c] dark:text-sky-200 tabular-nums">
                {formatCurrencyAmount(zone.allowanceUsdt, currency, portalConfig.usdtToVndRate)}
              </p>
            )}
            <p className={`${zone.allowanceUsdt > 0 ? 'mt-1 text-xs' : 'mt-2.5 text-sm font-semibold'} text-slate-700 dark:text-sky-100/90`}>
              {zone.allowanceText || 'Theo chính sách công ty'}
            </p>
          </div>

          {/* Days Off */}
          <div className="neon-outline-panel rounded-2xl bg-white/95 p-5 dark:bg-[#0d2248]/95">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-sky-700 dark:text-sky-300">
              <CalendarDays className="h-4 w-4" />
              Ngày nghỉ
            </div>
            <p className="mt-2.5 text-lg font-extrabold text-[#0f2b5c] dark:text-white">
              {zone.daysOff}
            </p>
          </div>

          {/* OFF Schedule */}
          <div className="neon-outline-panel rounded-2xl bg-white/95 p-5 dark:bg-[#0d2248]/95">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-sky-700 dark:text-sky-300">
              <Clock className="h-4 w-4" />
              Lịch OFF
            </div>
            <p className="mt-2.5 text-sm font-semibold leading-relaxed text-slate-800 dark:text-sky-100">
              {zone.offSchedule}
            </p>
          </div>
        </section>

        {/* Requirements & Description */}
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="neon-outline-panel rounded-3xl bg-white/95 p-6 sm:p-7 dark:bg-[#0d2248]/95">
            <h2 className="text-lg font-extrabold text-[#0f2b5c] dark:text-white">
              Yêu cầu công việc
            </h2>
            <ul className="mt-4 space-y-3">
              {requirementLines.map((line, idx) => (
                <li key={idx} className="flex items-start gap-2.5 text-sm leading-relaxed text-slate-700 dark:text-sky-100/90">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="neon-outline-panel rounded-3xl bg-white/95 p-6 sm:p-7 dark:bg-[#0d2248]/95">
            <h2 className="text-lg font-extrabold text-[#0f2b5c] dark:text-white">
              Mô tả công việc
            </h2>
            <ul className="mt-4 space-y-3">
              {descriptionLines.map((line, idx) => (
                <li key={idx} className="flex items-start gap-2.5 text-sm leading-relaxed text-slate-700 dark:text-sky-100/90">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-blue-600 dark:text-sky-300" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Bottom Primary CTA */}
        <section className="neon-outline-panel flex flex-col items-center justify-between gap-4 rounded-3xl bg-gradient-to-r from-[#0c234d] via-[#133875] to-[#0284c7] p-6 text-center text-white sm:flex-row sm:p-8 sm:text-left">
          <div className="space-y-1">
            <h2 className="text-xl font-extrabold sm:text-2xl">
              Sẵn sàng ứng tuyển {zone.name}?
            </h2>
            <p className="text-sm text-sky-100/90">
              Hoàn tất biểu mẫu Tóm tắt ứng viên - HR CND kèm ảnh chân dung để được duyệt nhanh nhất.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenCandidateForm(zone)}
            className="inline-flex shrink-0 items-center gap-2.5 rounded-2xl bg-white px-7 py-4 text-sm font-extrabold uppercase tracking-wide text-[#0f2b5c] shadow-xl shadow-sky-950/30 transition hover:scale-[1.03] hover:bg-sky-50 active:scale-95 cursor-pointer"
          >
            <FileText className="h-5 w-5 text-sky-600" />
            ĐIỀN THÔNG TIN ỨNG VIÊN
          </button>
        </section>
      </div>
    </div>
  );
}
