import React, { useEffect, useState } from 'react';
import { ArrowLeft, Eye, EyeOff, ShieldCheck, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { TelegramIcon } from '../components/TelegramIcon';
import { AppearancePopover } from '../components/AppearancePopover';
import type { User } from '../types';

interface AuthPageProps {
  initialTab?: 'login' | 'register' | 'setup-admin';
  onSuccess: (user: User) => void;
  onBackHome: () => void;
  onReplayIntro?: () => void;
}

export function AuthPage({
  initialTab = 'login',
  onSuccess,
  onBackHome,
  onReplayIntro,
}: AuthPageProps) {
  const { login, register, setupAdmin, needsAdminSetup } = useAuth();
  const [tab, setTab] = useState<'login' | 'register' | 'setup-admin'>(
    initialTab === 'setup-admin' && !needsAdminSetup ? 'login' : initialTab
  );

  // Login fields
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);

  // Register fields
  const [fullName, setFullName] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [telegramPhone, setTelegramPhone] = useState('');
  const [telegramUsername, setTelegramUsername] = useState('');
  const [acceptPrivacy, setAcceptPrivacy] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);

  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setTab(initialTab === 'setup-admin' && !needsAdminSetup ? 'login' : initialTab);
    setError('');
  }, [initialTab, needsAdminSetup]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (tab !== 'login' && password !== confirmPassword) {
      setError('Mật khẩu xác nhận không khớp.');
      return;
    }

    if (tab === 'register' && !acceptPrivacy) {
      setError('Vui lòng đồng ý với chính sách bảo mật trước khi đăng ký.');
      return;
    }

    setSubmitting(true);
    try {
      let signedIn: User;
      if (tab === 'login') {
        signedIn = await login(username, password, rememberMe);
      } else if (tab === 'register') {
        signedIn = await register({
          username,
          password,
          fullName,
          telegramPhone,
          telegramUsername: telegramUsername.replace(/^@+/, ''),
          acceptPrivacy,
        });
      } else {
        signedIn = await setupAdmin({
          username,
          password,
          fullName,
          phone: telegramPhone,
        });
      }
      onSuccess(signedIn);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Có lỗi xảy ra, vui lòng thử lại.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 animate-page-in flex flex-col">
      {/* Compact top bar */}
      <div className="border-b border-slate-200 bg-white/90 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-950/90">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <button
            type="button"
            onClick={onBackHome}
            className="btn-bounce inline-flex items-center gap-2 text-sm font-semibold text-slate-700 hover:text-[var(--brand-text)] dark:text-slate-200 cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            Xem trang tuyển dụng
          </button>
          <div className="flex items-center gap-2">
            {onReplayIntro && (
              <button
                type="button"
                onClick={onReplayIntro}
                className="btn-bounce hidden sm:inline-flex rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-900 cursor-pointer"
              >
                Xem lại mở đầu
              </button>
            )}
            <AppearancePopover />
          </div>
        </div>
      </div>

      {/* Main Split Card */}
      <div className="mx-auto flex w-full max-w-5xl flex-1 items-center px-4 py-10 sm:px-6">
        <div className="grid w-full grid-cols-1 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lg dark:border-slate-800 dark:bg-slate-900 lg:grid-cols-12">
          {/* Brand Visual Panel */}
          <div
            className="relative flex flex-col items-center justify-between p-8 text-center text-white lg:col-span-5"
            style={{
              background:
                'linear-gradient(155deg, #0c4a6e 0%, var(--brand) 55%, #0284c7 100%)',
            }}
          >
            <div className="w-full text-left">
              <p className="text-lg font-extrabold tracking-tight">HR - CND</p>
              <p className="mt-1 text-xs text-sky-100">Hệ thống Tuyển dụng & Nhân sự</p>
            </div>

            <div className="my-8 flex flex-col items-center">
              <div className="w-56 overflow-hidden rounded-2xl border border-white/40 bg-[#0645ad] shadow-2xl sm:w-64">
                <img
                  src="/assets/aistudio/image_0be104f6.png"
                  alt="Tiến Yonex - CND"
                  referrerPolicy="no-referrer"
                  className="block h-auto w-full object-contain"
                />
              </div>
              <h1 className="mt-6 text-xl font-extrabold leading-snug text-balance">
                Chào mừng đến với đại gia đình <span className="cnd-3d-glow">CND</span>
              </h1>
              <p className="mt-2.5 max-w-xs text-xs leading-relaxed text-sky-100">
                Đăng nhập hoặc tạo tài khoản nhanh bằng tên tài khoản và mật khẩu — không cần Gmail, Google hay mã OTP.
              </p>
            </div>

            <div className="w-full rounded-xl bg-white/10 px-4 py-3 text-xs text-sky-50 backdrop-blur-xs">
              5 khối đang tuyển: HR · SALE · TELESALE · SEO · IT
            </div>
          </div>

          {/* Auth Form Panel */}
          <div className="p-6 sm:p-9 lg:col-span-7">
            <div className="flex gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => { setTab('login'); setError(''); }}
                className={`btn-bounce flex-1 rounded-lg py-2.5 text-sm font-semibold cursor-pointer ${
                  tab === 'login'
                    ? 'bg-white text-[var(--brand-text)] shadow-sm dark:bg-slate-950'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                Đăng nhập
              </button>
              <button
                type="button"
                onClick={() => { setTab('register'); setError(''); }}
                className={`btn-bounce flex-1 rounded-lg py-2.5 text-sm font-semibold cursor-pointer ${
                  tab === 'register'
                    ? 'bg-white text-[var(--brand-text)] shadow-sm dark:bg-slate-950'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                Đăng ký
              </button>
              {needsAdminSetup && (
                <button
                  type="button"
                  onClick={() => { setTab('setup-admin'); setError(''); }}
                  className={`btn-bounce flex-1 rounded-lg py-2.5 text-sm font-semibold cursor-pointer ${
                    tab === 'setup-admin'
                      ? 'bg-white text-[var(--brand-text)] shadow-sm dark:bg-slate-950'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  Tạo Admin
                </button>
              )}
            </div>

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              {tab === 'setup-admin' && (
                <div className="flex items-start gap-2.5 rounded-xl border border-[var(--brand-border)] bg-[var(--brand-soft)] px-4 py-3 text-xs text-[var(--brand-text)]">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    Khởi tạo tài khoản quản trị viên đầu tiên cho HR - CND. Biểu mẫu này sẽ tự động khóa sau khi hoàn tất.
                  </span>
                </div>
              )}

              {error && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300">
                  {error}
                </div>
              )}

              {tab !== 'login' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Họ và tên *
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Nguyễn Văn An"
                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 focus:border-[var(--brand)] focus:outline-none focus:ring-2 focus:ring-[var(--brand)]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Tên tài khoản *
                </label>
                <input
                  type="text"
                  required
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder={tab === 'setup-admin' ? 'admin.cnd' : 'nguyenvanan'}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 focus:border-[var(--brand)] focus:outline-none focus:ring-2 focus:ring-[var(--brand)]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              {tab === 'register' && (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Số điện thoại Telegram *
                    </label>
                    <div className="relative mt-1.5">
                      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2">
                        <TelegramIcon className="h-5 w-5" />
                      </span>
                      <input
                        type="tel"
                        required
                        value={telegramPhone}
                        onChange={(e) => setTelegramPhone(e.target.value)}
                        placeholder="0901234567"
                        className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 focus:border-[var(--brand)] focus:outline-none focus:ring-2 focus:ring-[var(--brand)]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Username Telegram *
                    </label>
                    <div className="mt-1.5 flex items-center overflow-hidden rounded-xl border border-slate-300 bg-white focus-within:border-[var(--brand)] focus-within:ring-2 focus-within:ring-[var(--brand)]/20 dark:border-slate-700 dark:bg-slate-950">
                      <span className="select-none border-r border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-bold text-[#229ED9] dark:border-slate-800 dark:bg-slate-900">
                        @
                      </span>
                      <input
                        type="text"
                        required
                        value={telegramUsername}
                        onChange={(e) => setTelegramUsername(e.target.value.replace(/^@+/, ''))}
                        placeholder="ten_telegram"
                        className="w-full bg-transparent px-3 py-2.5 text-sm text-slate-900 focus:outline-none dark:text-white"
                      />
                    </div>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Mật khẩu *
                </label>
                <div className="relative mt-1.5">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete={tab === 'login' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={tab === 'setup-admin' ? 'Tối thiểu 8 ký tự' : 'Tối thiểu 6 ký tự'}
                    className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-4 pr-11 text-sm text-slate-900 focus:border-[var(--brand)] focus:outline-none focus:ring-2 focus:ring-[var(--brand)]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {tab !== 'login' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Xác nhận mật khẩu *
                  </label>
                  <div className="relative mt-1.5">
                    <input
                      type={showConfirmPassword ? 'text' : 'password'}
                      required
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Nhập lại mật khẩu"
                      className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-4 pr-11 text-sm text-slate-900 focus:border-[var(--brand)] focus:outline-none focus:ring-2 focus:ring-[var(--brand)]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((v) => !v)}
                      aria-label={showConfirmPassword ? 'Ẩn mật khẩu xác nhận' : 'Hiện mật khẩu xác nhận'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                    >
                      {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
              )}

              {tab === 'login' && (
                <div className="flex items-center justify-between">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 accent-[var(--brand)]"
                    />
                    Ghi nhớ đăng nhập (30 ngày)
                  </label>
                </div>
              )}

              {tab === 'register' && (
                <label className="flex cursor-pointer items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300">
                  <input
                    type="checkbox"
                    required
                    checked={acceptPrivacy}
                    onChange={(e) => setAcceptPrivacy(e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 accent-[var(--brand)]"
                  />
                  <span>
                    Tôi đã đọc và đồng ý với{' '}
                    <button
                      type="button"
                      onClick={() => setPrivacyOpen(true)}
                      className="font-semibold text-[var(--brand-text)] hover:underline cursor-pointer"
                    >
                      Chính sách bảo mật
                    </button>{' '}
                    của HR - CND.
                  </span>
                </label>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="btn-bounce w-full rounded-xl bg-[var(--brand)] px-5 py-3 text-sm font-bold text-white shadow-sm hover:bg-[var(--brand-hover)] disabled:opacity-60 cursor-pointer"
              >
                {submitting
                  ? 'Đang xử lý...'
                  : tab === 'login'
                  ? 'Đăng nhập ngay'
                  : tab === 'register'
                  ? 'Hoàn tất đăng ký'
                  : 'Khởi tạo quyền Admin'}
              </button>

              <p className="pt-1 text-center text-xs text-slate-500 dark:text-slate-400">
                Hoặc{' '}
                <button
                  type="button"
                  onClick={onBackHome}
                  className="font-semibold text-[var(--brand-text)] hover:underline cursor-pointer"
                >
                  xem các vị trí tuyển dụng trước
                </button>
              </p>
            </form>
          </div>
        </div>
      </div>

      {/* Privacy Policy Modal */}
      {privacyOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Chính sách bảo mật HR - CND
              </h3>
              <button
                type="button"
                onClick={() => setPrivacyOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-3 space-y-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              <p>1. Thông tin tài khoản, số điện thoại Telegram, username Telegram và tệp CV của bạn chỉ được sử dụng cho mục đích tuyển dụng và trao đổi lịch phỏng vấn tại HR - CND.</p>
              <p>2. Mật khẩu được băm bảo mật một chiều (scrypt) và không lưu dưới dạng văn bản thuần.</p>
              <p>3. Chúng tôi cam kết không chia sẻ dữ liệu ứng viên cho bên thứ ba khi chưa có sự đồng ý.</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setAcceptPrivacy(true);
                setPrivacyOpen(false);
              }}
              className="btn-bounce mt-5 w-full rounded-xl bg-[var(--brand)] py-2.5 text-xs font-semibold text-white cursor-pointer"
            >
              Tôi đã hiểu và đồng ý
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
