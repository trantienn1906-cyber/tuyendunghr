import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from './api';
import { subscribeDataSync } from './utils/sync';
import { ThemeProvider } from './contexts/ThemeContext';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { Navbar, type AppRoute } from './components/Navbar';
import { IntroSplash } from './components/IntroSplash';
import { LobbyPage } from './pages/LobbyPage';
import { ZoneDetailPage } from './pages/ZoneDetailPage';
import { CandidateFormPage } from './pages/CandidateFormPage';
import { AuthPage } from './pages/AuthPage';
import { CandidatePortal } from './pages/CandidatePortal';
import { AdminPortal } from './pages/AdminPortal';
import type { CurrencyMode, PortalConfig, RecruitmentZone, SiteSettings, User } from './types';

type ViewMode = AppRoute | 'auth' | 'zone-detail';

const INTRO_SEEN_KEY = 'hrcnd_intro_seen_v1';

const DEFAULT_PORTAL_CONFIG: PortalConfig = {
  usdtToVndRate: 25500,
  recruiterUsername: '@hrcnd_admin',
  updatedAt: '',
};

function AppContent() {
  const { user, loading: authLoading } = useAuth();
  const [showIntro, setShowIntro] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(INTRO_SEEN_KEY) !== '1';
    } catch {
      return true;
    }
  });
  const [view, setView] = useState<ViewMode>('home');
  const [isFadingOut, setIsFadingOut] = useState(false);
  const [authInitialTab, setAuthInitialTab] = useState<'login' | 'register' | 'setup-admin'>('login');

  const [zones, setZones] = useState<RecruitmentZone[]>([]);
  const [portalConfig, setPortalConfig] = useState<PortalConfig>(DEFAULT_PORTAL_CONFIG);
  const [settings, setSettings] = useState<SiteSettings | null>(null);
  const [currency, setCurrency] = useState<CurrencyMode>('USDT');
  const [selectedZone, setSelectedZone] = useState<RecruitmentZone | null>(null);
  const [formDefaultZone, setFormDefaultZone] = useState<RecruitmentZone | null>(null);
  const [loadingZones, setLoadingZones] = useState(true);
  const [syncNotice, setSyncNotice] = useState('');

  const fetchPublicData = useCallback(async (opts?: { silent?: boolean }) => {
    if (!opts?.silent) {
      setLoadingZones(true);
    }
    try {
      const [zonesRes, portalRes, settingsRes] = await Promise.all([
        apiRequest<{ zones: RecruitmentZone[] }>('/api/zones?scope=public'),
        apiRequest<{ config: PortalConfig }>('/api/portal/config'),
        apiRequest<{ settings: SiteSettings | null }>('/api/settings/public'),
      ]);
      const activeZones = zonesRes.zones.filter((z) => z.isActive);
      setZones(activeZones);
      if (portalRes.config) {
        setPortalConfig(portalRes.config);
      }
      if (settingsRes.settings) {
        setSettings(settingsRes.settings);
      }

      // If Admin removed/hid the currently viewed zone, return gracefully to the Lobby
      setSelectedZone((current) => {
        if (!current) return null;
        const fresh = activeZones.find((z) => z.id === current.id);
        if (!fresh) {
          setView((prevView) => (prevView === 'zone-detail' ? 'home' : prevView));
          setSyncNotice('Khu vực tuyển dụng bạn đang xem vừa được cập nhật hoặc ẩn bởi Admin.');
          return null;
        }
        return fresh;
      });
    } catch {
      // keep UI interactive
    } finally {
      if (!opts?.silent) {
        setLoadingZones(false);
      }
    }
  }, []);

  useEffect(() => {
    fetchPublicData();
  }, [fetchPublicData]);

  // Cross-tab instant sync whenever Admin updates zones, exchange rate, recruiter username, or profiles
  useEffect(() => {
    return subscribeDataSync((topic) => {
      if (topic === 'zones' || topic === 'portal' || topic === 'settings') {
        fetchPublicData({ silent: true });
      }
    });
  }, [fetchPublicData]);

  // Refetch live data whenever user returns to the tab/window
  useEffect(() => {
    const onFocus = () => fetchPublicData({ silent: true });
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        fetchPublicData({ silent: true });
      }
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [fetchPublicData]);

  // Auto-sync exchange rate, recruiter username & zones across devices every 15s
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        fetchPublicData({ silent: true });
      }
    }, 15000);
    return () => window.clearInterval(timer);
  }, [fetchPublicData]);

  const handleIntroFinish = useCallback(() => {
    try {
      sessionStorage.setItem(INTRO_SEEN_KEY, '1');
    } catch { /* ignore */ }
    setShowIntro(false);
    if (!user && !authLoading) {
      setAuthInitialTab('login');
      setView('auth');
    } else if (!user) {
      setAuthInitialTab('login');
      setView('auth');
    }
  }, [user, authLoading]);

  const handleReplayIntro = () => {
    try {
      sessionStorage.removeItem(INTRO_SEEN_KEY);
    } catch { /* ignore */ }
    setShowIntro(true);
  };

  const transitionToView = useCallback((fn: () => void, delayMs = 170) => {
    setIsFadingOut(true);
    window.setTimeout(() => {
      fn();
      setIsFadingOut(false);
    }, delayMs);
  }, []);

  const handleToggleCurrency = () => {
    setCurrency((prev) => (prev === 'USDT' ? 'VND' : 'USDT'));
  };

  const handleNavigate = (target: AppRoute) => {
    if (target === 'home' || target === 'candidate-form') {
      fetchPublicData({ silent: true });
    }
    setSyncNotice('');
    transitionToView(() => {
      if (target === 'candidate-form') {
        setFormDefaultZone(selectedZone || zones[0] || null);
      }
      setView(target);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }, 150);
  };

  const handleOpenAuth = (tab: 'login' | 'register' | 'setup-admin' = 'login') => {
    transitionToView(() => {
      setAuthInitialTab(tab);
      setView('auth');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }, 150);
  };

  const handleAuthSuccess = (signedIn: User) => {
    fetchPublicData();
    transitionToView(() => {
      if (signedIn.role === 'ADMIN' || signedIn.role === 'HR') {
        setView('admin');
      } else {
        setView('home');
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }, 150);
  };

  const handleSelectZone = (zone: RecruitmentZone) => {
    setSyncNotice('');
    transitionToView(() => {
      setSelectedZone(zone);
      setView('zone-detail');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }, 170);
  };

  const handleOpenCandidateForm = (zone?: RecruitmentZone) => {
    fetchPublicData({ silent: true });
    setSyncNotice('');
    transitionToView(() => {
      setFormDefaultZone(zone || selectedZone || zones[0] || null);
      setView('candidate-form');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }, 170);
  };

  const navbarRoute: AppRoute =
    view === 'zone-detail' ? 'home' : view === 'auth' ? 'home' : view;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#07142b] dark:text-slate-100">
      {showIntro && <IntroSplash onFinish={handleIntroFinish} />}

      {view === 'auth' ? (
        <AuthPage
          initialTab={authInitialTab}
          onSuccess={handleAuthSuccess}
          onBackHome={() => handleNavigate('home')}
          onReplayIntro={handleReplayIntro}
        />
      ) : (
        <>
          <Navbar
            route={navbarRoute}
            onNavigate={handleNavigate}
            onOpenAuth={handleOpenAuth}
          />

          <main className={`page-fade ${isFadingOut ? 'page-fade-out' : ''}`}>
            {syncNotice && view === 'home' && (
              <div className="mx-auto max-w-6xl px-4 pt-4 sm:px-6 lg:px-8">
                <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300">
                  <span>{syncNotice}</span>
                  <button
                    type="button"
                    onClick={() => setSyncNotice('')}
                    className="shrink-0 font-bold hover:underline cursor-pointer"
                  >
                    Đóng
                  </button>
                </div>
              </div>
            )}

            {view === 'home' && (
              <LobbyPage
                zones={zones}
                portalConfig={portalConfig}
                currency={currency}
                loading={loadingZones}
                onToggleCurrency={handleToggleCurrency}
                onSelectZone={handleSelectZone}
                onOpenCandidateForm={handleOpenCandidateForm}
                onOpenTrack={() => handleNavigate('candidate')}
              />
            )}

            {view === 'zone-detail' && selectedZone && (
              <ZoneDetailPage
                zone={selectedZone}
                portalConfig={portalConfig}
                currency={currency}
                onToggleCurrency={handleToggleCurrency}
                onBack={() => handleNavigate('home')}
                onOpenCandidateForm={(z) => handleOpenCandidateForm(z)}
              />
            )}

            {view === 'candidate-form' && (
              <CandidateFormPage
                zones={zones}
                portalConfig={portalConfig}
                defaultZone={formDefaultZone}
                onBack={() => (selectedZone ? setView('zone-detail') : handleNavigate('home'))}
                onGoMyProfiles={() => handleNavigate('candidate')}
              />
            )}

            {view === 'candidate' && (
              <CandidatePortal
                onOpenAuth={(t) => handleOpenAuth(t)}
                onGoLobby={() => handleNavigate('home')}
                onGoForm={() => handleOpenCandidateForm()}
              />
            )}

            {view === 'admin' && (
              <AdminPortal
                settings={settings}
                portalConfig={portalConfig}
                onSettingsUpdated={setSettings}
                onPortalConfigUpdated={setPortalConfig}
                onPublicDataChanged={() => fetchPublicData({ silent: true })}
                onOpenAuth={handleOpenAuth}
                onPreviewZone={handleSelectZone}
              />
            )}
          </main>
        </>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </ThemeProvider>
  );
}
