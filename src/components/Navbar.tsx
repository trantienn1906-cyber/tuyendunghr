import { useState } from 'react';
import { LogOut, Menu, User as UserIcon, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { AppearancePopover } from './AppearancePopover';

export type AppRoute = 'home' | 'candidate-form' | 'candidate' | 'admin';

interface NavbarProps {
  route: AppRoute;
  onNavigate: (route: AppRoute) => void;
  onOpenAuth: (tab?: 'login' | 'register' | 'setup-admin') => void;
}

export function Navbar({ route, onNavigate, onOpenAuth }: NavbarProps) {
  const { user, logout, needsAdminSetup } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isStaff = user?.role === 'ADMIN' || user?.role === 'HR';

  const handleNav = (target: AppRoute) => {
    setMobileOpen(false);
    onNavigate(target);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-sky-200/70 bg-white/95 backdrop-blur-md dark:border-sky-900/60 dark:bg-[#07152e]/95">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-6 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Brand wordmark */}
        <button
          type="button"
          onClick={() => handleNav('home')}
          className="text-lg font-extrabold tracking-tight text-[#0f2b5c] dark:text-sky-300 whitespace-nowrap shrink-0 cursor-pointer"
        >
          HR - CND
        </button>

        {/* Zone 2: Concise single-line links */}
        <nav className="hidden md:flex items-center gap-7 text-sm font-semibold">
          <button
            type="button"
            onClick={() => handleNav('home')}
            className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              route === 'home'
                ? 'text-sky-600 dark:text-sky-300'
                : 'text-slate-600 hover:text-[#0f2b5c] dark:text-slate-300 dark:hover:text-white'
            }`}
          >
            Sảnh tuyển dụng
          </button>
          <button
            type="button"
            onClick={() => handleNav('candidate-form')}
            className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              route === 'candidate-form'
                ? 'text-sky-600 dark:text-sky-300'
                : 'text-slate-600 hover:text-[#0f2b5c] dark:text-slate-300 dark:hover:text-white'
            }`}
          >
            Điền hồ sơ
          </button>
          <button
            type="button"
            onClick={() => handleNav('candidate')}
            className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              route === 'candidate'
                ? 'text-sky-600 dark:text-sky-300'
                : 'text-slate-600 hover:text-[#0f2b5c] dark:text-slate-300 dark:hover:text-white'
            }`}
          >
            {user && !isStaff ? 'Hồ sơ của tôi' : 'Tra cứu hồ sơ'}
          </button>
          {(isStaff || needsAdminSetup) && (
            <button
              type="button"
              onClick={() => (isStaff ? handleNav('admin') : onOpenAuth('setup-admin'))}
              className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                route === 'admin'
                  ? 'text-sky-600 dark:text-sky-300'
                  : 'text-slate-600 hover:text-[#0f2b5c] dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              {isStaff ? 'Quản trị' : 'Thiết lập Admin'}
            </button>
          )}
        </nav>

        {/* Zone 3: Theme controls + Account action */}
        <div className="flex items-center gap-2 shrink-0">
          <AppearancePopover />

          {user ? (
            <div className="hidden sm:flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleNav(isStaff ? 'admin' : 'candidate')}
                className="flex items-center gap-2 rounded-xl border border-sky-200 bg-sky-50/70 px-3 py-1.5 text-sm font-semibold text-[#0f2b5c] hover:bg-sky-100 dark:border-sky-800 dark:bg-[#0d2248] dark:text-sky-100 dark:hover:bg-sky-900/60 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <UserIcon className="h-3.5 w-3.5 text-sky-600 dark:text-sky-300" />
                <span className="max-w-[130px] truncate">{user.fullName}</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  await logout();
                  handleNav('home');
                }}
                title="Đăng xuất"
                aria-label="Đăng xuất"
                className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 hover:bg-rose-50 hover:text-rose-600 dark:text-slate-400 dark:hover:bg-rose-950/50 dark:hover:text-rose-400 transition-colors cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="neon-blue-btn hidden sm:inline-flex items-center justify-center rounded-xl px-4 py-2 text-sm font-bold text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              Đăng nhập
            </button>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Mở menu điều hướng"
            className="flex md:hidden h-9 w-9 items-center justify-center rounded-xl text-slate-700 hover:bg-sky-50 dark:text-slate-200 dark:hover:bg-sky-900/40 cursor-pointer"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="border-t border-sky-100 bg-white px-4 py-4 dark:border-sky-900 dark:bg-[#07152e] md:hidden">
          <div className="flex flex-col space-y-1">
            <button
              type="button"
              onClick={() => handleNav('home')}
              className="rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-slate-800 hover:bg-sky-50 dark:text-slate-100 dark:hover:bg-sky-950/60"
            >
              Sảnh tuyển dụng
            </button>
            <button
              type="button"
              onClick={() => handleNav('candidate-form')}
              className="rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-slate-800 hover:bg-sky-50 dark:text-slate-100 dark:hover:bg-sky-950/60"
            >
              Điền hồ sơ ứng viên
            </button>
            <button
              type="button"
              onClick={() => handleNav('candidate')}
              className="rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-slate-800 hover:bg-sky-50 dark:text-slate-100 dark:hover:bg-sky-950/60"
            >
              {user && !isStaff ? 'Hồ sơ của tôi' : 'Tra cứu hồ sơ'}
            </button>
            {(isStaff || needsAdminSetup) && (
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  if (isStaff) handleNav('admin');
                  else onOpenAuth('setup-admin');
                }}
                className="rounded-xl px-3 py-2.5 text-left text-sm font-bold text-sky-700 hover:bg-sky-50 dark:text-sky-300 dark:hover:bg-sky-950/60"
              >
                {isStaff ? 'Bảng quản trị HR' : 'Thiết lập tài khoản Admin'}
              </button>
            )}
          </div>

          <div className="mt-4 border-t border-sky-100 pt-4 dark:border-sky-900">
            {user ? (
              <div className="flex items-center justify-between">
                <div className="text-sm">
                  <p className="font-bold text-slate-900 dark:text-slate-100">{user.fullName}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">@{user.username}</p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await logout();
                    handleNav('home');
                  }}
                  className="rounded-xl border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-600 dark:border-rose-900 dark:text-rose-400"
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
                  className="neon-blue-btn rounded-xl px-4 py-2.5 text-sm font-bold text-white"
                >
                  Đăng nhập
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    onOpenAuth('register');
                  }}
                  className="rounded-xl border border-sky-300 px-4 py-2.5 text-sm font-bold text-[#0f2b5c] dark:border-sky-700 dark:text-sky-200"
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
