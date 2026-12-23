import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Briefcase,
  Camera,
  CheckCircle2,
  Lock,
  Plus,
  Send,
  Trash2,
  Upload,
} from 'lucide-react';
import { apiRequest } from '../api';
import { useAuth } from '../contexts/AuthContext';
import { notifyDataSync } from '../utils/sync';
import {
  formatDateTimeVi,
  type PortalConfig,
  type RecruitmentZone,
  type WorkExperienceItem,
} from '../types';

interface CandidateFormPageProps {
  zones: RecruitmentZone[];
  portalConfig: PortalConfig;
  defaultZone?: RecruitmentZone | null;
  onBack: () => void;
  onGoMyProfiles: () => void;
}

interface SubmitSuccess {
  trackingCode: string;
  vietnameseName: string;
  interviewPosition: string;
  recruiterUsername: string;
  createdAt: string;
  portraitPreviewUrl: string;
}

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_EXT_RE = /\.(jpe?g|png|webp)$/i;
const MAX_PORTRAIT_BYTES = 5 * 1024 * 1024;

function createEmptyExperience(): WorkExperienceItem {
  return {
    timeRange: '',
    companyName: '',
    position: '',
    workLocation: '',
    leaveReason: '',
  };
}

export function CandidateFormPage({
  zones,
  portalConfig,
  defaultZone,
  onBack,
  onGoMyProfiles,
}: CandidateFormPageProps) {
  const { user } = useAuth();
  const activeZones = zones.filter((z) => z.isActive);
  const initialPosition = defaultZone?.name || activeZones.find((z) => z.name.toUpperCase() === 'HR ONLINE')?.name || activeZones[0]?.name || 'HR ONLINE';

  // Form fields
  const [vietnameseName, setVietnameseName] = useState('');
  const [englishName, setEnglishName] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [interviewPosition, setInterviewPosition] = useState(initialPosition);
  const [knowsChinese, setKnowsChinese] = useState('Không');
  const [experiences, setExperiences] = useState<WorkExperienceItem[]>([createEmptyExperience()]);

  const [recentAchievement, setRecentAchievement] = useState('');
  const [supervisorExperience, setSupervisorExperience] = useState('');
  const [supervisorKpi, setSupervisorKpi] = useState('');
  const [avgMonthlyHires, setAvgMonthlyHires] = useState('');
  const [peakMonthlyHires, setPeakMonthlyHires] = useState('');
  const [strengths, setStrengths] = useState('');
  const [hasTiktokChannel, setHasTiktokChannel] = useState('');
  const [hasTelegramChannel, setHasTelegramChannel] = useState('');
  const [availableStartDate, setAvailableStartDate] = useState('');
  const [hrConsultedQh88Kpi, setHrConsultedQh88Kpi] = useState('Chưa tư vấn');
  const [understandsQh88Kpi, setUnderstandsQh88Kpi] = useState('Chưa nắm rõ');

  const [currentLocation, setCurrentLocation] = useState('');
  const [interviewDate, setInterviewDate] = useState('');
  const [candidateSource, setCandidateSource] = useState('');
  const [phone, setPhone] = useState(user?.telegramPhone || user?.phone || '');
  const [telegramUsername, setTelegramUsername] = useState(user?.telegramUsername || '');

  // Portrait upload state
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [portraitFile, setPortraitFile] = useState<File | null>(null);
  const [portraitPreviewUrl, setPortraitPreviewUrl] = useState<string>('');
  const [portraitError, setPortraitError] = useState('');

  // Submit state
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState<SubmitSuccess | null>(null);

  useEffect(() => {
    if (defaultZone?.name) {
      setInterviewPosition(defaultZone.name);
    }
  }, [defaultZone]);

  useEffect(() => {
    return () => {
      if (portraitPreviewUrl) {
        URL.revokeObjectURL(portraitPreviewUrl);
      }
    };
  }, [portraitPreviewUrl]);

  const handlePortraitSelect = (file: File | null) => {
    setPortraitError('');
    if (!file) return;
    const validType = ALLOWED_TYPES.has(file.type) || ALLOWED_EXT_RE.test(file.name);
    if (!validType) {
      setPortraitError('Chỉ hỗ trợ ảnh JPG, PNG hoặc WEBP.');
      return;
    }
    if (file.size > MAX_PORTRAIT_BYTES) {
      setPortraitError('Dung lượng ảnh tối đa là 5 MB.');
      return;
    }
    if (portraitPreviewUrl) {
      URL.revokeObjectURL(portraitPreviewUrl);
    }
    setPortraitFile(file);
    setPortraitPreviewUrl(URL.createObjectURL(file));
  };

  const handleRemovePortrait = () => {
    if (portraitPreviewUrl) {
      URL.revokeObjectURL(portraitPreviewUrl);
    }
    setPortraitFile(null);
    setPortraitPreviewUrl('');
    setPortraitError('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const updateExperience = (idx: number, key: keyof WorkExperienceItem, value: string) => {
    setExperiences((prev) => prev.map((item, i) => (i === idx ? { ...item, [key]: value } : item)));
  };

  const handleAddExperience = () => {
    setExperiences((prev) => [...prev, createEmptyExperience()]);
  };

  const handleRemoveExperience = (idx: number) => {
    setExperiences((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setPortraitError('');

    if (!vietnameseName.trim() || vietnameseName.trim().length < 2) {
      setError('Vui lòng nhập Tên tiếng Việt của ứng viên.');
      return;
    }
    if (!dateOfBirth.trim()) {
      setError('Vui lòng chọn hoặc nhập Ngày/Tháng/Năm sinh.');
      return;
    }
    if (!currentLocation.trim()) {
      setError('Vui lòng nhập nơi ở hiện tại.');
      return;
    }
    if (!interviewDate.trim()) {
      setError('Vui lòng chọn ngày phỏng vấn.');
      return;
    }
    if (!candidateSource.trim()) {
      setError('Vui lòng nhập nguồn ứng viên (Ví dụ: QC, spam, CTV...).');
      return;
    }
    if (!portraitFile) {
      setPortraitError('Ảnh chân dung ứng viên là bắt buộc (JPG, PNG hoặc WEBP).');
      setError('Vui lòng tải lên ảnh chân dung trước khi gửi hồ sơ.');
      return;
    }

    const cleanedExperiences = experiences.filter(
      (ex) => ex.timeRange.trim() || ex.companyName.trim() || ex.position.trim() || ex.workLocation.trim() || ex.leaveReason.trim()
    );

    const matchedZone = activeZones.find((z) => z.name.toUpperCase() === interviewPosition.toUpperCase());

    const formData = new FormData();
    formData.append('vietnameseName', vietnameseName.trim().toLocaleUpperCase('vi-VN'));
    formData.append('englishName', englishName.trim());
    formData.append('dateOfBirth', dateOfBirth.trim());
    formData.append('interviewPosition', interviewPosition);
    formData.append('zoneId', matchedZone?.id || '');
    formData.append('knowsChinese', knowsChinese);
    formData.append('experiencesJson', JSON.stringify(cleanedExperiences));
    formData.append('recentAchievement', recentAchievement.trim());
    formData.append('supervisorExperience', supervisorExperience.trim());
    formData.append('supervisorKpi', supervisorKpi.trim());
    formData.append('avgMonthlyHires', avgMonthlyHires.trim());
    formData.append('peakMonthlyHires', peakMonthlyHires.trim());
    formData.append('strengths', strengths.trim());
    formData.append('hasTiktokChannel', hasTiktokChannel.trim());
    formData.append('hasTelegramChannel', hasTelegramChannel.trim());
    formData.append('availableStartDate', availableStartDate.trim());
    formData.append('hrConsultedQh88Kpi', hrConsultedQh88Kpi.trim());
    formData.append('understandsQh88Kpi', understandsQh88Kpi.trim());
    formData.append('currentLocation', currentLocation.trim());
    formData.append('interviewDate', interviewDate.trim());
    formData.append('candidateSource', candidateSource.trim());
    formData.append('phone', phone.trim());
    formData.append('telegramUsername', telegramUsername.trim());
    formData.append('portrait', portraitFile);

    setSubmitting(true);
    try {
      const res = await apiRequest<{
        id: string;
        trackingCode: string;
        vietnameseName: string;
        interviewPosition: string;
        recruiterUsername: string;
        createdAt: string;
      }>('/api/candidate-profiles', {
        method: 'POST',
        body: formData,
      });

      const snapshotUrl = URL.createObjectURL(portraitFile);
      setSuccess({
        trackingCode: res.trackingCode,
        vietnameseName: res.vietnameseName,
        interviewPosition: res.interviewPosition,
        recruiterUsername: res.recruiterUsername,
        createdAt: res.createdAt,
        portraitPreviewUrl: snapshotUrl,
      });
      notifyDataSync('profiles');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể gửi hồ sơ ứng viên. Vui lòng thử lại.');
    } finally {
      setSubmitting(false);
    }
  };

  if (success) {
    return (
      <div className="neon-lobby-bg min-h-[calc(100vh-4rem)] px-4 py-12 sm:px-6 lg:px-8">
        <div className="neon-outline-panel mx-auto max-w-2xl rounded-3xl bg-white/95 p-6 text-center shadow-2xl sm:p-10 dark:bg-[#0d2248]/95">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 dark:bg-emerald-950/70 dark:text-emerald-300">
            <CheckCircle2 className="h-9 w-9" />
          </div>
          <h1 className="mt-5 text-2xl font-extrabold tracking-tight text-[#0f2b5c] dark:text-white sm:text-3xl">
            Gửi hồ sơ ứng viên thành công
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-sky-100/85">
            Hồ sơ đã được lưu trữ vào hệ thống HR - CND cùng ảnh chân dung và gửi tới bộ phận tuyển dụng.
          </p>

          <div className="mt-6 flex flex-col items-center gap-5 rounded-2xl border border-sky-200 bg-sky-50/70 p-5 sm:flex-row sm:text-left dark:border-sky-800 dark:bg-sky-950/40">
            <img
              src={success.portraitPreviewUrl}
              alt={`Ảnh chân dung ${success.vietnameseName}`}
              className="h-28 w-24 shrink-0 rounded-xl border-2 border-sky-400 object-cover shadow"
            />
            <div className="space-y-1.5 text-sm">
              <p className="font-mono text-xs font-bold uppercase tracking-wider text-sky-700 dark:text-sky-300">
                Mã hồ sơ: {success.trackingCode}
              </p>
              <p className="text-lg font-extrabold text-[#0f2b5c] dark:text-white">
                {success.vietnameseName}
              </p>
              <p className="text-slate-700 dark:text-sky-100">
                Vị trí: <strong>{success.interviewPosition}</strong> · Nhà tuyển dụng: <strong>{success.recruiterUsername}</strong>
              </p>
              <p className="font-mono text-xs text-slate-500 dark:text-sky-300/80 tabular-nums">
                Thời gian gửi: {formatDateTimeVi(success.createdAt)}
              </p>
            </div>
          </div>

          <p className="mt-4 text-xs text-slate-500 dark:text-sky-200/75">
            Vui lòng lưu lại mã hồ sơ <span className="font-mono font-bold text-[#0f2b5c] dark:text-sky-200">{success.trackingCode}</span> để tra cứu tiến độ xét duyệt bất cứ lúc nào.
          </p>

          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onGoMyProfiles}
              className="neon-blue-btn rounded-2xl px-6 py-3 text-sm font-bold text-white cursor-pointer"
            >
              Xem trạng thái hồ sơ
            </button>
            <button
              type="button"
              onClick={onBack}
              className="rounded-2xl border border-sky-300 bg-white px-6 py-3 text-sm font-bold text-[#0f2b5c] hover:bg-sky-50 dark:border-sky-700 dark:bg-transparent dark:text-sky-200 dark:hover:bg-sky-900/40 cursor-pointer"
            >
              Về Sảnh tuyển dụng
            </button>
          </div>
        </div>
      </div>
    );
  }

  const positionOptions = Array.from(
    new Set([
      'HR ONLINE',
      ...activeZones.map((z) => z.name),
      ...(interviewPosition ? [interviewPosition] : []),
    ])
  );

  const inputClass =
    'mt-1.5 w-full rounded-xl border border-sky-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-400/30 dark:border-sky-800 dark:bg-[#091a38] dark:text-white dark:placeholder:text-slate-500';
  const labelClass = 'block text-xs font-bold text-[#0f2b5c] dark:text-sky-100';

  return (
    <div className="neon-lobby-bg min-h-[calc(100vh-4rem)] pb-20">
      <div className="mx-auto max-w-6xl px-4 pt-6 sm:px-6 lg:px-8 lg:pt-8 space-y-6">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 rounded-xl border border-sky-200 bg-white/90 px-4 py-2 text-xs font-bold text-[#0f2b5c] shadow-sm transition hover:border-sky-400 hover:bg-sky-50 dark:border-sky-800 dark:bg-[#0d2248] dark:text-sky-200 dark:hover:bg-sky-900/50 cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          Quay lại
        </button>

        {/* Top Recruiter Username Read-Only Banner */}
        <section className="neon-outline-panel flex flex-col gap-3 rounded-2xl bg-gradient-to-r from-[#0c234d] via-[#133875] to-[#0369a1] p-5 text-white sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-sky-300/40 bg-white/10">
              <Lock className="h-5 w-5 text-sky-300" />
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-200">
                Username nhà tuyển dụng (Khóa chỉnh sửa)
              </p>
              <p className="font-mono text-lg font-extrabold tracking-tight text-white">
                {portalConfig.recruiterUsername}
              </p>
            </div>
          </div>
          <p className="text-xs text-sky-100/85 sm:text-right max-w-xs">
            Username này do Admin thiết lập. Người dùng không thể thay đổi thông tin này.
          </p>
        </section>

        {/* Title Header */}
        <div className="text-center sm:text-left">
          <h1 className="text-2xl font-extrabold tracking-tight text-[#0f2b5c] dark:text-white sm:text-3xl">
            TÓM TẮT ỨNG VIÊN - HR CND
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-sky-200/80">
            Vui lòng điền đầy đủ thông tin chính xác và tải lên ảnh chân dung rõ mặt (JPG, PNG, WEBP).
          </p>
        </div>

        <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
          {/* Left Main Form Fields */}
          <div className="lg:col-span-8 space-y-6">
            {error && (
              <div className="rounded-2xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300">
                {error}
              </div>
            )}

            {/* Section A: Personal Info */}
            <div className="neon-outline-panel rounded-3xl bg-white/95 p-6 space-y-5 dark:bg-[#0d2248]/95">
              <h2 className="text-base font-extrabold text-[#0f2b5c] border-b border-sky-100 pb-3 dark:border-sky-800/60 dark:text-white">
                Thông tin cá nhân & Vị trí
              </h2>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className={labelClass}>
                    1. Tên tiếng Việt (Tự động IN HOA) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    required
                    value={vietnameseName}
                    onChange={(e) => setVietnameseName(e.target.value.toLocaleUpperCase('vi-VN'))}
                    placeholder="NGUYỄN VĂN A"
                    className={`${inputClass} uppercase font-bold tracking-wide`}
                  />
                </div>
                <div>
                  <label className={labelClass}>
                    2. Tên tiếng Anh (Tên công việc)
                  </label>
                  <input
                    value={englishName}
                    onChange={(e) => setEnglishName(e.target.value)}
                    placeholder="Ví dụ: Alex, Anna..."
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className={labelClass}>
                    3. Ngày/Tháng/Năm sinh <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={dateOfBirth}
                    onChange={(e) => setDateOfBirth(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>
                    4. Vị trí phỏng vấn <span className="text-rose-500">*</span>
                  </label>
                  <select
                    required
                    value={interviewPosition}
                    onChange={(e) => setInterviewPosition(e.target.value)}
                    className={inputClass}
                  >
                    {positionOptions.map((opt) => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelClass}>
                    5. Bạn có biết tiếng Trung không?
                  </label>
                  <select
                    value={knowsChinese}
                    onChange={(e) => setKnowsChinese(e.target.value)}
                    className={inputClass}
                  >
                    <option value="Không">Không</option>
                    <option value="Cơ bản">Cơ bản</option>
                    <option value="Giao tiếp">Giao tiếp</option>
                    <option value="Thành thạo">Thành thạo</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className={labelClass}>Số điện thoại liên hệ</label>
                  <input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="Nhập SĐT / Telegram"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Username Telegram ứng viên</label>
                  <div className="mt-1.5 flex overflow-hidden rounded-xl border border-sky-200 bg-white focus-within:border-sky-500 focus-within:ring-2 focus-within:ring-sky-400/30 dark:border-sky-800 dark:bg-[#091a38]">
                    <span className="flex items-center justify-center bg-sky-50 px-3 font-mono text-sm font-bold text-[#229ED9] border-r border-sky-200 dark:bg-sky-950/60 dark:border-sky-800">
                      @
                    </span>
                    <input
                      value={telegramUsername.replace(/^@+/, '')}
                      onChange={(e) => setTelegramUsername(e.target.value.replace(/^@+/, ''))}
                      placeholder="username_telegram"
                      className="w-full bg-transparent px-3 py-2.5 text-sm text-slate-900 focus:outline-none dark:text-white"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Section B: Repeatable Work Experience */}
            <div className="neon-outline-panel rounded-3xl bg-white/95 p-6 space-y-5 dark:bg-[#0d2248]/95">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-sky-100 pb-3 dark:border-sky-800/60">
                <div className="flex items-center gap-2">
                  <Briefcase className="h-4 w-4 text-sky-600 dark:text-sky-300" />
                  <h2 className="text-base font-extrabold text-[#0f2b5c] dark:text-white">
                    6. Ghi rõ kinh nghiệm làm việc
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={handleAddExperience}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-sky-500 active:scale-95 cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                  THÊM KINH NGHIỆM
                </button>
              </div>

              <div className="space-y-4">
                {experiences.map((exp, idx) => (
                  <div
                    key={idx}
                    className="rounded-2xl border border-sky-200/80 bg-sky-50/50 p-4 space-y-3 dark:border-sky-800/70 dark:bg-sky-950/30"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold text-sky-700 dark:text-sky-300">
                        Kinh nghiệm #{idx + 1}
                      </span>
                      {experiences.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveExperience(idx)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:underline cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Xóa
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className={labelClass}>Time (tháng/năm - tháng/năm)</label>
                        <input
                          value={exp.timeRange}
                          onChange={(e) => updateExperience(idx, 'timeRange', e.target.value)}
                          placeholder="Ví dụ: 03/2024 - 11/2025"
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <label className={labelClass}>Tên công ty</label>
                        <input
                          value={exp.companyName}
                          onChange={(e) => updateExperience(idx, 'companyName', e.target.value)}
                          placeholder="Tên công ty / tập đoàn"
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <label className={labelClass}>Vị trí làm việc</label>
                        <input
                          value={exp.position}
                          onChange={(e) => updateExperience(idx, 'position', e.target.value)}
                          placeholder="Ví dụ: HR Online, Sale..."
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <label className={labelClass}>Nơi làm việc (tòa nào, khu nào, nước nào)</label>
                        <input
                          value={exp.workLocation}
                          onChange={(e) => updateExperience(idx, 'workLocation', e.target.value)}
                          placeholder="Ví dụ: Tòa A, khu B, Online..."
                          className={inputClass}
                        />
                      </div>
                    </div>

                    <div>
                      <label className={labelClass}>Lý do nghỉ việc</label>
                      <input
                        value={exp.leaveReason}
                        onChange={(e) => updateExperience(idx, 'leaveReason', e.target.value)}
                        placeholder="Ghi rõ lý do nghỉ việc"
                        className={inputClass}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Section C: Achievements, KPI & Channels */}
            <div className="neon-outline-panel rounded-3xl bg-white/95 p-6 space-y-4 dark:bg-[#0d2248]/95">
              <h2 className="text-base font-extrabold text-[#0f2b5c] border-b border-sky-100 pb-3 dark:border-sky-800/60 dark:text-white">
                Thành tích, KPI & Kênh tuyển dụng
              </h2>

              <div>
                <label className={labelClass}>Thành tích ở công ty gần nhất</label>
                <textarea
                  rows={2}
                  value={recentAchievement}
                  onChange={(e) => setRecentAchievement(e.target.value)}
                  placeholder="Ghi cụ thể kết quả, doanh số hoặc số lượng nhân sự đã tuyển..."
                  className={inputClass}
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className={labelClass}>
                    Từng làm ở vị trí chủ quản hoặc tổ trưởng không? Làm bao lâu?
                  </label>
                  <input
                    value={supervisorExperience}
                    onChange={(e) => setSupervisorExperience(e.target.value)}
                    placeholder="Ví dụ: Không / Tổ trưởng 8 tháng"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>
                    Nếu từng làm TT - chủ quản thì có phải chạy KPI cá nhân không? KPI là bao nhiêu?
                  </label>
                  <input
                    value={supervisorKpi}
                    onChange={(e) => setSupervisorKpi(e.target.value)}
                    placeholder="Ví dụ: Không / KPI 15 UV/tháng"
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className={labelClass}>Chỉ số bình quân tháng tuyển được</label>
                  <input
                    value={avgMonthlyHires}
                    onChange={(e) => setAvgMonthlyHires(e.target.value)}
                    placeholder="Ví dụ: 8 - 10 người/tháng"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Chỉ số tháng cao nhất tuyển được</label>
                  <input
                    value={peakMonthlyHires}
                    onChange={(e) => setPeakMonthlyHires(e.target.value)}
                    placeholder="Ví dụ: 22 người/tháng"
                    className={inputClass}
                  />
                </div>
              </div>

              <div>
                <label className={labelClass}>Ưu điểm của ứng viên</label>
                <textarea
                  rows={2}
                  value={strengths}
                  onChange={(e) => setStrengths(e.target.value)}
                  placeholder="Chịu áp lực tốt, giao tiếp thuyết phục, nguồn ứng viên sẵn có..."
                  className={inputClass}
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className={labelClass}>Kênh TikTok tuyển dụng có hay không?</label>
                  <input
                    value={hasTiktokChannel}
                    onChange={(e) => setHasTiktokChannel(e.target.value)}
                    placeholder="Có (ghi rõ kênh) hoặc Không"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Nhóm/Kênh Telegram tuyển dụng có hay không?</label>
                  <input
                    value={hasTelegramChannel}
                    onChange={(e) => setHasTelegramChannel(e.target.value)}
                    placeholder="Có (số thành viên) hoặc Không"
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className={labelClass}>
                    Nếu phỏng vấn đậu, khoảng thời gian nào bạn nhận việc?
                  </label>
                  <input
                    value={availableStartDate}
                    onChange={(e) => setAvailableStartDate(e.target.value)}
                    placeholder="Ví dụ: Nhận việc ngay"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>
                    HR đã tư vấn hết cho bạn về KPI HR của QH88 chưa?
                  </label>
                  <select
                    value={hrConsultedQh88Kpi}
                    onChange={(e) => setHrConsultedQh88Kpi(e.target.value)}
                    className={inputClass}
                  >
                    <option value="Đã tư vấn">Đã tư vấn</option>
                    <option value="Chưa tư vấn">Chưa tư vấn</option>
                    <option value="Tư vấn một phần">Tư vấn một phần</option>
                  </select>
                </div>
                <div>
                  <label className={labelClass}>
                    Bạn có nắm hết KPI HR của QH88 chưa?
                  </label>
                  <select
                    value={understandsQh88Kpi}
                    onChange={(e) => setUnderstandsQh88Kpi(e.target.value)}
                    className={inputClass}
                  >
                    <option value="Đã nắm rõ">Đã nắm rõ</option>
                    <option value="Chưa nắm rõ">Chưa nắm rõ</option>
                    <option value="Cần tư vấn thêm">Cần tư vấn thêm</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Section D: Final Info (7, 8, 9) */}
            <div className="neon-outline-panel rounded-3xl bg-white/95 p-6 space-y-4 dark:bg-[#0d2248]/95">
              <h2 className="text-base font-extrabold text-[#0f2b5c] border-b border-sky-100 pb-3 dark:border-sky-800/60 dark:text-white">
                Thông tin phỏng vấn & Nguồn ứng viên
              </h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className={labelClass}>
                    7. Hiện tại ở đâu? <span className="text-rose-500">*</span>
                  </label>
                  <input
                    required
                    value={currentLocation}
                    onChange={(e) => setCurrentLocation(e.target.value)}
                    placeholder="Ví dụ: TP.HCM, Việt Nam"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>
                    8. Ngày phỏng vấn <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={interviewDate}
                    onChange={(e) => setInterviewDate(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>
                    9. UV đến từ nguồn nào? <span className="text-rose-500">*</span>
                  </label>
                  <input
                    required
                    value={candidateSource}
                    onChange={(e) => setCandidateSource(e.target.value)}
                    placeholder="Ví dụ: QC, spam, CTV..."
                    className={inputClass}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Right Portrait Upload Frame + Submit */}
          <aside className="lg:col-span-4 lg:sticky lg:top-24 space-y-5">
            <div className="neon-outline-panel rounded-3xl bg-white/95 p-6 space-y-4 dark:bg-[#0d2248]/95">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-extrabold text-[#0f2b5c] dark:text-white">
                  Ảnh chân dung ứng viên <span className="text-rose-500">*</span>
                </h2>
                <Camera className="h-5 w-5 text-sky-600 dark:text-sky-300" />
              </div>

              <p className="text-xs leading-relaxed text-slate-600 dark:text-sky-200/80">
                Vui lòng tải ảnh chân dung rõ mặt. Chỉ chấp nhận định dạng <strong>JPG, PNG hoặc WEBP</strong> (tối đa 5 MB).
              </p>

              <input
                ref={fileInputRef}
                type="file"
                accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                onChange={(e) => handlePortraitSelect(e.target.files?.[0] || null)}
                className="hidden"
              />

              {/* Portrait Preview Box */}
              <div className="relative flex aspect-[3/4] w-full flex-col items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed border-sky-300 bg-sky-50/60 dark:border-sky-700 dark:bg-sky-950/35">
                {portraitPreviewUrl ? (
                  <img
                    src={portraitPreviewUrl}
                    alt="Xem trước ảnh chân dung ứng viên"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="px-6 text-center space-y-2">
                    <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-sky-100 text-sky-600 dark:bg-sky-900/60 dark:text-sky-300">
                      <Upload className="h-7 w-7" />
                    </div>
                    <p className="text-sm font-bold text-[#0f2b5c] dark:text-white">
                      Chưa chọn ảnh chân dung
                    </p>
                    <p className="text-xs text-slate-500 dark:text-sky-200/70">
                      Bấm nút bên dưới để tải ảnh lên
                    </p>
                  </div>
                )}
              </div>

              {portraitError && (
                <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300">
                  {portraitError}
                </p>
              )}

              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-sky-400 bg-sky-50 px-4 py-2.5 text-xs font-extrabold uppercase tracking-wide text-sky-800 transition hover:bg-sky-100 active:scale-95 dark:border-sky-600 dark:bg-sky-900/40 dark:text-sky-200 dark:hover:bg-sky-900/70 cursor-pointer"
                >
                  <Upload className="h-4 w-4" />
                  {portraitFile ? 'ĐỔI ẢNH KHÁC' : 'TẢI ẢNH LÊN'}
                </button>
                {portraitFile && (
                  <button
                    type="button"
                    onClick={handleRemovePortrait}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-rose-200 px-4 py-2 text-xs font-semibold text-rose-600 transition hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300 dark:hover:bg-rose-950/40 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Xóa ảnh đã chọn
                  </button>
                )}
              </div>

              <div className="border-t border-sky-100 pt-4 dark:border-sky-800/60">
                <button
                  type="submit"
                  disabled={submitting}
                  className="neon-blue-btn inline-flex w-full items-center justify-center gap-2 rounded-2xl px-6 py-4 text-sm font-extrabold uppercase tracking-wide text-white disabled:opacity-60 cursor-pointer"
                >
                  <Send className="h-4 w-4" />
                  {submitting ? 'ĐANG GỬI HỒ SƠ...' : 'GỬI HỒ SƠ ỨNG VIÊN'}
                </button>
                <p className="mt-2.5 text-center text-[11px] text-slate-500 dark:text-sky-200/70">
                  Mọi thông tin & ảnh chân dung được bảo mật trong hệ thống HR - CND.
                </p>
              </div>
            </div>
          </aside>
        </form>
      </div>
    </div>
  );
}
