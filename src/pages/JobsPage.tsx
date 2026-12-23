import { useMemo, useState } from 'react';
import { Banknote, Calendar, Laptop, MapPin, Search, SlidersHorizontal, X } from 'lucide-react';
import { CATEGORY_LABELS, JOB_CATEGORIES, ROLE_IMAGES, formatDateVi, type Job, type JobCategory } from '../types';

interface JobsPageProps {
  jobs: Job[];
  loading: boolean;
  initialCategory?: 'ALL' | JobCategory;
  onViewJob: (job: Job) => void;
  onApplyJob: (job: Job) => void;
}

export function JobsPage({ jobs, loading, initialCategory = 'ALL', onViewJob, onApplyJob }: JobsPageProps) {
  const [category, setCategory] = useState<'ALL' | JobCategory>(initialCategory);
  const [keyword, setKeyword] = useState('');
  const [locationFilter, setLocationFilter] = useState('ALL');
  const [minSalary, setMinSalary] = useState<number>(0);
  const [bouncingJobId, setBouncingJobId] = useState<string | null>(null);

  const handleCardOpen = (job: Job) => {
    setBouncingJobId(job.id);
    onViewJob(job);
    window.setTimeout(() => setBouncingJobId((prev) => (prev === job.id ? null : prev)), 220);
  };

  const locations = useMemo(() => {
    const set = new Set<string>();
    jobs.forEach((j) => {
      if (j.location.includes('TP.HCM')) set.add('TP.HCM');
      if (j.location.includes('Hà Nội')) set.add('Hà Nội');
      if (j.location.includes('Hybrid')) set.add('Hybrid');
    });
    return Array.from(set);
  }, [jobs]);

  const filtered = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    return jobs.filter((j) => {
      if (category !== 'ALL' && j.category !== category) return false;
      if (locationFilter !== 'ALL' && !j.location.includes(locationFilter)) return false;
      if (minSalary > 0 && j.salaryMax < minSalary) return false;
      if (!q) return true;
      return (
        j.title.toLowerCase().includes(q) ||
        j.code.toLowerCase().includes(q) ||
        j.description.toLowerCase().includes(q) ||
        j.requirements.toLowerCase().includes(q) ||
        j.category.toLowerCase().includes(q)
      );
    });
  }, [jobs, category, locationFilter, minSalary, keyword]);

  const hasFilters = category !== 'ALL' || locationFilter !== 'ALL' || minSalary > 0 || keyword.trim() !== '';

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 animate-page-in">
      <div className="border-b border-slate-200 pb-6 dark:border-slate-800">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
          Danh sách vị trí tuyển dụng
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          Tìm kiếm và lọc cơ hội nghề nghiệp theo phòng ban, khu vực làm việc và mức thu nhập mong muốn.
        </p>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Sidebar Filters */}
        <aside className="lg:col-span-3 space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <SlidersHorizontal className="h-4 w-4 text-[var(--brand-text)]" />
                Bộ lọc tìm kiếm
              </h2>
              {hasFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setCategory('ALL');
                    setLocationFilter('ALL');
                    setMinSalary(0);
                    setKeyword('');
                  }}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[var(--brand-text)] hover:underline cursor-pointer"
                >
                  <X className="h-3 w-3" />
                  Đặt lại
                </button>
              )}
            </div>

            <div className="mt-5">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Từ khóa
              </label>
              <div className="relative mt-1.5">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  placeholder="React, SEO, B2B..."
                  className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-[var(--brand)] focus:outline-none focus:ring-2 focus:ring-[var(--brand)]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
            </div>

            <div className="mt-5">
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">Phòng ban</p>
              <div className="mt-2 space-y-1">
                <button
                  type="button"
                  onClick={() => setCategory('ALL')}
                  className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors cursor-pointer ${
                    category === 'ALL'
                      ? 'bg-[var(--brand-soft)] text-[var(--brand-text)] font-semibold'
                      : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  <span>Tất cả phòng ban</span>
                  <span className="tabular-nums">{jobs.length}</span>
                </button>
                {JOB_CATEGORIES.map((cat) => {
                  const count = jobs.filter((j) => j.category === cat).length;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategory(cat)}
                      className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors cursor-pointer ${
                        category === cat
                          ? 'bg-[var(--brand-soft)] text-[var(--brand-text)] font-semibold'
                          : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span>{CATEGORY_LABELS[cat]}</span>
                      <span className="tabular-nums">{count}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-5">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Khu vực / Hình thức
              </label>
              <select
                value={locationFilter}
                onChange={(e) => setLocationFilter(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[var(--brand)] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              >
                <option value="ALL">Tất cả khu vực</option>
                {locations.map((loc) => (
                  <option key={loc} value={loc}>{loc}</option>
                ))}
              </select>
            </div>

            <div className="mt-5">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Mức lương tối đa từ
              </label>
              <select
                value={minSalary}
                onChange={(e) => setMinSalary(Number(e.target.value))}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[var(--brand)] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              >
                <option value={0}>Mọi mức lương</option>
                <option value={15000000}>Từ 15 triệu trở lên</option>
                <option value={20000000}>Từ 20 triệu trở lên</option>
                <option value={30000000}>Từ 30 triệu trở lên</option>
                <option value={40000000}>Từ 40 triệu trở lên</option>
              </select>
            </div>
          </div>
        </aside>

        {/* Job Results */}
        <div className="lg:col-span-9">
          <div className="mb-4 flex items-center justify-between">
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Hiển thị <span className="font-semibold text-slate-900 dark:text-white tabular-nums">{filtered.length}</span> vị trí đang mở tuyển
            </p>
          </div>

          {loading ? (
            <div className="space-y-4">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-36 animate-pulse rounded-xl border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-900" />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white px-6 py-16 text-center dark:border-slate-800 dark:bg-slate-900">
              <p className="text-base font-semibold text-slate-900 dark:text-white">
                Không có việc làm nào khớp với bộ lọc
              </p>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Vui lòng điều chỉnh từ khóa hoặc chọn lại phòng ban khác.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {filtered.map((job) => (
                <article
                  key={job.id}
                  onClick={() => handleCardOpen(job)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleCardOpen(job);
                    }
                  }}
                  className={`card-zoom group overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm hover:border-[var(--brand-border)] hover:shadow-xl dark:border-slate-800 dark:bg-slate-900 cursor-pointer focus:outline-none focus:ring-2 focus:ring-[var(--brand)]/30 ${
                    bouncingJobId === job.id ? 'card-click-bounce' : ''
                  }`}
                >
                  <div className="flex flex-col sm:flex-row">
                    <div className="relative h-44 w-full shrink-0 overflow-hidden bg-slate-200 sm:h-auto sm:w-56 dark:bg-slate-800">
                      <img
                        src={ROLE_IMAGES[job.category]}
                        alt={`${CATEGORY_LABELS[job.category]} - ${job.title}`}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    </div>

                    <div className="flex flex-1 flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          {job.code} · {CATEGORY_LABELS[job.category]} · Tuyển {job.headcount}
                        </p>
                        <h3 className="mt-1.5 text-left text-lg font-bold text-slate-900 group-hover:text-[var(--brand-text)] dark:text-white transition-colors">
                          {job.title}
                        </h3>
                        <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                          {job.description}
                        </p>
                        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
                          <span className="inline-flex items-center gap-1.5 font-bold text-[var(--brand-text)] tabular-nums">
                            <Banknote className="h-4 w-4" />
                            {job.salaryDisplay}
                          </span>
                          <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300">
                            <Laptop className="h-3.5 w-3.5 text-[var(--brand-text)]" />
                            {job.workMode || 'Offline'}
                          </span>
                          <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-400">
                            <MapPin className="h-3.5 w-3.5" />
                            {job.location}
                          </span>
                          <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400 tabular-nums">
                            <Calendar className="h-3.5 w-3.5" />
                            Hạn: {formatDateVi(job.deadline)}
                          </span>
                        </div>
                      </div>

                      <div className="flex sm:flex-col items-center sm:items-stretch gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onApplyJob(job);
                          }}
                          className="btn-bounce flex-1 sm:flex-none rounded-lg bg-[var(--brand)] px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[var(--brand-hover)] whitespace-nowrap cursor-pointer"
                        >
                          Ứng tuyển
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleCardOpen(job);
                          }}
                          className="btn-bounce flex-1 sm:flex-none rounded-lg border border-slate-300 px-5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                        >
                          Xem chi tiết
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
