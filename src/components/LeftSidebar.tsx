import React from 'react';
import {
  Bell,
  CalendarDays,
  CheckCircle2,
  Compass,
  Flag,
  Home,
  Megaphone,
  PenSquare,
  PlusCircle,
  Settings,
  Shield,
  ShieldCheck,
  User,
  Users,
} from 'lucide-react';
import { NavSection } from '../types/community';
import { useNeighbourhood } from '../context/NeighbourhoodContext';
import { Avatar } from './Avatar';
import { BrandMark } from './BrandMark';

interface NavItemConfig {
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const NAV_ITEMS: NavItemConfig[] = [
  { id: NavSection.Home, label: 'Home', icon: Home },
  { id: NavSection.Explore, label: 'Explore', icon: Compass },
  { id: NavSection.Announcements, label: 'Announcements', icon: Megaphone },
  { id: NavSection.CivicIssues, label: 'Civic Issues', icon: Flag },
  { id: NavSection.Events, label: 'Events', icon: CalendarDays },
  { id: NavSection.Communities, label: 'Communities', icon: Users },
  { id: NavSection.Notifications, label: 'Notifications', icon: Bell },
  { id: NavSection.Profile, label: 'Profile', icon: User },
  { id: NavSection.Settings, label: 'Settings', icon: Settings },
];

export const LeftSidebar: React.FC = () => {
  const {
    activeSection,
    navigate,
    unreadNotificationCount,
    user,
    activeLocality,
    hasApprovedLocalityAccess,
    isAdmin,
    isAuthority,
    pendingMemberships,
    openReports,
    signOutAccount,
    requestComposerFocus,
    setIssueModalOpen,
  } = useNeighbourhood();

  const adminBadgeCount = isAdmin ? pendingMemberships.length + openReports.length : 0;

  const visibleNavItems: NavItemConfig[] = [
    ...NAV_ITEMS.slice(0, 7),
    ...(isAuthority
      ? [{ id: NavSection.Authority, label: 'Rep Desk', icon: ShieldCheck }]
      : []),
    ...(isAdmin ? [{ id: NavSection.Admin, label: 'Admin Console', icon: Shield }] : []),
    ...NAV_ITEMS.slice(7),
  ];

  return (
    <aside
      aria-label="Primary navigation"
      className="sticky top-0 hidden h-screen w-56 shrink-0 flex-col justify-between px-3 py-5 lg:flex xl:w-64 xl:px-4"
    >
      <div className="flex flex-col gap-5">
        <button
          type="button"
          onClick={() => navigate(NavSection.Home)}
          className="flex items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:hover:bg-slate-900"
        >
          <BrandMark className="h-8 w-8 shrink-0" />
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap dark:text-slate-100">
            Neighbourhood
          </span>
        </button>

        <nav className="flex flex-col gap-0.5">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            const showUnread = item.id === NavSection.Notifications && unreadNotificationCount > 0;
            const showAdminCount = item.id === NavSection.Admin && adminBadgeCount > 0;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`group flex min-h-[42px] w-full items-center justify-between rounded-xl px-3 py-2 text-[14px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
                  isActive
                    ? 'bg-white font-semibold text-teal-800 shadow-xs ring-1 ring-slate-200 dark:bg-slate-900 dark:text-teal-300 dark:ring-slate-800'
                    : 'font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <span className="flex items-center gap-3 whitespace-nowrap">
                  <Icon
                    className={`h-[18px] w-[18px] shrink-0 ${
                      isActive
                        ? 'text-teal-700 dark:text-teal-400'
                        : 'text-slate-500 group-hover:text-slate-800 dark:text-slate-400 dark:group-hover:text-slate-200'
                    }`}
                  />
                  <span>{item.label}</span>
                </span>

                {showUnread && (
                  <span className="font-mono-tabular rounded-md bg-teal-50 px-1.5 py-0.5 text-[11px] font-semibold text-teal-700 dark:bg-teal-950/70 dark:text-teal-300">
                    {unreadNotificationCount}
                  </span>
                )}
                {!showUnread && showAdminCount && (
                  <span className="font-mono-tabular rounded-md bg-amber-50 px-1.5 py-0.5 text-[11px] font-semibold text-amber-700 dark:bg-amber-950/70 dark:text-amber-300">
                    {adminBadgeCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="space-y-2 border-t border-slate-200 pt-4 dark:border-slate-800">
          <button
            type="button"
            disabled={!hasApprovedLocalityAccess}
            onClick={requestComposerFocus}
            className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-3.5 py-2 text-sm font-semibold text-white transition-colors hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 dark:bg-teal-600 dark:hover:bg-teal-500"
          >
            <PenSquare className="h-4 w-4 shrink-0" />
            <span className="truncate">Post Update</span>
          </button>

          <button
            type="button"
            disabled={!hasApprovedLocalityAccess}
            onClick={() => setIssueModalOpen(true)}
            className="flex min-h-[38px] w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <PlusCircle className="h-3.5 w-3.5 shrink-0 text-teal-700 dark:text-teal-400" />
            <span className="truncate">Report Civic Issue</span>
          </button>
        </div>
      </div>

      <div className="space-y-2">
        <button
          type="button"
          onClick={() => navigate(NavSection.Profile)}
          className="flex w-full items-center gap-2.5 rounded-xl border border-slate-200 bg-white p-2.5 text-left transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800"
        >
          <Avatar name={user.name} src={user.avatarUrl} size="sm" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1">
              <span className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                {user.name}
              </span>
              {user.verifiedResident && (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-teal-600 dark:text-teal-400" />
              )}
            </div>
            <p className="truncate text-xs text-slate-500 dark:text-slate-400">
              {activeLocality.name} · {activeLocality.wardCode}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => void signOutAccount()}
          className="flex w-full items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-900 dark:hover:text-slate-200"
        >
          <span>Sign out</span>
        </button>
      </div>
    </aside>
  );
};
