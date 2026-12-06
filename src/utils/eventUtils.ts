import { EventCategory, LocalEvent } from '../types/community';

const VALID_EVENT_CATEGORIES = new Set<string>(Object.values(EventCategory));

const MONTH_INDEX: Record<string, number> = {
  jan: 0,
  feb: 1,
  mar: 2,
  apr: 3,
  may: 4,
  jun: 5,
  jul: 6,
  aug: 7,
  sep: 8,
  oct: 9,
  nov: 10,
  dec: 11,
};

export function getLocalTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function normalizeEventCategory(raw: unknown): EventCategory {
  if (typeof raw === 'string' && VALID_EVENT_CATEGORIES.has(raw)) {
    return raw as EventCategory;
  }
  switch (raw) {
    case 'Education':
      return EventCategory.EducationalActivities;
    case 'Sports':
      return EventCategory.Sports;
    case 'Environment':
      return EventCategory.Volunteering;
    case 'Culture':
      return EventCategory.CulturalCelebrations;
    case 'Traffic':
    case 'Local Businesses':
    default:
      return EventCategory.OtherCommunityActivities;
  }
}

export function parseLocalIsoDate(isoDate: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const date = new Date(year, month, day);
  if (Number.isNaN(date.getTime())) return null;
  return date;
}

export function formatDateLabelFromIso(isoDate: string): string {
  const parsed = parseLocalIsoDate(isoDate);
  if (!parsed) return isoDate;
  return parsed.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

export function formatTime12h(hhmm: string): string {
  const match = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!match) return hhmm;
  const hour24 = Number(match[1]);
  const minute = match[2];
  const suffix = hour24 >= 12 ? 'PM' : 'AM';
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${hour12}:${minute} ${suffix}`;
}

export function formatTimeRange(startTime?: string, endTime?: string): string {
  if (startTime && endTime) {
    return `${formatTime12h(startTime)} – ${formatTime12h(endTime)}`;
  }
  if (startTime) return formatTime12h(startTime);
  return 'TBD';
}

export function inferEventDateFromLabel(dateLabel: string): string | undefined {
  const cleaned = dateLabel.replace(/,/g, ' ').trim();
  const tokens = cleaned.split(/\s+/);
  const currentYear = new Date().getFullYear();

  for (let i = 0; i < tokens.length; i += 1) {
    const monthKey = tokens[i].slice(0, 3).toLowerCase();
    if (monthKey in MONTH_INDEX) {
      const month = MONTH_INDEX[monthKey];
      const dayToken = tokens[i + 1];
      const dayNum = dayToken ? Number(dayToken.replace(/\D/g, '')) : NaN;
      if (Number.isFinite(dayNum) && dayNum >= 1 && dayNum <= 31) {
        const yearToken = tokens[i + 2];
        const parsedYear = yearToken && /^\d{4}$/.test(yearToken) ? Number(yearToken) : currentYear;
        const mm = String(month + 1).padStart(2, '0');
        const dd = String(dayNum).padStart(2, '0');
        return `${parsedYear}-${mm}-${dd}`;
      }
    }
  }
  return undefined;
}

export type EventTiming = 'today' | 'upcoming' | 'past';

export function getResolvedEventDateIso(evt: Pick<LocalEvent, 'eventDate' | 'dateLabel'>): string | undefined {
  if (evt.eventDate && /^\d{4}-\d{2}-\d{2}$/.test(evt.eventDate)) {
    return evt.eventDate;
  }
  return inferEventDateFromLabel(evt.dateLabel);
}

export function classifyEventTiming(evt: Pick<LocalEvent, 'eventDate' | 'dateLabel'>): EventTiming {
  const iso = getResolvedEventDateIso(evt);
  if (!iso) return 'upcoming';
  const today = getLocalTodayIso();
  if (iso === today) return 'today';
  if (iso < today) return 'past';
  return 'upcoming';
}

export function isRegistrationDeadlinePassed(
  evt: Pick<LocalEvent, 'registrationDeadline' | 'eventDate' | 'dateLabel'>
): boolean {
  if (classifyEventTiming(evt) === 'past') return true;
  if (!evt.registrationDeadline) return false;
  return evt.registrationDeadline < getLocalTodayIso();
}

export function splitDateBadge(
  dateLabel: string,
  eventDate?: string
): { month: string; day: string } {
  if (eventDate) {
    const parsed = parseLocalIsoDate(eventDate);
    if (parsed) {
      return {
        month: parsed.toLocaleDateString('en-US', { month: 'short' }).toUpperCase(),
        day: String(parsed.getDate()),
      };
    }
  }
  const parts = dateLabel.replace(',', '').trim().split(/\s+/);
  const month = parts.length >= 2 ? parts[1].toUpperCase() : parts[0]?.toUpperCase() || 'DEC';
  const day = parts.length >= 3 ? parts[2] : parts[1] || '12';
  return { month, day };
}

export function getRegistrationConfirmationCode(eventId: string, userId: string): string {
  const source = `${eventId}:${userId}`;
  let hash = 0;
  for (let i = 0; i < source.length; i += 1) {
    hash = (hash * 31 + source.charCodeAt(i)) >>> 0;
  }
  const suffix = hash.toString(36).toUpperCase().padStart(6, '0').slice(0, 6);
  return `NBH-${suffix}`;
}

export function sanitizeRoleId(raw: string, fallbackIndex: number): string {
  const slug = raw
    .toLowerCase()
    .replace(/[^a-z0-9_\-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
  return slug ? `role_${fallbackIndex}_${slug}` : `role_${fallbackIndex}`;
}
