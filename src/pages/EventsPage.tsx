import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  Clock,
  Edit3,
  HandHeart,
  HeartHandshake,
  ImagePlus,
  Mail,
  MapPin,
  Plus,
  Ticket,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { EventCategory, LocalEvent, VolunteerRole } from '../types/community';
import { useNeighbourhood } from '../context/NeighbourhoodContext';
import { ResilientImage } from '../components/ResilientImage';
import { uploadCommunityImage } from '../services/firestoreService';
import {
  classifyEventTiming,
  formatDateLabelFromIso,
  getLocalTodayIso,
  getRegistrationConfirmationCode,
  isRegistrationDeadlinePassed,
  splitDateBadge,
} from '../utils/eventUtils';

type DiscoveryTab = 'all' | 'today' | 'upcoming' | 'registered' | 'past';

interface DraftVolunteerRole {
  title: string;
  spotsTotal: number;
  description: string;
}

export const EventsPage: React.FC = () => {
  const {
    user,
    isAdmin,
    localityEvents,
    activeLocality,
    toggleEventRegistration,
    createLocalEvent,
    updateLocalEvent,
    signUpForVolunteerRole,
    withdrawVolunteerRole,
    submitEventPledge,
    removeEventPledge,
    focusedTarget,
    showToast,
  } = useNeighbourhood();

  const [sectionTab, setSectionTab] = useState<DiscoveryTab>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | EventCategory>('all');
  const [hostOpen, setHostOpen] = useState(false);

  // Event Creation Form state
  const todayIso = getLocalTodayIso();
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<EventCategory>(EventCategory.CulturalCelebrations);
  const [eventDate, setEventDate] = useState(todayIso);
  const [startTime, setStartTime] = useState('10:00');
  const [endTime, setEndTime] = useState('12:30');
  const [venue, setVenue] = useState('');
  const [location, setLocation] = useState('');
  const [organizerContact, setOrganizerContact] = useState(user.email || '');
  const [capacity, setCapacity] = useState(50);
  const [registrationDeadline, setRegistrationDeadline] = useState(todayIso);
  const [isPaid, setIsPaid] = useState(false);
  const [ticketPriceLabel, setTicketPriceLabel] = useState('');
  const [description, setDescription] = useState('');
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreviewUrl, setCoverPreviewUrl] = useState<string | null>(null);

  // Optional Volunteering builder
  const [includeVolunteering, setIncludeVolunteering] = useState(false);
  const [draftRoles, setDraftRoles] = useState<DraftVolunteerRole[]>([
    { title: '', spotsTotal: 4, description: '' },
  ]);

  // Optional Fundraising builder
  const [includeFundraising, setIncludeFundraising] = useState(false);
  const [fundraisingPurpose, setFundraisingPurpose] = useState('');
  const [fundraisingGoal, setFundraisingGoal] = useState(1000);
  const [fundraisingInstructions, setFundraisingInstructions] = useState('');

  const [publishing, setPublishing] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Card interaction & edit state
  const [expandedConfirmations, setExpandedConfirmations] = useState<Record<string, boolean>>({});
  const [highlightedEventId, setHighlightedEventId] = useState<string | null>(null);
  const [openPledgeEventId, setOpenPledgeEventId] = useState<string | null>(null);
  const [pledgeAmountInput, setPledgeAmountInput] = useState('25');
  const [pledgeNoteInput, setPledgeNoteInput] = useState('');
  const [submittingPledge, setSubmittingPledge] = useState(false);
  const [busyVolunteerKey, setBusyVolunteerKey] = useState<string | null>(null);

  // Inline Event Edit state (organiser or admin)
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editCategory, setEditCategory] = useState<EventCategory>(EventCategory.CulturalCelebrations);
  const [editEventDate, setEditEventDate] = useState(todayIso);
  const [editStartTime, setEditStartTime] = useState('10:00');
  const [editEndTime, setEditEndTime] = useState('12:30');
  const [editVenue, setEditVenue] = useState('');
  const [editLocation, setEditLocation] = useState('');
  const [editOrganizerContact, setEditOrganizerContact] = useState('');
  const [editCapacity, setEditCapacity] = useState(50);
  const [editRegistrationDeadline, setEditRegistrationDeadline] = useState('');
  const [editIsPaid, setEditIsPaid] = useState(false);
  const [editTicketPriceLabel, setEditTicketPriceLabel] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [savingEventEdit, setSavingEventEdit] = useState(false);
  const [editEventError, setEditEventError] = useState<string | null>(null);

  const scrolledNonceRef = useRef<number | null>(null);
  const hasFocusedEvent = useMemo(
    () =>
      Boolean(
        focusedTarget &&
          focusedTarget.targetType === 'event' &&
          localityEvents.some((e) => e.id === focusedTarget.targetId)
      ),
    [focusedTarget, localityEvents]
  );

  useEffect(() => {
    if (!focusedTarget || focusedTarget.targetType !== 'event') return;
    setSectionTab('all');
    setCategoryFilter('all');
    setExpandedConfirmations((prev) => ({ ...prev, [focusedTarget.targetId]: true }));
    setHighlightedEventId(focusedTarget.targetId);

    const clearTimer = window.setTimeout(() => {
      setHighlightedEventId(null);
    }, 3400);

    return () => {
      window.clearTimeout(clearTimer);
    };
  }, [focusedTarget]);

  useEffect(() => {
    if (!focusedTarget || focusedTarget.targetType !== 'event' || !hasFocusedEvent) return;
    if (scrolledNonceRef.current === focusedTarget.nonce) return;

    const scrollTimer = window.setTimeout(() => {
      const el = document.getElementById(`event-${focusedTarget.targetId}`);
      if (el) {
        scrolledNonceRef.current = focusedTarget.nonce;
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 90);

    return () => {
      window.clearTimeout(scrollTimer);
    };
  }, [focusedTarget, hasFocusedEvent]);

  const categoryFilteredEvents = useMemo(() => {
    if (categoryFilter === 'all') return localityEvents;
    return localityEvents.filter((e) => e.category === categoryFilter);
  }, [categoryFilter, localityEvents]);

  const groupedEvents = useMemo(() => {
    const today: LocalEvent[] = [];
    const upcoming: LocalEvent[] = [];
    const registered: LocalEvent[] = [];
    const past: LocalEvent[] = [];

    categoryFilteredEvents.forEach((evt) => {
      const timing = classifyEventTiming(evt);
      if (timing === 'today') {
        today.push(evt);
      } else if (timing === 'upcoming') {
        upcoming.push(evt);
      } else {
        past.push(evt);
      }
      if (evt.registeredByMe) {
        registered.push(evt);
      }
    });

    past.sort((a, b) => (b.eventDate || '').localeCompare(a.eventDate || ''));

    return { today, upcoming, registered, past };
  }, [categoryFilteredEvents]);

  const handleCoverChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setFormError('Please select a valid image file (PNG, JPG, WebP, or GIF).');
      return;
    }
    if (file.size >= 5 * 1024 * 1024) {
      setFormError('Cover image must be smaller than 5 MB.');
      return;
    }
    setFormError(null);
    if (coverPreviewUrl) URL.revokeObjectURL(coverPreviewUrl);
    setCoverFile(file);
    setCoverPreviewUrl(URL.createObjectURL(file));
  };

  const clearCover = () => {
    if (coverPreviewUrl) URL.revokeObjectURL(coverPreviewUrl);
    setCoverFile(null);
    setCoverPreviewUrl(null);
  };

  const handleAddDraftRole = () => {
    if (draftRoles.length >= 10) return;
    setDraftRoles((prev) => [...prev, { title: '', spotsTotal: 3, description: '' }]);
  };

  const handleRemoveDraftRole = (idx: number) => {
    setDraftRoles((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleUpdateDraftRole = (
    idx: number,
    patch: Partial<DraftVolunteerRole>
  ) => {
    setDraftRoles((prev) => prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  };

  const resetCreationForm = () => {
    setTitle('');
    setVenue('');
    setLocation('');
    setDescription('');
    setEventDate(todayIso);
    setStartTime('10:00');
    setEndTime('12:30');
    setRegistrationDeadline(todayIso);
    setCapacity(50);
    setIsPaid(false);
    setTicketPriceLabel('');
    setIncludeVolunteering(false);
    setDraftRoles([{ title: '', spotsTotal: 4, description: '' }]);
    setIncludeFundraising(false);
    setFundraisingPurpose('');
    setFundraisingGoal(1000);
    setFundraisingInstructions('');
    setFormError(null);
    clearCover();
  };

  const handleHostSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (publishing) return;
    if (!title.trim() || !venue.trim() || !location.trim() || !description.trim() || !eventDate) {
      setFormError('Please complete all required event details.');
      return;
    }
    if (registrationDeadline && registrationDeadline > eventDate) {
      setFormError('Registration deadline cannot be after the event date.');
      return;
    }
    if (includeFundraising && (!fundraisingPurpose.trim() || fundraisingGoal <= 0)) {
      setFormError('Enter a fundraising purpose and positive contribution target.');
      return;
    }

    setPublishing(true);
    setFormError(null);
    try {
      let imageUrl: string | undefined;
      if (coverFile) {
        imageUrl = await uploadCommunityImage(user.id, coverFile);
      }

      const cleanRoles = includeVolunteering
        ? draftRoles
            .filter((r) => r.title.trim().length > 0)
            .map((r) => ({
              title: r.title.trim(),
              spotsTotal: Math.max(1, Number(r.spotsTotal) || 1),
              description: r.description.trim() || undefined,
            }))
        : undefined;

      const fundraisingPayload =
        includeFundraising && fundraisingPurpose.trim() && fundraisingGoal > 0
          ? {
              purpose: fundraisingPurpose.trim(),
              goalAmount: Number(fundraisingGoal),
              currency: 'USD',
              instructions: fundraisingInstructions.trim() || undefined,
            }
          : undefined;

      await createLocalEvent({
        title: title.trim(),
        description: description.trim(),
        category,
        eventDate,
        startTime,
        endTime,
        venue: venue.trim(),
        location: location.trim(),
        organizerContact: organizerContact.trim() || undefined,
        capacity: Number(capacity) || 50,
        registrationDeadline: registrationDeadline || undefined,
        isPaid,
        ticketPriceLabel: isPaid ? ticketPriceLabel.trim() || 'Entry fee at venue' : undefined,
        imageUrl,
        imageAlt: title.trim(),
        volunteerRoles: cleanRoles,
        fundraising: fundraisingPayload,
      });

      resetCreationForm();
      setHostOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to publish event right now.');
    } finally {
      setPublishing(false);
    }
  };

  const handleToggleRegister = async (evt: LocalEvent) => {
    const willRegister = !evt.registeredByMe;
    await toggleEventRegistration(evt.id);
    if (willRegister) {
      setExpandedConfirmations((prev) => ({ ...prev, [evt.id]: true }));
    }
  };

  const handleVolunteerToggle = async (
    evt: LocalEvent,
    role: VolunteerRole,
    existingSignupId?: string
  ) => {
    const lockKey = `${evt.id}:${role.id}`;
    if (busyVolunteerKey === lockKey) return;
    setBusyVolunteerKey(lockKey);
    try {
      if (existingSignupId) {
        await withdrawVolunteerRole(existingSignupId);
      } else {
        await signUpForVolunteerRole(evt.id, role);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update volunteer signup');
    } finally {
      setBusyVolunteerKey(null);
    }
  };

  const handlePledgeSubmit = async (e: React.FormEvent, eventId: string) => {
    e.preventDefault();
    const amount = Number(pledgeAmountInput);
    if (!Number.isFinite(amount) || amount <= 0 || submittingPledge) return;
    setSubmittingPledge(true);
    try {
      await submitEventPledge(eventId, amount, pledgeNoteInput.trim() || undefined);
      setOpenPledgeEventId(null);
      setPledgeAmountInput('25');
      setPledgeNoteInput('');
    } finally {
      setSubmittingPledge(false);
    }
  };

  const openEventEdit = (evt: LocalEvent) => {
    if (editingEventId === evt.id) {
      setEditingEventId(null);
      setEditEventError(null);
      return;
    }
    setEditingEventId(evt.id);
    setEditTitle(evt.title);
    setEditCategory(evt.category);
    setEditEventDate(evt.eventDate || todayIso);
    setEditStartTime(evt.startTime || '10:00');
    setEditEndTime(evt.endTime || '12:30');
    setEditVenue(evt.venue || '');
    setEditLocation(evt.location || '');
    setEditOrganizerContact(evt.organizerContact || '');
    setEditCapacity(Math.max(evt.attendeesCount, evt.capacity || 50));
    setEditRegistrationDeadline(evt.registrationDeadline || evt.eventDate || todayIso);
    setEditIsPaid(Boolean(evt.isPaid));
    setEditTicketPriceLabel(evt.ticketPriceLabel || '');
    setEditDescription(evt.description);
    setEditEventError(null);
  };

  const handleSaveEventEdit = async (e: React.FormEvent, evt: LocalEvent) => {
    e.preventDefault();
    if (savingEventEdit) return;
    if (
      !editTitle.trim() ||
      !editVenue.trim() ||
      !editLocation.trim() ||
      !editDescription.trim() ||
      !editEventDate
    ) {
      setEditEventError('Please complete all required event details.');
      return;
    }
    if (editRegistrationDeadline && editRegistrationDeadline > editEventDate) {
      setEditEventError('Registration deadline cannot be after the event date.');
      return;
    }
    setSavingEventEdit(true);
    setEditEventError(null);
    try {
      await updateLocalEvent(evt.id, {
        title: editTitle.trim(),
        description: editDescription.trim(),
        category: editCategory,
        eventDate: editEventDate,
        startTime: editStartTime,
        endTime: editEndTime,
        venue: editVenue.trim(),
        location: editLocation.trim(),
        organizerContact: editOrganizerContact.trim() || undefined,
        capacity: Math.max(evt.attendeesCount, Number(editCapacity) || 50),
        registrationDeadline: editRegistrationDeadline || undefined,
        isPaid: editIsPaid,
        ticketPriceLabel: editIsPaid
          ? editTicketPriceLabel.trim() || 'Entry fee at venue'
          : undefined,
      });
      setEditingEventId(null);
    } catch (err) {
      setEditEventError(err instanceof Error ? err.message : 'Unable to update event right now.');
    } finally {
      setSavingEventEdit(false);
    }
  };

  const renderEventCard = (evt: LocalEvent) => {
    const timing = classifyEventTiming(evt);
    const isPast = timing === 'past';
    const isToday = timing === 'today';
    const deadlinePassed = isRegistrationDeadlinePassed(evt);
    const isFull = evt.attendeesCount >= evt.capacity;
    const { month, day } = splitDateBadge(evt.dateLabel, evt.eventDate);
    const pct = Math.min(100, Math.round((evt.attendeesCount / Math.max(1, evt.capacity)) * 100));
    const confirmationCode = getRegistrationConfirmationCode(evt.id, user.id);
    const showConfirmation = Boolean(evt.registeredByMe && expandedConfirmations[evt.id]);
    const signups = evt.volunteerSignups || [];
    const pledges = evt.pledges || [];
    const pledgedTotal = evt.pledgedTotal || 0;
    const canEditEvent = evt.organizerId === user.id || isAdmin;
    const isEditingThis = editingEventId === evt.id;

    return (
      <article
        key={evt.id}
        id={`event-${evt.id}`}
        className={`px-4 py-5 transition-colors duration-300 sm:px-5 ${
          highlightedEventId === evt.id
            ? 'bg-teal-50/55 ring-2 ring-inset ring-teal-600/75 dark:bg-teal-950/35'
            : 'bg-white hover:bg-slate-50/50 dark:bg-slate-950 dark:hover:bg-slate-900/35'
        }`}
      >
        {evt.imageUrl && (
          <div className="mb-3.5 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800">
            <ResilientImage
              src={evt.imageUrl}
              alt={evt.imageAlt || evt.title}
              className="max-h-60 w-full object-cover"
            />
          </div>
        )}

        <div className="flex items-start gap-3.5">
          {/* Calendar Date Tile */}
          <div
            className={`flex w-13 shrink-0 flex-col items-center rounded-xl border py-2 text-center ${
              isToday
                ? 'border-teal-300 bg-teal-50/70 dark:border-teal-800 dark:bg-teal-950/40'
                : 'border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900'
            }`}
          >
            <span className="text-[10px] font-bold tracking-wider text-teal-700 dark:text-teal-400">
              {month}
            </span>
            <span className="font-mono-tabular text-lg font-bold leading-tight text-slate-900 dark:text-slate-100">
              {day}
            </span>
          </div>

          <div className="min-w-0 flex-1">
            {/* Metadata & Status Row */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1 font-medium text-slate-800 dark:text-slate-200">
                  <CalendarDays className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
                  <span>{evt.dateLabel}</span>
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" />
                  <span>{evt.timeRange}</span>
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  {evt.category}
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  <Ticket className="h-3.5 w-3.5" />
                  <span>
                    {evt.isPaid ? evt.ticketPriceLabel || 'Paid entry' : 'Free event'}
                  </span>
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                {isToday && (
                  <span className="rounded-md border border-teal-200 bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-800 dark:border-teal-800/70 dark:bg-teal-950/50 dark:text-teal-300">
                    Happening today
                  </span>
                )}
                {isPast && (
                  <span className="rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
                    Past event
                  </span>
                )}
                {evt.registeredByMe && (
                  <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300">
                    Registered
                  </span>
                )}
              </div>
            </div>

            <h3 className="mt-1.5 font-display text-base font-bold text-slate-900 dark:text-slate-100">
              {evt.title}
            </h3>

            <p className="mt-1 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
              {evt.description}
            </p>

            {/* Venue, Location & Organiser Info */}
            <div className="mt-3 space-y-1 text-xs text-slate-600 dark:text-slate-400">
              <p className="flex flex-wrap items-center gap-1.5 font-medium text-slate-800 dark:text-slate-200">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-teal-700 dark:text-teal-400" />
                <span>
                  {evt.venue ? `${evt.venue} · ${evt.location}` : evt.location}
                </span>
              </p>
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <span className="inline-flex items-center gap-1">
                  <span>Hosted by {evt.organizerName}</span>
                  {evt.organizerVerified && (
                    <CheckCircle2
                      className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400"
                      aria-label="Verified Organiser"
                    />
                  )}
                </span>
                {evt.organizerContact && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1">
                      <Mail className="h-3 w-3" />
                      <span>{evt.organizerContact}</span>
                    </span>
                  </>
                )}
                {evt.registrationDeadline && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>
                      {deadlinePassed
                        ? `Registration closed (${formatDateLabelFromIso(evt.registrationDeadline)})`
                        : `Register by ${formatDateLabelFromIso(evt.registrationDeadline)}`}
                    </span>
                  </>
                )}
              </div>
            </div>

            {/* Capacity & Registration Action */}
            <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 dark:border-slate-800">
              <div className="min-w-[170px] flex-1 max-w-xs">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-mono-tabular inline-flex items-center gap-1">
                    <Users className="h-3.5 w-3.5" />
                    <span>
                      {evt.attendeesCount} / {evt.capacity} registered
                    </span>
                  </span>
                  <span className="font-mono-tabular">{pct}%</span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className="h-full rounded-full bg-teal-700 transition-all dark:bg-teal-500"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {canEditEvent && (
                  <button
                    type="button"
                    onClick={() => openEventEdit(evt)}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    <span>{isEditingThis ? 'Close Edit' : 'Edit Event'}</span>
                  </button>
                )}

                {evt.registeredByMe && (
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedConfirmations((prev) => ({
                        ...prev,
                        [evt.id]: !prev[evt.id],
                      }))
                    }
                    className="min-h-[38px] rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-1.5 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-300"
                  >
                    {showConfirmation ? 'Hide Pass' : 'View Confirmation'}
                  </button>
                )}

                <button
                  type="button"
                  disabled={!evt.registeredByMe && (deadlinePassed || isFull)}
                  onClick={() => void handleToggleRegister(evt)}
                  className={`min-h-[38px] shrink-0 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                    evt.registeredByMe
                      ? 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                      : 'bg-teal-700 text-white hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500'
                  }`}
                >
                  {evt.registeredByMe
                    ? isPast
                      ? 'Attended (Remove)'
                      : 'Cancel Registration'
                    : isPast
                      ? 'Event Ended'
                      : deadlinePassed
                        ? 'Deadline Passed'
                        : isFull
                          ? 'Event Full'
                          : 'Register'}
                </button>
              </div>
            </div>

            {isEditingThis && (
              <form
                onSubmit={(e) => void handleSaveEventEdit(e, evt)}
                className="mt-3 space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Update Event Details (notifies registered attendees)
                  </p>
                  <button
                    type="button"
                    onClick={() => setEditingEventId(null)}
                    className="text-xs text-slate-500 hover:text-slate-800 dark:text-slate-400"
                  >
                    Cancel
                  </button>
                </div>

                {editEventError && (
                  <p className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
                    {editEventError}
                  </p>
                )}

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <input
                    type="text"
                    required
                    maxLength={160}
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    placeholder="Event title *"
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                  <select
                    value={editCategory}
                    onChange={(e) => setEditCategory(e.target.value as EventCategory)}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    {Object.values(EventCategory).map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    required
                    maxLength={160}
                    value={editVenue}
                    onChange={(e) => setEditVenue(e.target.value)}
                    placeholder="Venue *"
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                  <input
                    type="text"
                    required
                    maxLength={160}
                    value={editLocation}
                    onChange={(e) => setEditLocation(e.target.value)}
                    placeholder="Location / Address *"
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                  <div className="grid grid-cols-3 gap-2 sm:col-span-2">
                    <input
                      type="date"
                      required
                      value={editEventDate}
                      onChange={(e) => setEditEventDate(e.target.value)}
                      className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                    <input
                      type="time"
                      required
                      value={editStartTime}
                      onChange={(e) => setEditStartTime(e.target.value)}
                      className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                    <input
                      type="time"
                      required
                      value={editEndTime}
                      onChange={(e) => setEditEndTime(e.target.value)}
                      className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </div>
                  <input
                    type="number"
                    min={Math.max(2, evt.attendeesCount)}
                    max={10000}
                    required
                    value={editCapacity}
                    onChange={(e) => setEditCapacity(Number(e.target.value))}
                    aria-label="Event capacity"
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                  <input
                    type="text"
                    maxLength={160}
                    value={editOrganizerContact}
                    onChange={(e) => setEditOrganizerContact(e.target.value)}
                    placeholder="Organiser contact (optional)"
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>

                <textarea
                  rows={2}
                  required
                  maxLength={1000}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs">
                    <label className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300">
                      <input
                        type="checkbox"
                        checked={editIsPaid}
                        onChange={(e) => setEditIsPaid(e.target.checked)}
                        className="accent-teal-700"
                      />
                      <span>Paid / Ticketed</span>
                    </label>
                    {editIsPaid && (
                      <input
                        type="text"
                        maxLength={60}
                        value={editTicketPriceLabel}
                        onChange={(e) => setEditTicketPriceLabel(e.target.value)}
                        placeholder="Entry fee note"
                        className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingEventId(null)}
                      className="rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={savingEventEdit}
                      className="rounded-lg bg-teal-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50 dark:bg-teal-600"
                    >
                      {savingEventEdit ? 'Saving...' : 'Save & Notify Attendees'}
                    </button>
                  </div>
                </div>
              </form>
            )}

            {/* Registration Confirmation Pass */}
            {showConfirmation && (
              <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5 text-xs dark:border-emerald-800/60 dark:bg-emerald-950/30">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 font-semibold text-emerald-900 dark:text-emerald-200">
                    <CheckCircle2 className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
                    <span>Registration Confirmed</span>
                  </div>
                  <span className="font-mono-tabular font-semibold text-emerald-800 dark:text-emerald-300">
                    Pass #{confirmationCode}
                  </span>
                </div>
                <dl className="mt-2 grid grid-cols-1 gap-1.5 text-slate-700 sm:grid-cols-2 dark:text-slate-300">
                  <div>
                    <dt className="text-[11px] text-slate-500 dark:text-slate-400">Resident</dt>
                    <dd className="font-medium">{user.name}</dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-slate-500 dark:text-slate-400">Date & Time</dt>
                    <dd className="font-medium">
                      {evt.dateLabel} · {evt.timeRange}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-slate-500 dark:text-slate-400">Venue</dt>
                    <dd className="font-medium">
                      {evt.venue ? `${evt.venue} (${evt.location})` : evt.location}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-slate-500 dark:text-slate-400">Admission</dt>
                    <dd className="font-medium">
                      {evt.isPaid ? evt.ticketPriceLabel || 'Pay at venue' : 'Free community entry'}
                    </dd>
                  </div>
                </dl>
              </div>
            )}

            {/* Volunteer Opportunities */}
            {evt.volunteerRoles && evt.volunteerRoles.length > 0 && (
              <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/60">
                <div className="flex items-center gap-2">
                  <HandHeart className="h-4 w-4 text-teal-700 dark:text-teal-400" />
                  <h4 className="font-display text-xs font-semibold uppercase tracking-wide text-slate-800 dark:text-slate-200">
                    Volunteer Opportunities ({evt.volunteerRoles.length})
                  </h4>
                </div>
                <ul className="mt-2.5 divide-y divide-slate-200/80 dark:divide-slate-800">
                  {evt.volunteerRoles.map((role) => {
                    const roleSignups = signups.filter((s) => s.roleId === role.id);
                    const mySignup = roleSignups.find((s) => s.userId === user.id);
                    const roleFull = roleSignups.length >= role.spotsTotal;
                    const busy = busyVolunteerKey === `${evt.id}:${role.id}`;

                    return (
                      <li
                        key={role.id}
                        className="flex flex-wrap items-center justify-between gap-2.5 py-2.5 first:pt-0 last:pb-0"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                              {role.title}
                            </span>
                            <span className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
                              {roleSignups.length} / {role.spotsTotal} filled
                            </span>
                          </div>
                          {role.description && (
                            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                              {role.description}
                            </p>
                          )}
                          {roleSignups.length > 0 && (
                            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                              Volunteers:{' '}
                              {roleSignups
                                .map((s) => (s.userId === user.id ? `${s.userName} (You)` : s.userName))
                                .join(', ')}
                            </p>
                          )}
                        </div>

                        <button
                          type="button"
                          disabled={busy || isPast || (!mySignup && roleFull)}
                          onClick={() => void handleVolunteerToggle(evt, role, mySignup?.id)}
                          className={`min-h-[34px] shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                            mySignup
                              ? 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                              : 'border border-teal-200 bg-teal-50 text-teal-800 hover:bg-teal-100 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-300'
                          }`}
                        >
                          {busy
                            ? 'Updating...'
                            : mySignup
                              ? 'Withdraw'
                              : isPast
                                ? 'Closed'
                                : roleFull
                                  ? 'Filled'
                                  : 'Volunteer'}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            {/* Fundraising Information & Non-Payment Pledge Intent */}
            {evt.fundraising && (
              <div className="mt-3.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/60">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <HeartHandshake className="h-4 w-4 text-teal-700 dark:text-teal-400" />
                    <h4 className="font-display text-xs font-semibold uppercase tracking-wide text-slate-800 dark:text-slate-200">
                      Community Fundraising Target
                    </h4>
                  </div>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Offline pledge only · No online payments
                  </span>
                </div>

                <p className="mt-1.5 text-xs font-medium text-slate-800 dark:text-slate-200">
                  {evt.fundraising.purpose}
                </p>
                {evt.fundraising.instructions && (
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                    {evt.fundraising.instructions}
                  </p>
                )}

                <div className="mt-2.5">
                  <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                    <span className="font-mono-tabular font-semibold">
                      ${pledgedTotal.toLocaleString()} pledged of $
                      {evt.fundraising.goalAmount.toLocaleString()} goal
                    </span>
                    <span className="font-mono-tabular">
                      {Math.min(
                        100,
                        Math.round((pledgedTotal / Math.max(1, evt.fundraising.goalAmount)) * 100)
                      )}
                      %
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                    <div
                      className="h-full rounded-full bg-teal-700 transition-all dark:bg-teal-500"
                      style={{
                        width: `${Math.min(
                          100,
                          Math.round((pledgedTotal / Math.max(1, evt.fundraising.goalAmount)) * 100)
                        )}%`,
                      }}
                    />
                  </div>
                </div>

                {!isPast && (
                  <div className="mt-3">
                    {openPledgeEventId === evt.id ? (
                      <form
                        onSubmit={(e) => void handlePledgeSubmit(e, evt.id)}
                        className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-white p-2.5 dark:border-slate-700 dark:bg-slate-950"
                      >
                        <div className="flex items-center gap-1">
                          <span className="text-xs font-semibold text-slate-500">$</span>
                          <input
                            type="number"
                            min={1}
                            max={100000}
                            required
                            value={pledgeAmountInput}
                            onChange={(e) => setPledgeAmountInput(e.target.value)}
                            aria-label="Pledge amount in USD"
                            className="w-24 rounded-md border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                          />
                        </div>
                        <input
                          type="text"
                          maxLength={200}
                          value={pledgeNoteInput}
                          onChange={(e) => setPledgeNoteInput(e.target.value)}
                          placeholder="Optional pledge note (e.g. bringing check to desk)"
                          className="min-w-[180px] flex-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        />
                        <button
                          type="submit"
                          disabled={submittingPledge}
                          className="rounded-md bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50 dark:bg-teal-600"
                        >
                          {submittingPledge ? 'Saving...' : 'Save Pledge'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setOpenPledgeEventId(null)}
                          className="rounded-md px-2 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          Cancel
                        </button>
                      </form>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setOpenPledgeEventId(evt.id)}
                        className="rounded-lg border border-teal-200 bg-white px-3 py-1.5 text-xs font-semibold text-teal-800 transition-colors hover:bg-teal-50 dark:border-teal-800 dark:bg-slate-950 dark:text-teal-300 dark:hover:bg-teal-950/40"
                      >
                        Record Offline Pledge Intent
                      </button>
                    )}
                  </div>
                )}

                {pledges.length > 0 && (
                  <ul className="mt-2.5 space-y-1 border-t border-slate-200/80 pt-2 text-xs dark:border-slate-800">
                    {pledges.slice(0, 5).map((pledge) => (
                      <li
                        key={pledge.id}
                        className="flex items-center justify-between gap-2 text-slate-600 dark:text-slate-400"
                      >
                        <span className="truncate">
                          <span className="font-medium text-slate-800 dark:text-slate-200">
                            {pledge.userId === user.id ? `${pledge.userName} (You)` : pledge.userName}
                          </span>{' '}
                          pledged{' '}
                          <span className="font-mono-tabular font-semibold">
                            ${pledge.amount.toLocaleString()}
                          </span>
                          {pledge.note ? ` · “${pledge.note}”` : ''}
                        </span>
                        {pledge.userId === user.id && (
                          <button
                            type="button"
                            onClick={() => void removeEventPledge(pledge.id)}
                            className="shrink-0 text-[11px] font-medium text-rose-600 hover:underline dark:text-rose-400"
                          >
                            Remove
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        </div>
      </article>
    );
  };

  const renderSectionBlock = (
    heading: string,
    subtitle: string,
    items: LocalEvent[],
    emptyCopy: string
  ) => (
    <section className="border-b border-slate-200 last:border-b-0 dark:border-slate-800">
      <div className="flex items-baseline justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-4 py-3 sm:px-5 dark:border-slate-800/80 dark:bg-slate-900/40">
        <div>
          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
            {heading}{' '}
            <span className="font-mono-tabular font-normal text-slate-500 dark:text-slate-400">
              ({items.length})
            </span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>
        </div>
      </div>

      {items.length > 0 ? (
        <div className="divide-y divide-slate-200 dark:divide-slate-800">
          {items.map((evt) => renderEventCard(evt))}
        </div>
      ) : (
        <div className="px-4 py-8 text-center text-xs text-slate-500 sm:px-5 dark:text-slate-400">
          {emptyCopy}
        </div>
      )}
    </section>
  );

  return (
    <div>
      <header className="sticky top-13 z-20 border-b border-slate-200 bg-white/95 px-4 py-4 backdrop-blur-xs sm:px-5 lg:top-0 dark:border-slate-800 dark:bg-slate-950/95">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Neighbourhood Events & Activities
            </h1>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Gatherings, celebrations, volunteer drives, and community initiatives in{' '}
              {activeLocality.name}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setHostOpen((v) => !v)}
            className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500"
          >
            {hostOpen ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
            <span>{hostOpen ? 'Close Form' : 'Create Event'}</span>
          </button>
        </div>

        {/* Discovery Section Tabs & Category Dropdown */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1 overflow-x-auto pb-1 sm:pb-0">
            {(
              [
                { id: 'all', label: `All (${categoryFilteredEvents.length})` },
                { id: 'today', label: `Happening Today (${groupedEvents.today.length})` },
                { id: 'upcoming', label: `Upcoming (${groupedEvents.upcoming.length})` },
                { id: 'registered', label: `My Registered (${groupedEvents.registered.length})` },
                { id: 'past', label: `Past Events (${groupedEvents.past.length})` },
              ] as { id: DiscoveryTab; label: string }[]
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setSectionTab(item.id)}
                className={`min-h-[34px] shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  sectionTab === item.id
                    ? 'bg-teal-700 text-white dark:bg-teal-600'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <select
            aria-label="Filter events by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'all' | EventCategory)}
            className="min-h-[36px] rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <option value="all">All Event Categories</option>
            {Object.values(EventCategory).map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>
      </header>

      {/* Event Creation Form */}
      {hostOpen && (
        <form
          onSubmit={(e) => void handleHostSubmit(e)}
          className="space-y-4 border-b border-slate-200 bg-slate-50 px-4 py-5 sm:px-5 dark:border-slate-800 dark:bg-slate-900/60"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                Publish a Community Event
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Organiser: {user.name} · {activeLocality.name}
              </p>
            </div>
          </div>

          {formError && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
            >
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Event Title *
              </label>
              <input
                type="text"
                required
                maxLength={160}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Oakwood Winter Festival & Toy Drive"
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Event Category *
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as EventCategory)}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                {Object.values(EventCategory).map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Venue Name *
              </label>
              <input
                type="text"
                required
                maxLength={160}
                value={venue}
                onChange={(e) => setVenue(e.target.value)}
                placeholder="e.g. Oakwood Community Hall"
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Street Location / Address *
              </label>
              <input
                type="text"
                required
                maxLength={160}
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g. 412 Elm St, Oakwood"
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div className="grid grid-cols-3 gap-2 sm:col-span-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Date *
                </label>
                <input
                  type="date"
                  required
                  value={eventDate}
                  onChange={(e) => {
                    setEventDate(e.target.value);
                    if (!registrationDeadline || registrationDeadline > e.target.value) {
                      setRegistrationDeadline(e.target.value);
                    }
                  }}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Start Time *
                </label>
                <input
                  type="time"
                  required
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  End Time *
                </label>
                <input
                  type="time"
                  required
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Registration Capacity *
              </label>
              <input
                type="number"
                required
                min={2}
                max={10000}
                value={capacity}
                onChange={(e) => setCapacity(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Registration Deadline
              </label>
              <input
                type="date"
                value={registrationDeadline}
                max={eventDate || undefined}
                onChange={(e) => setRegistrationDeadline(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Organiser Contact (Email or Phone)
              </label>
              <input
                type="text"
                maxLength={160}
                value={organizerContact}
                onChange={(e) => setOrganizerContact(e.target.value)}
                placeholder="e.g. events@oakwood.org"
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Admission Type
              </label>
              <div className="mt-1 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsPaid(false)}
                  className={`flex-1 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                    !isPaid
                      ? 'border-teal-600 bg-teal-50 text-teal-800 dark:border-teal-500 dark:bg-teal-950/60 dark:text-teal-300'
                      : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-400'
                  }`}
                >
                  Free Event
                </button>
                <button
                  type="button"
                  onClick={() => setIsPaid(true)}
                  className={`flex-1 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                    isPaid
                      ? 'border-teal-600 bg-teal-50 text-teal-800 dark:border-teal-500 dark:bg-teal-950/60 dark:text-teal-300'
                      : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-400'
                  }`}
                >
                  Paid / Ticketed
                </button>
              </div>
              {isPaid && (
                <input
                  type="text"
                  maxLength={60}
                  value={ticketPriceLabel}
                  onChange={(e) => setTicketPriceLabel(e.target.value)}
                  placeholder="Entry fee note (e.g. $10 at door — no online charge)"
                  className="mt-2 w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Event Description *
            </label>
            <textarea
              rows={3}
              required
              maxLength={1000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe the programme, accessibility details, and what neighbours should expect..."
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          {/* Cover Image Upload */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Cover Image (optional)
            </label>
            <div className="mt-1 flex flex-wrap items-center gap-3">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-900">
                <ImagePlus className="h-4 w-4 text-teal-700 dark:text-teal-400" />
                <span>{coverFile ? 'Replace Cover Image' : 'Upload Cover Image'}</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleCoverChange}
                  className="sr-only"
                />
              </label>
              {coverFile && (
                <button
                  type="button"
                  onClick={clearCover}
                  className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 hover:underline dark:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Remove image</span>
                </button>
              )}
            </div>
            {coverPreviewUrl && (
              <div className="mt-2 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800">
                <img
                  src={coverPreviewUrl}
                  alt="Cover preview"
                  className="max-h-44 w-full object-cover"
                />
              </div>
            )}
          </div>

          {/* Optional Volunteering Roles Builder */}
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-950">
            <label className="flex cursor-pointer items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
                <HandHeart className="h-4 w-4 text-teal-700 dark:text-teal-400" />
                <span>Publish Volunteer Opportunities</span>
              </span>
              <input
                type="checkbox"
                checked={includeVolunteering}
                onChange={(e) => setIncludeVolunteering(e.target.checked)}
                className="h-4 w-4 accent-teal-700"
              />
            </label>

            {includeVolunteering && (
              <div className="mt-3 space-y-2.5 border-t border-slate-100 pt-3 dark:border-slate-800">
                {draftRoles.map((role, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-1 gap-2 sm:grid-cols-12 sm:items-center"
                  >
                    <input
                      type="text"
                      maxLength={100}
                      value={role.title}
                      onChange={(e) =>
                        handleUpdateDraftRole(idx, { title: e.target.value })
                      }
                      placeholder="Role title (e.g. Check-in Desk)"
                      className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none sm:col-span-5 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                    <input
                      type="number"
                      min={1}
                      max={500}
                      value={role.spotsTotal}
                      onChange={(e) =>
                        handleUpdateDraftRole(idx, { spotsTotal: Number(e.target.value) })
                      }
                      aria-label="Volunteer spots needed"
                      className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none sm:col-span-2 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                    <input
                      type="text"
                      maxLength={200}
                      value={role.description}
                      onChange={(e) =>
                        handleUpdateDraftRole(idx, { description: e.target.value })
                      }
                      placeholder="Short shift note (optional)"
                      className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none sm:col-span-4 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                    {draftRoles.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveDraftRole(idx)}
                        aria-label="Remove volunteer role"
                        className="inline-flex justify-center rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-rose-600 sm:col-span-1 dark:hover:bg-slate-800"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
                {draftRoles.length < 10 && (
                  <button
                    type="button"
                    onClick={handleAddDraftRole}
                    className="text-xs font-semibold text-teal-700 hover:underline dark:text-teal-400"
                  >
                    + Add another volunteer position
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Optional Fundraising Target Builder */}
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-950">
            <label className="flex cursor-pointer items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
                <HeartHandshake className="h-4 w-4 text-teal-700 dark:text-teal-400" />
                <span>Include Fundraising Target (No online payments)</span>
              </span>
              <input
                type="checkbox"
                checked={includeFundraising}
                onChange={(e) => setIncludeFundraising(e.target.checked)}
                className="h-4 w-4 accent-teal-700"
              />
            </label>

            {includeFundraising && (
              <div className="mt-3 grid grid-cols-1 gap-2.5 border-t border-slate-100 pt-3 sm:grid-cols-3 dark:border-slate-800">
                <input
                  type="text"
                  maxLength={300}
                  value={fundraisingPurpose}
                  onChange={(e) => setFundraisingPurpose(e.target.value)}
                  placeholder="Fundraising purpose *"
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none sm:col-span-2 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
                <input
                  type="number"
                  min={1}
                  max={10000000}
                  value={fundraisingGoal}
                  onChange={(e) => setFundraisingGoal(Number(e.target.value))}
                  placeholder="Target goal ($)"
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
                <input
                  type="text"
                  maxLength={300}
                  value={fundraisingInstructions}
                  onChange={(e) => setFundraisingInstructions(e.target.value)}
                  placeholder="Where/how offline pledges or contributions are collected at the event"
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none sm:col-span-3 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setHostOpen(false)}
              className="rounded-lg px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={publishing}
              className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50 dark:bg-teal-600"
            >
              {publishing ? 'Publishing...' : 'Publish Event'}
            </button>
          </div>
        </form>
      )}

      {/* Discovery Sections */}
      {sectionTab === 'all' ? (
        <div>
          {renderSectionBlock(
            'Events Happening Today',
            'Activities taking place today in your ward',
            groupedEvents.today,
            'No community events scheduled for today.'
          )}
          {renderSectionBlock(
            'Upcoming Events',
            'Scheduled neighbourhood gatherings, volunteer workdays, and forums',
            groupedEvents.upcoming,
            'No upcoming events match the current filter.'
          )}
          {renderSectionBlock(
            'My Registered Events',
            'Events you have registered for with confirmation passes',
            groupedEvents.registered,
            'You have not registered for any events in this view yet.'
          )}
          {renderSectionBlock(
            'Past Events',
            'Completed community activities in this locality',
            groupedEvents.past,
            'No past events recorded yet.'
          )}
        </div>
      ) : sectionTab === 'today' ? (
        renderSectionBlock(
          'Events Happening Today',
          'Activities taking place today in your ward',
          groupedEvents.today,
          'No community events scheduled for today.'
        )
      ) : sectionTab === 'upcoming' ? (
        renderSectionBlock(
          'Upcoming Events',
          'Scheduled neighbourhood gatherings, volunteer workdays, and forums',
          groupedEvents.upcoming,
          'No upcoming events match the current filter.'
        )
      ) : sectionTab === 'registered' ? (
        renderSectionBlock(
          'My Registered Events',
          'Events you have registered for with confirmation passes',
          groupedEvents.registered,
          'You have not registered for any events yet.'
        )
      ) : (
        renderSectionBlock(
          'Past Events',
          'Completed community activities in this locality',
          groupedEvents.past,
          'No past events recorded yet.'
        )
      )}
    </div>
  );
};
