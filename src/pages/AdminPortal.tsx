import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  CheckCircle2,
  FileText,
  Layers,
  LayoutDashboard,
  RefreshCw,
  Save,
  Settings,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { apiRequest } from '../api';
import { notifyDataSync } from '../utils/sync';
import { useAuth } from '../contexts/AuthContext';
import {
  PROFILE_STATUS_META,
  formatDateTimeVi,
  formatUsdt,
  formatVnd,
  type CandidateProfile,
  type PortalConfig,
  type RecruitmentZone,
  type SiteSettings,
  type User,
} from '../types';
import { AdminZones } from './admin/AdminZones';
import { AdminCandidateForms } from './admin/AdminCandidateForms';
import { AdminUsers } from './admin/AdminUsers';
import { AdminSettings } from './admin/AdminSettings';

type AdminTab = 'overview' | 'zones' | 'profiles' | 'users' | 'settings';

interface AdminPortalProps {
  settings: SiteSettings | null;
  portalConfig: PortalConfig;
  onSettingsUpdated: (next: SiteSettings) => void;
  onPortalConfigUpdated: (next: PortalConfig) => void;
  onPublicDataChanged: () => Promise<void> | void;
  onOpenAuth: (tab?: 'login' | 'register' | 'setup-admin') => void;
  onPreviewZone?: (zone: RecruitmentZone) => void;
}

export function AdminPortal({
  settings,
  portalConfig,
  onSettingsUpdated,
  onPortalConfigUpdated,
  onPublicDataChanged,
  onOpenAuth,
  onPreviewZone,
}: AdminPortalProps) {
  const { user, needsAdminSetup } = useAuth();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [zones, setZones] = useState<RecruitmentZone[]>([]);
  const [profiles, setProfiles] = useState<CandidateProfile[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [quickRate, setQuickRate] = useState(String(portalConfig.usdtToVndRate || 25500));
  const [quickRecruiter, setQuickRecruiter] = useState(portalConfig.recruiterUsername || '@hrcnd_admin');
  const [quickSaving, setQuickSaving] = useState(false);
  const [quickMsg, setQuickMsg] = useState('');
  const [quickErr, setQuickErr] = useState('');

  const isAdmin = user?.role === 'ADMIN';
  const isStaff = user?.role === 'ADMIN' || user?.role === 'HR';

  useEffect(() => {
    setQuickRate(String(portalConfig.usdtToVndRate || 25500));
    setQuickRecruiter(portalConfig.recruiterUsername || '@hrcnd_admin');
  }, [portalConfig]);

  const handleQuickSavePortal = async (e: React.FormEvent) => {
    e.preventDefault();
    setQuickMsg('');
    setQuickErr('');
    const numRate = Number(quickRate);
    if (!Number.isFinite(numRate) || numRate < 1000) {
      setQuickErr('Tỷ giá USDT/VND phải lớn hơn hoặc bằng 1,000 VND.');
      return;
    }
    const cleanRecruiter = quickRecruiter.trim();
    if (cleanRecruiter.length < 2) {
      setQuickErr('Vui lòng nhập Username nhà tuyển dụng hợp lệ.');
      return;
    }
    setQuickSaving(true);
    try {
      const res = await apiRequest<{ config: PortalConfig }>('/api/portal/config', {
        method: 'PATCH',
        body: JSON.stringify({
          usdtToVndRate: Math.round(numRate),
          recruiterUsername: cleanRecruiter.startsWith('@') ? cleanRecruiter : `@${cleanRecruiter}`,
        }),
      });
      onPortalConfigUpdated(res.config);
      notifyDataSync('portal');
      await Promise.resolve(onPublicDataChanged());
      setQuickMsg('Đã lưu tỷ giá USDT/VND và đồng bộ toàn hệ thống.');
    } catch (error) {
      setQuickErr(error instanceof Error ? error.message : 'Không thể lưu tỷ giá.');
    } finally {
      setQuickSaving(false);
    }
  };

  const loadAll = useCallback(async () => {
    if (!isStaff) return;
    setLoading(true);
    try {
      const [zonesRes, profilesRes] = await Promise.all([
        apiRequest<{ zones: RecruitmentZone[] }>('/api/zones'),
        apiRequest<{ profiles: CandidateProfile[] }>('/api/candidate-profiles'),
      ]);
      setZones(zonesRes.zones);
      setProfiles(profilesRes.profiles);

      if (isAdmin) {
        const usersRes = await apiRequest<{ users: User[] }>('/api/admin/users');
        setUsers(usersRes.users);
      }
    } catch {
      // keep previous state gracefully
    } finally {
      setLoading(false);
    }
  }, [isStaff, isAdmin]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  if (!isStaff) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <ShieldCheck className="mx-auto h-12 w-12 text-sky-600 dark:text-sky-400" />
        <h1 className="mt-4 text-2xl font-bold text-[#0f2b5c] dark:text-white">
          Khu vực Quản trị Nhân sự HR - CND
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          {needsAdminSetup
            ? 'Hệ thống chưa có tài khoản Admin nào. Hãy thiết lập tài khoản quản trị viên đầu tiên ngay bây giờ.'
            : 'Vui lòng đăng nhập bằng tài khoản Admin hoặc Nhà tuyển dụng (HR) để quản lý khu vực và hồ sơ ứng viên.'}
        </p>
        <button
          type="button"
          onClick={() => onOpenAuth(needsAdminSetup ? 'setup-admin' : 'login')}
          className="neon-blue-btn mt-6 rounded-xl px-6 py-2.5 text-sm font-bold text-white cursor-pointer"
        >
          {needsAdminSetup ? 'Thiết lập tài khoản Admin' : 'Đăng nhập quản trị'}
        </button>
      </div>
    );
  }

  const navItems: { key: AdminTab; label: string; icon: React.ComponentType<{ className?: string }>; adminOnly?: boolean }[] = [
    { key: 'overview', label: 'Tổng quan', icon: LayoutDashboard },
    { key: 'zones', label: 'Khu vực tuyển dụng', icon: Layers, adminOnly: true },
    { key: 'profiles', label: 'Hồ sơ ứng viên', icon: FileText },
    { key: 'users', label: 'Tài khoản & Phân quyền', icon: Users, adminOnly: true },
    { key: 'settings', label: 'Tỷ giá & Cấu hình', icon: Settings, adminOnly: true },
  ];

  const visibleNav = navItems.filter((n) => !n.adminOnly || isAdmin);
  const currentTitle = visibleNav.find((n) => n.key === tab)?.label || 'Tổng quan';

  const handleRefreshAll = async () => {
    await Promise.all([loadAll(), Promise.resolve(onPublicDataChanged())]);
  };

  // Real computed metrics from DB records only (zero mock data)
  const activeZonesCount = zones.filter((z) => z.isActive).length;
  const newProfilesCount = profiles.filter((p) => p.status === 'NEW').length;
  const interviewProfilesCount = profiles.filter((p) => p.status === 'INTERVIEW').length;
  const hiredProfilesCount = profiles.filter((p) => p.status === 'HIRED').length;
  const recentProfiles = profiles.slice(0, 6);

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Sidebar Navigation */}
        <aside className="lg:col-span-3 xl:col-span-2">
          <div className="sticky top-24 rounded-2xl border border-sky-200/80 bg-white p-3 shadow-sm dark:border-sky-900/60 dark:bg-slate-900">
            <div className="mb-3 border-b border-slate-100 px-3 pb-3 dark:border-slate-800">
              <p className="text-xs font-semibold text-sky-700 dark:text-sky-300">
                {user?.role === 'ADMIN' ? 'Quản trị viên (Admin)' : 'Nhà tuyển dụng (HR)'}
              </p>
              <p className="mt-0.5 truncate text-sm font-extrabold text-[#0f2b5c] dark:text-white">
                {user?.fullName}
              </p>
              {!isAdmin && (
                <p className="mt-1 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                  Khu vực: {user?.assignedZones && user.assignedZones.toUpperCase() !== 'ALL' ? user.assignedZones : 'Tất cả'}
                </p>
              )}
            </div>
            <nav className="flex flex-row gap-1 overflow-x-auto lg:flex-col">
              {visibleNav.map((item) => {
                const Icon = item.icon;
                const active = tab === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setTab(item.key)}
                    className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                      active
                        ? 'bg-sky-50 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {item.label}
                  </button>
                );
              })}
            </nav>
          </div>
        </aside>

        {/* Main Workspace */}
        <main className="min-w-0 lg:col-span-9 xl:col-span-10 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Quản trị HR - CND / <span className="text-[#0f2b5c] dark:text-white">{currentTitle}</span>
              </p>
              <h1 className="mt-0.5 text-xl font-extrabold text-[#0f2b5c] dark:text-white sm:text-2xl">
                {currentTitle}
              </h1>
            </div>

            <button
              type="button"
              onClick={handleRefreshAll}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Đồng bộ dữ liệu
            </button>
          </div>

          {tab === 'overview' && (
            <div className="space-y-6">
              {/* Real DB KPI Summary Cards */}
              <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                <div className="neon-outline-panel rounded-2xl bg-white p-5 dark:bg-slate-900">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Khu vực đang mở</p>
                  <p className="mt-1 font-mono text-3xl font-extrabold text-[#0f2b5c] dark:text-white tabular-nums">
                    {activeZonesCount}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">Tổng {zones.length} khu vực</p>
                </div>
                <div className="neon-outline-panel rounded-2xl bg-white p-5 dark:bg-slate-900">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Tổng hồ sơ ứng viên</p>
                  <p className="mt-1 font-mono text-3xl font-extrabold text-sky-700 dark:text-sky-300 tabular-nums">
                    {profiles.length}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">{newProfilesCount} hồ sơ mới gửi</p>
                </div>
                <div className="neon-outline-panel rounded-2xl bg-white p-5 dark:bg-slate-900">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Hẹn phỏng vấn</p>
                  <p className="mt-1 font-mono text-3xl font-extrabold text-amber-600 dark:text-amber-300 tabular-nums">
                    {interviewProfilesCount}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">Đã nhận việc: {hiredProfilesCount}</p>
                </div>
                <div className="neon-outline-panel rounded-2xl bg-white p-5 dark:bg-slate-900">
                  <div className="flex items-center justify-between gap-2">
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
                      <ArrowLeftRight className="h-3.5 w-3.5 text-sky-600" />
                      Tỷ giá USDT/VND
                    </p>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => setTab('settings')}
                        className="text-[11px] font-bold text-sky-600 hover:underline dark:text-sky-300 cursor-pointer"
                      >
                        Mở cài đặt
                      </button>
                    )}
                  </div>
                  <p className="mt-1 font-mono text-2xl font-extrabold text-[#0f2b5c] dark:text-sky-200 tabular-nums">
                    {new Intl.NumberFormat('vi-VN').format(portalConfig.usdtToVndRate)}
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-sky-700 dark:text-sky-300 truncate">
                    NTD: {portalConfig.recruiterUsername}
                  </p>
                </div>
              </div>

              {/* Admin Inline Quick Editor for USDT/VND Rate & Recruiter Username */}
              {isAdmin && (
                <form
                  onSubmit={handleQuickSavePortal}
                  className="neon-outline-panel rounded-2xl bg-gradient-to-r from-sky-50/95 via-white to-sky-50/70 p-5 space-y-4 dark:from-[#0d2248] dark:via-slate-900 dark:to-[#0a1d3d]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-extrabold text-[#0f2b5c] dark:text-white flex items-center gap-2">
                        <ArrowLeftRight className="h-4 w-4 text-sky-600 dark:text-sky-300" />
                        Chỉnh nhanh Tỷ giá USDT/VND & Username nhà tuyển dụng
                      </h2>
                      <p className="text-xs text-slate-600 dark:text-sky-200/80">
                        Khi lưu, toàn bộ mức lương, thưởng và phụ cấp trên sảnh tuyển dụng sẽ tự động quy đổi theo tỷ giá mới.
                      </p>
                    </div>
                  </div>

                  {quickMsg && (
                    <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-medium text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      {quickMsg}
                    </div>
                  )}
                  {quickErr && (
                    <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
                      {quickErr}
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 sm:items-end">
                    <div className="sm:col-span-4">
                      <label className="block text-xs font-bold text-[#0f2b5c] dark:text-sky-100">
                        Tỷ giá 1 USDT (VND)
                      </label>
                      <input
                        type="number"
                        required
                        min={1000}
                        step={1}
                        value={quickRate}
                        onChange={(e) => setQuickRate(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-sky-300 bg-white px-3.5 py-2 font-mono text-sm font-bold text-slate-900 dark:border-sky-700 dark:bg-slate-950 dark:text-white"
                      />
                    </div>
                    <div className="sm:col-span-5">
                      <label className="block text-xs font-bold text-[#0f2b5c] dark:text-sky-100">
                        Username nhà tuyển dụng (hiển thị đầu Form)
                      </label>
                      <input
                        required
                        value={quickRecruiter}
                        onChange={(e) => setQuickRecruiter(e.target.value)}
                        placeholder="@hrcnd_admin"
                        className="mt-1 w-full rounded-xl border border-sky-300 bg-white px-3.5 py-2 font-mono text-sm font-bold text-slate-900 dark:border-sky-700 dark:bg-slate-950 dark:text-white"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <button
                        type="submit"
                        disabled={quickSaving}
                        className="neon-blue-btn inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold text-white cursor-pointer disabled:opacity-60"
                      >
                        <Save className="h-4 w-4" />
                        {quickSaving ? 'Đang lưu...' : 'Lưu tỷ giá'}
                      </button>
                    </div>
                  </div>
                </form>
              )}

              {/* Zone Breakdown */}
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <div className="lg:col-span-6 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                      Mức lương theo khu vực
                    </h2>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => setTab('zones')}
                        className="text-xs font-bold text-sky-600 hover:underline cursor-pointer"
                      >
                        Quản lý
                      </button>
                    )}
                  </div>
                  <div className="space-y-2.5">
                    {zones.map((z) => (
                      <div key={z.id} className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs dark:bg-slate-950/60">
                        <div>
                          <p className="font-bold text-slate-900 dark:text-white">{z.name}</p>
                          <p className="font-mono text-[11px] text-slate-500">{z.profileCount} hồ sơ</p>
                        </div>
                        <div className="text-right font-mono tabular-nums">
                          <p className="font-bold text-sky-700 dark:text-sky-300">{formatUsdt(z.baseSalaryUsdt)}</p>
                          <p className="text-[11px] text-slate-500">{formatVnd(z.baseSalaryUsdt, portalConfig.usdtToVndRate)}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Recent Candidate Profiles */}
                <div className="lg:col-span-6 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                      Hồ sơ ứng viên mới nhất
                    </h2>
                    <button
                      type="button"
                      onClick={() => setTab('profiles')}
                      className="text-xs font-bold text-sky-600 hover:underline cursor-pointer"
                    >
                      Xem tất cả
                    </button>
                  </div>
                  {recentProfiles.length === 0 ? (
                    <p className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                      Chưa có hồ sơ ứng viên nào được gửi lên hệ thống.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {recentProfiles.map((p) => {
                        const st = PROFILE_STATUS_META[p.status] || PROFILE_STATUS_META.NEW;
                        return (
                          <div key={p.id} className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs dark:bg-slate-950/60">
                            <div className="min-w-0">
                              <p className="truncate font-bold text-slate-900 dark:text-white">{p.vietnameseName}</p>
                              <p className="text-[11px] text-slate-500">
                                {p.interviewPosition} · {formatDateTimeVi(p.createdAt)}
                              </p>
                            </div>
                            <span className={`shrink-0 font-bold ${st.colorClass}`}>{st.label}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === 'zones' && isAdmin && (
            <AdminZones
              zones={zones}
              portalConfig={portalConfig}
              onRefresh={handleRefreshAll}
              onPreviewZone={onPreviewZone}
            />
          )}

          {tab === 'profiles' && (
            <AdminCandidateForms
              profiles={profiles}
              zones={zones}
              isAdmin={isAdmin}
              onRefresh={handleRefreshAll}
            />
          )}

          {tab === 'users' && isAdmin && (
            <AdminUsers
              users={users}
              zones={zones}
              currentUserId={user.id}
              onRefresh={handleRefreshAll}
            />
          )}

          {tab === 'settings' && isAdmin && (
            <AdminSettings
              settings={settings}
              portalConfig={portalConfig}
              onSaved={(next) => {
                onSettingsUpdated(next);
                notifyDataSync('settings');
                handleRefreshAll();
              }}
              onPortalConfigSaved={(next) => {
                onPortalConfigUpdated(next);
                handleRefreshAll();
              }}
            />
          )}
        </main>
      </div>
    </div>
  );
}
