import {
  ArrowLeft,
  Award,
  Banknote,
  Briefcase,
  Calendar,
  Clock,
  FileSignature,
  Laptop,
  MapPin,
  Users,
} from 'lucide-react';
import {
  CATEGORY_LABELS,
  ROLE_IMAGES,
  formatDateVi,
  type Job,
} from '../types';

interface JobDetailPageProps {
  job: Job;
  onBack: () => void;
  onApply: (job: Job) => void;
}

export function JobDetailPage({ job, onBack, onApply }: JobDetailPageProps) {
  const renderLines = (text: string) =>
    text
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);

  const imageUrl = ROLE_IMAGES[job.category];

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 pb-28 sm:px-6 sm:py-10 lg:px-8 lg:pb-12 animate-page-in">
      <button
        type="button"
        onClick={onBack}
        className="btn-bounce inline-flex items-center gap-2 rounded-lg text-sm font-semibold text-slate-600 hover:text-[var(--brand-text)] dark:text-slate-300 cursor-pointer"
      >
        <ArrowLeft className="h-4 w-4" />
        Quay lại danh sách việc làm
      </button>

      {/* Hero Header Card */}
      <div className="mt-5 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="grid grid-cols-1 lg:grid-cols-12">
          <div className="relative h-56 overflow-hidden bg-slate-200 sm:h-72 lg:col-span-5 lg:h-auto dark:bg-slate-800">
            <img
              src={imageUrl}
              alt={`${CATEGORY_LABELS[job.category]} - ${job.title}`}
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/60 via-transparent to-transparent" />
            <p className="absolute bottom-4 left-4 text-xs font-semibold text-white">
              {job.code} · {CATEGORY_LABELS[job.category]}
            </p>
          </div>

          <div className="flex flex-col justify-between p-6 sm:p-8 lg:col-span-7">
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {job.employmentType} · {job.workMode || 'Offline'} · Tuyển {job.headcount} nhân sự
              </p>
              <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-3xl text-balance">
                {job.title}
              </h1>

              <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm text-slate-600 dark:text-slate-300">
                <span className="inline-flex items-center gap-1.5 font-bold text-[var(--brand-text)] tabular-nums">
                  <Banknote className="h-4 w-4" />
                  {job.salaryDisplay}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-4 w-4 text-slate-400" />
                  {job.location}
                </span>
                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  <Calendar className="h-4 w-4 text-slate-400" />
                  Hạn nộp: {formatDateVi(job.deadline)}
                </span>
              </div>
            </div>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onApply(job)}
                className="btn-bounce cta-blue-shadow inline-flex items-center justify-center gap-2.5 rounded-xl bg-[var(--brand)] px-8 py-4 text-base font-extrabold tracking-wide text-white hover:bg-[var(--brand-hover)] cursor-pointer w-full sm:w-auto"
              >
                <FileSignature className="h-5 w-5" />
                ĐIỀN THÔNG TIN CV
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content Split */}
      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          {/* Compensation & Work Schedule Grid */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Chế độ lương thưởng & Thời gian làm việc
            </h2>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-950">
                <p className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <Banknote className="h-4 w-4 text-[var(--brand-text)]" />
                  Lương thử việc
                </p>
                <p className="mt-1.5 text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                  {job.probationSalary || '85% lương chính thức'}
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-950">
                <p className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <Banknote className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  Lương chính thức
                </p>
                <p className="mt-1.5 text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                  {job.officialSalary || job.salaryDisplay}
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 p-4 sm:col-span-2 dark:bg-slate-950">
                <p className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <Award className="h-4 w-4 text-amber-500" />
                  Hoa hồng, KPI & Thưởng
                </p>
                <p className="mt-1.5 text-sm font-semibold text-slate-900 dark:text-white">
                  {job.commissionBonus || 'Thưởng hiệu suất theo KPI hàng tháng, thưởng quý và lương tháng 13.'}
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-950">
                <p className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <Clock className="h-4 w-4 text-[var(--brand-text)]" />
                  Ca làm việc & Giờ nghỉ
                </p>
                <p className="mt-1.5 text-sm font-semibold text-slate-900 dark:text-white">
                  {job.workShift || '08:30 – 17:30 (nghỉ trưa 12:00 – 13:00)'}
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-950">
                <p className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <Calendar className="h-4 w-4 text-[var(--brand-text)]" />
                  Số ngày nghỉ trong tháng
                </p>
                <p className="mt-1.5 text-sm font-semibold text-slate-900 dark:text-white">
                  {job.daysOffPerMonth || '6 ngày/tháng'}
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-950">
                <p className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <Laptop className="h-4 w-4 text-[var(--brand-text)]" />
                  Hình thức làm việc
                </p>
                <p className="mt-1.5 text-sm font-semibold text-slate-900 dark:text-white">
                  {job.workMode || 'Offline'}
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-950">
                <p className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <Briefcase className="h-4 w-4 text-[var(--brand-text)]" />
                  Kinh nghiệm yêu cầu
                </p>
                <p className="mt-1.5 text-sm font-semibold text-slate-900 dark:text-white">
                  {job.experience}
                </p>
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Mô tả công việc</h2>
            <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {job.description}
            </p>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Yêu cầu ứng viên</h2>
            <ul className="mt-3 space-y-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {renderLines(job.requirements).map((line, i) => (
                <li key={i} className="flex gap-2.5">
                  <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--brand)]" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Phúc lợi được hưởng</h2>
            <ul className="mt-3 space-y-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {renderLines(job.benefits).map((line, i) => (
                <li key={i} className="flex gap-2.5">
                  <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>

        {/* Sticky Apply Sidebar */}
        <aside className="lg:col-span-4">
          <div className="sticky top-24 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Sẵn sàng gia nhập HR - CND?
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              Hoàn thành biểu mẫu ứng tuyển chỉ trong 1 phút. Phòng Nhân sự sẽ phản hồi qua điện thoại hoặc Telegram trong vòng 24–48 giờ làm việc.
            </p>

            <div className="mt-5 space-y-2 border-y border-slate-100 py-4 text-xs dark:border-slate-800">
              <div className="flex justify-between gap-3">
                <span className="text-slate-500 dark:text-slate-400">Phòng ban</span>
                <span className="font-semibold text-slate-900 dark:text-white">{job.category}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-slate-500 dark:text-slate-400">Số lượng</span>
                <span className="inline-flex items-center gap-1 font-semibold text-slate-900 dark:text-white tabular-nums">
                  <Users className="h-3.5 w-3.5" /> {job.headcount} người
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-slate-500 dark:text-slate-400">Hình thức</span>
                <span className="font-semibold text-slate-900 dark:text-white">{job.workMode || 'Offline'}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-slate-500 dark:text-slate-400">Hạn nộp</span>
                <span className="font-semibold text-slate-900 dark:text-white tabular-nums">{formatDateVi(job.deadline)}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onApply(job)}
              className="btn-bounce cta-blue-shadow mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--brand)] px-6 py-4 text-sm font-extrabold tracking-wide text-white hover:bg-[var(--brand-hover)] cursor-pointer"
            >
              <FileSignature className="h-5 w-5" />
              ĐIỀN THÔNG TIN CV
            </button>

            <button
              type="button"
              onClick={onBack}
              className="btn-bounce mt-3 w-full rounded-xl border border-slate-300 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
            >
              Xem vị trí khác
            </button>
          </div>
        </aside>
      </div>

      {/* Always-visible mobile/tablet sticky CTA bar */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur-md shadow-[0_-4px_20px_-6px_rgba(15,23,42,0.12)] lg:hidden dark:border-slate-800 dark:bg-slate-900/95">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-xs font-bold text-slate-900 dark:text-white">{job.title}</p>
            <p className="truncate text-[11px] font-semibold text-[var(--brand-text)] tabular-nums">{job.salaryDisplay}</p>
          </div>
          <button
            type="button"
            onClick={() => onApply(job)}
            className="btn-bounce cta-blue-shadow inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[var(--brand)] px-5 py-3 text-xs font-extrabold tracking-wide text-white hover:bg-[var(--brand-hover)] cursor-pointer whitespace-nowrap"
          >
            <FileSignature className="h-4 w-4" />
            ĐIỀN THÔNG TIN CV
          </button>
        </div>
      </div>
    </div>
  );
}
