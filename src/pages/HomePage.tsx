import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, Hash, Layers, MapPin, Pin, RefreshCw } from 'lucide-react';
import { CommunityTopic, NavSection, Post, PostCategory } from '../types/community';
import { useNeighbourhood } from '../context/NeighbourhoodContext';
import { PostComposer } from '../components/PostComposer';
import { PostCard } from '../components/PostCard';

type FeedMode = 'locality' | 'topics';
type FeedFilter = 'all' | PostCategory;

const FEED_PAGE_SIZE = 5;

const FILTER_OPTIONS: { id: FeedFilter; label: string }[] = [
  { id: 'all', label: 'All Feed' },
  { id: PostCategory.CriticalAlert, label: 'Critical Alerts' },
  { id: PostCategory.OfficialAnnouncement, label: 'Official Announcements' },
  { id: PostCategory.CommunityUpdate, label: 'Community Updates' },
  { id: PostCategory.Discussion, label: 'Discussions' },
];

function postMatchesFollowedTopics(post: Post, followedTopics: string[]): boolean {
  if (followedTopics.length === 0) return false;
  const normalizedFollowed = followedTopics.map((t) => t.toLowerCase().trim()).filter(Boolean);
  const postTags = post.topicTags.map((t) => t.toLowerCase().trim());

  return normalizedFollowed.some((followed) => {
    if (postTags.some((tag) => tag === followed || tag.includes(followed) || followed.includes(tag))) {
      return true;
    }
    const keywords = followed.split(/\s+/).filter((w) => w.length >= 4);
    if (keywords.length === 0) return false;
    const haystack = `${post.content} ${post.topicTags.join(' ')}`.toLowerCase();
    return keywords.some((kw) => haystack.includes(kw));
  });
}

export const HomePage: React.FC = () => {
  const {
    localities,
    activeLocality,
    switchLocality,
    localityPosts,
    followedTopics,
    toggleFollowTopic,
    isLoadingFeed,
    isLoadingMorePosts,
    hasMorePosts,
    loadMorePosts,
    focusedTarget,
    settings,
    navigate,
  } = useNeighbourhood();

  const [feedMode, setFeedMode] = useState<FeedMode>('locality');
  const [filter, setFilter] = useState<FeedFilter>('all');
  const [selectedTopicFilter, setSelectedTopicFilter] = useState<string>('all');
  const [visibleCount, setVisibleCount] = useState<number>(FEED_PAGE_SIZE);

  useEffect(() => {
    setVisibleCount((prev) => (focusedTarget ? prev : FEED_PAGE_SIZE));
  }, [activeLocality.id, feedMode, filter, selectedTopicFilter, focusedTarget]);

  const discoveredTopicTags = useMemo(() => {
    const set = new Set<string>(Object.values(CommunityTopic));
    localityPosts.forEach((p) => {
      p.topicTags.forEach((tag) => {
        if (tag.trim()) set.add(tag.trim());
      });
    });
    return Array.from(set).slice(0, 14);
  }, [localityPosts]);

  // Locality Feed: separate pinned announcements highlight from chronological stream
  const { pinnedPosts, chronologicalLocalityPosts } = useMemo(() => {
    const base =
      filter === 'all'
        ? localityPosts
        : localityPosts.filter((post) => post.category === filter);

    const sorted = [...base].sort((a, b) => b.createdAtMs - a.createdAtMs);
    const pinned = sorted.filter((p) => Boolean(p.pinned));
    const regular = sorted.filter((p) => !p.pinned);
    return { pinnedPosts: pinned, chronologicalLocalityPosts: regular };
  }, [filter, localityPosts]);

  useEffect(() => {
    if (
      !focusedTarget ||
      (focusedTarget.targetType !== 'post' && focusedTarget.targetType !== 'comment')
    ) {
      return;
    }
    setFeedMode('locality');
    setFilter('all');
    const idx = chronologicalLocalityPosts.findIndex((p) => p.id === focusedTarget.targetId);
    if (idx >= 0) {
      setVisibleCount((prev) => Math.max(prev, idx + 2));
    }
  }, [chronologicalLocalityPosts, focusedTarget]);

  // Followed Topics Feed: strictly posts matching user's followed topics (no untagged chatter)
  const followedTopicPosts = useMemo(() => {
    const activeTopics =
      selectedTopicFilter === 'all' ? followedTopics : [selectedTopicFilter];
    return localityPosts
      .filter((post) => postMatchesFollowedTopics(post, activeTopics))
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  }, [followedTopics, localityPosts, selectedTopicFilter]);

  const activeStream =
    feedMode === 'locality' ? chronologicalLocalityPosts : followedTopicPosts;
  const visiblePosts = activeStream.slice(0, visibleCount);
  const canLoadMoreLocal = visibleCount < activeStream.length;
  const canLoadMoreServer = feedMode === 'locality' && hasMorePosts;

  const handleLoadMore = async () => {
    const nextVisible = visibleCount + FEED_PAGE_SIZE;
    setVisibleCount(nextVisible);
    if (nextVisible >= activeStream.length && canLoadMoreServer) {
      await loadMorePosts();
    }
  };

  return (
    <div>
      {/* Sticky Locality, Feed Mode & Category Header */}
      <header className="sticky top-13 z-20 border-b border-slate-200 bg-white/95 backdrop-blur-xs lg:top-0 dark:border-slate-800 dark:bg-slate-950/95">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-5">
          <div>
            <h1 className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
              {activeLocality.name}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {activeLocality.wardCode} · {activeLocality.city} ·{' '}
              <span className="font-mono-tabular">
                {activeLocality.activeHouseholds.toLocaleString()}
              </span>{' '}
              active households
            </p>
          </div>

          <div className="hidden items-center gap-2 sm:flex">
            <MapPin className="h-4 w-4 text-teal-700 dark:text-teal-400" />
            <label htmlFor="desktop-locality-select" className="sr-only">
              Select Locality
            </label>
            <select
              id="desktop-locality-select"
              value={activeLocality.id}
              onChange={(e) => switchLocality(e.target.value)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              {localities.map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {loc.name} · {loc.wardCode}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Feed View Switcher: Locality Feed vs Followed Topics */}
        <div
          role="tablist"
          aria-label="Feed view mode"
          className="grid grid-cols-2 border-t border-slate-100 dark:border-slate-800/80"
        >
          <button
            role="tab"
            type="button"
            aria-selected={feedMode === 'locality'}
            onClick={() => setFeedMode('locality')}
            className={`flex items-center justify-center gap-1.5 border-b-2 px-4 py-2.5 text-xs font-semibold transition-colors ${
              feedMode === 'locality'
                ? 'border-teal-700 text-teal-800 dark:border-teal-400 dark:text-teal-300'
                : 'border-transparent text-slate-500 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-900 dark:hover:text-slate-100'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            <span>Locality Feed</span>
          </button>
          <button
            role="tab"
            type="button"
            aria-selected={feedMode === 'topics'}
            onClick={() => setFeedMode('topics')}
            className={`flex items-center justify-center gap-1.5 border-b-2 px-4 py-2.5 text-xs font-semibold transition-colors ${
              feedMode === 'topics'
                ? 'border-teal-700 text-teal-800 dark:border-teal-400 dark:text-teal-300'
                : 'border-transparent text-slate-500 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-900 dark:hover:text-slate-100'
            }`}
          >
            <Hash className="h-3.5 w-3.5" />
            <span>Followed Topics ({followedTopics.length})</span>
          </button>
        </div>

        {/* Category Tabs for Locality Feed */}
        {feedMode === 'locality' && (
          <div
            role="tablist"
            aria-label="Filter feed by category"
            className="flex items-center gap-1 overflow-x-auto border-t border-slate-100 px-2 sm:px-4 dark:border-slate-800/80"
          >
            {FILTER_OPTIONS.map((option) => {
              const active = filter === option.id;
              return (
                <button
                  key={option.id}
                  role="tab"
                  type="button"
                  aria-selected={active}
                  onClick={() => setFilter(option.id)}
                  className={`relative shrink-0 whitespace-nowrap border-b-2 px-3 py-2 text-xs font-semibold transition-colors ${
                    active
                      ? 'border-teal-700 text-teal-800 dark:border-teal-400 dark:text-teal-300'
                      : 'border-transparent text-slate-500 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        )}
      </header>

      <PostComposer />

      {feedMode === 'topics' && (
        <section
          aria-label="Followed topic preferences"
          className="border-b border-slate-200 bg-slate-50/75 px-4 py-3.5 sm:px-5 dark:border-slate-800 dark:bg-slate-900/50"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-xs font-semibold uppercase tracking-wide text-slate-700 dark:text-slate-300">
                Your Followed Topics
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Select topics to focus this feed exclusively on discussions you follow.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate(NavSection.Communities)}
              className="text-xs font-semibold text-teal-700 hover:underline dark:text-teal-400"
            >
              Browse Communities →
            </button>
          </div>

          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {discoveredTopicTags.map((topic) => {
              const isFollowed = followedTopics.some(
                (t) => t.toLowerCase() === topic.toLowerCase()
              );
              return (
                <button
                  key={topic}
                  type="button"
                  onClick={() => void toggleFollowTopic(topic)}
                  aria-pressed={isFollowed}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                    isFollowed
                      ? 'border-teal-700 bg-teal-700 text-white dark:border-teal-500 dark:bg-teal-600'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-teal-500 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300 dark:hover:border-teal-500'
                  }`}
                >
                  <span>#{topic}</span>
                  <span className="text-[10px] opacity-80">{isFollowed ? '✓' : '+'}</span>
                </button>
              );
            })}
          </div>

          {followedTopics.length > 0 && (
            <div className="mt-3 flex items-center gap-1.5 overflow-x-auto border-t border-slate-200/80 pt-2.5 dark:border-slate-800">
              <span className="shrink-0 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Filter:
              </span>
              <button
                type="button"
                onClick={() => setSelectedTopicFilter('all')}
                className={`shrink-0 rounded-md px-2.5 py-1 text-xs font-semibold ${
                  selectedTopicFilter === 'all'
                    ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                    : 'text-slate-600 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:bg-slate-800'
                }`}
              >
                All Followed
              </button>
              {followedTopics.map((topic) => (
                <button
                  key={topic}
                  type="button"
                  onClick={() => setSelectedTopicFilter(topic)}
                  className={`shrink-0 rounded-md px-2.5 py-1 text-xs font-semibold ${
                    selectedTopicFilter === topic
                      ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                      : 'text-slate-600 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:bg-slate-800'
                  }`}
                >
                  #{topic}
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {isLoadingFeed ? (
        <div
          aria-busy="true"
          aria-label="Loading neighbourhood feed"
          className="divide-y divide-slate-200 dark:divide-slate-800"
        >
          {[1, 2, 3].map((idx) => (
            <div key={idx} className="animate-pulse px-5 py-5">
              <div className="flex items-start gap-3">
                <div className="h-10 w-10 rounded-full bg-slate-200 dark:bg-slate-800" />
                <div className="flex-1 space-y-2.5">
                  <div className="h-3.5 w-48 rounded bg-slate-200 dark:bg-slate-800" />
                  <div className="h-3 w-full rounded bg-slate-100 dark:bg-slate-900" />
                  <div className="h-3 w-4/5 rounded bg-slate-100 dark:bg-slate-900" />
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <>
          {/* Highlighted Pinned Announcements */}
          {feedMode === 'locality' && pinnedPosts.length > 0 && (
            <section
              aria-label="Pinned announcements"
              className="border-b-2 border-teal-100 bg-teal-50/20 dark:border-teal-950/60 dark:bg-teal-950/10"
            >
              <div className="flex items-center justify-between border-b border-slate-200/80 px-4 py-2 text-xs font-semibold text-teal-800 sm:px-5 dark:border-slate-800 dark:text-teal-300">
                <span className="inline-flex items-center gap-1.5">
                  <Pin className="h-3.5 w-3.5" />
                  <span>Pinned Announcements ({pinnedPosts.length})</span>
                </span>
                <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
                  Highlighted ward notices
                </span>
              </div>
              {pinnedPosts.map((post) => (
                <PostCard key={post.id} post={post} compact={settings.compactFeed} />
              ))}
            </section>
          )}

          {/* Chronological Feed Posts */}
          {visiblePosts.length > 0 ? (
            <div>
              {visiblePosts.map((post) => (
                <PostCard key={post.id} post={post} compact={settings.compactFeed} />
              ))}

              {(canLoadMoreLocal || canLoadMoreServer) && (
                <div className="border-b border-slate-200 bg-slate-50/60 px-4 py-4 text-center dark:border-slate-800 dark:bg-slate-900/40">
                  <p className="font-mono-tabular mb-2 text-xs text-slate-500 dark:text-slate-400">
                    Showing {visiblePosts.length} of {activeStream.length}
                    {canLoadMoreServer ? '+' : ''} posts
                  </p>
                  <button
                    type="button"
                    disabled={isLoadingMorePosts}
                    onClick={() => void handleLoadMore()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
                  >
                    <ChevronDown className="h-3.5 w-3.5" />
                    <span>{isLoadingMorePosts ? 'Loading older posts...' : 'Load older posts'}</span>
                  </button>
                </div>
              )}
            </div>
          ) : feedMode === 'topics' ? (
            <div className="px-6 py-16 text-center">
              <p className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                {followedTopics.length === 0
                  ? 'Follow topics to curate your interest feed'
                  : `No ${activeLocality.name} posts match your selected topics yet`}
              </p>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                {followedTopics.length === 0
                  ? 'Tap any topic tag above to start following Environment, Traffic, Local Businesses, or ward tags.'
                  : 'Follow additional topics above or share the first tagged update in the composer.'}
              </p>
            </div>
          ) : (
            pinnedPosts.length === 0 && (
              <div className="px-6 py-16 text-center">
                <p className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                  No {filter === 'all' ? 'posts' : filter.toLowerCase()}s in {activeLocality.name} yet
                </p>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  Share the first update above or switch back to view the full neighbourhood feed.
                </p>
                {filter !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setFilter('all')}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Show All Feed</span>
                  </button>
                )}
              </div>
            )
          )}
        </>
      )}
    </div>
  );
};
