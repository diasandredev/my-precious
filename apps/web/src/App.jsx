import { useState, useEffect, lazy, Suspense } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { Toaster } from 'sonner';
import './index.css';

import { Sidebar } from './components/layout/Sidebar';
import { Login } from './pages/Login';
import { useAuth } from './contexts/AuthContext';
import { Loader2, Menu } from 'lucide-react';
import { startSyncScheduler, stopSyncScheduler } from './services/sync';
import logo from './assets/logo.png';

// Lazy load feature modules
const DashboardTab = lazy(() => import('./components/features/DashboardTab').then(module => ({ default: module.DashboardTab })));
const AccountsTab = lazy(() => import('./components/features/AccountsTab').then(module => ({ default: module.AccountsTab })));
const ProjectionsTab = lazy(() => import('./components/features/ProjectionsTab').then(module => ({ default: module.ProjectionsTab })));
const InsightsTab = lazy(() => import('./components/features/InsightsTab').then(module => ({ default: module.InsightsTab })));
const CalendarTab = lazy(() => import('./components/features/CalendarTab').then(module => ({ default: module.CalendarTab })));
const SettingsTab = lazy(() => import('./components/features/SettingsTab').then(module => ({ default: module.SettingsTab })));
const RecurringTransactionsList = lazy(() => import('./components/features/RecurringTransactionsList').then(module => ({ default: module.RecurringTransactionsList })));
const WealthReportTab = lazy(() => import('./components/features/WealthReportTab').then(module => ({ default: module.WealthReportTab })));

function App() {
  const { user, isLoading: authLoading } = useAuth();
  const location = useLocation();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  useEffect(() => {
    if (!user) return;
    startSyncScheduler();
    return () => {
      stopSyncScheduler();
    };
  }, [user]);

  // Close mobile drawer on route change
  useEffect(() => {
    setIsMobileMenuOpen(false);
  }, [location.pathname]);

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50/50">
        <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <Login />
        <Toaster richColors position="bottom-right" />
      </>
    );
  }

  const isFullWidthRoute = location.pathname === '/' || location.pathname === '/report';

  return (
    <div className="flex flex-col lg:flex-row min-h-screen bg-slate-50/60 print:bg-white font-sans text-slate-900 antialiased selection:bg-slate-900 selection:text-white">
      {/* Mobile Top Header */}
      <header className="lg:hidden print:hidden sticky top-0 z-30 flex items-center justify-between px-4 py-3 bg-white/95 backdrop-blur-md border-b border-slate-200/80 shadow-xs">
        <div className="flex items-center gap-2.5">
          <img src={logo} alt="Precious" className="h-7 w-auto object-contain" />
          <span className="font-bold text-slate-900 tracking-tight text-base">Precious</span>
        </div>
        <button
          type="button"
          onClick={() => setIsMobileMenuOpen(true)}
          aria-label="Abrir menu"
          aria-expanded={isMobileMenuOpen}
          className="p-2 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
        >
          <Menu size={20} />
        </button>
      </header>

      <Sidebar
        isMobileOpen={isMobileMenuOpen}
        onCloseMobile={() => setIsMobileMenuOpen(false)}
      />

      <main className="flex-1 min-w-0 lg:overflow-hidden lg:h-screen print:h-auto print:overflow-visible relative bg-slate-50/60 print:bg-white">
        <div className={`h-full w-full ${location.pathname === '/' ? 'lg:overflow-hidden overflow-y-auto' : 'overflow-y-auto'} print:h-auto print:overflow-visible custom-scrollbar`}>
          <div className={isFullWidthRoute ? 'h-full w-full' : 'p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto print:p-0 print:max-w-none'}>
            <Suspense fallback={
              <div className="flex h-64 lg:h-full items-center justify-center">
                <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
              </div>
            }>
              <Routes>
                <Route path="/" element={<DashboardTab />} />
                <Route path="/accounts" element={<AccountsTab />} />
                <Route path="/projections" element={<ProjectionsTab />} />
                <Route path="/insights" element={<InsightsTab />} />
                <Route path="/calendar" element={<CalendarTab />} />
                <Route path="/report" element={<WealthReportTab />} />
                <Route path="/settings" element={<SettingsTab />} />
                <Route path="/recurring" element={<RecurringTransactionsList />} />

                {/* Fallback */}
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </div>
        </div>
      </main>

      <Toaster richColors position="bottom-right" />
    </div>
  );
}

export default App;
