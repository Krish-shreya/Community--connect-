import React, { useEffect, useMemo, useState } from 'react';
import { Phone } from 'lucide-react';
import { PostCategory } from '../types/community';
import { useNeighbourhood } from '../context/NeighbourhoodContext';
import { PostCard } from '../components/PostCard';

type AnnouncementFilter = 'all' | 'critical' | 'official' | 'development';

export const AnnouncementsPage: React.FC = () => {
  const { localityPosts, activeLocality, focusedTarget } = useNeighbourhood();
  const [filter, setFilter] = useState<AnnouncementFilter>('all');

  useEffect(() => {
    if (focusedTarget?.targetType === 'post') {
      setFilter('all');
    }
  }, [focusedTarget]);

  const notices = useMemo(() => {
    return localityPosts.filter((p) => {
      if (filter === 'critical') return p.category === PostCategory.CriticalAlert;
      if (filter === 'development') {
        return (
          p.category === PostCategory.OfficialAnnouncement &&
          p.topicTags.some((t) => t.toLowerCase() === 'developmentupdate')
        );
      }
      if (filter === 'official') return p.category === PostCategory.OfficialAnnouncement;
      return (
        p.category === PostCategory.CriticalAlert ||
        p.category === PostCategory.OfficialAnnouncement
      );
    });
  }, [filter, localityPosts]);

  return (
    <div>
      <header className="sticky top-13 z-20 border-b border-slate-200 bg-white/95 backdrop-blur-xs lg:top-0 dark:border-slate-800 dark:bg-slate-950/95">
        <div className="flex flex-wrap items-start justify-between gap-3 px-4 py-4 sm:px-5">
          <div>
            <h1 className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Official Announcements & Alerts
            </h1>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Verified municipal advisories and public bulletins for {activeLocality.name}{' '}
              ({activeLocality.wardCode})
            </p>
          </div>
          <div className="font-mono-tabular inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400">
            <Phone className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
            <span>Ward Desk: {activeLocality.nonEmergencyPhone}</span>
          </div>
        </div>

        <div className="flex items-center gap-1 overflow-x-auto border-t border-slate-100 px-2 sm:px-4 dark:border-slate-800/80">
          {(
            [
              { id: 'all', label: 'All Advisories' },
              { id: 'critical', label: 'Critical Alerts' },
              { id: 'official', label: 'Official Bulletins' },
              { id: 'development', label: 'Development Updates' },
            ] as { id: AnnouncementFilter; label: string }[]
          ).map((item) => {
            const active = filter === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setFilter(item.id)}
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

      {notices.length > 0 ? (
        <div>
          {notices.map((post) => (
            <PostCard key={post.id} post={post} />
          ))}
        </div>
      ) : (
        <div className="px-6 py-16 text-center">
          <p className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            No active advisories in this category
          </p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            All municipal services in {activeLocality.name} are operating normally.
          </p>
        </div>
      )}
    </div>
  );
};
