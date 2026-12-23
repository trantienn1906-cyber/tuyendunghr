import React, { useCallback, useEffect, useState } from 'react';
import { CalendarClock, CheckCircle2, Download, FileSearch, MapPin, Save, UserCheck, Video } from 'lucide-react';
import { apiRequest, downloadCvFile } from '../api';
import { useAuth } from '../contexts/AuthContext';
import {
  APP_STATUS_META,
  INTERVIEW_RESULT_LABELS,
  INTERVIEW_STATUS_LABELS,
  formatDateTimeVi,
  formatDateVi,
  type Application,
  type ApplicationStatus,
  type TrackedApplication,
} from '../types';

interface CandidatePortalProps {
  onOpenAuth: (tab?: 'login' | 'register') => void;
  onExploreJobs: () => void;
}

const PROGRESS_STEPS: { key: ApplicationStatus; label: string }[] = [
  { key: 'NEW', label: 'Mới nộp' },
  { key: 'SCREENING', label: 'Sàng lọc' },
  { key: 'INTERVIEW', label: 'Phỏng vấn' },
  { key: 'OFFER', label: 'Mời nhận việc' },
  { key: 'HIRED', label: 'Nhận việc' },
];

export function CandidatePortal({ onOpenAuth, onExploreJobs }: CandidatePortalProps) {
  const { user, updateLocalUser } = useAuth();
  const [tab, setTab] = useState<'mine' | 'track' | 'profile'>(user ? 'mine' : 'track');
  const [myApps, setMyApps] = useState<Application[]>([]);
  const [loadingApps, setLoadingApps] = useState(false);

  // Public lookup state
  const [trackingCode, setTrackingCode] = useState('');
  const [phoneLast4, setPhoneLast4] = useState('');
  const [tracked, setTracked] = useState<TrackedApplication | null>(null);
  const [trackError, setTrackError] = useState('');
  const [trackLoading, setTrackLoading] = useState(false);

  // Profile form state
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [email, setEmail] = useState(user?.email || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [profileMsg, setProfileMsg] = useState('');
  const [profileErr, setProfileErr] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    if (user) {
      setTab('mine');
      setFullName(user.fullName);
      setPhone(user.phone || '');
      setEmail(user.email || '');
    } else {
      setTab('track');
      setMyApps([]);
    }
  }, [user]);

  const loadMyApplications = useCallback(async () => {
    if (!user) return;
    setLoadingApps(true);
    try {
      const data = await apiRequest<{ applications: Application[] }>('/api/applications/mine');
      setMyApps(data.applications);
    } catch {
      setMyApps([]);
    } finally {
      setLoadingApps(false);
    }
  }, [user]);

  useEffect(() => {
    if (user && tab === 'mine') {
      loadMyApplications();
    }
  }, [user, tab, loadMyApplications]);

  const handleTrackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTrackError('');
    setTracked(null);
    setTrackLoading(true);
    try {
      const res = await apiRequest<{ application: TrackedApplication }>('/api/applications/track', {
        method: 'POST',
        body: JSON.stringify({ trackingCode: trackingCode.trim(), phoneLast4: phoneLast4.trim() }),
      });
      setTracked(res.application);
    } catch (err) {
      setTrackError(err instanceof Error ? err.message : 'Không tìm thấy hồ sơ.');
    } finally {
      setTrackLoading(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMsg('');
    setProfileErr('');
    setSavingProfile(true);
    try {
      const payload: Record<string, string> = { fullName, phone, email };
      if (newPassword) {
        payload.currentPassword = currentPassword;
        payload.newPassword = newPassword;
      }
      const res = await apiRequest<{ user: typeof user }>('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      if (res.user) updateLocalUser(res.user);
      setCurrentPassword('');
      setNewPassword('');
      setProfileMsg('Đã lưu thông tin tài khoản thành công.');
    } catch (err) {
      setProfileErr(err instanceof Error ? err.message : 'Không thể cập nhật thông tin.');
    } finally {
      setSavingProfile(false);
    }
  };

  const renderProgressBar = (status: ApplicationStatus) => {
    if (status === 'REJECTED') {
      return (
        <div className="rounded-lg bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
          Hồ sơ chưa phù hợp ở đợt tuyển này. Bạn có thể ứng tuyển vị trí khác bất cứ lúc nào.
        </div>
      );
    }
    const currentStep = APP_STATUS_META[status]?.step || 1;
    return (
      <div className="grid grid-cols-5 gap-2">
        {PROGRESS_STEPS.map((st, idx) => {
          const stepNum = idx + 1;
          const reached = stepNum <= currentStep;
          return (
            <div key={st.key}>
              <div
                className={`h-1.5 rounded-full transition-colors ${
                  reached ? 'bg-[var(--brand)]' : 'bg-slate-200 dark:bg-slate-800'
                }`}
              />
              <p
                className={`mt-1.5 text-[11px] font-medium truncate ${
                  reached ? 'text-[var(--brand-text)]' : 'text-slate-400 dark:text-slate-500'
                }`}
              >
                {st.label}
              </p>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end sm:justify-between dark:border-slate-800">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
            Theo dõi hồ sơ ứng tuyển
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
            Kiểm tra trạng thái duyệt CV, lịch phỏng vấn và cập nhật thông tin cá nhân theo thời gian thực.
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-900">
          {user && (
            <button
              type="button"
              onClick={() => setTab('mine')}
              className={`rounded-md px-3.5 py-2 text-xs font-semibold whitespace-nowrap cursor-pointer ${
                tab === 'mine'
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              Hồ sơ của tôi ({myApps.length})
            </button>
          )}
          <button
            type="button"
            onClick={() => setTab('track')}
            className={`rounded-md px-3.5 py-2 text-xs font-semibold whitespace-nowrap cursor-pointer ${
              tab === 'track'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            Tra cứu mã CV
          </button>
          {user && (
            <button
              type="button"
              onClick={() => setTab('profile')}
              className={`rounded-md px-3.5 py-2 text-xs font-semibold whitespace-nowrap cursor-pointer ${
                tab === 'profile'
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              Tài khoản
            </button>
          )}
        </div>
      </div>

      {/* My Applications Tab */}
      {tab === 'mine' && user && (
        <div className="mt-8 space-y-6">
          {loadingApps ? (
            <div className="h-44 animate-pulse rounded-xl border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-900" />
          ) : myApps.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white px-6 py-14 text-center dark:border-slate-800 dark:bg-slate-900">
              <FileSearch className="mx-auto h-10 w-10 text-slate-400" />
              <h2 className="mt-3 text-base font-bold text-slate-900 dark:text-white">
                Bạn chưa nộp hồ sơ nào
              </h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Hãy chọn vị trí phù hợp ở các khối HR, SALE, TELESALE, SEO hoặc IT để ứng tuyển ngay.
              </p>
              <button
                type="button"
                onClick={onExploreJobs}
                className="mt-5 rounded-lg bg-[var(--brand)] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[var(--brand-hover)] cursor-pointer"
              >
                Khám phá việc làm
              </button>
            </div>
          ) : (
            myApps.map((app) => {
              const statusMeta = APP_STATUS_META[app.status] || APP_STATUS_META.NEW;
              return (
                <article
                  key={app.id}
                  className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                        <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">{app.trackingCode}</span> · {app.jobCategory} · Nộp ngày {formatDateVi(app.createdAt)}
                      </p>
                      <h3 className="mt-1 text-lg font-bold text-slate-900 dark:text-white">
                        {app.jobTitle}
                      </h3>
                      <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{app.jobLocation}</p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className={`text-sm font-bold ${statusMeta.colorClass}`}>
                        {statusMeta.label}
                      </span>
                      {app.hasUploadedCv && (
                        <button
                          type="button"
                          onClick={() => downloadCvFile(app.id, app.cvFileName)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Tải CV
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="mt-5">{renderProgressBar(app.status)}</div>

                  {app.interviews && app.interviews.length > 0 && (
                    <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
                      <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Lịch phỏng vấn
                      </p>
                      <div className="mt-2.5 space-y-2">
                        {app.interviews.map((iv) => (
                          <div
                            key={iv.id}
                            className="flex flex-col gap-2 rounded-lg bg-slate-50 p-3.5 text-sm sm:flex-row sm:items-center sm:justify-between dark:bg-slate-950"
                          >
                            <div className="space-y-1">
                              <p className="font-semibold text-slate-900 dark:text-white">
                                {iv.roundName}
                              </p>
                              <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                                <span className="inline-flex items-center gap-1">
                                  <CalendarClock className="h-3.5 w-3.5" />
                                  {formatDateTimeVi(iv.scheduledAt)} ({iv.durationMinutes} phút)
                                </span>
                                <span className="inline-flex items-center gap-1">
                                  {iv.mode === 'Trực tuyến' ? <Video className="h-3.5 w-3.5" /> : <MapPin className="h-3.5 w-3.5" />}
                                  {iv.locationOrLink}
                                </span>
                              </p>
                            </div>
                            <span className={`text-xs font-semibold shrink-0 ${INTERVIEW_RESULT_LABELS[iv.result].colorClass}`}>
                              {INTERVIEW_STATUS_LABELS[iv.status]} · {INTERVIEW_RESULT_LABELS[iv.result].label}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {app.logs && app.logs.length > 0 && (
                    <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
                      <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Nhật ký xử lý
                      </p>
                      <div className="mt-2 space-y-1.5">
                        {app.logs.map((log) => (
                          <p key={log.id} className="text-xs text-slate-600 dark:text-slate-400">
                            <span className="font-mono text-slate-400 tabular-nums">{formatDateTimeVi(log.createdAt)}</span>
                            <span aria-hidden="true"> · </span>
                            <span className="font-semibold text-slate-800 dark:text-slate-200">
                              {APP_STATUS_META[log.newStatus]?.label || log.newStatus}
                            </span>
                            <span aria-hidden="true"> — </span>
                            <span>{log.note}</span>
                          </p>
                        ))}
                      </div>
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>
      )}

      {/* Track by Code Tab */}
      {tab === 'track' && (
        <div className="mt-8 space-y-6">
          {!user && (
            <div className="flex flex-col gap-3 rounded-xl border border-[var(--brand-border)] bg-[var(--brand-soft)] p-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <UserCheck className="mt-0.5 h-5 w-5 shrink-0 text-[var(--brand-text)]" />
                <div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    Đăng nhập để quản lý toàn bộ hồ sơ tự động
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    Đăng ký nhanh bằng tên đăng nhập và mật khẩu, không yêu cầu Gmail hay OTP.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenAuth('register')}
                  className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-white cursor-pointer"
                >
                  Đăng ký
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAuth('login')}
                  className="rounded-lg bg-[var(--brand)] px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
                >
                  Đăng nhập
                </button>
              </div>
            </div>
          )}

          <form
            onSubmit={handleTrackSubmit}
            className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
          >
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Tra cứu nhanh bằng mã hồ sơ
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Nhập mã hồ sơ nhận được sau khi nộp CV (ví dụ: CND-2026-104D) và 4 số cuối số điện thoại.
            </p>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-12">
              <div className="sm:col-span-6">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Mã tra cứu
                </label>
                <input
                  type="text"
                  required
                  value={trackingCode}
                  onChange={(e) => setTrackingCode(e.target.value)}
                  placeholder="CND-2026-XXXX"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm uppercase text-slate-900 focus:border-[var(--brand)] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  4 số cuối SĐT
                </label>
                <input
                  type="text"
                  required
                  maxLength={4}
                  pattern="\d{4}"
                  value={phoneLast4}
                  onChange={(e) => setPhoneLast4(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder="1234"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 focus:border-[var(--brand)] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
              <div className="flex items-end sm:col-span-3">
                <button
                  type="submit"
                  disabled={trackLoading}
                  className="w-full rounded-lg bg-[var(--brand)] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[var(--brand-hover)] disabled:opacity-60 cursor-pointer"
                >
                  {trackLoading ? 'Đang tra cứu...' : 'Kiểm tra'}
                </button>
              </div>
            </div>

            {trackError && (
              <p className="mt-3 text-xs font-medium text-rose-600 dark:text-rose-400">{trackError}</p>
            )}
          </form>

          {tracked && (
            <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {tracked.trackingCode} · {tracked.jobCategory}
                  </p>
                  <h3 className="mt-1 text-lg font-bold text-slate-900 dark:text-white">{tracked.jobTitle}</h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400">
                    Ứng viên: <span className="font-semibold text-slate-900 dark:text-white">{tracked.fullName}</span>
                  </p>
                </div>
                <span className={`text-sm font-bold ${APP_STATUS_META[tracked.status]?.colorClass || ''}`}>
                  {APP_STATUS_META[tracked.status]?.label || tracked.status}
                </span>
              </div>

              <div className="mt-5">{renderProgressBar(tracked.status)}</div>

              {tracked.interviews.length > 0 && (
                <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">Lịch phỏng vấn</p>
                  <div className="mt-2 space-y-2">
                    {tracked.interviews.map((iv, i) => (
                      <div key={i} className="rounded-lg bg-slate-50 p-3 text-xs dark:bg-slate-950">
                        <p className="font-semibold text-slate-900 dark:text-white">{iv.roundName}</p>
                        <p className="mt-1 text-slate-600 dark:text-slate-400 tabular-nums">
                          {formatDateTimeVi(iv.scheduledAt)} · {iv.mode} · {iv.locationOrLink}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {tracked.logs.length > 0 && (
                <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800 space-y-1.5">
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">Lịch sử cập nhật</p>
                  {tracked.logs.map((l) => (
                    <p key={l.id} className="text-xs text-slate-600 dark:text-slate-400">
                      <span className="font-mono text-slate-400 tabular-nums">{formatDateTimeVi(l.createdAt)}</span>
                      <span aria-hidden="true"> · </span>
                      <span className="font-semibold text-slate-800 dark:text-slate-200">{APP_STATUS_META[l.newStatus]?.label || l.newStatus}</span>
                      <span aria-hidden="true"> — </span>
                      <span>{l.note}</span>
                    </p>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Profile Settings Tab */}
      {tab === 'profile' && user && (
        <form
          onSubmit={handleSaveProfile}
          className="mt-8 rounded-xl border border-slate-200 bg-white p-6 space-y-5 dark:border-slate-800 dark:bg-slate-900"
        >
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Thông tin tài khoản</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">Tên đăng nhập: @{user.username}</p>
          </div>

          {profileMsg && (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4" />
              {profileMsg}
            </div>
          )}
          {profileErr && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
              {profileErr}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Họ và tên</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[var(--brand)] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Số điện thoại</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[var(--brand)] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Email liên hệ</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[var(--brand)] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
          </div>

          <div className="border-t border-slate-200 pt-5 dark:border-slate-800">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Đổi mật khẩu (tùy chọn)</h3>
            <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Mật khẩu hiện tại</label>
                <input
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[var(--brand)] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Mật khẩu mới</label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Tối thiểu 6 ký tự"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[var(--brand)] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={savingProfile}
            className="inline-flex items-center gap-2 rounded-lg bg-[var(--brand)] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[var(--brand-hover)] disabled:opacity-60 cursor-pointer"
          >
            <Save className="h-4 w-4" />
            {savingProfile ? 'Đang lưu...' : 'Lưu thay đổi'}
          </button>
        </form>
      )}
    </div>
  );
}
