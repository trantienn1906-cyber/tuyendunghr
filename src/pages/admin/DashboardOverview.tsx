import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CalendarClock, FileText, Target, UserCheck } from 'lucide-react';
import { APP_STATUS_META, formatDateTimeVi, type DashboardStats } from '../../types';
import { useTheme } from '../../contexts/ThemeContext';

interface DashboardOverviewProps {
  stats: DashboardStats | null;
  loading: boolean;
  onJumpTab: (tab: 'jobs' | 'applications' | 'interviews') => void;
}

export function DashboardOverview({ stats, loading, onJumpTab }: DashboardOverviewProps) {
  const { mode } = useTheme();

  if (loading || !stats) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-xl border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-900" />
          ))}
        </div>
        <div className="h-72 animate-pulse rounded-xl border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-900" />
      </div>
    );
  }

  const { totals, kpiTargets, byCategory, monthlyTrend, upcomingInterviews, recentApplications } = stats;

  const pct = (actual: number, target: number) =>
    target > 0 ? Math.min(100, Math.round((actual / target) * 100)) : 0;

  const axisColor = mode === 'dark' ? '#94a3b8' : '#64748b';
  const gridColor = mode === 'dark' ? '#1e293b' : '#e2e8f0';
  const tooltipBg = mode === 'dark' ? '#0f172a' : '#ffffff';
  const tooltipBorder = mode === 'dark' ? '#334155' : '#e2e8f0';

  const funnelRows = [
    { label: 'Mới nộp', count: totals.newCvs, color: 'bg-sky-500' },
    { label: 'Đang sàng lọc', count: totals.screeningCvs, color: 'bg-indigo-500' },
    { label: 'Hẹn phỏng vấn', count: totals.interviewStageCvs, color: 'bg-amber-500' },
    { label: 'Mời nhận việc', count: totals.offerCvs, color: 'bg-violet-500' },
    { label: 'Đã nhận việc', count: totals.hiredCount, color: 'bg-emerald-500' },
    { label: 'Từ chối', count: totals.rejectedCount, color: 'bg-rose-500' },
  ];

  return (
    <div className="space-y-6">
      {/* KPI Stat Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-semibold">Tổng hồ sơ CV</span>
            <FileText className="h-4 w-4 text-[var(--brand-text)]" />
          </div>
          <p className="mt-3 text-3xl font-extrabold text-slate-900 dark:text-white tabular-nums">
            {totals.totalCvs}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {totals.newCvs} mới nộp · mục tiêu {kpiTargets.monthlyCvTarget}/tháng
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-semibold">Buổi phỏng vấn</span>
            <CalendarClock className="h-4 w-4 text-amber-600 dark:text-amber-400" />
          </div>
          <p className="mt-3 text-3xl font-extrabold text-slate-900 dark:text-white tabular-nums">
            {totals.totalInterviews}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {totals.upcomingInterviews} sắp tới · {totals.passedInterviews} đạt yêu cầu
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-semibold">Ứng viên nhận việc</span>
            <UserCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="mt-3 text-3xl font-extrabold text-slate-900 dark:text-white tabular-nums">
            {totals.hiredCount}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {totals.offerCvs} đang chờ nhận offer · KPI {kpiTargets.monthlyHiredTarget}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-semibold">Tỷ lệ nhận việc</span>
            <Target className="h-4 w-4 text-[var(--brand-text)]" />
          </div>
          <p className="mt-3 text-3xl font-extrabold text-slate-900 dark:text-white tabular-nums">
            {totals.conversionRate}%
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {totals.openJobs} vị trí mở · {totals.openHeadcount} chỉ tiêu
          </p>
        </div>
      </div>

      {/* KPI Progress vs Target */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-sm font-bold text-slate-900 dark:text-white">
          Tiến độ KPI tuyển dụng so với mục tiêu
        </h2>
        <div className="mt-4 grid grid-cols-1 gap-5 md:grid-cols-3">
          {[
            { label: 'Thu thập CV', actual: totals.totalCvs, target: kpiTargets.monthlyCvTarget, bar: 'bg-[var(--brand)]' },
            { label: 'Tổ chức phỏng vấn', actual: totals.totalInterviews, target: kpiTargets.monthlyInterviewTarget, bar: 'bg-sky-500' },
            { label: 'Chốt nhận việc', actual: totals.hiredCount, target: kpiTargets.monthlyHiredTarget, bar: 'bg-emerald-600' },
          ].map((k) => {
            const p = pct(k.actual, k.target);
            return (
              <div key={k.label}>
                <div className="flex items-baseline justify-between text-xs">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">{k.label}</span>
                  <span className="font-mono text-slate-600 dark:text-slate-400 tabular-nums">
                    {k.actual}/{k.target} ({p}%)
                  </span>
                </div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div className={`h-full rounded-full ${k.bar}`} style={{ width: `${p}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            Phân bổ ứng viên theo phòng ban
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Số lượng CV, phỏng vấn và nhận việc trên 5 khối HR, SALE, TELESALE, SEO, IT.
          </p>
          <div className="mt-4 h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={byCategory} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis dataKey="category" tick={{ fill: axisColor, fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fill: axisColor, fontSize: 12 }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: tooltipBg,
                    border: `1px solid ${tooltipBorder}`,
                    borderRadius: '0.5rem',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="cvCount" name="Hồ sơ CV" fill="var(--brand)" radius={[4, 4, 0, 0]} />
                <Bar dataKey="interviewCount" name="Phỏng vấn" fill="#0ea5e9" radius={[4, 4, 0, 0]} />
                <Bar dataKey="hiredCount" name="Nhận việc" fill="#10b981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            Xu hướng tuyển dụng 6 tháng gần nhất
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Theo dõi biến động hồ sơ tiếp nhận, lịch phỏng vấn và ứng viên onboard theo tháng.
          </p>
          <div className="mt-4 h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyTrend} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis dataKey="month" tick={{ fill: axisColor, fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fill: axisColor, fontSize: 12 }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: tooltipBg,
                    border: `1px solid ${tooltipBorder}`,
                    borderRadius: '0.5rem',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="cvCount" name="CV mới" fill="var(--brand)" radius={[4, 4, 0, 0]} />
                <Bar dataKey="interviewCount" name="Lịch phỏng vấn" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                <Bar dataKey="hiredCount" name="Đã nhận việc" fill="#10b981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Funnel + Lists */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white p-6 xl:col-span-4 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">Phễu trạng thái hồ sơ</h2>
          <div className="mt-4 space-y-3">
            {funnelRows.map((row) => {
              const width = totals.totalCvs > 0 ? Math.round((row.count / totals.totalCvs) * 100) : 0;
              return (
                <div key={row.label}>
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-slate-700 dark:text-slate-300">{row.label}</span>
                    <span className="font-mono text-slate-600 dark:text-slate-400 tabular-nums">
                      {row.count} ({width}%)
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800">
                    <div className={`h-full rounded-full ${row.color}`} style={{ width: `${width}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 xl:col-span-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Phỏng vấn sắp tới</h2>
            <button
              type="button"
              onClick={() => onJumpTab('interviews')}
              className="text-xs font-semibold text-[var(--brand-text)] hover:underline cursor-pointer"
            >
              Xem tất cả
            </button>
          </div>
          {upcomingInterviews.length === 0 ? (
            <p className="mt-6 text-xs text-slate-500 dark:text-slate-400">Chưa có lịch phỏng vấn nào đang chờ.</p>
          ) : (
            <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
              {upcomingInterviews.map((iv) => (
                <div key={iv.id} className="py-3 first:pt-0 last:pb-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">{iv.candidateName}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {iv.jobTitle} · {iv.mode}
                  </p>
                  <p className="mt-1 font-mono text-xs text-[var(--brand-text)] tabular-nums">
                    {formatDateTimeVi(iv.scheduledAt)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 xl:col-span-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Hồ sơ mới nhận</h2>
            <button
              type="button"
              onClick={() => onJumpTab('applications')}
              className="text-xs font-semibold text-[var(--brand-text)] hover:underline cursor-pointer"
            >
              Quản lý CV
            </button>
          </div>
          {recentApplications.length === 0 ? (
            <p className="mt-6 text-xs text-slate-500 dark:text-slate-400">Chưa có hồ sơ ứng viên nào.</p>
          ) : (
            <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
              {recentApplications.map((app) => (
                <div key={app.id} className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{app.fullName}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {app.jobCategory} · {app.jobTitle}
                    </p>
                  </div>
                  <span className={`text-xs font-semibold whitespace-nowrap shrink-0 ${APP_STATUS_META[app.status]?.colorClass || ''}`}>
                    {APP_STATUS_META[app.status]?.label || app.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
