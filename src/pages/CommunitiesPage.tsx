import React, { useMemo, useState } from 'react';
import { Calendar, Hash, Search, Users } from 'lucide-react';
import { CommunityTopic, NavSection } from '../types/community';
import { useNeighbourhood } from '../context/NeighbourhoodContext';

export const CommunitiesPage: React.FC = () => {
  const {
    localityCommunities,
    activeLocality,
    toggleJoinCommunity,
    followedTopics,
    toggleFollowTopic,
    navigate,
  } = useNeighbourhood();
  const [view, setView] = useState<'all' | 'joined'>('all');
  const [topicFilter, setTopicFilter] = useState<'all' | CommunityTopic>('all');
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return localityCommunities.filter((group) => {
      if (view === 'joined' && !group.joinedByMe) return false;
      if (topicFilter !== 'all' && group.topic !== topicFilter) return false;
      if (
        q &&
        !group.name.toLowerCase().includes(q) &&
        !group.description.toLowerCase().includes(q) &&
        !group.topic.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [localityCommunities, search, topicFilter, view]);

  return (
    <div>
      <header className="sticky top-13 z-20 border-b border-slate-200 bg-white/95 px-4 py-4 backdrop-blur-xs sm:px-5 lg:top-0 dark:border-slate-800 dark:bg-slate-950/95">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Interest Communities
            </h1>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Local working groups and clubs in {activeLocality.name} ({activeLocality.wardCode})
            </p>
          </div>

          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setView('all')}
              className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                view === 'all'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-slate-100'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              All Groups
            </button>
            <button
              type="button"
              onClick={() => setView('joined')}
              className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                view === 'joined'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-slate-100'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Joined
            </button>
          </div>
        </div>

        <div className="mt-3 flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter communities by name or focus..."
              aria-label="Filter communities"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pr-3 pl-9 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>

          <select
            aria-label="Filter by community topic"
            value={topicFilter}
            onChange={(e) => setTopicFilter(e.target.value as 'all' | CommunityTopic)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <option value="all">All Topics</option>
            {Object.values(CommunityTopic).map((topic) => (
              <option key={topic} value={topic}>
                {topic}
              </option>
            ))}
          </select>
        </div>
      </header>

      <section className="border-b border-slate-200 bg-slate-50/70 px-4 py-3.5 sm:px-5 dark:border-slate-800 dark:bg-slate-900/50">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
            <Hash className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
            <span>Followed Feed Topics ({followedTopics.length})</span>
          </div>
          <button
            type="button"
            onClick={() => navigate(NavSection.Home)}
            className="text-xs font-semibold text-teal-700 hover:underline dark:text-teal-400"
          >
            Open Home Feed →
          </button>
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {Object.values(CommunityTopic).map((topic) => {
            const isFollowed = followedTopics.some(
              (t) => t.toLowerCase() === topic.toLowerCase()
            );
            return (
              <button
                key={topic}
                type="button"
                onClick={() => void toggleFollowTopic(topic)}
                className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                  isFollowed
                    ? 'border-teal-700 bg-teal-700 text-white dark:border-teal-500 dark:bg-teal-600'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-teal-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300'
                }`}
              >
                #{topic} {isFollowed ? '✓' : '+'}
              </button>
            );
          })}
        </div>
      </section>

      {filtered.length > 0 ? (
        <div className="divide-y divide-slate-200 dark:divide-slate-800">
          {filtered.map((group) => (
            <article
              key={group.id}
              className="bg-white px-4 py-5 transition-colors hover:bg-slate-50/70 sm:px-5 dark:bg-slate-950 dark:hover:bg-slate-900/40"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-semibold text-teal-700 dark:text-teal-400">
                      {group.topic}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>Led by {group.leadName}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular">
                      {group.postsThisWeek} discussions this week
                    </span>
                  </div>

                  <h2 className="mt-1.5 font-display text-base font-bold text-slate-900 dark:text-slate-100">
                    {group.name}
                  </h2>

                  <p className="mt-1 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                    {group.description}
                  </p>

                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-mono-tabular inline-flex items-center gap-1.5">
                      <Users className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
                      <span>{group.membersCount} neighbours</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 text-slate-400" />
                      <span>Next meetup: {group.nextMeetup}</span>
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => toggleJoinCommunity(group.id)}
                  className={`shrink-0 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
                    group.joinedByMe
                      ? 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                      : 'bg-teal-700 text-white hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500'
                  }`}
                >
                  {group.joinedByMe ? 'Joined' : 'Join Group'}
                </button>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="px-6 py-16 text-center">
          <p className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            No communities match your filters
          </p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Clear your search or switch to All Groups to explore every local topic.
          </p>
          <button
            type="button"
            onClick={() => {
              setView('all');
              setTopicFilter('all');
              setSearch('');
            }}
            className="mt-4 rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
          >
            Show All Communities
          </button>
        </div>
      )}
    </div>
  );
};
