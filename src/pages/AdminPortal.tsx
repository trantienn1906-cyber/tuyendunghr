import { useCallback, useEffect, useState } from 'react';
import {
  Briefcase,
  CalendarClock,
  FileText,
  LayoutDashboard,
  RefreshCw,
  Settings,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { apiRequest } from '../api';
import { useAuth } from '../contexts/AuthContext';
import type { Application, DashboardStats, Interview, Job, SiteSettings, User } from '../types';
import { DashboardOverview } from './admin/DashboardOverview';
import { AdminJobs } from './admin/AdminJobs';
import { AdminApplications } from './admin/AdminApplications';
import { AdminInterviews } from './admin/AdminInterviews';
import { AdminUsers } from './admin/AdminUsers';
import { AdminSettings } from './admin/AdminSettings';

type AdminTab = 'overview' | 'jobs' | 'applications' | 'interviews' | 'users' | 'settings';

interface AdminPortalProps {
  settings: SiteSettings | null;
  onSettingsUpdated: (next: SiteSettings) => void;
  onPublicJobsChanged: () => void;
  onOpenAuth: (tab?: 'login' | 'register' | 'setup-admin') => void;
}

export function AdminPortal({
  settings,
  onSettingsUpdated,
  onPublicJobsChanged,
  onOpenAuth,
}: AdminPortalProps) {
  const { user, needsAdminSetup } = useAuth();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [applications, setApplications] = useState<Application[]>([]);
  const [interviews, setInterviews] = useState<Interview[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [preselectedApp, setPreselectedApp] = useState<Application | null>(null);

  const isAdmin = user?.role === 'ADMIN';
  const isStaff = user?.role === 'ADMIN' || user?.role === 'HR';

  const loadAll = useCallback(async () => {
    if (!isStaff) return;
    setLoading(true);
    try {
      const [statsRes, jobsRes, appsRes, intRes] = await Promise.all([
        apiRequest<DashboardStats>('/api/dashboard/stats'),
        apiRequest<{ jobs: Job[] }>('/api/jobs'),
        apiRequest<{ applications: Application[] }>('/api/applications'),
        apiRequest<{ interviews: Interview[] }>('/api/interviews'),
      ]);
      setStats(statsRes);
      setJobs(jobsRes.jobs);
      setApplications(appsRes.applications);
      setInterviews(intRes.interviews);

      if (isAdmin) {
        const usersRes = await apiRequest<{ users: User[] }>('/api/admin/users');
        setUsers(usersRes.users);
      }
    } catch {
      // handled gracefully by keeping previous state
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
        <ShieldCheck className="mx-auto h-12 w-12 text-[var(--brand-text)]" />
        <h1 className="mt-4 text-2xl font-bold text-slate-900 dark:text-white">
          Khu vực Quản trị Nhân sự HR - CND
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          {needsAdminSetup
            ? 'Hệ thống chưa có tài khoản Admin nào. Hãy thiết lập tài khoản quản trị viên đầu tiên ngay bây giờ.'
            : 'Vui lòng đăng nhập bằng tài khoản Admin hoặc HR để truy cập dashboard và quản lý tuyển dụng.'}
        </p>
        <button
          type="button"
          onClick={() => onOpenAuth(needsAdminSetup ? 'setup-admin' : 'login')}
          className="mt-6 rounded-lg bg-[var(--brand)] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[var(--brand-hover)] cursor-pointer"
        >
          {needsAdminSetup ? 'Thiết lập tài khoản Admin' : 'Đăng nhập quản trị'}
        </button>
      </div>
    );
  }

  const navItems: { key: AdminTab; label: string; icon: React.ComponentType<{ className?: string }>; adminOnly?: boolean }[] = [
    { key: 'overview', label: 'Tổng quan & KPI', icon: LayoutDashboard },
    { key: 'jobs', label: 'Bài tuyển dụng', icon: Briefcase },
    { key: 'applications', label: 'Hồ sơ ứng viên', icon: FileText },
    { key: 'interviews', label: 'Lịch phỏng vấn', icon: CalendarClock },
    { key: 'users', label: 'Tài khoản', icon: Users, adminOnly: true },
    { key: 'settings', label: 'Cài đặt & KPI', icon: Settings, adminOnly: true },
  ];

  const visibleNav = navItems.filter((n) => !n.adminOnly || isAdmin);
  const currentTitle = visibleNav.find((n) => n.key === tab)?.label || 'Tổng quan & KPI';

  const handleRefreshAll = () => {
    loadAll();
    onPublicJobsChanged();
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Sidebar Navigation */}
        <aside className="lg:col-span-3 xl:col-span-2">
          <div className="sticky top-24 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-3 border-b border-slate-100 px-3 pb-3 dark:border-slate-800">
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                {user?.role === 'ADMIN' ? 'Quản trị viên' : 'Nhân sự (HR)'}
              </p>
              <p className="mt-0.5 truncate text-sm font-bold text-slate-900 dark:text-white">
                {user?.fullName}
              </p>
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
                    className={`flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                      active
                        ? 'bg-[var(--brand-soft)] text-[var(--brand-text)]'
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
                Quản trị HR - CND / <span className="text-slate-900 dark:text-white">{currentTitle}</span>
              </p>
              <h1 className="mt-0.5 text-xl font-bold text-slate-900 dark:text-white sm:text-2xl">
                {currentTitle}
              </h1>
            </div>

            <button
              type="button"
              onClick={handleRefreshAll}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Đồng bộ dữ liệu
            </button>
          </div>

          {tab === 'overview' && (
            <DashboardOverview
              stats={stats}
              loading={loading}
              onJumpTab={(next) => setTab(next)}
            />
          )}

          {tab === 'jobs' && (
            <AdminJobs
              jobs={jobs}
              isAdmin={isAdmin}
              onRefresh={handleRefreshAll}
            />
          )}

          {tab === 'applications' && (
            <AdminApplications
              applications={applications}
              isAdmin={isAdmin}
              onRefresh={handleRefreshAll}
              onScheduleInterview={(app) => {
                setPreselectedApp(app);
                setTab('interviews');
              }}
            />
          )}

          {tab === 'interviews' && (
            <AdminInterviews
              interviews={interviews}
              applications={applications}
              preselectedApp={preselectedApp}
              onClearPreselected={() => setPreselectedApp(null)}
              onRefresh={handleRefreshAll}
            />
          )}

          {tab === 'users' && isAdmin && (
            <AdminUsers
              users={users}
              currentUserId={user.id}
              onRefresh={handleRefreshAll}
            />
          )}

          {tab === 'settings' && isAdmin && (
            <AdminSettings
              settings={settings}
              onSaved={(next) => {
                onSettingsUpdated(next);
                handleRefreshAll();
              }}
            />
          )}
        </main>
      </div>
    </div>
  );
}
