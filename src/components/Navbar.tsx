import { useState } from 'react';
import { LogOut, Menu, User as UserIcon, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { AppearancePopover } from './AppearancePopover';

export type AppRoute = 'home' | 'jobs' | 'candidate' | 'admin';

interface NavbarProps {
  route: AppRoute;
  onNavigate: (route: AppRoute, sectionId?: string) => void;
  onOpenAuth: (tab?: 'login' | 'register' | 'setup-admin') => void;
}

export function Navbar({ route, onNavigate, onOpenAuth }: NavbarProps) {
  const { user, logout, needsAdminSetup } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isStaff = user?.role === 'ADMIN' || user?.role === 'HR';

  const handleNav = (target: AppRoute, sectionId?: string) => {
    setMobileOpen(false);
    onNavigate(target, sectionId);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-950/95">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-6 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => handleNav('home')}
          className="text-lg font-extrabold tracking-tight text-[var(--brand-text)] whitespace-nowrap shrink-0 cursor-pointer"
        >
          HR - CND
        </button>

        {/* Zone 2: 4 concise single-line nav links */}
        <nav className="hidden md:flex items-center gap-7 text-sm font-medium">
          <button
            type="button"
            onClick={() => handleNav('home')}
            className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              route === 'home'
                ? 'text-[var(--brand-text)]'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
            }`}
          >
            Trang chủ
          </button>
          <button
            type="button"
            onClick={() => handleNav('jobs')}
            className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              route === 'jobs'
                ? 'text-[var(--brand-text)]'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
            }`}
          >
            Việc làm
          </button>
          <button
            type="button"
            onClick={() => handleNav('home', 'benefits')}
            className="whitespace-nowrap shrink-0 text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white transition-colors cursor-pointer"
          >
            Phúc lợi
          </button>
          <button
            type="button"
            onClick={() => handleNav('candidate')}
            className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              route === 'candidate'
                ? 'text-[var(--brand-text)]'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
            }`}
          >
            {user && !isStaff ? 'Hồ sơ của tôi' : 'Tra cứu CV'}
          </button>
          {(isStaff || needsAdminSetup) && (
            <button
              type="button"
              onClick={() => (isStaff ? handleNav('admin') : onOpenAuth('setup-admin'))}
              className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                route === 'admin'
                  ? 'text-[var(--brand-text)]'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              {isStaff ? 'Quản trị' : 'Thiết lập Admin'}
            </button>
          )}
        </nav>

        {/* Zone 3: Theme/Color controls + Primary account action */}
        <div className="flex items-center gap-2 shrink-0">
          <AppearancePopover />

          {user ? (
            <div className="hidden sm:flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleNav(isStaff ? 'admin' : 'candidate')}
                className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm font-medium text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <UserIcon className="h-3.5 w-3.5 text-[var(--brand-text)]" />
                <span className="max-w-[120px] truncate">{user.fullName}</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  await logout();
                  handleNav('home');
                }}
                title="Đăng xuất"
                aria-label="Đăng xuất"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-rose-50 hover:text-rose-600 dark:text-slate-400 dark:hover:bg-rose-950/50 dark:hover:text-rose-400 transition-colors cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="btn-bounce hidden sm:inline-flex items-center justify-center rounded-lg bg-[var(--brand)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--brand-hover)] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Đăng nhập
            </button>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Mở menu điều hướng"
            className="flex md:hidden h-9 w-9 items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Menu Drawer */}
      {mobileOpen && (
        <div className="border-t border-slate-200 bg-white px-4 py-4 dark:border-slate-800 dark:bg-slate-950 md:hidden">
          <div className="flex flex-col space-y-1">
            <button
              type="button"
              onClick={() => handleNav('home')}
              className="rounded-lg px-3 py-2.5 text-left text-sm font-medium text-slate-800 hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-slate-900"
            >
              Trang chủ
            </button>
            <button
              type="button"
              onClick={() => handleNav('jobs')}
              className="rounded-lg px-3 py-2.5 text-left text-sm font-medium text-slate-800 hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-slate-900"
            >
              Việc làm đang tuyển
            </button>
            <button
              type="button"
              onClick={() => handleNav('home', 'benefits')}
              className="rounded-lg px-3 py-2.5 text-left text-sm font-medium text-slate-800 hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-slate-900"
            >
              Phúc lợi & Môi trường
            </button>
            <button
              type="button"
              onClick={() => handleNav('candidate')}
              className="rounded-lg px-3 py-2.5 text-left text-sm font-medium text-slate-800 hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-slate-900"
            >
              {user && !isStaff ? 'Hồ sơ của tôi' : 'Tra cứu hồ sơ CV'}
            </button>
            {(isStaff || needsAdminSetup) && (
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  if (isStaff) handleNav('admin');
                  else onOpenAuth('setup-admin');
                }}
                className="rounded-lg px-3 py-2.5 text-left text-sm font-medium text-[var(--brand-text)] hover:bg-[var(--brand-soft)]"
              >
                {isStaff ? 'Bảng quản trị HR' : 'Thiết lập tài khoản Admin'}
              </button>
            )}
          </div>

          <div className="mt-4 border-t border-slate-200 pt-4 dark:border-slate-800">
            {user ? (
              <div className="flex items-center justify-between">
                <div className="text-sm">
                  <p className="font-semibold text-slate-900 dark:text-slate-100">{user.fullName}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">@{user.username}</p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await logout();
                    handleNav('home');
                  }}
                  className="rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-600 dark:border-rose-900 dark:text-rose-400"
                >
                  Đăng xuất
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    onOpenAuth('login');
                  }}
                  className="rounded-lg bg-[var(--brand)] px-4 py-2.5 text-sm font-semibold text-white"
                >
                  Đăng nhập
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    onOpenAuth('register');
                  }}
                  className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-800 dark:border-slate-700 dark:text-slate-100"
                >
                  Đăng ký
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
