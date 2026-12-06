import React from 'react';
import { NavSection } from './types/community';
import { NeighbourhoodProvider, useNeighbourhood } from './context/NeighbourhoodContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthGate } from './components/AuthGate';
import { MembershipGate } from './components/MembershipGate';
import { LeftSidebar } from './components/LeftSidebar';
import { RightSidebar } from './components/RightSidebar';
import { MobileBottomNav, MobileHeader } from './components/MobileNav';
import { ReportIssueModal } from './components/ReportIssueModal';
import { HomePage } from './pages/HomePage';
import { ExplorePage } from './pages/ExplorePage';
import { AnnouncementsPage } from './pages/AnnouncementsPage';
import { CivicIssuesPage } from './pages/CivicIssuesPage';
import { EventsPage } from './pages/EventsPage';
import { CommunitiesPage } from './pages/CommunitiesPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { ProfilePage } from './pages/ProfilePage';
import { SettingsPage } from './pages/SettingsPage';
import { AuthorityDashboardPage } from './pages/AuthorityDashboardPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';

const MainRouter: React.FC = () => {
  const { activeSection, hasApprovedLocalityAccess, isAdmin } = useNeighbourhood();

  if (
    !hasApprovedLocalityAccess &&
    activeSection !== NavSection.Notifications &&
    activeSection !== NavSection.Profile &&
    activeSection !== NavSection.Settings &&
    !(isAdmin && activeSection === NavSection.Admin)
  ) {
    return <MembershipGate />;
  }

  switch (activeSection) {
    case NavSection.Home:
      return <HomePage />;
    case NavSection.Explore:
      return <ExplorePage />;
    case NavSection.Announcements:
      return <AnnouncementsPage />;
    case NavSection.CivicIssues:
      return <CivicIssuesPage />;
    case NavSection.Events:
      return <EventsPage />;
    case NavSection.Communities:
      return <CommunitiesPage />;
    case NavSection.Notifications:
      return <NotificationsPage />;
    case NavSection.Authority:
      return <AuthorityDashboardPage />;
    case NavSection.Admin:
      return <AdminDashboardPage />;
    case NavSection.Profile:
      return <ProfilePage />;
    case NavSection.Settings:
      return <SettingsPage />;
    default:
      return <HomePage />;
  }
};

const ToastBanner: React.FC = () => {
  const { toastMessage } = useNeighbourhood();
  if (!toastMessage) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed right-4 bottom-18 z-50 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-medium text-white shadow-md lg:bottom-5 dark:bg-teal-700"
    >
      {toastMessage}
    </div>
  );
};

const NeighbourhoodShell: React.FC = () => {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <MobileHeader />

      <div className="mx-auto flex min-h-screen max-w-[1280px] justify-center">
        <LeftSidebar />

        <main className="min-h-screen w-full min-w-0 max-w-[660px] bg-white pb-20 lg:border-x lg:border-slate-200 lg:pb-8 dark:bg-slate-950 lg:dark:border-slate-800">
          <MainRouter />
        </main>

        <RightSidebar />
      </div>

      <MobileBottomNav />
      <ReportIssueModal />
      <ToastBanner />
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <NeighbourhoodProvider>
        <AuthGate>
          <NeighbourhoodShell />
        </AuthGate>
      </NeighbourhoodProvider>
    </ErrorBoundary>
  );
}
