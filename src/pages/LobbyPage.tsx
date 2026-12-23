import { ArrowRight, ArrowLeftRight, FileText, Search, ShieldCheck, Sparkles } from 'lucide-react';
import {
  LOBBY_HERO_IMAGE,
  formatCurrencyAmount,
  getZoneAvatarUrl,
  type CurrencyMode,
  type PortalConfig,
  type RecruitmentZone,
} from '../types';

interface LobbyPageProps {
  zones: RecruitmentZone[];
  portalConfig: PortalConfig;
  currency: CurrencyMode;
  loading: boolean;
  onToggleCurrency: () => void;
  onSelectZone: (zone: RecruitmentZone) => void;
  onOpenCandidateForm: (zone?: RecruitmentZone) => void;
  onOpenTrack: () => void;
}

export function LobbyPage({
  zones,
  portalConfig,
  currency,
  loading,
  onToggleCurrency,
  onSelectZone,
  onOpenCandidateForm,
  onOpenTrack,
}: LobbyPageProps) {
  const activeZones = zones.filter((z) => z.isActive);
  const primaryZones = activeZones
    .filter((z) => z.isPrimaryGrid)
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .slice(0, 4);
  const extraZones = activeZones
    .filter((z) => !primaryZones.some((p) => p.id === z.id))
    .sort((a, b) => a.sortOrder - b.sortOrder);

  const formattedRate = new Intl.NumberFormat('vi-VN').format(portalConfig.usdtToVndRate || 25500);
  const currencyToggleLabel = currency === 'USDT' ? 'Đổi sang VND' : 'Đổi sang USDT';

  return (
    <div className="neon-lobby-bg min-h-[calc(100vh-4rem)] pb-20">
      <div className="mx-auto max-w-6xl px-4 pt-6 sm:px-6 lg:px-8 lg:pt-8 space-y-10">
        {/* Hero Banner */}
        <section className="relative overflow-hidden rounded-3xl border border-sky-300/60 bg-[#0b234d] shadow-2xl shadow-sky-900/20">
          <div className="absolute inset-0">
            <img
              src={LOBBY_HERO_IMAGE}
              alt="Đội ngũ robot và nhân vật 3D tại Sảnh tuyển dụng HR - CND"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover object-center opacity-55 sm:opacity-65"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#071a3b]/95 via-[#0c2c63]/82 to-[#0e3f8a]/35" />
          </div>

          <div className="relative z-10 flex flex-col gap-6 p-6 sm:p-10 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl space-y-4">
              <div className="inline-flex items-center gap-2 text-xs font-semibold tracking-wider uppercase text-sky-300">
                <Sparkles className="h-3.5 w-3.5" />
                <span>Hệ thống tuyển dụng trực tuyến · HR - CND</span>
              </div>
              <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl lg:text-5xl text-balance leading-[1.12]">
                Sảnh Tuyển Dụng <span className="text-sky-300">HR - CND</span>
              </h1>
              <p className="text-sm leading-relaxed text-sky-100/90 sm:text-base max-w-xl">
                Chọn khu vực ứng tuyển phù hợp để xem chi tiết mức lương, thưởng, phụ cấp, lịch nghỉ và nộp hồ sơ tóm tắt ứng viên trực tiếp.
              </p>

              {/* Currency Switcher Row */}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <div className="inline-flex items-center gap-2 rounded-2xl border border-sky-300/40 bg-white/10 px-4 py-2 backdrop-blur-md">
                  <span className="text-xs font-medium text-sky-100">Đơn vị tiền tệ:</span>
                  <span className="font-mono text-sm font-extrabold text-white">{currency}</span>
                  <button
                    type="button"
                    onClick={onToggleCurrency}
                    className="neon-currency-btn ml-1 inline-flex items-center gap-1.5 rounded-xl bg-sky-400 px-3 py-1.5 text-xs font-bold text-[#071a3b] transition-all hover:bg-sky-300 active:scale-95 cursor-pointer"
                  >
                    <ArrowLeftRight className="h-3.5 w-3.5" />
                    ({currencyToggleLabel})
                  </button>
                </div>
                <span className="font-mono text-xs text-sky-200/90 tabular-nums">
                  Tỷ giá niêm yết: 1 USDT = {formattedRate} VND
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => onOpenCandidateForm(primaryZones[0] || activeZones[0])}
                className="neon-blue-btn inline-flex items-center gap-2 rounded-2xl px-5 py-3 text-sm font-bold text-white cursor-pointer"
              >
                <FileText className="h-4 w-4" />
                Điền hồ sơ ngay
              </button>
              <button
                type="button"
                onClick={onOpenTrack}
                className="inline-flex items-center gap-2 rounded-2xl border border-white/30 bg-white/10 px-4 py-3 text-sm font-semibold text-white backdrop-blur-md transition hover:bg-white/20 active:scale-95 cursor-pointer"
              >
                <Search className="h-4 w-4" />
                Tra cứu hồ sơ
              </button>
            </div>
          </div>
        </section>

        {/* Loading Skeleton */}
        {loading ? (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:gap-8">
            {[1, 2, 3, 4].map((idx) => (
              <div
                key={idx}
                className="aspect-square rounded-3xl border border-sky-200/60 bg-white/70 animate-pulse dark:border-sky-800/40 dark:bg-slate-900/60"
              />
            ))}
          </div>
        ) : activeZones.length === 0 ? (
          <div className="neon-outline-panel rounded-3xl bg-white/90 px-6 py-16 text-center dark:bg-slate-900/90">
            <ShieldCheck className="mx-auto h-10 w-10 text-sky-500" />
            <h2 className="mt-3 text-lg font-bold text-[#0f2b5c] dark:text-white">
              Hiện chưa có khu vực tuyển dụng nào đang mở
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Vui lòng quay lại sau hoặc liên hệ bộ phận HR để được cập nhật lịch tuyển mới.
            </p>
          </div>
        ) : (
          <>
            {/* Section Title */}
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 className="text-xl font-extrabold tracking-tight text-[#0f2b5c] dark:text-white sm:text-2xl">
                  Chọn Khu Vực Ứng Tuyển
                </h2>
                <p className="text-sm text-slate-600 dark:text-sky-200/80">
                  Nhấn vào từng ô vuông để xem chế độ lương thưởng chi tiết và nộp hồ sơ.
                </p>
              </div>
              <p className="font-mono text-xs text-slate-500 dark:text-sky-300/80 tabular-nums">
                Đang hiển thị {activeZones.length} khu vực tuyển dụng
              </p>
            </div>

            {/* 2x2 Primary Square Grid */}
            {primaryZones.length > 0 && (
              <section className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:gap-8">
                {primaryZones.map((zone, idx) => (
                  <button
                    key={zone.id}
                    type="button"
                    onClick={() => onSelectZone(zone)}
                    className="neon-zone-card group flex flex-col overflow-hidden rounded-3xl bg-white/95 text-left cursor-pointer dark:bg-[#0d2248]/95"
                  >
                    {/* Square 3D Avatar Image */}
                    <div className="relative aspect-square w-full overflow-hidden bg-gradient-to-br from-[#0d2654] via-[#133b7a] to-[#0284c7]">
                      <img
                        src={getZoneAvatarUrl(zone.avatarKey)}
                        alt={`Nhân vật 3D đại diện khu vực ${zone.name}`}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover object-center transition-transform duration-500 group-hover:scale-105"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#061530]/92 via-[#061530]/20 to-transparent" />

                      {/* Index Number Top-Left */}
                      <span className="absolute top-4 left-4 font-mono text-xs font-bold tracking-widest text-white/95 rounded-xl border border-sky-300/50 bg-[#081b3d]/70 px-3 py-1 backdrop-blur-md">
                        0{idx + 1}
                      </span>

                      {/* Bottom Overlay Title */}
                      <div className="absolute inset-x-0 bottom-0 p-5 sm:p-6">
                        <h3 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl drop-shadow">
                          {zone.name}
                        </h3>
                        <p className="mt-1 text-xs font-medium text-sky-100/90 sm:text-sm line-clamp-1">
                          {zone.shortSubtitle}
                        </p>
                      </div>
                    </div>

                    {/* Card Details Footer */}
                    <div className="flex flex-1 flex-col justify-between gap-4 p-5 sm:p-6">
                      <div className="grid grid-cols-2 gap-3 text-left">
                        <div>
                          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-sky-300/75">
                            Lương cơ bản
                          </p>
                          <p className="mt-0.5 font-mono text-sm font-extrabold text-[#0f2b5c] dark:text-sky-200 tabular-nums sm:text-base">
                            {formatCurrencyAmount(zone.baseSalaryUsdt, currency, portalConfig.usdtToVndRate)}
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-sky-300/75">
                            Độ tuổi · Nghỉ
                          </p>
                          <p className="mt-0.5 text-sm font-bold text-slate-800 dark:text-white truncate">
                            {zone.ageRequirement} · {zone.daysOff}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between border-t border-sky-100 pt-3.5 dark:border-sky-800/60">
                        <span className="text-xs font-bold text-sky-700 group-hover:text-sky-600 dark:text-sky-300">
                          Xem chi tiết chế độ & ứng tuyển
                        </span>
                        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-sky-50 text-sky-700 transition-transform duration-300 group-hover:translate-x-1 group-hover:bg-sky-600 group-hover:text-white dark:bg-sky-900/60 dark:text-sky-200">
                          <ArrowRight className="h-4 w-4" />
                        </span>
                      </div>
                    </div>
                  </button>
                ))}
              </section>
            )}

            {/* Extra Zones (5. IT and any Admin-added zones) */}
            {extraZones.length > 0 && (
              <section className={extraZones.length === 1 ? '' : 'grid grid-cols-1 gap-6 sm:grid-cols-2 lg:gap-8'}>
                {extraZones.map((zone, idx) => {
                  const displayIndex = primaryZones.length + idx + 1;
                  const formattedIdx = displayIndex < 10 ? `0${displayIndex}` : String(displayIndex);

                  if (extraZones.length === 1) {
                    return (
                      <button
                        key={zone.id}
                        type="button"
                        onClick={() => onSelectZone(zone)}
                        className="neon-zone-card group grid w-full grid-cols-1 overflow-hidden rounded-3xl bg-white/95 text-left md:grid-cols-12 cursor-pointer dark:bg-[#0d2248]/95"
                      >
                        <div className="relative aspect-square md:aspect-auto md:min-h-[300px] md:col-span-5 overflow-hidden bg-gradient-to-br from-[#0d2654] via-[#133b7a] to-[#0284c7]">
                          <img
                            src={getZoneAvatarUrl(zone.avatarKey)}
                            alt={`Nhân vật 3D đại diện khu vực ${zone.name}`}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover object-center transition-transform duration-500 group-hover:scale-105"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-[#061530]/80 via-transparent to-transparent md:bg-gradient-to-r md:from-transparent md:to-[#061530]/25" />
                          <span className="absolute top-4 left-4 font-mono text-xs font-bold tracking-widest text-white/95 rounded-xl border border-sky-300/50 bg-[#081b3d]/70 px-3 py-1 backdrop-blur-md">
                            {formattedIdx}
                          </span>
                        </div>

                        <div className="flex flex-col justify-between gap-6 p-6 sm:p-8 md:col-span-7">
                          <div className="space-y-3">
                            <p className="font-mono text-xs font-bold uppercase tracking-widest text-sky-600 dark:text-sky-300">
                              Khu vực công nghệ chuyên sâu
                            </p>
                            <h3 className="text-3xl font-extrabold tracking-tight text-[#0f2b5c] dark:text-white sm:text-4xl">
                              {zone.name}
                            </h3>
                            <p className="text-sm leading-relaxed text-slate-600 dark:text-sky-100/85">
                              {zone.shortSubtitle}
                            </p>
                          </div>

                          <div className="grid grid-cols-2 gap-4 rounded-2xl border border-sky-100 bg-sky-50/70 p-4 sm:grid-cols-3 dark:border-sky-800/60 dark:bg-sky-950/40">
                            <div>
                              <p className="text-[11px] font-semibold uppercase text-slate-500 dark:text-sky-300/75">Lương cơ bản</p>
                              <p className="mt-0.5 font-mono text-sm font-extrabold text-[#0f2b5c] dark:text-sky-200 tabular-nums sm:text-base">
                                {formatCurrencyAmount(zone.baseSalaryUsdt, currency, portalConfig.usdtToVndRate)}
                              </p>
                            </div>
                            <div>
                              <p className="text-[11px] font-semibold uppercase text-slate-500 dark:text-sky-300/75">Độ tuổi</p>
                              <p className="mt-0.5 text-sm font-bold text-slate-800 dark:text-white">{zone.ageRequirement}</p>
                            </div>
                            <div>
                              <p className="text-[11px] font-semibold uppercase text-slate-500 dark:text-sky-300/75">Ngày nghỉ</p>
                              <p className="mt-0.5 text-sm font-bold text-slate-800 dark:text-white">{zone.daysOff}</p>
                            </div>
                          </div>

                          <div className="flex items-center justify-between pt-1">
                            <span className="text-sm font-bold text-sky-700 group-hover:text-sky-600 dark:text-sky-300">
                              Xem chi tiết chế độ & ứng tuyển {zone.name}
                            </span>
                            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-sky-600 text-white shadow-lg shadow-sky-500/30 transition-transform duration-300 group-hover:translate-x-1">
                              <ArrowRight className="h-5 w-5" />
                            </span>
                          </div>
                        </div>
                      </button>
                    );
                  }

                  return (
                    <button
                      key={zone.id}
                      type="button"
                      onClick={() => onSelectZone(zone)}
                      className="neon-zone-card group flex flex-col overflow-hidden rounded-3xl bg-white/95 text-left cursor-pointer dark:bg-[#0d2248]/95"
                    >
                      <div className="relative aspect-square w-full overflow-hidden bg-gradient-to-br from-[#0d2654] via-[#133b7a] to-[#0284c7]">
                        <img
                          src={getZoneAvatarUrl(zone.avatarKey)}
                          alt={`Nhân vật 3D đại diện khu vực ${zone.name}`}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover object-center transition-transform duration-500 group-hover:scale-105"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-[#061530]/92 via-[#061530]/20 to-transparent" />
                        <span className="absolute top-4 left-4 font-mono text-xs font-bold tracking-widest text-white/95 rounded-xl border border-sky-300/50 bg-[#081b3d]/70 px-3 py-1 backdrop-blur-md">
                          {formattedIdx}
                        </span>
                        <div className="absolute inset-x-0 bottom-0 p-5 sm:p-6">
                          <h3 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl drop-shadow">
                            {zone.name}
                          </h3>
                          <p className="mt-1 text-xs font-medium text-sky-100/90 sm:text-sm line-clamp-1">
                            {zone.shortSubtitle}
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-1 flex-col justify-between gap-4 p-5 sm:p-6">
                        <div className="grid grid-cols-2 gap-3 text-left">
                          <div>
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-sky-300/75">Lương cơ bản</p>
                            <p className="mt-0.5 font-mono text-sm font-extrabold text-[#0f2b5c] dark:text-sky-200 tabular-nums sm:text-base">
                              {formatCurrencyAmount(zone.baseSalaryUsdt, currency, portalConfig.usdtToVndRate)}
                            </p>
                          </div>
                          <div>
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-sky-300/75">Độ tuổi · Nghỉ</p>
                            <p className="mt-0.5 text-sm font-bold text-slate-800 dark:text-white truncate">
                              {zone.ageRequirement} · {zone.daysOff}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center justify-between border-t border-sky-100 pt-3.5 dark:border-sky-800/60">
                          <span className="text-xs font-bold text-sky-700 group-hover:text-sky-600 dark:text-sky-300">
                            Xem chi tiết chế độ & ứng tuyển
                          </span>
                          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-sky-50 text-sky-700 transition-transform duration-300 group-hover:translate-x-1 group-hover:bg-sky-600 group-hover:text-white dark:bg-sky-900/60 dark:text-sky-200">
                            <ArrowRight className="h-4 w-4" />
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}
