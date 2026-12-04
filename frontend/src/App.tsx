import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Loader2, RefreshCw } from 'lucide-react';
import { WakeUpOverlay } from '@/components/WakeUpOverlay';
import { AppLayout } from '@/components/layout/AppLayout';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { ThemeProvider } from '@/context/ThemeContext';
import { ToastProvider } from '@/context/ToastContext';
import { AnalysisDetailPage } from '@/pages/AnalysisDetailPage';
import { AnalysisResultsPage } from '@/pages/AnalysisResultsPage';
import { AnalysisStudioPage } from '@/pages/AnalysisStudioPage';
import { ApprovalCenterPage } from '@/pages/ApprovalCenterPage';
import { ArchitecturePage } from '@/pages/ArchitecturePage';
import { AuditLogsPage } from '@/pages/AuditLogsPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { DataSilosPage } from '@/pages/DataSilosPage';
import { InsightsPage } from '@/pages/InsightsPage';
import { OrganizationsPage } from '@/pages/OrganizationsPage';
import { PrivacyCenterPage } from '@/pages/PrivacyCenterPage';
import { PrivacyProofPage } from '@/pages/PrivacyProofPage';
import { ResultsIndexPage } from '@/pages/ResultsIndexPage';

function ProtectedApp({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, loading, error, retryAutoLogin } = useAuth();

  if (loading) {
    return (
      <div
        className="flex min-h-screen flex-col items-center justify-center gap-3 bg-slate-100 text-slate-600 dark:bg-slate-950 dark:text-slate-300"
        data-testid="session-loading"
      >
        <Loader2 className="h-6 w-6 animate-spin text-primary-600" />
        <p className="text-xs font-medium">Starting ConsortiumIQ demo workspace…</p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div
        className="flex min-h-screen flex-col items-center justify-center gap-3 bg-slate-100 p-6 text-center dark:bg-slate-950"
        data-testid="session-error"
      >
        <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
          {error ?? 'Unable to reach the consortium server.'}
        </p>
        <button
          type="button"
          onClick={() => void retryAutoLogin()}
          className="btn-primary text-xs"
          data-testid="retry-session-btn"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Retry connection
        </button>
      </div>
    );
  }

  return <AppLayout>{children}</AppLayout>;
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <WakeUpOverlay />
          <BrowserRouter>
            <Routes>
              <Route path="/" element={<ProtectedApp><DashboardPage /></ProtectedApp>} />
              <Route path="/dashboard" element={<ProtectedApp><DashboardPage /></ProtectedApp>} />
              <Route path="/organizations" element={<ProtectedApp><OrganizationsPage /></ProtectedApp>} />
              <Route path="/datasets" element={<ProtectedApp><DataSilosPage /></ProtectedApp>} />
              <Route path="/data-silos" element={<Navigate to="/datasets" replace />} />
              <Route path="/analyses" element={<ProtectedApp><AnalysisStudioPage /></ProtectedApp>} />
              <Route path="/analyses/new" element={<ProtectedApp><AnalysisStudioPage /></ProtectedApp>} />
              <Route path="/analysis-studio" element={<Navigate to="/analyses/new" replace />} />
              <Route path="/analyses/:id" element={<ProtectedApp><AnalysisDetailPage /></ProtectedApp>} />
              <Route path="/analyses/:id/results" element={<ProtectedApp><AnalysisResultsPage /></ProtectedApp>} />
              <Route path="/approvals" element={<ProtectedApp><ApprovalCenterPage /></ProtectedApp>} />
              <Route path="/results" element={<ProtectedApp><ResultsIndexPage /></ProtectedApp>} />
              <Route path="/insights" element={<ProtectedApp><InsightsPage /></ProtectedApp>} />
              <Route path="/privacy-proof" element={<ProtectedApp><PrivacyProofPage /></ProtectedApp>} />
              <Route path="/architecture" element={<ProtectedApp><ArchitecturePage /></ProtectedApp>} />
              <Route path="/privacy" element={<ProtectedApp><PrivacyCenterPage /></ProtectedApp>} />
              <Route path="/audit-logs" element={<ProtectedApp><AuditLogsPage /></ProtectedApp>} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
