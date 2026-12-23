import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  FileSearch,
  Save,
  User as UserIcon,
  UserCheck,
} from 'lucide-react';
import { apiRequest, fetchAuthenticatedImageUrl } from '../api';
import { useAuth } from '../contexts/AuthContext';
import {
  PROFILE_STATUS_META,
  formatDateTimeVi,
  type CandidateProfile,
  type ProfileStatus,
} from '../types';

interface CandidatePortalProps {
  onOpenAuth: (tab?: 'login' | 'register') => void;
  onGoLobby: () => void;
  onGoForm: () => void;
}

interface TrackedProfile {
  trackingCode: string;
  vietnameseName: string;
  interviewPosition: string;
  recruiterUsername: string;
  interviewDate: string;
  status: ProfileStatus;
  createdAt: string;
  updatedAt: string;
}

const PROGRESS_STEPS: { key: ProfileStatus; label: string }[] = [
  { key: 'NEW', label: 'Mới gửi' },
  { key: 'REVIEWING', label: 'Đang xem' },
  { key: 'INTERVIEW', label: 'Phỏng vấn' },
  { key: 'PASSED', label: 'Đậu PV' },
  { key: 'HIRED', label: 'Nhận việc' },
];

function CandidatePortrait({ profileId, hasPortrait, name }: { profileId: string; hasPortrait: boolean; name: string }) {
  const [src, setSrc] = useState('');

  useEffect(() => {
    if (!hasPortrait) return;
    let active = true;
    let blobUrl = '';
    fetchAuthenticatedImageUrl(`/api/candidate-profiles/${encodeURIComponent(profileId)}/portrait`)
      .then((url) => {
        if (!active) {
          URL.revokeObjectURL(url);
          return;
        }
        blobUrl = url;
        setSrc(url);
      })
      .catch(() => { /* keep fallback icon */ });
    return () => {
      active = false;
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    };
  }, [profileId, hasPortrait]);

  if (!src) {
    return (
      <div className="flex h-20 w-16 shrink-0 items-center justify-center rounded-xl border border-sky-200 bg-sky-50 text-sky-500 dark:border-sky-800 dark:bg-sky-950/60">
        <UserIcon className="h-7 w-7" />
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={`Ảnh chân dung ${name}`}
      className="h-20 w-16 shrink-0 rounded-xl border-2 border-sky-300 object-cover"
    />
  );
}

export function CandidatePortal({ onOpenAuth, onGoLobby, onGoForm }: CandidatePortalProps) {
  const { user, updateLocalUser } = useAuth();
  const [tab, setTab] = useState<'mine' | 'track' | 'profile'>(user ? 'mine' : 'track');
  const [myProfiles, setMyProfiles] = useState<CandidateProfile[]>([]);
  const [loadingProfiles, setLoadingProfiles] = useState(false);

  // Public lookup state
  const [trackingCode, setTrackingCode] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [tracked, setTracked] = useState<TrackedProfile | null>(null);
  const [trackError, setTrackError] = useState('');
  const [trackLoading, setTrackLoading] = useState(false);

  // Account settings state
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
      setMyProfiles([]);
    }
  }, [user]);

  const loadMyProfiles = useCallback(async () => {
    if (!user) return;
    setLoadingProfiles(true);
    try {
      const data = await apiRequest<{ profiles: CandidateProfile[] }>('/api/candidate-profiles/mine');
      setMyProfiles(data.profiles);
    } catch {
      setMyProfiles([]);
    } finally {
      setLoadingProfiles(false);
    }
  }, [user]);

  useEffect(() => {
    if (user && tab === 'mine') {
      loadMyProfiles();
    }
  }, [user, tab, loadMyProfiles]);

  const handleTrackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTrackError('');
    setTracked(null);
    setTrackLoading(true);
    try {
      const res = await apiRequest<{ profile: TrackedProfile }>('/api/candidate-profiles/track', {
        method: 'POST',
        body: JSON.stringify({
          trackingCode: trackingCode.trim(),
          dateOfBirth: dateOfBirth.trim(),
        }),
      });
      setTracked(res.profile);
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

  const renderProgressBar = (status: ProfileStatus) => {
    if (status === 'REJECTED') {
      return (
        <div className="rounded-xl bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
          Hồ sơ chưa phù hợp ở đợt tuyển này. Bạn có thể nộp lại cho khu vực phù hợp khác bất cứ lúc nào.
        </div>
      );
    }
    const currentStep = PROFILE_STATUS_META[status]?.step || 1;
    return (
      <div className="grid grid-cols-5 gap-2">
        {PROGRESS_STEPS.map((st, idx) => {
          const stepNum = idx + 1;
          const reached = stepNum <= currentStep;
          return (
            <div key={st.key}>
              <div
                className={`h-1.5 rounded-full transition-colors ${
                  reached ? 'bg-sky-500' : 'bg-slate-200 dark:bg-slate-800'
                }`}
              />
              <p
                className={`mt-1.5 text-[11px] font-semibold truncate ${
                  reached ? 'text-sky-700 dark:text-sky-300' : 'text-slate-400 dark:text-slate-500'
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
    <div className="neon-lobby-bg min-h-[calc(100vh-4rem)] pb-20">
      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 border-b border-sky-200 pb-6 sm:flex-row sm:items-end sm:justify-between dark:border-sky-800/70">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-[#0f2b5c] dark:text-white sm:text-3xl">
              Theo dõi hồ sơ ứng viên
            </h1>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-sky-200/80">
              Kiểm tra tiến độ duyệt hồ sơ Tóm tắt ứng viên và quản lý tài khoản của bạn.
            </p>
          </div>

          <div className="flex items-center gap-1 rounded-xl border border-sky-200 bg-white/90 p-1 dark:border-sky-800 dark:bg-[#0d2248]">
            {user && (
              <button
                type="button"
                onClick={() => setTab('mine')}
                className={`rounded-lg px-3.5 py-2 text-xs font-bold whitespace-nowrap cursor-pointer ${
                  tab === 'mine'
                    ? 'bg-sky-600 text-white shadow-sm'
                    : 'text-slate-600 hover:text-[#0f2b5c] dark:text-sky-200'
                }`}
              >
                Hồ sơ của tôi ({myProfiles.length})
              </button>
            )}
            <button
              type="button"
              onClick={() => setTab('track')}
              className={`rounded-lg px-3.5 py-2 text-xs font-bold whitespace-nowrap cursor-pointer ${
                tab === 'track'
                  ? 'bg-sky-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-[#0f2b5c] dark:text-sky-200'
              }`}
            >
              Tra cứu mã hồ sơ
            </button>
            {user && (
              <button
                type="button"
                onClick={() => setTab('profile')}
                className={`rounded-lg px-3.5 py-2 text-xs font-bold whitespace-nowrap cursor-pointer ${
                  tab === 'profile'
                    ? 'bg-sky-600 text-white shadow-sm'
                    : 'text-slate-600 hover:text-[#0f2b5c] dark:text-sky-200'
                }`}
              >
                Tài khoản
              </button>
            )}
          </div>
        </div>

        {/* My Submitted Profiles */}
        {tab === 'mine' && user && (
          <div className="mt-8 space-y-5">
            {loadingProfiles ? (
              <div className="h-40 animate-pulse rounded-2xl border border-sky-200 bg-white/70 dark:border-sky-800 dark:bg-slate-900" />
            ) : myProfiles.length === 0 ? (
              <div className="neon-outline-panel rounded-3xl bg-white/95 px-6 py-14 text-center dark:bg-[#0d2248]/95">
                <FileSearch className="mx-auto h-10 w-10 text-sky-500" />
                <h2 className="mt-3 text-base font-extrabold text-[#0f2b5c] dark:text-white">
                  Bạn chưa gửi hồ sơ ứng viên nào
                </h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-sky-200/80">
                  Hãy chọn khu vực tại Sảnh tuyển dụng hoặc điền trực tiếp biểu mẫu Tóm tắt ứng viên.
                </p>
                <div className="mt-5 flex flex-wrap justify-center gap-3">
                  <button
                    type="button"
                    onClick={onGoForm}
                    className="neon-blue-btn rounded-xl px-5 py-2.5 text-sm font-bold text-white cursor-pointer"
                  >
                    Điền hồ sơ ngay
                  </button>
                  <button
                    type="button"
                    onClick={onGoLobby}
                    className="rounded-xl border border-sky-300 bg-white px-5 py-2.5 text-sm font-bold text-[#0f2b5c] hover:bg-sky-50 dark:border-sky-700 dark:bg-transparent dark:text-sky-200 cursor-pointer"
                  >
                    Về Sảnh tuyển dụng
                  </button>
                </div>
              </div>
            ) : (
              myProfiles.map((p) => {
                const stMeta = PROFILE_STATUS_META[p.status] || PROFILE_STATUS_META.NEW;
                return (
                  <article
                    key={p.id}
                    className="neon-outline-panel rounded-3xl bg-white/95 p-6 dark:bg-[#0d2248]/95"
                  >
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                      <div className="flex items-start gap-4">
                        <CandidatePortrait profileId={p.id} hasPortrait={p.hasPortrait} name={p.vietnameseName} />
                        <div>
                          <p className="font-mono text-xs text-sky-700 dark:text-sky-300 tabular-nums">
                            {p.trackingCode} · NTD: {p.recruiterUsername}
                          </p>
                          <h3 className="mt-1 text-lg font-extrabold text-[#0f2b5c] dark:text-white">
                            {p.vietnameseName} {p.englishName ? `(${p.englishName})` : ''}
                          </h3>
                          <p className="mt-0.5 text-xs text-slate-600 dark:text-sky-100/80">
                            Vị trí: <strong>{p.interviewPosition}</strong> · Ngày PV: <strong>{p.interviewDate}</strong> · Gửi lúc {formatDateTimeVi(p.createdAt)}
                          </p>
                        </div>
                      </div>
                      <span className={`text-sm font-extrabold shrink-0 ${stMeta.colorClass}`}>
                        {stMeta.label}
                      </span>
                    </div>

                    <div className="mt-5">{renderProgressBar(p.status)}</div>

                    {p.adminNote && (
                      <div className="mt-4 rounded-xl border border-sky-100 bg-sky-50/70 px-4 py-2.5 text-xs text-slate-700 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-100">
                        <strong className="text-sky-700 dark:text-sky-300">Phản hồi từ HR: </strong>
                        {p.adminNote}
                      </div>
                    )}
                  </article>
                );
              })
            )}
          </div>
        )}

        {/* Public Track by Code */}
        {tab === 'track' && (
          <div className="mt-8 space-y-6">
            {!user && (
              <div className="neon-outline-panel flex flex-col gap-3 rounded-2xl bg-sky-50/90 p-5 sm:flex-row sm:items-center sm:justify-between dark:bg-[#0d2248]/95">
                <div className="flex items-start gap-3">
                  <UserCheck className="mt-0.5 h-5 w-5 shrink-0 text-sky-600 dark:text-sky-300" />
                  <div>
                    <p className="text-sm font-bold text-[#0f2b5c] dark:text-white">
                      Đăng nhập để xem toàn bộ hồ sơ & ảnh chân dung đã gửi
                    </p>
                    <p className="text-xs text-slate-600 dark:text-sky-200/80">
                      Chỉ cần tên đăng nhập và mật khẩu, không yêu cầu Gmail hay OTP.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onOpenAuth('register')}
                    className="rounded-xl border border-sky-300 bg-white px-3.5 py-2 text-xs font-bold text-[#0f2b5c] dark:border-sky-700 dark:bg-slate-900 dark:text-white cursor-pointer"
                  >
                    Đăng ký
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenAuth('login')}
                    className="neon-blue-btn rounded-xl px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
                  >
                    Đăng nhập
                  </button>
                </div>
              </div>
            )}

            <form
              onSubmit={handleTrackSubmit}
              className="neon-outline-panel rounded-3xl bg-white/95 p-6 dark:bg-[#0d2248]/95"
            >
              <h2 className="text-base font-extrabold text-[#0f2b5c] dark:text-white">
                Tra cứu hồ sơ bằng mã hồ sơ & ngày sinh
              </h2>
              <p className="mt-1 text-xs text-slate-600 dark:text-sky-200/80">
                Nhập mã hồ sơ nhận được sau khi gửi (ví dụ: CND-2026-XXXX) và đúng ngày/tháng/năm sinh đã khai báo.
              </p>
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-12">
                <div className="sm:col-span-5">
                  <label className="block text-xs font-bold text-[#0f2b5c] dark:text-sky-100">Mã hồ sơ</label>
                  <input
                    required
                    value={trackingCode}
                    onChange={(e) => setTrackingCode(e.target.value)}
                    placeholder="CND-2026-XXXX"
                    className="mt-1.5 w-full rounded-xl border border-sky-200 bg-white px-3.5 py-2.5 font-mono text-sm uppercase text-slate-900 dark:border-sky-800 dark:bg-[#091a38] dark:text-white"
                  />
                </div>
                <div className="sm:col-span-4">
                  <label className="block text-xs font-bold text-[#0f2b5c] dark:text-sky-100">Ngày/Tháng/Năm sinh</label>
                  <input
                    type="date"
                    required
                    value={dateOfBirth}
                    onChange={(e) => setDateOfBirth(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-sky-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 dark:border-sky-800 dark:bg-[#091a38] dark:text-white"
                  />
                </div>
                <div className="flex items-end sm:col-span-3">
                  <button
                    type="submit"
                    disabled={trackLoading}
                    className="neon-blue-btn w-full rounded-xl px-4 py-2.5 text-sm font-bold text-white disabled:opacity-60 cursor-pointer"
                  >
                    {trackLoading ? 'Đang tra...' : 'Kiểm tra'}
                  </button>
                </div>
              </div>
              {trackError && <p className="mt-3 text-xs font-medium text-rose-600 dark:text-rose-400">{trackError}</p>}
            </form>

            {tracked && (
              <div className="neon-outline-panel rounded-3xl bg-white/95 p-6 dark:bg-[#0d2248]/95">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-mono text-xs text-sky-700 dark:text-sky-300">
                      {tracked.trackingCode} · NTD: {tracked.recruiterUsername}
                    </p>
                    <h3 className="mt-1 text-lg font-extrabold text-[#0f2b5c] dark:text-white">
                      {tracked.vietnameseName}
                    </h3>
                    <p className="text-sm text-slate-600 dark:text-sky-100/80">
                      Vị trí: <strong>{tracked.interviewPosition}</strong> · Ngày PV: <strong>{tracked.interviewDate}</strong>
                    </p>
                  </div>
                  <span className={`text-sm font-extrabold ${PROFILE_STATUS_META[tracked.status]?.colorClass || ''}`}>
                    {PROFILE_STATUS_META[tracked.status]?.label || tracked.status}
                  </span>
                </div>
                <div className="mt-5">{renderProgressBar(tracked.status)}</div>
              </div>
            )}
          </div>
        )}

        {/* Account Tab */}
        {tab === 'profile' && user && (
          <form
            onSubmit={handleSaveProfile}
            className="neon-outline-panel mt-8 rounded-3xl bg-white/95 p-6 space-y-5 dark:bg-[#0d2248]/95"
          >
            <div>
              <h2 className="text-base font-extrabold text-[#0f2b5c] dark:text-white">Thông tin tài khoản</h2>
              <p className="text-xs text-slate-500 dark:text-sky-200/75">Tên đăng nhập: @{user.username}</p>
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
                <label className="block text-xs font-bold text-[#0f2b5c] dark:text-sky-100">Họ và tên</label>
                <input
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-sky-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 dark:border-sky-800 dark:bg-[#091a38] dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#0f2b5c] dark:text-sky-100">Số điện thoại</label>
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-sky-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 dark:border-sky-800 dark:bg-[#091a38] dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#0f2b5c] dark:text-sky-100">Email liên hệ</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-sky-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 dark:border-sky-800 dark:bg-[#091a38] dark:text-white"
                />
              </div>
            </div>

            <div className="border-t border-sky-100 pt-5 dark:border-sky-800/60">
              <h3 className="text-sm font-bold text-[#0f2b5c] dark:text-white">Đổi mật khẩu (tùy chọn)</h3>
              <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-bold text-[#0f2b5c] dark:text-sky-100">Mật khẩu hiện tại</label>
                  <input
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-sky-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 dark:border-sky-800 dark:bg-[#091a38] dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#0f2b5c] dark:text-sky-100">Mật khẩu mới</label>
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Tối thiểu 6 ký tự"
                    className="mt-1.5 w-full rounded-xl border border-sky-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 dark:border-sky-800 dark:bg-[#091a38] dark:text-white"
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={savingProfile}
              className="neon-blue-btn inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold text-white disabled:opacity-60 cursor-pointer"
            >
              <Save className="h-4 w-4" />
              {savingProfile ? 'Đang lưu...' : 'Lưu thay đổi'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
