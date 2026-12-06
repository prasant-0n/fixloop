'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import type { AuthSessionDto, RoleKey } from '@fixloop/contracts';
import {
  Button,
  CommandPalette,
  DataTable,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  Skeleton,
  SkeletonSplitPane,
  StatusDot,
  type CommandItemEntry,
  type DataTableColumn,
} from '@fixloop/ui';
import {
  AlertTriangle,
  Calendar,
  ChevronDown,
  Command as CommandIcon,
  FileText,
  Home,
  LogOut,
  MapPin,
  Menu,
  MessageSquare,
  Moon,
  Settings,
  Shield,
  Smartphone,
  Sun,
  Users,
  Wrench,
} from 'lucide-react';
import { toast } from 'sonner';
import { apiRequest, refreshSessionIfPossible } from '@/lib/api-client';
import { useAuthStore } from '@/stores/auth-store';
import { BrandMark } from './public-chrome';

export type NavIconKey =
  | 'home'
  | 'requests'
  | 'schedule'
  | 'team'
  | 'shield'
  | 'wrench'
  | 'mapPin'
  | 'alert'
  | 'settings'
  | 'support';

export interface WorkspaceNavItem {
  label: string;
  href: string;
  icon: NavIconKey;
  exact?: boolean;
  meta?: string;
}

export interface WorkspaceNavGroup {
  label: string;
  items: ReadonlyArray<WorkspaceNavItem>;
}

interface WorkspaceShellProps {
  title: string;
  subtitle?: string;
  headerMeta?: ReactNode;
  requiredRoles: ReadonlyArray<RoleKey>;
  navGroups: ReadonlyArray<WorkspaceNavGroup>;
  mobileStickyFooter?: ReactNode;
  children: ReactNode;
}

const ICONS: Record<NavIconKey, typeof Home> = {
  home: Home,
  requests: FileText,
  schedule: Calendar,
  team: Users,
  shield: Shield,
  wrench: Wrench,
  mapPin: MapPin,
  alert: AlertTriangle,
  settings: Settings,
  support: MessageSquare,
};

const ROLE_HOME_LINKS: ReadonlyArray<{ roles: RoleKey[]; href: string; label: string }> = [
  { roles: ['CUSTOMER'], href: '/customer', label: 'Customer workspace' },
  { roles: ['TECHNICIAN'], href: '/technician', label: 'Technician workbench' },
  { roles: ['PROVIDER_MANAGER'], href: '/provider', label: 'Provider dispatch' },
  {
    roles: ['ADMIN', 'SUPER_ADMIN', 'MODERATOR', 'SUPPORT_AGENT'],
    href: '/admin',
    label: 'Ops control center',
  },
];

export function WorkspaceShell({
  title,
  subtitle,
  headerMeta,
  requiredRoles,
  navGroups,
  mobileStickyFooter,
  children,
}: WorkspaceShellProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, accessToken, clearSession } = useAuthStore();
  const [checking, setChecking] = useState(!accessToken);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [sessionsOpen, setSessionsOpen] = useState(false);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [sessions, setSessions] = useState<AuthSessionDto[]>([]);
  const [dark, setDark] = useState(false);

  useEffect(() => {
    let active = true;
    async function init() {
      if (!useAuthStore.getState().accessToken) {
        const refreshed = await refreshSessionIfPossible();
        if (!refreshed && active) {
          router.replace('/login');
          return;
        }
      }
      if (active) setChecking(false);
    }
    void init();
    return () => {
      active = false;
    };
  }, [router]);

  useEffect(() => {
    if (!checking && user && !user.roles.some((r) => requiredRoles.includes(r))) {
      router.replace('/unauthorized');
    }
  }, [checking, user, requiredRoles, router]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const toggleTheme = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle('dark', next);
  };

  const openSessionsDrawer = async () => {
    setSessionsOpen(true);
    setSessionsLoading(true);
    try {
      const data = await apiRequest<{ sessions: AuthSessionDto[] }>('/auth/sessions');
      setSessions(data.sessions);
    } catch {
      toast.error('Failed to load active sessions');
    } finally {
      setSessionsLoading(false);
    }
  };

  const revokeSession = async (sessionId: string) => {
    try {
      await apiRequest(`/auth/sessions/${sessionId}`, { method: 'DELETE' });
      toast.success('Session revoked');
      const data = await apiRequest<{ sessions: AuthSessionDto[] }>('/auth/sessions');
      setSessions(data.sessions);
    } catch {
      toast.error('Unable to revoke session');
    }
  };

  const handleLogout = async () => {
    await apiRequest('/auth/logout', { method: 'POST', skipAuthRefresh: true });
    clearSession();
    toast.success('Signed out');
    router.push('/login');
  };

  const handleLogoutAll = async () => {
    await apiRequest('/auth/logout-all', { method: 'POST' });
    clearSession();
    toast.success('All sessions signed out');
    router.push('/login');
  };

  const commandItems = useMemo<CommandItemEntry[]>(() => {
    const navCommands = navGroups.flatMap((group) =>
      group.items.map((item) => ({
        id: `${group.label}-${item.href}-${item.label}`,
        group: group.label,
        label: item.label,
        onSelect: () => router.push(item.href),
      })),
    );
    return [
      ...navCommands,
      {
        id: 'action-sessions',
        group: 'Security',
        label: 'Inspect active sessions',
        shortcut: 'S',
        onSelect: () => void openSessionsDrawer(),
      },
      {
        id: 'action-theme',
        group: 'Appearance',
        label: dark ? 'Switch to warm paper theme' : 'Switch to graphite dark theme',
        onSelect: toggleTheme,
      },
      {
        id: 'action-logout',
        group: 'Account',
        label: 'Sign out',
        onSelect: () => void handleLogout(),
      },
    ];
  }, [navGroups, dark, router]);

  const sessionColumns = useMemo<DataTableColumn<AuthSessionDto>[]>(
    () => [
      {
        accessorKey: 'userAgent',
        header: 'Client',
        cell: ({ row }) => (
          <div className="flex items-center gap-2.5">
            <span className="max-w-[190px] truncate text-[13px] font-medium text-[var(--text-primary)]">
              {row.original.userAgent ?? 'Unknown client'}
            </span>
            {row.original.current && <StatusDot tone="accent">Current</StatusDot>}
          </div>
        ),
      },
      {
        accessorKey: 'createdAt',
        header: 'Created (IST)',
        cell: ({ row }) => (
          <span className="font-mono text-xs tabular-nums text-[var(--text-secondary)]">
            {new Date(row.original.createdAt).toLocaleString('en-IN', {
              timeZone: 'Asia/Kolkata',
            })}
          </span>
        ),
      },
      {
        id: 'actions',
        header: '',
        enableSorting: false,
        cell: ({ row }) =>
          row.original.current ? null : (
            <Button variant="danger" size="sm" onClick={() => void revokeSession(row.original.id)}>
              Revoke
            </Button>
          ),
      },
    ],
    [],
  );

  if (checking || !user) {
    return (
      <div className="flex min-h-screen bg-[var(--bg-canvas)]">
        <aside className="hidden w-[248px] shrink-0 border-r border-[var(--border-hairline)] bg-[var(--bg-sidebar)] p-4 lg:block">
          <Skeleton className="h-7 w-28" />
          <div className="mt-8 space-y-2">
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-9 w-4/5" />
          </div>
        </aside>
        <div className="flex flex-1 flex-col">
          <div className="flex h-14 items-center justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] px-6 md:px-8">
            <Skeleton className="h-5 w-48" />
            <Skeleton className="h-8 w-36" />
          </div>
          <div className="mx-auto w-full max-w-[1440px] p-6 md:p-8">
            <SkeletonSplitPane />
          </div>
        </div>
      </div>
    );
  }

  const isNavItemActive = (item: WorkspaceNavItem) => {
    if (item.exact) {
      return pathname === item.href;
    }
    return pathname === item.href || pathname.startsWith(`${item.href}/`);
  };

  const accessibleSwitchTargets = ROLE_HOME_LINKS.filter((target) =>
    target.roles.some((role) => user.roles.includes(role)),
  );

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between p-4">
      <div>
        <div className="px-2 py-1.5">
          <BrandMark />
        </div>

        <nav aria-label="Workspace navigation" className="mt-4">
          {navGroups.map((group, idx) => (
            <div key={group.label} className={idx === 0 ? 'mt-2' : 'mt-6'}>
              <p className="mb-1.5 px-2 text-xs font-medium text-[var(--text-muted)]">
                {group.label}
              </p>
              <ul className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = ICONS[item.icon];
                  const active = isNavItemActive(item);
                  return (
                    <li key={item.href + item.label}>
                      <Link
                        href={item.href}
                        aria-current={active ? 'page' : undefined}
                        onClick={() => setMobileMenuOpen(false)}
                        className={`flex h-9 items-center justify-between rounded-[8px] px-2.5 text-[13px] transition-colors duration-150 ${
                          active
                            ? 'border border-[var(--border-hairline)] bg-[var(--bg-surface)] font-medium text-[var(--text-primary)] shadow-[var(--shadow-subtle)]'
                            : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          <Icon
                            className={`h-4 w-4 shrink-0 ${
                              active ? 'text-[var(--accent-primary)]' : 'text-[var(--text-muted)]'
                            }`}
                            strokeWidth={1.5}
                          />
                          <span className="truncate">{item.label}</span>
                        </span>
                        {item.meta && (
                          <span className="font-mono text-xs tabular-nums text-[var(--text-muted)]">
                            {item.meta}
                          </span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
      </div>

      <div className="space-y-2 border-t border-[var(--border-hairline)] pt-4">
        {!user.phoneVerified && (
          <Link
            href="/verify-phone"
            className="flex items-center justify-between rounded-[8px] border border-[var(--status-warning)]/25 bg-[var(--status-warning-bg)] px-2.5 py-2 text-xs text-[var(--status-warning)] transition-colors hover:border-[var(--status-warning)]/50"
          >
            <span className="inline-flex items-center gap-1.5 font-medium">
              <Smartphone className="h-3.5 w-3.5" strokeWidth={1.5} />
              Verify mobile OTP
            </span>
          </Link>
        )}
        <div className="px-2">
          <p className="truncate text-[13px] font-medium text-[var(--text-primary)]">
            {user.fullName}
          </p>
          <p className="truncate font-mono text-[11px] text-[var(--text-muted)]">
            {user.roles.join(' · ')}
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <aside className="hidden w-[248px] shrink-0 border-r border-[var(--border-hairline)] bg-[var(--bg-sidebar)] lg:block">
        <div className="sticky top-0 h-screen overflow-y-auto">{sidebarContent}</div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 px-4 backdrop-blur-[4px] md:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <Button
              variant="outline"
              size="icon"
              className="shrink-0 lg:hidden"
              aria-label="Open navigation menu"
              onClick={() => setMobileMenuOpen(true)}
            >
              <Menu className="h-4 w-4" strokeWidth={1.5} />
            </Button>
            <div className="min-w-0">
              <h1 className="truncate text-base font-medium text-[var(--text-primary)]">{title}</h1>
              {subtitle && (
                <p className="hidden truncate text-xs text-[var(--text-muted)] sm:block">
                  {subtitle}
                </p>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {headerMeta && <div className="hidden xl:block">{headerMeta}</div>}

            <Button
              variant="outline"
              size="sm"
              onClick={() => setCommandOpen(true)}
              className="hidden gap-2 text-[var(--text-secondary)] sm:inline-flex"
            >
              <CommandIcon className="h-3.5 w-3.5 text-[var(--text-muted)]" strokeWidth={1.5} />
              <span>Command</span>
              <kbd className="rounded-[4px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--text-muted)]">
                Ctrl+K
              </kbd>
            </Button>

            <Button
              variant="ghost"
              size="icon"
              aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
              onClick={toggleTheme}
            >
              {dark ? (
                <Sun className="h-4 w-4" strokeWidth={1.5} />
              ) : (
                <Moon className="h-4 w-4" strokeWidth={1.5} />
              )}
            </Button>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" className="gap-1.5">
                  <span className="max-w-[120px] truncate">{user.fullName}</span>
                  <ChevronDown className="h-3.5 w-3.5 text-[var(--text-muted)]" strokeWidth={1.5} />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {accessibleSwitchTargets.length > 1 && (
                  <>
                    {accessibleSwitchTargets.map((target) => (
                      <DropdownMenuItem key={target.href} onSelect={() => router.push(target.href)}>
                        <span>{target.label}</span>
                      </DropdownMenuItem>
                    ))}
                    <DropdownMenuSeparator />
                  </>
                )}
                {!user.phoneVerified && (
                  <DropdownMenuItem onSelect={() => router.push('/verify-phone')}>
                    <Smartphone className="h-4 w-4 text-[var(--text-muted)]" strokeWidth={1.5} />
                    <span>Verify phone OTP</span>
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem onSelect={() => void openSessionsDrawer()}>
                  <Shield className="h-4 w-4 text-[var(--text-muted)]" strokeWidth={1.5} />
                  <span>Active sessions</span>
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => void handleLogoutAll()}>
                  <LogOut className="h-4 w-4 text-[var(--text-muted)]" strokeWidth={1.5} />
                  <span>Sign out all devices</span>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => void handleLogout()}>
                  <LogOut className="h-4 w-4 text-[var(--status-danger)]" strokeWidth={1.5} />
                  <span className="text-[var(--status-danger)]">Sign out</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <div
          className={`mx-auto w-full max-w-[1440px] flex-1 p-6 md:p-8 ${
            mobileStickyFooter ? 'pb-24 lg:pb-8' : ''
          }`}
        >
          {children}
        </div>

        {mobileStickyFooter && (
          <div className="fixed inset-x-0 bottom-0 z-20 border-t border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 px-4 py-3 backdrop-blur-sm lg:hidden">
            {mobileStickyFooter}
          </div>
        )}
      </div>

      {/* Mobile Navigation Drawer */}
      <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
        <SheetContent side="left" size="sm" className="w-72 bg-[var(--bg-sidebar)] p-0">
          <SheetTitle className="sr-only">Workspace navigation</SheetTitle>
          {sidebarContent}
        </SheetContent>
      </Sheet>

      {/* Active Sessions Slide-Over Drawer */}
      <Sheet open={sessionsOpen} onOpenChange={setSessionsOpen}>
        <SheetContent side="right" size="lg" className="p-0">
          <SheetHeader>
            <SheetTitle>Active sessions</SheetTitle>
            <SheetDescription>
              Each session holds a separate rotating refresh token family. Revoking removes access
              immediately.
            </SheetDescription>
          </SheetHeader>
          <SheetBody>
            <DataTable
              variant="flush"
              loading={sessionsLoading}
              columns={sessionColumns}
              data={sessions}
              emptyMessage="No active sessions found"
            />
          </SheetBody>
        </SheetContent>
      </Sheet>

      <CommandPalette open={commandOpen} onOpenChange={setCommandOpen} items={commandItems} />
    </div>
  );
}
