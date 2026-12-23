import { useMemo, useState } from 'react';
import { ArrowRight, Banknote, Building2, Calendar, Laptop, MapPin, Phone, Search, Mail, Clock } from 'lucide-react';
import { CATEGORY_LABELS, JOB_CATEGORIES, ROLE_IMAGES, formatDateVi, type Job, type JobCategory, type SiteSettings } from '../types';

const HERO_IMG = '/src/assets/images/hero_office_cnd_1798019853558.jpg';
const CULTURE_IMG = '/src/assets/images/culture_team_collab_1798019851024.jpg';
const IT_SEO_IMG = '/src/assets/images/workspace_it_seo_1798019852808.jpg';
const SALES_HR_IMG = '/src/assets/images/workspace_sales_hr_1798019853517.jpg';

interface HomePageProps {
  jobs: Job[];
  settings: SiteSettings | null;
  loading: boolean;
  onViewJob: (job: Job) => void;
  onApplyJob: (job: Job) => void;
  onExploreJobs: (category?: JobCategory | 'ALL') => void;
  onGoTrack: () => void;
}

export function HomePage({
  jobs,
  settings,
  loading,
  onViewJob,
  onApplyJob,
  onExploreJobs,
  onGoTrack,
}: HomePageProps) {
  const [selectedCategory, setSelectedCategory] = useState<'ALL' | JobCategory>('ALL');
  const [keyword, setKeyword] = useState('');
  const [bouncingJobId, setBouncingJobId] = useState<string | null>(null);

  const handleCardOpen = (job: Job) => {
    setBouncingJobId(job.id);
    onViewJob(job);
    window.setTimeout(() => setBouncingJobId((prev) => (prev === job.id ? null : prev)), 220);
  };

  const totalHeadcount = useMemo(
    () => jobs.reduce((sum, j) => sum + j.headcount, 0),
    [jobs]
  );

  const filteredJobs = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    return jobs.filter((j) => {
      if (selectedCategory !== 'ALL' && j.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        j.title.toLowerCase().includes(q) ||
        j.location.toLowerCase().includes(q) ||
        j.category.toLowerCase().includes(q) ||
        j.salaryDisplay.toLowerCase().includes(q)
      );
    });
  }, [jobs, selectedCategory, keyword]);

  const categoryCounts = useMemo(() => {
    const map: Record<string, number> = { ALL: jobs.length };
    for (const c of JOB_CATEGORIES) map[c] = 0;
    for (const j of jobs) map[j.category] = (map[j.category] || 0) + 1;
    return map;
  }, [jobs]);

  const benefits = settings?.benefits || [
    { title: 'Thu nhập & Thưởng hiệu suất', description: 'Lương cứng cạnh tranh, xét tăng lương 2 lần/năm, thưởng nóng theo KPI và lương tháng 13 cam kết.' },
    { title: 'Bảo hiểm & Sức khỏe', description: 'Đóng đầy đủ BHXH/BHYT theo luật, gói bảo hiểm sức khỏe nâng cao và khám tổng quát định kỳ hằng năm.' },
    { title: 'Đào tạo & Lộ trình rõ ràng', description: 'Chương trình kèm cặp 1-1 trong 60 ngày đầu, ngân sách khóa học chuyên môn và cơ hội lên quản lý sau 12 tháng.' },
    { title: 'Môi trường hiện đại', description: 'Trang thiết bị làm việc tiêu chuẩn cao, khu vực nghỉ trưa, cà phê miễn phí và hoạt động team building quý.' },
  ];

  const headline = settings?.heroHeadline || 'Xây dựng sự nghiệp bền vững cùng đội ngũ CND';
  const subtitle = settings?.heroSubtitle || 'Chúng tôi tuyển dụng nhân tài thực chiến ở 5 khối trọng điểm: HR, SALE, TELESALE, SEO và IT với lộ trình thăng tiến minh bạch và chế độ đãi ngộ cạnh tranh.';

  return (
    <div className="bg-white dark:bg-slate-950 animate-page-in">
      {/* Hero Section: Asymmetric 2-column split with matched height */}
      <section className="border-b border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-950">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8 lg:py-20">
          <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12">
            <div className="flex flex-col justify-center lg:col-span-6">
              <p className="text-xs font-semibold tracking-wide text-[var(--brand-text)]">
                Cổng tuyển dụng chính thức HR - CND
              </p>
              <h1
                className="mt-3 text-balance font-extrabold tracking-tight text-slate-900 dark:text-white"
                style={{ fontSize: 'clamp(2.15rem, 3.8vw, 3.4rem)', lineHeight: 1.12 }}
              >
                {headline}
              </h1>
              <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600 dark:text-slate-300">
                {subtitle}
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onExploreJobs('ALL')}
                  className="btn-bounce cta-blue-shadow inline-flex items-center gap-2 rounded-lg bg-[var(--brand)] px-6 py-3 text-sm font-semibold text-white hover:bg-[var(--brand-hover)] cursor-pointer"
                >
                  Xem vị trí đang tuyển
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={onGoTrack}
                  className="btn-bounce inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Tra cứu trạng thái CV
                </button>
              </div>
            </div>

            <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-br from-blue-900 to-slate-900 dark:border-slate-800 lg:col-span-6 min-h-[280px] sm:min-h-[360px]">
              <img
                src={HERO_IMG}
                alt="Văn phòng làm việc hiện đại của HR - CND"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/65 via-slate-950/15 to-transparent" />
              <div className="absolute bottom-5 left-5 right-5 text-white">
                <p className="text-sm font-semibold">Văn phòng TP. Hồ Chí Minh & Hà Nội</p>
                <p className="mt-0.5 text-xs text-slate-200">
                  Môi trường chuyên nghiệp · Cơ hội làm việc trực tiếp hoặc Hybrid
                </p>
              </div>
            </div>
          </div>

          {/* Full-width 4-column Key Hiring Strip */}
          <div className="mt-10 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 dark:border-slate-800 dark:bg-slate-800 md:grid-cols-4">
            <div className="bg-white p-5 dark:bg-slate-900">
              <p className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">{jobs.length}</p>
              <p className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">Vị trí đang mở tuyển</p>
            </div>
            <div className="bg-white p-5 dark:bg-slate-900">
              <p className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">{totalHeadcount}</p>
              <p className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">Chỉ tiêu nhân sự cần tuyển</p>
            </div>
            <div className="bg-white p-5 dark:bg-slate-900">
              <p className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">5 khối</p>
              <p className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">HR · SALE · TELESALE · SEO · IT</p>
            </div>
            <div className="bg-white p-5 dark:bg-slate-900">
              <p className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">24 – 48h</p>
              <p className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">Thời gian phản hồi hồ sơ CV</p>
            </div>
          </div>
        </div>
      </section>

      {/* Open Positions Section */}
      <section id="open-jobs" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
              Vị trí đang tuyển dụng
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              Chọn danh mục phù hợp hoặc nhập từ khóa để tìm nhanh công việc và mức lương mong muốn.
            </p>
          </div>

          <div className="relative w-full lg:w-80">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="Tìm vị trí, kỹ năng, khu vực..."
              className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-900 focus:border-[var(--brand)] focus:outline-none focus:ring-2 focus:ring-[var(--brand)]/20 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>
        </div>

        {/* Category Segmented Tabs */}
        <div className="mt-8 flex items-center gap-1.5 overflow-x-auto pb-2">
          <button
            type="button"
            onClick={() => setSelectedCategory('ALL')}
            className={`whitespace-nowrap shrink-0 rounded-lg px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
              selectedCategory === 'ALL'
                ? 'bg-[var(--brand)] text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            Tất cả ({categoryCounts.ALL})
          </button>
          {JOB_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`whitespace-nowrap shrink-0 rounded-lg px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                selectedCategory === cat
                  ? 'bg-[var(--brand)] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              {cat} ({categoryCounts[cat] || 0})
            </button>
          ))}
        </div>

        {loading ? (
          <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-44 animate-pulse rounded-xl border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-900" />
            ))}
          </div>
        ) : filteredJobs.length === 0 ? (
          <div className="mt-8 rounded-xl border border-slate-200 bg-slate-50 px-6 py-14 text-center dark:border-slate-800 dark:bg-slate-900">
            <p className="text-base font-semibold text-slate-900 dark:text-white">
              Chưa tìm thấy vị trí phù hợp
            </p>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Thử bỏ bộ lọc hoặc tìm kiếm với từ khóa khác.
            </p>
            <button
              type="button"
              onClick={() => { setSelectedCategory('ALL'); setKeyword(''); }}
              className="mt-4 rounded-lg bg-[var(--brand)] px-4 py-2 text-sm font-semibold text-white cursor-pointer"
            >
              Xem tất cả vị trí
            </button>
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {filteredJobs.map((job) => (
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
                className={`card-zoom group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm hover:border-[var(--brand-border)] hover:shadow-xl dark:border-slate-800 dark:bg-slate-900 cursor-pointer focus:outline-none focus:ring-2 focus:ring-[var(--brand)]/30 ${
                  bouncingJobId === job.id ? 'card-click-bounce' : ''
                }`}
              >
                <div className="relative block h-48 w-full overflow-hidden bg-slate-200 text-left dark:bg-slate-800">
                  <img
                    src={ROLE_IMAGES[job.category]}
                    alt={`${CATEGORY_LABELS[job.category]} - ${job.title}`}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/20 to-transparent" />
                  <p className="absolute bottom-3 left-4 right-4 flex items-center justify-between gap-2 text-xs font-semibold text-white">
                    <span>{CATEGORY_LABELS[job.category]}</span>
                    <span className="font-mono text-[11px] text-sky-200">{job.code}</span>
                  </p>
                </div>

                <div className="flex flex-1 flex-col justify-between p-5">
                  <div>
                    <h3 className="text-left text-base font-bold leading-snug text-slate-900 group-hover:text-[var(--brand-text)] dark:text-white transition-colors">
                      {job.title}
                    </h3>
                    <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                      {job.description}
                    </p>

                    <div className="mt-4 space-y-1.5 text-xs">
                      <p className="flex items-center gap-1.5 font-bold text-[var(--brand-text)] tabular-nums">
                        <Banknote className="h-4 w-4 shrink-0" />
                        {job.salaryDisplay}
                      </p>
                      <p className="flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300">
                        <Laptop className="h-3.5 w-3.5 shrink-0 text-[var(--brand-text)]" />
                        Hình thức: {job.workMode || 'Offline'}
                      </p>
                      <p className="flex items-center gap-1.5 text-slate-600 dark:text-slate-400">
                        <MapPin className="h-3.5 w-3.5 shrink-0" />
                        {job.location}
                      </p>
                    </div>
                  </div>

                  <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3.5 dark:border-slate-800">
                    <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      <Calendar className="h-3.5 w-3.5" />
                      {formatDateVi(job.deadline)}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleCardOpen(job);
                        }}
                        className="btn-bounce rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Chi tiết
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onApplyJob(job);
                        }}
                        className="btn-bounce rounded-lg bg-[var(--brand)] px-3.5 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-[var(--brand-hover)] whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Ứng tuyển
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Benefits & Culture Bento Section */}
      <section id="benefits" className="border-y border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900/40">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
              Phúc lợi & môi trường làm việc tại HR - CND
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              Chúng tôi xây dựng chính sách đãi ngộ minh bạch, gắn liền trực tiếp với năng lực thực thi và sự phát triển dài hạn của từng thành viên.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:col-span-7">
              {benefits.map((b, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
                >
                  <p className="font-mono text-xs font-semibold text-[var(--brand-text)] tabular-nums">
                    0{idx + 1}.
                  </p>
                  <h3 className="mt-2 text-base font-bold text-slate-900 dark:text-white">
                    {b.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                    {b.description}
                  </p>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-4 lg:col-span-5">
              <div className="col-span-2 overflow-hidden rounded-xl border border-slate-200 bg-slate-200 dark:border-slate-800 dark:bg-slate-800 aspect-[16/10]">
                <img
                  src={CULTURE_IMG}
                  alt="Đội ngũ nhân sự HR - CND thảo luận công việc"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-200 dark:border-slate-800 dark:bg-slate-800 aspect-[4/3]">
                <img
                  src={IT_SEO_IMG}
                  alt="Không gian làm việc khối IT và SEO"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-200 dark:border-slate-800 dark:bg-slate-800 aspect-[4/3]">
                <img
                  src={SALES_HR_IMG}
                  alt="Phòng phỏng vấn ứng viên chuyên nghiệp"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Recruitment Process */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
          Quy trình tuyển dụng minh bạch
        </h2>
        <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { step: '01', title: 'Nộp hồ sơ trực tuyến', desc: 'Chọn vị trí, tải CV PDF/DOCX hoặc gửi link hồ sơ. Hệ thống cấp mã tra cứu ngay lập tức.' },
            { step: '02', title: 'Sàng lọc hồ sơ (24–48h)', desc: 'Bộ phận HR đánh giá mức độ phù hợp và cập nhật trạng thái trực tiếp trên cổng ứng viên.' },
            { step: '03', title: 'Phỏng vấn chuyên môn', desc: 'Trao đổi trực tiếp tại văn phòng hoặc trực tuyến cùng Quản lý bộ phận về kinh nghiệm và mục tiêu.' },
            { step: '04', title: 'Thư mời & Nhận việc', desc: 'Thống nhất thu nhập, phúc lợi chi tiết và hỗ trợ hội nhập trong 60 ngày đầu.' },
          ].map((item) => (
            <div key={item.step} className="border-t border-slate-200 pt-5 dark:border-slate-800">
              <p className="font-mono text-sm font-semibold text-[var(--brand-text)] tabular-nums">{item.step}.</p>
              <h3 className="mt-2 text-base font-bold text-slate-900 dark:text-white">{item.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Quiet Corporate Footer */}
      <footer className="border-t border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-8 md:grid-cols-3">
            <div>
              <p className="text-lg font-extrabold tracking-tight text-[var(--brand-text)]">
                TUYỂN DỤNG HR - CND
              </p>
              <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                Hệ thống tuyển dụng trực tuyến cho các khối HR, SALE, TELESALE, SEO và IT.
              </p>
            </div>

            <div className="space-y-2 text-sm text-slate-600 dark:text-slate-400">
              <p className="font-semibold text-slate-900 dark:text-white">Thông tin liên hệ</p>
              <p className="flex items-start gap-2">
                <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                <span>{settings?.address || 'Tầng 12, Tòa nhà CND Tower, 128 Nguyễn Thị Minh Khai, Quận 3, TP.HCM'}</span>
              </p>
              <p className="flex items-center gap-2 tabular-nums">
                <Phone className="h-4 w-4 shrink-0 text-slate-400" />
                <span>{settings?.hotline || '028 7300 8866'}</span>
              </p>
              <p className="flex items-center gap-2">
                <Mail className="h-4 w-4 shrink-0 text-slate-400" />
                <span>{settings?.contactEmail || 'tuyendung@hr-cnd.vn'}</span>
              </p>
              <p className="flex items-center gap-2">
                <Clock className="h-4 w-4 shrink-0 text-slate-400" />
                <span>{settings?.workingHours || 'Thứ 2 – Thứ 6 (08:30 – 17:30)'}</span>
              </p>
            </div>

            <div className="space-y-2 text-sm">
              <p className="font-semibold text-slate-900 dark:text-white">Danh mục tuyển dụng</p>
              <div className="flex flex-wrap gap-x-4 gap-y-2 text-slate-600 dark:text-slate-400">
                {JOB_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => onExploreJobs(cat)}
                    className="hover:text-[var(--brand-text)] transition-colors cursor-pointer"
                  >
                    {cat}
                  </button>
                ))}
              </div>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={onGoTrack}
                  className="text-sm font-medium text-[var(--brand-text)] hover:underline cursor-pointer"
                >
                  Tra cứu mã hồ sơ ứng tuyển
                </button>
              </div>
            </div>
          </div>

          <div className="mt-10 border-t border-slate-200 pt-6 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-500">
            © {new Date().getFullYear()} HR - CND. Bảo lưu mọi quyền.
          </div>
        </div>
      </footer>
    </div>
  );
}
