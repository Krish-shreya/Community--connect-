import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CalendarDays,
  Check,
  CheckCheck,
  CornerDownRight,
  Flag,
  Heart,
  Megaphone,
  MessageCircle,
  ThumbsUp,
  UserCheck,
} from 'lucide-react';
import { NotificationType } from '../types/community';
import { useNeighbourhood } from '../context/NeighbourhoodContext';
import { Avatar } from '../components/Avatar';

type NotifFilter = 'all' | 'unread' | 'civic';

const TYPE_ICON: Record<NotificationType, React.ComponentType<{ className?: string }>> = {
  [NotificationType.Like]: Heart,
  [NotificationType.Comment]: MessageCircle,
  [NotificationType.CommentReply]: CornerDownRight,
  [NotificationType.Announcement]: Megaphone,
  [NotificationType.CriticalAlert]: AlertTriangle,
  [NotificationType.Event]: CalendarDays,
  [NotificationType.EventUpdate]: CalendarClock,
  [NotificationType.CivicProgress]: Flag,
  [NotificationType.CivicSupport]: ThumbsUp,
  [NotificationType.Membership]: UserCheck,
};

const TYPE_COLOR: Record<NotificationType, string> = {
  [NotificationType.Like]: 'text-rose-600 dark:text-rose-400',
  [NotificationType.Comment]: 'text-teal-700 dark:text-teal-400',
  [NotificationType.CommentReply]: 'text-teal-700 dark:text-teal-400',
  [NotificationType.Announcement]: 'text-teal-700 dark:text-teal-400',
  [NotificationType.CriticalAlert]: 'text-red-600 dark:text-red-400',
  [NotificationType.Event]: 'text-emerald-700 dark:text-emerald-400',
  [NotificationType.EventUpdate]: 'text-amber-700 dark:text-amber-400',
  [NotificationType.CivicProgress]: 'text-amber-700 dark:text-amber-400',
  [NotificationType.CivicSupport]: 'text-teal-700 dark:text-teal-400',
  [NotificationType.Membership]: 'text-emerald-700 dark:text-emerald-400',
};

export const NotificationsPage: React.FC = () => {
  const {
    notifications,
    unreadNotificationCount,
    markNotificationRead,
    markAllNotificationsRead,
    navigateToNotificationTarget,
  } = useNeighbourhood();
  const [filter, setFilter] = useState<NotifFilter>('all');

  const filtered = useMemo(() => {
    if (filter === 'unread') return notifications.filter((n) => !n.read);
    if (filter === 'civic') {
      return notifications.filter(
        (n) =>
          n.type === NotificationType.Announcement ||
          n.type === NotificationType.CriticalAlert ||
          n.type === NotificationType.CivicProgress ||
          n.type === NotificationType.CivicSupport ||
          n.type === NotificationType.Event ||
          n.type === NotificationType.EventUpdate ||
          n.type === NotificationType.Membership
      );
    }
    return notifications;
  }, [filter, notifications]);

  return (
    <div>
      <header className="sticky top-13 z-20 border-b border-slate-200 bg-white/95 backdrop-blur-xs lg:top-0 dark:border-slate-800 dark:bg-slate-950/95">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-5">
          <div>
            <h1 className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Notifications
            </h1>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-mono-tabular">{unreadNotificationCount}</span> unread updates
              across your ward
            </p>
          </div>

          <button
            type="button"
            disabled={unreadNotificationCount === 0}
            onClick={markAllNotificationsRead}
            className="inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <CheckCheck className="h-4 w-4 text-teal-700 dark:text-teal-400" />
            <span>Mark all read</span>
          </button>
        </div>

        <div className="flex items-center gap-1 overflow-x-auto border-t border-slate-100 px-2 sm:px-4 dark:border-slate-800/80">
          {(
            [
              { id: 'all', label: 'All Activity' },
              { id: 'unread', label: `Unread (${unreadNotificationCount})` },
              { id: 'civic', label: 'Civic & Events' },
            ] as { id: NotifFilter; label: string }[]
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

      {filtered.length > 0 ? (
        <ul className="divide-y divide-slate-200 dark:divide-slate-800">
          {filtered.map((item) => {
            const Icon = TYPE_ICON[item.type] || Megaphone;
            const iconColor = TYPE_COLOR[item.type] || 'text-teal-700 dark:text-teal-400';
            return (
              <li
                key={item.id}
                className={`flex items-start gap-2 transition-colors hover:bg-slate-50 dark:hover:bg-slate-900/60 ${
                  !item.read
                    ? 'bg-teal-50/40 dark:bg-teal-950/20'
                    : 'bg-white dark:bg-slate-950'
                }`}
              >
                <button
                  type="button"
                  onClick={() => void navigateToNotificationTarget(item)}
                  className="flex min-w-0 flex-1 items-start gap-3.5 py-4 pl-4 pr-2 text-left sm:pl-5"
                >
                  <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                    <Icon className={`h-4 w-4 ${iconColor}`} />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {item.title}
                      </p>
                      <span className="font-mono-tabular shrink-0 text-xs text-slate-500 dark:text-slate-400">
                        {item.timestamp}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{item.body}</p>
                    <div className="mt-2 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <Avatar name={item.actorName} src={item.actorAvatarUrl} size="sm" className="h-5 w-5 text-[10px]" />
                      <span>{item.actorName}</span>
                      {!item.read && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-teal-700 dark:text-teal-400">
                            Unread
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </button>

                {!item.read && (
                  <div className="shrink-0 py-4 pr-3 sm:pr-5">
                    <button
                      type="button"
                      onClick={() => void markNotificationRead(item.id)}
                      aria-label={`Mark "${item.title}" as read`}
                      title="Mark as read"
                      className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 transition-colors hover:border-teal-300 hover:bg-teal-50 hover:text-teal-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-teal-700 dark:hover:bg-teal-950/50 dark:hover:text-teal-300"
                    >
                      <Check className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
                      <span className="hidden sm:inline">Mark read</span>
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="px-6 py-16 text-center">
          <p className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            You are all caught up
          </p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            No unread notifications in this view.
          </p>
          {filter !== 'all' && (
            <button
              type="button"
              onClick={() => setFilter('all')}
              className="mt-4 rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
            >
              View All Activity
            </button>
          )}
        </div>
      )}
    </div>
  );
};
