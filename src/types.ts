export type UserRole = 'ADMIN' | 'HR' | 'CANDIDATE';
export type UserStatus = 'ACTIVE' | 'LOCKED';
export type JobCategory = 'HR' | 'SALE' | 'TELESALE' | 'SEO' | 'IT';
export type JobStatus = 'OPEN' | 'PAUSED' | 'CLOSED';
export type ApplicationStatus = 'NEW' | 'SCREENING' | 'INTERVIEW' | 'OFFER' | 'HIRED' | 'REJECTED';
export type InterviewMode = 'Trực tiếp' | 'Trực tuyến';
export type InterviewStatus = 'SCHEDULED' | 'COMPLETED' | 'CANCELLED' | 'NO_SHOW';
export type InterviewResult = 'PENDING' | 'PASSED' | 'FAILED';
export type AccentKey = 'blue' | 'navy' | 'cyan' | 'indigo' | 'emerald' | 'slate';

export interface User {
  id: string;
  username: string;
  fullName: string;
  phone: string;
  email: string;
  telegramPhone?: string;
  telegramUsername?: string;
  role: UserRole;
  status: UserStatus;
  assignedZones?: string;
  createdAt: string;
}

export interface Job {
  id: string;
  code: string;
  title: string;
  category: JobCategory;
  location: string;
  employmentType: string;
  experience: string;
  salaryMin: number;
  salaryMax: number;
  salaryDisplay: string;
  probationSalary?: string;
  officialSalary?: string;
  commissionBonus?: string;
  workShift?: string;
  daysOffPerMonth?: string;
  workMode?: string;
  headcount: number;
  deadline: string;
  description: string;
  requirements: string;
  benefits: string;
  status: JobStatus;
  isFeatured: boolean;
  applicationCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ApplicationLog {
  id: string;
  oldStatus: ApplicationStatus | null;
  newStatus: ApplicationStatus;
  note: string;
  changedByName?: string;
  createdAt: string;
}

export interface Interview {
  id: string;
  applicationId: string;
  trackingCode: string;
  candidateName: string;
  candidatePhone: string;
  jobTitle: string;
  jobCategory: JobCategory | string;
  roundName: string;
  scheduledAt: string;
  durationMinutes: number;
  mode: InterviewMode;
  locationOrLink: string;
  interviewerName: string;
  notes: string;
  status: InterviewStatus;
  result: InterviewResult;
  createdAt: string;
  updatedAt: string;
}

export interface Application {
  id: string;
  trackingCode: string;
  jobId: string;
  jobTitle: string;
  jobCode: string;
  jobCategory: JobCategory | string;
  jobLocation: string;
  userId: string | null;
  fullName: string;
  dateOfBirth?: string;
  phone: string;
  telegramUsername?: string;
  email: string;
  experienceSummary: string;
  expectedSalary: string;
  coverLetter: string;
  cvUrl: string;
  cvFileName: string;
  hasUploadedCv: boolean;
  status: ApplicationStatus;
  adminNote: string;
  createdAt: string;
  updatedAt: string;
  logs?: ApplicationLog[];
  interviews?: Interview[];
}

export interface TrackedApplication {
  trackingCode: string;
  fullName: string;
  jobTitle: string;
  jobCategory: string;
  jobLocation: string;
  status: ApplicationStatus;
  createdAt: string;
  updatedAt: string;
  logs: ApplicationLog[];
  interviews: {
    roundName: string;
    scheduledAt: string;
    durationMinutes: number;
    mode: string;
    locationOrLink: string;
    status: InterviewStatus;
    result: InterviewResult;
  }[];
}

export interface SiteSettings {
  companyName: string;
  heroHeadline: string;
  heroSubtitle: string;
  hotline: string;
  contactEmail: string;
  address: string;
  workingHours: string;
  defaultAccent: AccentKey;
  kpiTargets: {
    monthlyCvTarget: number;
    monthlyInterviewTarget: number;
    monthlyHiredTarget: number;
    targetConversionRate: number;
  };
  benefits: { title: string; description: string }[];
}

export interface DashboardStats {
  totals: {
    openJobs: number;
    openHeadcount: number;
    totalCvs: number;
    newCvs: number;
    screeningCvs: number;
    interviewStageCvs: number;
    offerCvs: number;
    hiredCount: number;
    rejectedCount: number;
    totalInterviews: number;
    upcomingInterviews: number;
    passedInterviews: number;
    candidateUsers: number;
    conversionRate: number;
  };
  kpiTargets: {
    monthlyCvTarget: number;
    monthlyInterviewTarget: number;
    monthlyHiredTarget: number;
    targetConversionRate: number;
  };
  byCategory: {
    category: JobCategory;
    jobsCount: number;
    cvCount: number;
    interviewCount: number;
    offerCount: number;
    hiredCount: number;
  }[];
  monthlyTrend: {
    month: string;
    cvCount: number;
    hiredCount: number;
    interviewCount: number;
  }[];
  upcomingInterviews: Interview[];
  recentApplications: Application[];
}

export const JOB_CATEGORIES: JobCategory[] = ['HR', 'SALE', 'TELESALE', 'SEO', 'IT'];

export const ROLE_IMAGES: Record<JobCategory, string> = {
  HR: '/src/assets/images/role_hr_recruiter_1798022008512.jpg',
  SALE: '/src/assets/images/role_sale_business_1798022007229.jpg',
  TELESALE: '/src/assets/images/role_telesale_headset_1798022007997.jpg',
  SEO: '/src/assets/images/role_seo_analyst_1798022007110.jpg',
  IT: '/src/assets/images/role_it_developer_1798022008121.jpg',
};

export const INTRO_MASCOT_IMG = '/src/assets/images/cnd_intro_mascot_1798022008070.jpg';

export const CATEGORY_LABELS: Record<JobCategory, string> = {
  HR: 'Nhân sự (HR)',
  SALE: 'Kinh doanh (SALE)',
  TELESALE: 'Tư vấn (TELESALE)',
  SEO: 'Marketing (SEO)',
  IT: 'Công nghệ (IT)',
};

export const APP_STATUS_META: Record<ApplicationStatus, { label: string; colorClass: string; step: number }> = {
  NEW: { label: 'Mới nộp', colorClass: 'text-sky-700 dark:text-sky-300', step: 1 },
  SCREENING: { label: 'Đang sàng lọc', colorClass: 'text-indigo-700 dark:text-indigo-300', step: 2 },
  INTERVIEW: { label: 'Hẹn phỏng vấn', colorClass: 'text-amber-700 dark:text-amber-300', step: 3 },
  OFFER: { label: 'Mời nhận việc', colorClass: 'text-violet-700 dark:text-violet-300', step: 4 },
  HIRED: { label: 'Đã nhận việc', colorClass: 'text-emerald-700 dark:text-emerald-300', step: 5 },
  REJECTED: { label: 'Từ chối', colorClass: 'text-rose-700 dark:text-rose-300', step: 0 },
};

export const JOB_STATUS_LABELS: Record<JobStatus, { label: string; colorClass: string }> = {
  OPEN: { label: 'Đang tuyển', colorClass: 'text-emerald-700 dark:text-emerald-400' },
  PAUSED: { label: 'Tạm dừng', colorClass: 'text-amber-700 dark:text-amber-400' },
  CLOSED: { label: 'Đã đóng', colorClass: 'text-slate-500 dark:text-slate-400' },
};

export const INTERVIEW_STATUS_LABELS: Record<InterviewStatus, string> = {
  SCHEDULED: 'Đã xếp lịch',
  COMPLETED: 'Hoàn tất',
  CANCELLED: 'Đã hủy',
  NO_SHOW: 'Vắng mặt',
};

export const INTERVIEW_RESULT_LABELS: Record<InterviewResult, { label: string; colorClass: string }> = {
  PENDING: { label: 'Chờ đánh giá', colorClass: 'text-slate-600 dark:text-slate-400' },
  PASSED: { label: 'Đạt', colorClass: 'text-emerald-700 dark:text-emerald-400' },
  FAILED: { label: 'Không đạt', colorClass: 'text-rose-700 dark:text-rose-400' },
};

export const ROLE_LABELS: Record<UserRole, string> = {
  ADMIN: 'Quản trị viên',
  HR: 'Nhân sự (HR)',
  CANDIDATE: 'Ứng viên',
};

export function formatDateTimeVi(iso: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDateVi(iso: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

// ==================== NEW LOBBY / ZONE / CANDIDATE PROFILE TYPES ====================

export type ZoneAvatarKey = 'hr' | 'sale' | 'seo' | 'telesale' | 'it';
export type CurrencyMode = 'USDT' | 'VND';
export type ProfileStatus = 'NEW' | 'REVIEWING' | 'INTERVIEW' | 'PASSED' | 'HIRED' | 'REJECTED';

export interface PortalConfig {
  usdtToVndRate: number;
  recruiterUsername: string;
  updatedAt: string;
}

export interface RecruitmentZone {
  id: string;
  code: string;
  name: string;
  shortSubtitle: string;
  avatarKey: ZoneAvatarKey | string;
  sortOrder: number;
  isPrimaryGrid: boolean;
  ageRequirement: string;
  baseSalaryUsdt: number;
  baseSalaryNote: string;
  bonusUsdt: number;
  bonusText: string;
  allowanceUsdt: number;
  allowanceText: string;
  daysOff: string;
  offSchedule: string;
  requirements: string;
  description: string;
  isActive: boolean;
  profileCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface WorkExperienceItem {
  timeRange: string;
  companyName: string;
  position: string;
  workLocation: string;
  leaveReason: string;
}

export interface CandidateProfile {
  id: string;
  trackingCode: string;
  userId: string | null;
  zoneId: string | null;
  zoneCode: string;
  interviewPosition: string;
  recruiterUsername: string;
  vietnameseName: string;
  englishName: string;
  dateOfBirth: string;
  knowsChinese: string;
  experiences: WorkExperienceItem[];
  recentAchievement: string;
  supervisorExperience: string;
  supervisorKpi: string;
  avgMonthlyHires: string;
  peakMonthlyHires: string;
  strengths: string;
  hasTiktokChannel: string;
  hasTelegramChannel: string;
  availableStartDate: string;
  hrConsultedQh88Kpi: string;
  understandsQh88Kpi: string;
  currentLocation: string;
  interviewDate: string;
  candidateSource: string;
  phone: string;
  telegramUsername: string;
  portraitFileName: string;
  hasPortrait: boolean;
  status: ProfileStatus;
  adminNote: string;
  createdAt: string;
  updatedAt: string;
}

export const LOBBY_HERO_IMAGE = '/src/assets/images/lobby_hero_robots_3d_1798033953752.jpg';

export const ZONE_AVATARS: Record<ZoneAvatarKey, string> = {
  hr: '/src/assets/images/zone_hr_online_3d_1798033952328.jpg',
  sale: '/src/assets/images/zone_sale_online_3d_1798033952213.jpg',
  seo: '/src/assets/images/zone_seo_online_3d_1798033952036.jpg',
  telesale: '/src/assets/images/zone_telesale_online_3d_1798033952504.jpg',
  it: '/src/assets/images/zone_it_tech_3d_1798033952552.jpg',
};

export const ZONE_AVATAR_OPTIONS: { key: ZoneAvatarKey; label: string }[] = [
  { key: 'hr', label: 'Robot & Chuyên viên HR' },
  { key: 'sale', label: 'Robot & Chiến lược Sale' },
  { key: 'seo', label: 'Robot Phân tích SEO' },
  { key: 'telesale', label: 'Robot Tai nghe Telesale' },
  { key: 'it', label: 'Robot Kỹ thuật IT' },
];

export function getZoneAvatarUrl(key: string): string {
  return ZONE_AVATARS[key as ZoneAvatarKey] || ZONE_AVATARS.hr;
}

export const PROFILE_STATUS_META: Record<ProfileStatus, { label: string; colorClass: string; step: number }> = {
  NEW: { label: 'Mới gửi', colorClass: 'text-sky-700 dark:text-sky-300', step: 1 },
  REVIEWING: { label: 'Đang xem xét', colorClass: 'text-indigo-700 dark:text-indigo-300', step: 2 },
  INTERVIEW: { label: 'Hẹn phỏng vấn', colorClass: 'text-amber-700 dark:text-amber-300', step: 3 },
  PASSED: { label: 'Đậu phỏng vấn', colorClass: 'text-cyan-700 dark:text-cyan-300', step: 4 },
  HIRED: { label: 'Đã nhận việc', colorClass: 'text-emerald-700 dark:text-emerald-300', step: 5 },
  REJECTED: { label: 'Từ chối', colorClass: 'text-rose-700 dark:text-rose-300', step: 0 },
};

export function formatUsdt(amount: number): string {
  if (!Number.isFinite(amount)) return '0 USDT';
  return `${new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(amount)} USDT`;
}

export function formatVnd(amountUsdt: number, rate: number): string {
  const safeRate = rate > 0 ? rate : 25500;
  const vnd = Math.round(amountUsdt * safeRate);
  return `${new Intl.NumberFormat('vi-VN').format(vnd)} VND`;
}

export function formatCurrencyAmount(amountUsdt: number, currency: CurrencyMode, rate: number): string {
  return currency === 'VND' ? formatVnd(amountUsdt, rate) : formatUsdt(amountUsdt);
}
