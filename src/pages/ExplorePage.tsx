import React, { useMemo, useState } from 'react';
import { CalendarDays, CheckCircle2, Hash, MapPin, Search, X } from 'lucide-react';
import { NavSection } from '../types/community';
import { useNeighbourhood } from '../context/NeighbourhoodContext';
import { PostCard } from '../components/PostCard';
import { Avatar } from '../components/Avatar';
import { isRegistrationDeadlinePassed } from '../utils/eventUtils';

type ExploreTab = 'all' | 'posts' | 'people' | 'topics' | 'events';

export const ExplorePage: React.FC = () => {
  const {
    exploreQuery,
    setExploreQuery,
    posts,
    representatives,
    events,
    activeLocality,
    followedTopics,
    toggleFollowTopic,
    toggleFollowRepresentative,
    toggleEventRegistration,
    navigate,
  } = useNeighbourhood();

  const [tab, setTab] = useState<ExploreTab>('all');
  const query = exploreQuery.trim().toLowerCase();

  const matchedPosts = useMemo(() => {
    if (!query) return posts;
    return posts.filter(
      (p) =>
        p.content.toLowerCase().includes(query) ||
        p.authorName.toLowerCase().includes(query) ||
        p.topicTags.some((t) => t.toLowerCase().includes(query)) ||
        (p.locationTag && p.locationTag.toLowerCase().includes(query))
    );
  }, [posts, query]);

  const matchedPeople = useMemo(() => {
    if (!query) return representatives;
    return representatives.filter(
      (r) =>
        r.name.toLowerCase().includes(query) ||
        r.role.toLowerCase().includes(query) ||
        r.department.toLowerCase().includes(query) ||
        r.handle.toLowerCase().includes(query)
    );
  }, [representatives, query]);

  const allTopics = useMemo(() => {
    const map = new Map<string, number>();
    posts.forEach((p) => {
      p.topicTags.forEach((tag) => {
        map.set(tag, (map.get(tag) || 0) + 1);
      });
    });
    return Array.from(map.entries())
      .map(([tag, count]) => ({ tag, count }))
      .filter((t) => !query || t.tag.toLowerCase().includes(query))
      .sort((a, b) => b.count - a.count);
  }, [posts, query]);

  const matchedEvents = useMemo(() => {
    if (!query) return events;
    return events.filter(
      (e) =>
        e.title.toLowerCase().includes(query) ||
        e.description.toLowerCase().includes(query) ||
        (e.venue && e.venue.toLowerCase().includes(query)) ||
        e.location.toLowerCase().includes(query) ||
        e.category.toLowerCase().includes(query)
    );
  }, [events, query]);

  const totalMatches =
    matchedPosts.length + matchedPeople.length + allTopics.length + matchedEvents.length;

  return (
    <div>
      <header className="sticky top-13 z-20 border-b border-slate-200 bg-white/95 backdrop-blur-xs lg:top-0 dark:border-slate-800 dark:bg-slate-950/95">
        <div className="px-4 pt-4 pb-3 sm:px-5">
          <h1 className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Explore {activeLocality.name} & Metro
          </h1>
          <div className="relative mt-3">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={exploreQuery}
              onChange={(e) => setExploreQuery(e.target.value)}
              placeholder="Search local posts, representatives, #topics, or events..."
              aria-label="Search Neighbourhood"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pr-9 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-teal-500"
            />
            {exploreQuery && (
              <button
                type="button"
                onClick={() => setExploreQuery('')}
                aria-label="Clear search query"
                className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1 overflow-x-auto border-t border-slate-100 px-2 sm:px-4 dark:border-slate-800/80">
          {(
            [
              { id: 'all', label: 'All Results' },
              { id: 'posts', label: `Posts (${matchedPosts.length})` },
              { id: 'people', label: `People (${matchedPeople.length})` },
              { id: 'topics', label: `Topics (${allTopics.length})` },
              { id: 'events', label: `Events (${matchedEvents.length})` },
            ] as { id: ExploreTab; label: string }[]
          ).map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`shrink-0 whitespace-nowrap border-b-2 px-3 py-2.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-teal-700 text-teal-800 dark:border-teal-400 dark:text-teal-300'
                    : 'border-transparent text-slate-500 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </header>

      {totalMatches === 0 ? (
        <div className="px-6 py-16 text-center">
          <p className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            No local matches for “{exploreQuery}”
          </p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Try searching for street names, #SafeStreets, FarmersMarket, or Councilor Mercer.
          </p>
          <button
            type="button"
            onClick={() => setExploreQuery('')}
            className="mt-4 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 dark:bg-teal-600"
          >
            Clear Search
          </button>
        </div>
      ) : (
        <div className="divide-y divide-slate-200 dark:divide-slate-800">
          {(tab === 'all' || tab === 'topics') && allTopics.length > 0 && (
            <section className="px-4 py-4 sm:px-5">
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                Local Topics
              </h2>
              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {allTopics.map((topic) => {
                  const isFollowed = followedTopics.some(
                    (t) => t.toLowerCase() === topic.tag.toLowerCase()
                  );
                  return (
                    <div
                      key={topic.tag}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 transition-colors hover:border-teal-600 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-teal-500"
                    >
                      <button
                        type="button"
                        onClick={() => setExploreQuery(topic.tag)}
                        className="flex min-w-0 flex-1 items-center justify-between gap-2 text-left"
                      >
                        <span className="inline-flex min-w-0 items-center gap-2 truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                          <Hash className="h-4 w-4 shrink-0 text-teal-700 dark:text-teal-400" />
                          <span className="truncate">{topic.tag}</span>
                        </span>
                        <span className="font-mono-tabular shrink-0 text-xs text-slate-500 dark:text-slate-400">
                          {topic.count} {topic.count === 1 ? 'post' : 'posts'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void toggleFollowTopic(topic.tag)}
                        className={`shrink-0 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                          isFollowed
                            ? 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                            : 'bg-teal-700 text-white hover:bg-teal-800 dark:bg-teal-600'
                        }`}
                      >
                        {isFollowed ? 'Following' : 'Follow'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {(tab === 'all' || tab === 'people') && matchedPeople.length > 0 && (
            <section className="px-4 py-4 sm:px-5">
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                Representatives & Civic Contacts
              </h2>
              <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
                {matchedPeople.map((person) => (
                  <li key={person.id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                    <div className="flex min-w-0 items-center gap-3">
                      <Avatar name={person.name} src={person.avatarUrl} size="md" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {person.name}
                          </span>
                          {person.verified && (
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-teal-600 dark:text-teal-400" />
                          )}
                        </div>
                        <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                          {person.role} · {person.department}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleFollowRepresentative(person.id)}
                      className={`shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                        person.following
                          ? 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                          : 'bg-teal-700 text-white hover:bg-teal-800 dark:bg-teal-600'
                      }`}
                    >
                      {person.following ? 'Following' : 'Follow'}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {(tab === 'all' || tab === 'events') && matchedEvents.length > 0 && (
            <section className="px-4 py-4 sm:px-5">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Local Events
                </h2>
                <button
                  type="button"
                  onClick={() => navigate(NavSection.Events)}
                  className="text-xs font-medium text-teal-700 hover:underline dark:text-teal-400"
                >
                  Open Events Page
                </button>
              </div>
              <div className="mt-3 space-y-3">
                {matchedEvents.map((evt) => {
                  const closed = isRegistrationDeadlinePassed(evt);
                  const full = evt.attendeesCount >= evt.capacity;
                  return (
                    <div
                      key={evt.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                          <CalendarDays className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
                          <span className="font-medium text-slate-700 dark:text-slate-300">
                            {evt.dateLabel}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{evt.timeRange}</span>
                        </div>
                        <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {evt.title}
                        </p>
                        <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                          <MapPin className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">
                            {evt.venue ? `${evt.venue} · ${evt.location}` : evt.location}
                          </span>
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={!evt.registeredByMe && (closed || full)}
                        onClick={() => void toggleEventRegistration(evt.id)}
                        className={`shrink-0 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                          evt.registeredByMe
                            ? 'border border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                            : 'bg-teal-700 text-white hover:bg-teal-800 dark:bg-teal-600'
                        }`}
                      >
                        {evt.registeredByMe ? 'Registered' : closed ? 'Closed' : full ? 'Full' : 'Register'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {(tab === 'all' || tab === 'posts') && matchedPosts.length > 0 && (
            <section>
              <div className="border-b border-slate-200 px-4 py-3 sm:px-5 dark:border-slate-800">
                <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Community Posts
                </h2>
              </div>
              {matchedPosts.map((post) => (
                <PostCard key={post.id} post={post} />
              ))}
            </section>
          )}
        </div>
      )}
    </div>
  );
};
