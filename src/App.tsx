import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from './api';
import { ThemeProvider } from './contexts/ThemeContext';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { Navbar, type AppRoute } from './components/Navbar';
import { IntroSplash } from './components/IntroSplash';
import { ApplyModal } from './components/ApplyModal';
import { HomePage } from './pages/HomePage';
import { JobsPage } from './pages/JobsPage';
import { JobDetailPage } from './pages/JobDetailPage';
import { AuthPage } from './pages/AuthPage';
import { CandidatePortal } from './pages/CandidatePortal';
import { AdminPortal } from './pages/AdminPortal';
import type { Job, JobCategory, SiteSettings, User } from './types';

type ViewMode = AppRoute | 'auth' | 'job-detail';

const INTRO_SEEN_KEY = 'hrcnd_intro_seen_v1';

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
  const [authInitialTab, setAuthInitialTab] = useState<'login' | 'register' | 'setup-admin'>('login');
  const [jobsInitialCategory, setJobsInitialCategory] = useState<'ALL' | JobCategory>('ALL');
  const [selectedJob, setSelectedJob] = useState<Job | null>(null);
  const [applyJob, setApplyJob] = useState<Job | null>(null);

  const [jobs, setJobs] = useState<Job[]>([]);
  const [settings, setSettings] = useState<SiteSettings | null>(null);
  const [loadingJobs, setLoadingJobs] = useState(true);

  const fetchPublicData = useCallback(async () => {
    setLoadingJobs(true);
    try {
      const [jobsRes, settingsRes] = await Promise.all([
        apiRequest<{ jobs: Job[] }>('/api/jobs'),
        apiRequest<{ settings: SiteSettings | null }>('/api/settings/public'),
      ]);
      setJobs(jobsRes.jobs.filter((j) => j.status === 'OPEN'));
      if (settingsRes.settings) {
        setSettings(settingsRes.settings);
      }
    } catch {
      // keep UI interactive
    } finally {
      setLoadingJobs(false);
    }
  }, []);

  useEffect(() => {
    fetchPublicData();
  }, [fetchPublicData]);

  const handleIntroFinish = useCallback(() => {
    try {
      sessionStorage.setItem(INTRO_SEEN_KEY, '1');
    } catch { /* ignore */ }
    setShowIntro(false);
    // Transition smoothly to login/register page after intro when not yet signed in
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

  const handleNavigate = (target: AppRoute, sectionId?: string) => {
    setView(target);
    if (target === 'jobs') {
      setJobsInitialCategory('ALL');
    }
    if (sectionId) {
      window.setTimeout(() => {
        const el = document.getElementById(sectionId);
        if (el) el.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleOpenAuth = (tab: 'login' | 'register' | 'setup-admin' = 'login') => {
    setAuthInitialTab(tab);
    setView('auth');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAuthSuccess = (signedIn: User) => {
    fetchPublicData();
    if (signedIn.role === 'ADMIN' || signedIn.role === 'HR') {
      setView('admin');
    } else {
      setView('home');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleExploreJobs = (category: 'ALL' | JobCategory = 'ALL') => {
    setJobsInitialCategory(category);
    setView('jobs');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleViewJobDetail = (job: Job) => {
    setSelectedJob(job);
    setView('job-detail');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navbarRoute: AppRoute =
    view === 'job-detail' ? 'jobs' : view === 'auth' ? 'home' : view;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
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

          {view === 'home' && (
            <HomePage
              jobs={jobs}
              settings={settings}
              loading={loadingJobs}
              onViewJob={handleViewJobDetail}
              onApplyJob={setApplyJob}
              onExploreJobs={handleExploreJobs}
              onGoTrack={() => handleNavigate('candidate')}
            />
          )}

          {view === 'jobs' && (
            <JobsPage
              key={jobsInitialCategory}
              jobs={jobs}
              loading={loadingJobs}
              initialCategory={jobsInitialCategory}
              onViewJob={handleViewJobDetail}
              onApplyJob={setApplyJob}
            />
          )}

          {view === 'job-detail' && selectedJob && (
            <JobDetailPage
              job={selectedJob}
              onBack={() => handleNavigate('jobs')}
              onApply={setApplyJob}
            />
          )}

          {view === 'candidate' && (
            <CandidatePortal
              onOpenAuth={(t) => handleOpenAuth(t)}
              onExploreJobs={() => handleExploreJobs('ALL')}
            />
          )}

          {view === 'admin' && (
            <AdminPortal
              settings={settings}
              onSettingsUpdated={setSettings}
              onPublicJobsChanged={fetchPublicData}
              onOpenAuth={handleOpenAuth}
            />
          )}
        </>
      )}

      <ApplyModal
        job={applyJob}
        allJobs={jobs}
        onClose={() => setApplyJob(null)}
        onSubmitted={() => {
          fetchPublicData();
        }}
      />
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
