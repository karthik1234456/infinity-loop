import { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Building2,
  ChevronDown,
  Cpu,
  Database,
  FileClock,
  Handshake,
  LayoutDashboard,
  LineChart,
  Loader2,
  Lock,
  Menu,
  Moon,
  Network,
  PlusCircle,
  RotateCcw,
  ShieldAlert,
  Sun,
  UserCheck,
  X,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { useToast } from '@/context/ToastContext';
import { DEMO_ROLES, type DemoRoleConfig } from '@/config/demoRoles';
import { ApiError } from '@/lib/api';
import { adminApi } from '@/services/api';
import type { UserRole } from '@/types';

interface NavItem {
  to: string;
  label: string;
  icon: typeof LayoutDashboard;
  end?: boolean;
  roles: UserRole[];
  testId: string;
}

const navItems: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true, roles: ['consortium_admin', 'org_admin', 'analyst', 'auditor'], testId: 'nav-dashboard' },
  { to: '/organizations', label: 'Organizations', icon: Building2, roles: ['consortium_admin', 'org_admin', 'analyst', 'auditor'], testId: 'nav-organizations' },
  { to: '/datasets', label: 'Datasets', icon: Database, roles: ['consortium_admin', 'org_admin', 'analyst', 'auditor'], testId: 'nav-datasets' },
  { to: '/analyses/new', label: 'New Analysis', icon: PlusCircle, roles: ['consortium_admin', 'org_admin', 'analyst'], testId: 'nav-new-analysis' },
  { to: '/analyses', label: 'Analyses', icon: Network, end: true, roles: ['consortium_admin', 'org_admin', 'analyst', 'auditor'], testId: 'nav-analyses' },
  { to: '/approvals', label: 'Approvals', icon: Handshake, roles: ['org_admin', 'consortium_admin'], testId: 'nav-approvals' },
  { to: '/results', label: 'Results', icon: BarChart3, roles: ['consortium_admin', 'org_admin', 'analyst', 'auditor'], testId: 'nav-results' },
  { to: '/insights', label: 'Insights', icon: LineChart, roles: ['consortium_admin', 'org_admin', 'analyst', 'auditor'], testId: 'nav-insights' },
  { to: '/privacy-proof', label: 'Privacy Proof', icon: ShieldAlert, roles: ['consortium_admin', 'org_admin', 'analyst', 'auditor'], testId: 'nav-privacy-proof' },
  { to: '/architecture', label: 'Architecture', icon: Cpu, roles: ['consortium_admin', 'org_admin', 'analyst', 'auditor'], testId: 'nav-architecture' },
  { to: '/audit-logs', label: 'Audit Log', icon: FileClock, roles: ['consortium_admin', 'org_admin', 'auditor'], testId: 'nav-audit-logs' },
];

const pageMeta: Record<string, { title: string; subtitle: string }> = {
  '/': { title: 'Dashboard', subtitle: 'Cross-bank anti-fraud and healthcare benchmarking aggregated insights' },
  '/dashboard': { title: 'Dashboard', subtitle: 'Cross-bank anti-fraud and healthcare benchmarking aggregated insights' },
  '/organizations': { title: 'Organizations', subtitle: 'Participating banks and hospitals with organization-level access' },
  '/datasets': { title: 'Data Catalog', subtitle: 'Metadata only. Raw records are never shared.' },
  '/analyses/new': { title: 'New Joint Analysis', subtitle: 'Configure participants, metrics, and inference risk thresholds' },
  '/analyses': { title: 'Analyses', subtitle: 'Collaborative analysis requests and execution status' },
  '/approvals': { title: 'Approval Workflow', subtitle: 'Review, approve, or reject joint analysis requests for your org' },
  '/results': { title: 'Aggregated Results', subtitle: 'Privacy-thresholded consortium outputs with minimum group size enforcement' },
  '/insights': { title: 'Consortium Insights', subtitle: 'Cross-bank fraud detection and healthcare benchmarking analytics' },
  '/privacy-proof': { title: 'Privacy Proof', subtitle: 'Live security test proving raw records are never shared' },
  '/architecture': { title: 'Architecture & Feasibility', subtitle: 'Federated aggregation flow and production deployment roadmap' },
  '/audit-logs': { title: 'Audit Log', subtitle: 'Organization-scoped trail of sessions, approvals, runs, and 403 denials' },
};

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'CI';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const { user, organization } = useAuth();

  const visibleNav = navItems.filter((item) =>
    user ? item.roles.includes(user.role) : false,
  );

  return (
    <div className="flex h-full flex-col bg-navy-950 text-slate-300" data-testid="app-sidebar">
      <div className="flex items-center gap-3 px-6 py-5">
        <NavLink to="/" onClick={onNavigate} className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-primary-500 to-teal-accent shadow-lg shadow-primary-500/20">
            <Activity className="h-5 w-5 text-white" />
          </div>
          <div>
            <p className="font-display text-base font-bold leading-tight text-white">ConsortiumIQ</p>
            <p className="text-[11px] text-slate-400">Privacy-Preserving Analytics</p>
          </div>
        </NavLink>
      </div>

      <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-1" aria-label="Main navigation">
        {visibleNav.map(({ to, label, icon: Icon, end, testId }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            onClick={onNavigate}
            data-testid={testId}
            className={({ isActive }) =>
              `group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-all duration-150 ${
                isActive
                  ? 'bg-white/10 text-white shadow-inner'
                  : 'text-slate-400 hover:bg-white/5 hover:text-white'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <Icon className={`h-[17px] w-[17px] transition-colors ${isActive ? 'text-teal-accent' : 'text-slate-500 group-hover:text-slate-300'}`} />
                {label}
                {isActive && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-teal-accent" />}
              </>
            )}
          </NavLink>
        ))}
      </nav>

      <div className="mx-3 mb-3 rounded-xl border border-white/10 bg-white/5 p-3.5">
        <div className="flex items-center gap-2">
          <Lock className="h-3.5 w-3.5 text-teal-accent" />
          <p className="text-xs font-semibold text-white">Raw records never shared</p>
        </div>
        <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
          Minimum group size = 10 enforced on every consortium calculation.
        </p>
      </div>

      {user && (
        <div className="border-t border-white/10 px-4 py-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-600/30 text-xs font-semibold text-teal-soft">
              {initials(user.name)}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-white" data-testid="sidebar-user-name">{user.name}</p>
              <p className="truncate text-[11px] text-slate-400" data-testid="sidebar-user-role">
                {user.role} {organization ? `· ${organization.name}` : '· Global'}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function AppLayout({ children }: { children: React.ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [roleMenuOpen, setRoleMenuOpen] = useState(false);
  const [switchingRole, setSwitchingRole] = useState(false);
  const [resettingDemo, setResettingDemo] = useState(false);

  const location = useLocation();
  const { user, organization, switchRole } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const toast = useToast();

  const meta =
    pageMeta[location.pathname] ??
    (location.pathname.startsWith('/analyses/') && location.pathname.endsWith('/results')
      ? { title: 'Analysis Results', subtitle: 'Privacy-thresholded aggregated insights with minimum group size enforcement' }
      : location.pathname.startsWith('/analyses/')
      ? { title: 'Analysis Workflow', subtitle: 'Participant approval status and execution progress' }
      : { title: 'ConsortiumIQ', subtitle: 'Cross-bank anti-fraud & healthcare benchmarking' });

  useEffect(() => {
    document.title = `${meta.title} — ConsortiumIQ`;
  }, [meta.title]);

  const handleSwitchRole = async (roleConfig: DemoRoleConfig) => {
    setSwitchingRole(true);
    setRoleMenuOpen(false);
    try {
      await switchRole(roleConfig);
      toast.success(`Switched active session to ${roleConfig.label}.`);
      window.location.assign('/');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to switch role.');
    } finally {
      setSwitchingRole(false);
    }
  };

  const handleResetDemo = async () => {
    setResettingDemo(true);
    try {
      await adminApi.resetDemo();
      toast.success('Demo dataset, organizations, and analyses reset.');
      window.location.reload();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to reset demo data.');
    } finally {
      setResettingDemo(false);
    }
  };

  return (
    <div className="flex min-h-screen">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 shadow-sidebar lg:block">
        <SidebarContent />
      </aside>

      {/* Mobile sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-navy-950/60 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-72 shadow-2xl">
            <SidebarContent onNavigate={() => setMobileOpen(false)} />
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-4 rounded-lg p-2 text-slate-400 hover:bg-white/10 hover:text-white"
              aria-label="Close menu"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
      )}

      <div className="flex min-h-screen flex-1 flex-col lg:pl-64">
        {/* Topbar */}
        <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur dark:border-slate-800 dark:bg-slate-900/90" data-testid="app-topbar">
          <div className="flex flex-wrap items-center gap-3 px-4 py-3.5 sm:px-8">
            <button
              type="button"
              className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 lg:hidden dark:border-slate-700 dark:text-slate-300"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
              data-testid="mobile-menu-btn"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="min-w-0 flex-1">
              <h1 className="truncate text-lg font-bold text-navy-900 sm:text-xl">{meta.title}</h1>
              {meta.subtitle && <p className="hidden truncate text-xs text-slate-500 sm:block">{meta.subtitle}</p>}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Logged-in Org & Role Badge */}
              <div className="hidden items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 xl:flex dark:border-emerald-800 dark:bg-emerald-950/40">
                <Lock className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                <span className="text-xs font-semibold text-emerald-800 dark:text-emerald-300" data-testid="topbar-org-badge">
                  {organization ? `${organization.name} · ${user?.role}` : `Global · ${user?.role}`}
                </span>
              </div>

              {/* Reset Demo Data (consortium_admin only) */}
              {user?.role === 'consortium_admin' && (
                <button
                  type="button"
                  disabled={resettingDemo}
                  onClick={() => void handleResetDemo()}
                  data-testid="reset-demo-btn"
                  className="btn-secondary !px-3 !py-1.5 text-xs"
                >
                  {resettingDemo ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RotateCcw className="h-3.5 w-3.5" />}
                  Reset demo data
                </button>
              )}

              {/* Switch Role Dropdown */}
              <div className="relative">
                <button
                  type="button"
                  disabled={switchingRole}
                  onClick={() => setRoleMenuOpen((prev) => !prev)}
                  data-testid="switch-role-btn"
                  className="btn-secondary !px-3 !py-1.5 text-xs"
                >
                  {switchingRole ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <UserCheck className="h-3.5 w-3.5 text-primary-600" />}
                  <span className="hidden sm:inline">Switch role</span>
                  <ChevronDown className="h-3.5 w-3.5" />
                </button>

                {roleMenuOpen && (
                  <div
                    className="absolute right-0 mt-2 w-64 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-slate-700 dark:bg-slate-900"
                    data-testid="switch-role-menu"
                  >
                    {DEMO_ROLES.map((r) => {
                      const isCurrent =
                        (!organization && r.role === 'consortium_admin' && user?.role === 'consortium_admin') ||
                        (organization?.name === r.org && user?.role === r.role);
                      return (
                        <button
                          key={r.key}
                          type="button"
                          onClick={() => void handleSwitchRole(r)}
                          data-testid={r.switchTestId}
                          className={`flex w-full flex-col rounded-lg px-3 py-2 text-left transition-colors hover:bg-slate-100 dark:hover:bg-slate-800 ${
                            isCurrent ? 'bg-primary-50 dark:bg-primary-950/40' : ''
                          }`}
                        >
                          <span className="text-xs font-semibold text-navy-900">{r.label}</span>
                          <span className="text-[11px] text-slate-500">
                            {r.org} · <span className="font-mono">{r.role}</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Theme Toggle */}
              <button
                type="button"
                onClick={toggleTheme}
                aria-label="Toggle dark or light mode"
                data-testid="theme-toggle"
                className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-8">{children}</main>

        <footer className="border-t border-slate-200 px-8 py-4 text-center text-xs text-slate-400 dark:border-slate-800">
          ConsortiumIQ — Cross-Bank Anti-Fraud &amp; Healthcare Benchmarking Consortium. Raw records are never shared.
        </footer>
      </div>
    </div>
  );
}
