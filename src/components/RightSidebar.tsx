import React, { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  MapPin,
  Phone,
  Plus,
  Search,
} from 'lucide-react';
import { IssueStatus, NavSection, PostCategory } from '../types/community';
import { useNeighbourhood } from '../context/NeighbourhoodContext';
import { Avatar } from './Avatar';
import { classifyEventTiming } from '../utils/eventUtils';

const STATUS_BADGE_STYLE: Record<IssueStatus, string> = {
  [IssueStatus.Submitted]:
    'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
  [IssueStatus.Acknowledged]:
    'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/50 dark:text-amber-300',
  [IssueStatus.InProgress]:
    'border-teal-200 bg-teal-50 text-teal-800 dark:border-teal-800/60 dark:bg-teal-950/50 dark:text-teal-300',
  [IssueStatus.Resolved]:
    'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300',
  [IssueStatus.Reopened]:
    'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-300',
};

export const RightSidebar: React.FC = () => {
  const {
    activeLocality,
    hasApprovedLocalityAccess,
    activeMembershipStatus,
    localityPosts,
    localityEvents,
    localityIssues,
    localityRepresentatives,
    toggleFollowRepresentative,
    navigate,
    openExploreWithQuery,
    setIssueModalOpen,
  } = useNeighbourhood();

  const importantAlerts = useMemo(
    () =>
      localityPosts
        .filter(
          (p) =>
            p.category === PostCategory.CriticalAlert ||
            (p.category === PostCategory.OfficialAnnouncement && p.pinned)
        )
        .slice(0, 2),
    [localityPosts]
  );

  const upcomingEvents = useMemo(() => {
    const active = localityEvents.filter((e) => classifyEventTiming(e) !== 'past');
    return (active.length > 0 ? active : localityEvents).slice(0, 2);
  }, [localityEvents]);

  const trendingTopics = useMemo(() => {
    const counts = new Map<string, number>();
    localityPosts.forEach((p) => {
      p.topicTags.forEach((tag) => {
        counts.set(tag, (counts.get(tag) || 0) + p.likes + p.comments.length + 1);
      });
    });
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([tag, score]) => ({ tag, mentions: Math.max(4, Math.round(score / 8)) }));
  }, [localityPosts]);

  const popularIssues = useMemo(
    () =>
      [...localityIssues]
        .filter((i) => i.status !== IssueStatus.Resolved)
        .sort((a, b) => b.upvotes - a.upvotes)
        .slice(0, 3),
    [localityIssues]
  );

  return (
    <aside
      aria-label="Locality context and civic sidebar"
      className="hidden w-72 shrink-0 flex-col gap-4 px-3.5 py-4 lg:flex xl:w-[340px] xl:px-5"
    >
      {hasApprovedLocalityAccess && (
        <div className="sticky top-0 z-10 bg-slate-50/95 pb-1 backdrop-blur-xs dark:bg-slate-950/95">
          <button
            type="button"
            onClick={() => navigate(NavSection.Explore)}
            className="flex min-h-[42px] w-full items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-left text-sm text-slate-500 transition-colors hover:border-slate-300 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400 dark:hover:border-slate-700"
          >
            <Search className="h-4 w-4 shrink-0 text-slate-400" />
            <span className="truncate">Search posts, people, topics...</span>
          </button>
        </div>
      )}

      {/* Locality Information */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              {activeLocality.name} · {activeLocality.wardCode}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {activeLocality.city}
            </p>
          </div>
          <MapPin className="h-4 w-4 shrink-0 text-teal-700 dark:text-teal-400" />
        </div>

        <p className="mt-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          {activeLocality.summary}
        </p>

        <dl className="mt-3 grid grid-cols-2 gap-3 border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
          <div>
            <dt className="text-slate-500 dark:text-slate-400">Residents</dt>
            <dd className="font-mono-tabular mt-0.5 font-semibold text-slate-900 dark:text-slate-100">
              {activeLocality.residentsCount.toLocaleString()}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500 dark:text-slate-400">Households</dt>
            <dd className="font-mono-tabular mt-0.5 font-semibold text-slate-900 dark:text-slate-100">
              {activeLocality.activeHouseholds.toLocaleString()}
            </dd>
          </div>
        </dl>

        <div className="mt-3 space-y-1 border-t border-slate-100 pt-3 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
          <p className="truncate">{activeLocality.municipalOffice}</p>
          <p>{activeLocality.officeHours}</p>
          <p className="font-mono-tabular inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300">
            <Phone className="h-3 w-3 text-teal-700 dark:text-teal-400" />
            <span>{activeLocality.nonEmergencyPhone}</span>
          </p>
        </div>
      </section>

      {!hasApprovedLocalityAccess ? (
        <section className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            Membership Status: <span className="capitalize text-teal-700 dark:text-teal-400">{activeMembershipStatus}</span>
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            Alerts, events, civic issue queues, and verified representative contacts unlock once your
            residency in {activeLocality.name} is approved.
          </p>
        </section>
      ) : (
        <>

      {/* Important Alerts */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            Important Alerts
          </h2>
          <button
            type="button"
            onClick={() => navigate(NavSection.Announcements)}
            className="text-xs font-medium text-teal-700 hover:underline dark:text-teal-400"
          >
            View all
          </button>
        </div>

        {importantAlerts.length > 0 ? (
          <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
            {importantAlerts.map((alert) => {
              const isCritical = alert.category === PostCategory.CriticalAlert;
              return (
                <li key={alert.id} className="py-2.5 first:pt-0 last:pb-0">
                  <button
                    type="button"
                    onClick={() => navigate(NavSection.Announcements)}
                    className="block w-full rounded-lg text-left transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:hover:bg-slate-800/50"
                  >
                    <div className="flex items-center gap-1.5 text-xs">
                      {isCritical && (
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-red-600 dark:text-red-400" />
                      )}
                      <span
                        className={
                          isCritical
                            ? 'font-semibold text-red-700 dark:text-red-400'
                            : 'font-semibold text-teal-700 dark:text-teal-400'
                        }
                      >
                        {alert.category}
                      </span>
                      <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                        ·
                      </span>
                      <span className="font-mono-tabular text-slate-500 dark:text-slate-400">
                        {alert.timestamp}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                      {alert.content}
                    </p>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="mt-2.5 text-xs text-slate-500 dark:text-slate-400">
            No active advisories in {activeLocality.name}.
          </p>
        )}
      </section>

      {/* Upcoming Events */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            Upcoming Events
          </h2>
          <button
            type="button"
            onClick={() => navigate(NavSection.Events)}
            className="text-xs font-medium text-teal-700 hover:underline dark:text-teal-400"
          >
            Calendar
          </button>
        </div>

        <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
          {upcomingEvents.map((evt) => (
            <li key={evt.id} className="py-2.5 first:pt-0 last:pb-0">
              <button
                type="button"
                onClick={() => navigate(NavSection.Events)}
                className="group block w-full text-left"
              >
                <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                  <CalendarDays className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    {evt.dateLabel}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="truncate">{evt.timeRange}</span>
                </div>
                <p className="mt-1 text-xs font-semibold text-slate-900 group-hover:text-teal-700 dark:text-slate-100 dark:group-hover:text-teal-400">
                  {evt.title}
                </p>
                <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                  {evt.venue ? `${evt.venue} · ${evt.location}` : evt.location}
                </p>
              </button>
            </li>
          ))}
        </ul>
      </section>

      {/* Trending Discussions */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            Trending Discussions
          </h2>
          <button
            type="button"
            onClick={() => navigate(NavSection.Explore)}
            className="text-xs font-medium text-teal-700 hover:underline dark:text-teal-400"
          >
            Explore
          </button>
        </div>

        <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
          {trendingTopics.map((item) => (
            <li key={item.tag} className="py-2 first:pt-0 last:pb-0">
              <button
                type="button"
                onClick={() => openExploreWithQuery(item.tag)}
                className="group flex w-full items-center justify-between gap-2 text-left"
              >
                <span className="text-xs font-semibold text-slate-800 group-hover:text-teal-700 dark:text-slate-200 dark:group-hover:text-teal-400">
                  #{item.tag}
                </span>
                <span className="font-mono-tabular inline-flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                  {item.mentions} threads
                  <ArrowUpRight className="h-3 w-3 opacity-60" />
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      {/* Popular Civic Issues */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            Popular Civic Issues
          </h2>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setIssueModalOpen(true)}
              className="inline-flex items-center gap-0.5 text-xs font-semibold text-teal-700 hover:underline dark:text-teal-400"
            >
              <Plus className="h-3 w-3" />
              <span>Report</span>
            </button>
            <button
              type="button"
              onClick={() => navigate(NavSection.CivicIssues)}
              className="text-xs font-medium text-slate-500 hover:text-slate-800 hover:underline dark:text-slate-400 dark:hover:text-slate-200"
            >
              All
            </button>
          </div>
        </div>

        <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
          {popularIssues.map((issue) => (
            <li key={issue.id} className="py-2.5 first:pt-0 last:pb-0">
              <button
                type="button"
                onClick={() => navigate(NavSection.CivicIssues)}
                className="group block w-full text-left"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-mono-tabular font-medium text-slate-500 dark:text-slate-400">
                    #{issue.referenceCode}
                  </span>
                  <span
                    className={`rounded-md border px-1.5 py-0.5 text-[11px] font-semibold ${
                      STATUS_BADGE_STYLE[issue.status]
                    }`}
                  >
                    {issue.status}
                  </span>
                </div>
                <p className="mt-1 line-clamp-2 text-xs font-medium text-slate-800 group-hover:text-teal-700 dark:text-slate-200 dark:group-hover:text-teal-400">
                  {issue.title}
                </p>
                <p className="font-mono-tabular mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {issue.upvotes} neighbour confirmations
                </p>
              </button>
            </li>
          ))}
        </ul>
      </section>

      {/* Verified Local Representatives */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
          Verified Representatives
        </h2>

        <ul className="mt-3 space-y-3">
          {localityRepresentatives.map((rep) => (
            <li key={rep.id} className="flex items-center justify-between gap-2.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <Avatar name={rep.name} src={rep.avatarUrl} size="sm" />
                <div className="min-w-0">
                  <div className="flex items-center gap-1">
                    <span className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {rep.name}
                    </span>
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-teal-600 dark:text-teal-400" />
                  </div>
                  <p className="truncate text-xs text-slate-500 dark:text-slate-400">{rep.role}</p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => toggleFollowRepresentative(rep.id)}
                className={`shrink-0 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                  rep.following
                    ? 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                    : 'bg-teal-700 text-white hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500'
                }`}
              >
                {rep.following ? 'Following' : 'Follow'}
              </button>
            </li>
          ))}
        </ul>
      </section>
        </>
      )}
    </aside>
  );
};
