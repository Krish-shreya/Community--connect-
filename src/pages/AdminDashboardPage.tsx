import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Ban,
  Building2,
  CheckCircle2,
  Database,
  Edit3,
  Flag,
  MapPin,
  Plus,
  RefreshCw,
  Search,
  Shield,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserX,
  Users,
} from 'lucide-react';
import {
  AccountRole,
  Locality,
  NavSection,
  ReportRecord,
  ReportedContentPreview,
  UserProfile,
} from '../types/community';
import { useNeighbourhood } from '../context/NeighbourhoodContext';
import { fetchReportedTargetPreview, formatRelativeTime } from '../services/firestoreService';
import { Avatar } from '../components/Avatar';

type AdminTab = 'overview' | 'memberships' | 'users' | 'moderation' | 'localities';
type UserFilter = 'all' | 'representative' | 'resident' | 'suspended';

export const AdminDashboardPage: React.FC = () => {
  const {
    user,
    isAdmin,
    navigate,
    localities,
    pendingMemberships,
    reviewMembership,
    openReports,
    allReports,
    reviewReport,
    moderateReportAndDeleteContent,
    adminUsers,
    adminLocalities,
    platformActivity,
    platformActivityCounts,
    isLoadingAdminConsole,
    loadAdminConsoleData,
    assignRepresentativeRole,
    toggleUserSuspension,
    createLocalityRecord,
    updateLocalityRecord,
    seedWardDirectory,
  } = useNeighbourhood();

  const [tab, setTab] = useState<AdminTab>('overview');

  // Membership decision notes
  const [membershipNotes, setMembershipNotes] = useState<Record<string, string>>({});
  const [reviewingMemId, setReviewingMemId] = useState<string | null>(null);

  // User & representative management state
  const [userSearch, setUserSearch] = useState('');
  const [userFilter, setUserFilter] = useState<UserFilter>('all');
  const [editingRoleUserId, setEditingRoleUserId] = useState<string | null>(null);
  const [roleDraft, setRoleDraft] = useState<'resident' | 'representative'>('representative');
  const [localityDraft, setLocalityDraft] = useState('');
  const [titleDraft, setTitleDraft] = useState('Verified Ward Representative');
  const [deptDraft, setDeptDraft] = useState('Ward Civic Liaison');
  const [savingRoleUserId, setSavingRoleUserId] = useState<string | null>(null);

  const [suspendingUserId, setSuspendingUserId] = useState<string | null>(null);
  const [suspensionReasonDraft, setSuspensionReasonDraft] = useState('');
  const [savingSuspendId, setSavingSuspendId] = useState<string | null>(null);

  // Moderation state
  const [reportFilter, setReportFilter] = useState<'open' | 'all'>('open');
  const [reportPreviews, setReportPreviews] = useState<Record<string, ReportedContentPreview>>({});
  const [moderatingReportId, setModeratingReportId] = useState<string | null>(null);

  // Locality management state
  const [showNewLocality, setShowNewLocality] = useState(false);
  const [newLocId, setNewLocId] = useState('');
  const [newLocName, setNewLocName] = useState('');
  const [newLocWard, setNewLocWard] = useState('');
  const [newLocCity, setNewLocCity] = useState('Portland');
  const [newLocState, setNewLocState] = useState('Oregon');
  const [newLocSummary, setNewLocSummary] = useState('');
  const [newLocOffice, setNewLocOffice] = useState('');
  const [newLocHours, setNewLocHours] = useState('Mon–Fri, 8:30 AM – 5:00 PM');
  const [newLocPhone, setNewLocPhone] = useState('(503) 555-0190');
  const [newLocActive, setNewLocActive] = useState(true);
  const [savingNewLoc, setSavingNewLoc] = useState(false);
  const [locFormError, setLocFormError] = useState<string | null>(null);

  const [editingLocId, setEditingLocId] = useState<string | null>(null);
  const [editLocName, setEditLocName] = useState('');
  const [editLocWard, setEditLocWard] = useState('');
  const [editLocCity, setEditLocCity] = useState('');
  const [editLocState, setEditLocState] = useState('');
  const [editLocSummary, setEditLocSummary] = useState('');
  const [editLocOffice, setEditLocOffice] = useState('');
  const [editLocHours, setEditLocHours] = useState('');
  const [editLocPhone, setEditLocPhone] = useState('');
  const [editLocActive, setEditLocActive] = useState(true);
  const [savingEditLoc, setSavingEditLoc] = useState(false);

  useEffect(() => {
    if (isAdmin) {
      void loadAdminConsoleData();
    }
  }, [isAdmin, loadAdminConsoleData]);

  const localityNameMap = useMemo(() => {
    const map = new Map<string, Locality>();
    localities.forEach((l) => map.set(l.id, l));
    adminLocalities.forEach((l) => map.set(l.id, l));
    return map;
  }, [adminLocalities, localities]);

  const effectiveLocalities = adminLocalities.length > 0 ? adminLocalities : localities;

  const visibleReports = useMemo(
    () => (reportFilter === 'open' ? openReports : allReports),
    [allReports, openReports, reportFilter]
  );

  // Load previews for reports when viewing moderation tab
  useEffect(() => {
    if (!isAdmin || tab !== 'moderation') return;
    const missing = visibleReports.filter((r) => !reportPreviews[r.id]).slice(0, 15);
    if (missing.length === 0) return;

    let cancelled = false;
    void Promise.all(
      missing.map(async (rep) => {
        const preview = await fetchReportedTargetPreview(rep.targetType, rep.targetId);
        return { id: rep.id, preview };
      })
    ).then((results) => {
      if (cancelled) return;
      setReportPreviews((prev) => {
        const next = { ...prev };
        results.forEach((res) => {
          next[res.id] = res.preview;
        });
        return next;
      });
    });

    return () => {
      cancelled = true;
    };
  }, [isAdmin, reportPreviews, tab, visibleReports]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return adminUsers.filter((u) => {
      if (userFilter === 'representative' && u.accountRole !== 'representative') return false;
      if (userFilter === 'resident' && u.accountRole !== 'resident') return false;
      if (userFilter === 'suspended' && !u.suspended) return false;
      if (!q) return true;
      const locName = localityNameMap.get(u.localityId)?.name.toLowerCase() || '';
      return (
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.handle.toLowerCase().includes(q) ||
        locName.includes(q)
      );
    });
  }, [adminUsers, localityNameMap, userFilter, userSearch]);

  const platformStats = useMemo(() => {
    const totalUsers = adminUsers.length;
    const representativesCount = adminUsers.filter((u) => u.accountRole === 'representative').length;
    const suspendedCount = adminUsers.filter((u) => u.suspended).length;
    const activeLocalitiesCount = effectiveLocalities.filter((l) => l.active).length;
    return {
      totalUsers,
      representativesCount,
      suspendedCount,
      activeLocalitiesCount,
    };
  }, [adminUsers, effectiveLocalities]);

  if (!isAdmin) {
    return (
      <div className="px-6 py-16 text-center">
        <Shield className="mx-auto h-10 w-10 text-slate-400" />
        <h1 className="mt-3 font-display text-lg font-bold text-slate-900 dark:text-slate-100">
          Platform Administrator Access Required
        </h1>
        <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-500 dark:text-slate-400">
          This administration console is restricted to authorized Neighbourhood platform
          administrators.
        </p>
        <button
          type="button"
          onClick={() => navigate(NavSection.Home)}
          className="mt-5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 dark:bg-teal-600"
        >
          Return to Home
        </button>
      </div>
    );
  }

  const handleMembershipAction = async (
    memId: string,
    action: () => Promise<void>
  ) => {
    if (reviewingMemId) return;
    setReviewingMemId(memId);
    try {
      await action();
    } finally {
      setReviewingMemId(null);
    }
  };

  const openRoleAssigner = (targetUser: UserProfile) => {
    setEditingRoleUserId(targetUser.id);
    setSuspendingUserId(null);
    setRoleDraft(targetUser.accountRole === 'representative' ? 'representative' : 'representative');
    setLocalityDraft(targetUser.localityId || effectiveLocalities[0]?.id || '');
    setTitleDraft(targetUser.officialTitle || 'Verified Ward Representative');
    setDeptDraft('Ward Civic Liaison');
  };

  const handleSaveRoleAssignment = async (e: React.FormEvent, targetUser: UserProfile) => {
    e.preventDefault();
    if (!localityDraft || savingRoleUserId) return;
    setSavingRoleUserId(targetUser.id);
    try {
      await assignRepresentativeRole({
        targetUser,
        nextRole: roleDraft,
        localityId: localityDraft,
        officialTitle: titleDraft,
        department: deptDraft,
      });
      setEditingRoleUserId(null);
    } finally {
      setSavingRoleUserId(null);
    }
  };

  const handleToggleSuspension = async (
    targetUser: UserProfile,
    suspended: boolean,
    reason?: string
  ) => {
    if (savingSuspendId) return;
    setSavingSuspendId(targetUser.id);
    try {
      await toggleUserSuspension({ targetUser, suspended, reason });
      setSuspendingUserId(null);
      setSuspensionReasonDraft('');
    } finally {
      setSavingSuspendId(null);
    }
  };

  const handleModerateDelete = async (rep: ReportRecord) => {
    if (moderatingReportId) return;
    setModeratingReportId(rep.id);
    try {
      await moderateReportAndDeleteContent(rep);
      setReportPreviews((prev) => ({
        ...prev,
        [rep.id]: {
          exists: false,
          title: 'Content deleted by moderator',
          excerpt: 'Removed during moderation review.',
        },
      }));
    } finally {
      setModeratingReportId(null);
    }
  };

  const handleCreateLocality = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocFormError(null);
    if (!newLocId.trim() || !newLocName.trim() || !newLocWard.trim() || !newLocSummary.trim()) {
      setLocFormError('Locality ID, name, ward code, and description are required.');
      return;
    }
    setSavingNewLoc(true);
    try {
      await createLocalityRecord({
        localityId: newLocId,
        name: newLocName,
        wardCode: newLocWard,
        city: newLocCity,
        state: newLocState,
        summary: newLocSummary,
        active: newLocActive,
        municipalOffice: newLocOffice,
        officeHours: newLocHours,
        nonEmergencyPhone: newLocPhone,
      });
      setShowNewLocality(false);
      setNewLocId('');
      setNewLocName('');
      setNewLocWard('');
      setNewLocSummary('');
      setNewLocOffice('');
    } catch (err) {
      setLocFormError(err instanceof Error ? err.message : 'Unable to create locality.');
    } finally {
      setSavingNewLoc(false);
    }
  };

  const openLocalityEditor = (loc: Locality) => {
    setEditingLocId(loc.id);
    setEditLocName(loc.name);
    setEditLocWard(loc.wardCode);
    setEditLocCity(loc.city);
    setEditLocState(loc.state || 'Oregon');
    setEditLocSummary(loc.summary);
    setEditLocOffice(loc.municipalOffice);
    setEditLocHours(loc.officeHours);
    setEditLocPhone(loc.nonEmergencyPhone);
    setEditLocActive(loc.active);
  };

  const handleSaveLocalityEdit = async (e: React.FormEvent, loc: Locality) => {
    e.preventDefault();
    if (!editLocName.trim() || !editLocWard.trim() || savingEditLoc) return;
    setSavingEditLoc(true);
    try {
      await updateLocalityRecord(loc.id, {
        name: editLocName,
        wardCode: editLocWard,
        city: editLocCity,
        state: editLocState,
        summary: editLocSummary,
        active: editLocActive,
        residentsCount: loc.residentsCount,
        activeHouseholds: loc.activeHouseholds,
        municipalOffice: editLocOffice,
        officeHours: editLocHours,
        nonEmergencyPhone: editLocPhone,
      });
      setEditingLocId(null);
    } finally {
      setSavingEditLoc(false);
    }
  };

  const roleBadgeClass = (role: AccountRole) => {
    if (role === 'admin') {
      return 'border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300';
    }
    if (role === 'representative') {
      return 'border-teal-200 bg-teal-50 text-teal-800 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-300';
    }
    return 'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300';
  };

  return (
    <div>
      {/* Header */}
      <header className="sticky top-13 z-20 border-b border-slate-200 bg-white/95 backdrop-blur-xs lg:top-0 dark:border-slate-800 dark:bg-slate-950/95">
        <div className="flex flex-wrap items-start justify-between gap-3 px-4 py-4 sm:px-5">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
                Platform Administration
              </h1>
              <span className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-800 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300">
                <Shield className="h-3 w-3" />
                <span>Platform Administrator</span>
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Verify residents & representatives, moderate flagged content, manage localities, and
              review platform activity
            </p>
          </div>

          <button
            type="button"
            disabled={isLoadingAdminConsole}
            onClick={() => void loadAdminConsoleData()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isLoadingAdminConsole ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1 overflow-x-auto border-t border-slate-200 px-3 sm:px-5 dark:border-slate-800">
          {(
            [
              { id: 'overview', label: 'Overview & Activity' },
              { id: 'memberships', label: `Memberships (${pendingMemberships.length})` },
              { id: 'users', label: `Users & Reps (${adminUsers.length})` },
              { id: 'moderation', label: `Moderation (${openReports.length})` },
              { id: 'localities', label: `Localities (${effectiveLocalities.length})` },
            ] as { id: AdminTab; label: string }[]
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
                    : 'border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* Tab 1: Overview & Platform Activity */}
      {tab === 'overview' && (
        <div className="divide-y divide-slate-200 dark:divide-slate-800">
          <section className="px-4 py-4 sm:px-5">
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Registered Users
                </p>
                <p className="font-mono-tabular mt-1 text-xl font-bold text-slate-900 dark:text-slate-100">
                  {platformStats.totalUsers}
                </p>
              </div>

              <div className="rounded-xl border border-teal-200/80 bg-teal-50/50 p-3 dark:border-teal-900/60 dark:bg-teal-950/30">
                <p className="text-[11px] font-medium text-teal-700 dark:text-teal-300">
                  Verified Representatives
                </p>
                <p className="font-mono-tabular mt-1 text-xl font-bold text-teal-900 dark:text-teal-200">
                  {platformStats.representativesCount}
                </p>
              </div>

              <div className="rounded-xl border border-amber-200/80 bg-amber-50/50 p-3 dark:border-amber-900/60 dark:bg-amber-950/30">
                <p className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
                  Pending Verifications
                </p>
                <p className="font-mono-tabular mt-1 text-xl font-bold text-amber-900 dark:text-amber-200">
                  {pendingMemberships.length}
                </p>
              </div>

              <div className="rounded-xl border border-rose-200/80 bg-rose-50/50 p-3 dark:border-rose-900/60 dark:bg-rose-950/30">
                <p className="text-[11px] font-medium text-rose-700 dark:text-rose-300">
                  Open Reports
                </p>
                <p className="font-mono-tabular mt-1 text-xl font-bold text-rose-900 dark:text-rose-200">
                  {openReports.length}
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Suspended Accounts
                </p>
                <p className="font-mono-tabular mt-1 text-xl font-bold text-slate-900 dark:text-slate-100">
                  {platformStats.suspendedCount}
                </p>
              </div>

              <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/50 p-3 dark:border-emerald-900/60 dark:bg-emerald-950/30">
                <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                  Active Localities
                </p>
                <p className="font-mono-tabular mt-1 text-xl font-bold text-emerald-900 dark:text-emerald-200">
                  {platformStats.activeLocalitiesCount}
                </p>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-center gap-4 text-slate-600 dark:text-slate-300">
                <span>
                  Recent sample snapshot: <strong>{platformActivityCounts.posts}</strong> posts ·{' '}
                  <strong>{platformActivityCounts.issues}</strong> civic issues ·{' '}
                  <strong>{platformActivityCounts.events}</strong> events
                </span>
              </div>
              <button
                type="button"
                onClick={() => void seedWardDirectory()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
              >
                <Database className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
                <span>Verify Seed Directory</span>
              </button>
            </div>
          </section>

          <section className="px-4 py-4 sm:px-5">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-teal-700 dark:text-teal-400" />
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                Cross-Locality Platform Activity
              </h2>
            </div>

            {platformActivity.length > 0 ? (
              <ul className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
                {platformActivity.map((item) => {
                  const locName = localityNameMap.get(item.localityId)?.name || item.localityId;
                  return (
                    <li
                      key={item.id}
                      className="flex flex-wrap items-start justify-between gap-2 px-3.5 py-2.5 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                            {item.type}
                          </span>
                          <span className="font-semibold text-teal-700 dark:text-teal-400">
                            {locName}
                          </span>
                          <span className="text-slate-400">·</span>
                          <span className="font-medium text-slate-800 dark:text-slate-200">
                            {item.actorName}
                          </span>
                        </div>
                        <p className="mt-1 truncate text-slate-700 dark:text-slate-300">
                          {item.title}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-0.5">
                        {item.statusLabel && (
                          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            {item.statusLabel}
                          </span>
                        )}
                        <span className="font-mono-tabular text-[11px] text-slate-400">
                          {formatRelativeTime(item.createdAtMs)}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                {isLoadingAdminConsole
                  ? 'Loading cross-locality platform activity...'
                  : 'No recent activity records found.'}
              </p>
            )}
          </section>
        </div>
      )}

      {/* Tab 2: Locality Membership Queue */}
      {tab === 'memberships' && (
        <div className="px-4 py-4 sm:px-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
              Pending Locality Membership Applications ({pendingMemberships.length})
            </h2>
          </div>

          {pendingMemberships.length > 0 ? (
            <ul className="mt-3 space-y-3">
              {pendingMemberships.map((req) => {
                const loc = localityNameMap.get(req.localityId);
                const busy = reviewingMemId === req.id;
                return (
                  <li
                    key={req.id}
                    className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                          {req.userName}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {req.userEmail} · {loc?.name || req.localityId} ({loc?.wardCode || ''})
                        </p>
                        <p className="mt-1.5 text-xs text-slate-700 dark:text-slate-300">
                          <span className="font-semibold">Submitted Block:</span> {req.streetBlock}
                        </p>
                        {req.verificationNote && (
                          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                            <span className="font-semibold">Applicant Note:</span>{' '}
                            {req.verificationNote}
                          </p>
                        )}
                      </div>

                      <span className="font-mono-tabular text-[11px] text-slate-400">
                        {formatRelativeTime(req.createdAtMs)}
                      </span>
                    </div>

                    <div className="mt-3">
                      <input
                        type="text"
                        maxLength={300}
                        value={membershipNotes[req.id] || ''}
                        onChange={(e) =>
                          setMembershipNotes((prev) => ({ ...prev, [req.id]: e.target.value }))
                        }
                        placeholder="Optional reviewer note (included if rejecting or approving)..."
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void handleMembershipAction(req.id, () =>
                            reviewMembership(
                              req,
                              'approved',
                              membershipNotes[req.id]?.trim() || undefined,
                              'resident'
                            )
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50 dark:bg-teal-600"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Approve Resident</span>
                      </button>

                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void handleMembershipAction(req.id, () =>
                            reviewMembership(
                              req,
                              'approved',
                              membershipNotes[req.id]?.trim() || undefined,
                              'representative'
                            )
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-100 disabled:opacity-50 dark:border-teal-800 dark:bg-teal-950/50 dark:text-teal-300"
                      >
                        <ShieldCheck className="h-3.5 w-3.5" />
                        <span>Verify as Representative</span>
                      </button>

                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void handleMembershipAction(req.id, () =>
                            reviewMembership(
                              req,
                              'rejected',
                              membershipNotes[req.id]?.trim() ||
                                'Please verify your street block inside the selected locality.'
                            )
                          )
                        }
                        className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
                      >
                        Reject
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="mt-4 rounded-xl border border-slate-200 bg-white px-6 py-12 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
              No pending locality membership requests right now.
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Users & Representative Assignment + Account Suspension */}
      {tab === 'users' && (
        <div>
          <div className="space-y-2.5 border-b border-slate-200 bg-slate-50/70 px-4 py-3 sm:px-5 dark:border-slate-800 dark:bg-slate-900/50">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search accounts by name, email, handle, or locality..."
                className="w-full rounded-xl border border-slate-200 bg-white py-2 pr-3 pl-9 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {(
                [
                  { id: 'all', label: `All (${adminUsers.length})` },
                  {
                    id: 'representative',
                    label: `Verified Reps (${platformStats.representativesCount})`,
                  },
                  {
                    id: 'resident',
                    label: `Residents (${
                      adminUsers.filter((u) => u.accountRole === 'resident').length
                    })`,
                  },
                  { id: 'suspended', label: `Suspended (${platformStats.suspendedCount})` },
                ] as { id: UserFilter; label: string }[]
              ).map((f) => {
                const active = userFilter === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setUserFilter(f.id)}
                    className={`shrink-0 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                      active
                        ? 'border-teal-700 bg-teal-700 text-white dark:border-teal-500 dark:bg-teal-600'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300'
                    }`}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {filteredUsers.length > 0 ? (
              filteredUsers.map((targetUser) => {
                const loc = localityNameMap.get(targetUser.localityId);
                const isSelfOrAdmin = targetUser.accountRole === 'admin' || targetUser.id === user.id;
                const isEditingRole = editingRoleUserId === targetUser.id;
                const isSuspending = suspendingUserId === targetUser.id;

                return (
                  <div
                    key={targetUser.id}
                    className={`px-4 py-4 sm:px-5 ${
                      targetUser.suspended
                        ? 'bg-red-50/40 dark:bg-red-950/15'
                        : 'bg-white dark:bg-slate-950'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <Avatar name={targetUser.name} src={targetUser.avatarUrl} size="md" />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                              {targetUser.name}
                            </span>
                            <span
                              className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold capitalize ${roleBadgeClass(
                                targetUser.accountRole
                              )}`}
                            >
                              {targetUser.accountRole === 'admin'
                                ? 'Platform Admin'
                                : targetUser.accountRole === 'representative'
                                  ? targetUser.officialTitle || 'Verified Representative'
                                  : 'Resident'}
                            </span>
                            {targetUser.suspended && (
                              <span className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
                                <Ban className="h-3 w-3" />
                                <span>Suspended</span>
                              </span>
                            )}
                          </div>

                          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                            @{targetUser.handle} · {targetUser.email}
                          </p>
                          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                            Locality:{' '}
                            <span className="font-semibold">
                              {loc ? `${loc.name} (${loc.wardCode})` : targetUser.localityId || 'Unassigned'}
                            </span>{' '}
                            · Membership:{' '}
                            <span className="capitalize">{targetUser.membershipStatus}</span>
                          </p>

                          {targetUser.suspended && targetUser.suspensionReason && (
                            <p className="mt-1 text-xs text-red-700 dark:text-red-300">
                              <span className="font-semibold">Suspension reason:</span>{' '}
                              {targetUser.suspensionReason}
                            </p>
                          )}
                        </div>
                      </div>

                      {!isSelfOrAdmin && (
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              isEditingRole ? setEditingRoleUserId(null) : openRoleAssigner(targetUser)
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-100 dark:border-teal-800 dark:bg-teal-950/50 dark:text-teal-300"
                          >
                            <UserCheck className="h-3.5 w-3.5" />
                            <span>
                              {isEditingRole ? 'Close Role Form' : 'Assign Role & Locality'}
                            </span>
                          </button>

                          {targetUser.suspended ? (
                            <button
                              type="button"
                              disabled={savingSuspendId === targetUser.id}
                              onClick={() => void handleToggleSuspension(targetUser, false)}
                              className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>Reinstate Account</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setSuspendingUserId(isSuspending ? null : targetUser.id);
                                setEditingRoleUserId(null);
                                setSuspensionReasonDraft('');
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
                            >
                              <UserX className="h-3.5 w-3.5" />
                              <span>Suspend</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Assign Representative & Locality Form */}
                    {isEditingRole && (
                      <form
                        onSubmit={(e) => void handleSaveRoleAssignment(e, targetUser)}
                        className="mt-3 space-y-3 rounded-xl border border-teal-200 bg-teal-50/40 p-3.5 dark:border-teal-800/60 dark:bg-teal-950/20"
                      >
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                              Account Role
                            </label>
                            <select
                              value={roleDraft}
                              onChange={(e) =>
                                setRoleDraft(e.target.value as 'resident' | 'representative')
                              }
                              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            >
                              <option value="representative">Verified Representative</option>
                              <option value="resident">Resident (Standard)</option>
                            </select>
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                              Assigned Locality
                            </label>
                            <select
                              value={localityDraft}
                              onChange={(e) => setLocalityDraft(e.target.value)}
                              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            >
                              {effectiveLocalities.map((l) => (
                                <option key={l.id} value={l.id}>
                                  {l.name} · {l.wardCode}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        {roleDraft === 'representative' && (
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                                Official Representative Title
                              </label>
                              <input
                                type="text"
                                maxLength={100}
                                value={titleDraft}
                                onChange={(e) => setTitleDraft(e.target.value)}
                                placeholder="e.g. Ward 4 Civic Liaison"
                                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                                Municipal Department
                              </label>
                              <input
                                type="text"
                                maxLength={100}
                                value={deptDraft}
                                onChange={(e) => setDeptDraft(e.target.value)}
                                placeholder="e.g. Public Works & Transit"
                                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                              />
                            </div>
                          </div>
                        )}

                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingRoleUserId(null)}
                            className="rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-200/70 dark:text-slate-300"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            disabled={savingRoleUserId === targetUser.id}
                            className="rounded-lg bg-teal-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50 dark:bg-teal-600"
                          >
                            {savingRoleUserId === targetUser.id
                              ? 'Saving...'
                              : 'Save Role & Locality'}
                          </button>
                        </div>
                      </form>
                    )}

                    {/* Suspend Account Form */}
                    {isSuspending && (
                      <div className="mt-3 space-y-2.5 rounded-xl border border-red-200 bg-red-50/70 p-3.5 dark:border-red-900/60 dark:bg-red-950/30">
                        <p className="text-xs font-semibold text-red-800 dark:text-red-300">
                          Suspend {targetUser.name}&apos;s account
                        </p>
                        <input
                          type="text"
                          maxLength={300}
                          value={suspensionReasonDraft}
                          onChange={(e) => setSuspensionReasonDraft(e.target.value)}
                          placeholder="State justification for suspension (e.g. Repeated spam or harassment)..."
                          className="w-full rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-red-500 focus:outline-none dark:border-red-900 dark:bg-slate-950 dark:text-slate-100"
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setSuspendingUserId(null)}
                            className="rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-white/60 dark:text-slate-300"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={
                              !suspensionReasonDraft.trim() || savingSuspendId === targetUser.id
                            }
                            onClick={() =>
                              void handleToggleSuspension(
                                targetUser,
                                true,
                                suspensionReasonDraft.trim()
                              )
                            }
                            className="rounded-lg bg-red-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                          >
                            {savingSuspendId === targetUser.id
                              ? 'Suspending...'
                              : 'Confirm Suspension'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            ) : (
              <div className="px-6 py-16 text-center text-sm text-slate-500 dark:text-slate-400">
                <Users className="mx-auto mb-2 h-8 w-8 text-slate-300 dark:text-slate-600" />
                No user accounts match your filter.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 4: Content Moderation */}
      {tab === 'moderation' && (
        <div className="px-4 py-4 sm:px-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
              Reported Content Moderation
            </h2>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setReportFilter('open')}
                className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                  reportFilter === 'open'
                    ? 'border-teal-700 bg-teal-700 text-white dark:border-teal-500 dark:bg-teal-600'
                    : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                }`}
              >
                Open ({openReports.length})
              </button>
              <button
                type="button"
                onClick={() => setReportFilter('all')}
                className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                  reportFilter === 'all'
                    ? 'border-teal-700 bg-teal-700 text-white dark:border-teal-500 dark:bg-teal-600'
                    : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                }`}
              >
                All History ({allReports.length})
              </button>
            </div>
          </div>

          {visibleReports.length > 0 ? (
            <ul className="mt-3 space-y-3">
              {visibleReports.map((rep) => {
                const loc = localityNameMap.get(rep.localityId);
                const preview = reportPreviews[rep.id];
                const isOpen = rep.status === 'open';
                const busy = moderatingReportId === rep.id;

                return (
                  <li
                    key={rep.id}
                    className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-400">
                          <Flag className="h-3.5 w-3.5" />
                          <span>
                            {rep.targetType} · {rep.reason}
                          </span>
                        </span>
                        <span className="text-slate-400">·</span>
                        <span className="font-medium text-slate-600 dark:text-slate-300">
                          {loc?.name || rep.localityId}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded-md px-2 py-0.5 text-[11px] font-semibold capitalize ${
                            rep.status === 'open'
                              ? 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                              : rep.status === 'reviewed'
                                ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                          }`}
                        >
                          {rep.status}
                        </span>
                        <span className="font-mono-tabular text-slate-400">
                          {formatRelativeTime(rep.createdAtMs)}
                        </span>
                      </div>
                    </div>

                    {rep.details && (
                      <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">
                        <span className="font-semibold">Reporter details:</span> {rep.details}
                      </p>
                    )}

                    {/* Target Content Preview */}
                    <div className="mt-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
                      {preview ? (
                        <>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                              {preview.title}
                            </p>
                            {preview.authorName && (
                              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                Author: {preview.authorName}
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                            {preview.excerpt || 'No text preview available.'}
                          </p>
                        </>
                      ) : (
                        <p className="text-xs text-slate-400">
                          Loading target preview ({rep.targetId})...
                        </p>
                      )}
                    </div>

                    {isOpen && (
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        {(!preview || preview.exists) && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleModerateDelete(rep)}
                            className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>{busy ? 'Removing...' : 'Remove Content & Resolve'}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void reviewReport(rep.id, 'reviewed')}
                          className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50 dark:bg-teal-600"
                        >
                          Mark Reviewed (Keep Content)
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void reviewReport(rep.id, 'dismissed')}
                          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                        >
                          Dismiss Report
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="mt-4 rounded-xl border border-slate-200 bg-white px-6 py-12 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
              No moderation reports in this queue.
            </div>
          )}
        </div>
      )}

      {/* Tab 5: Locality Management */}
      {tab === 'localities' && (
        <div className="px-4 py-4 sm:px-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                Locality & Ward Directory ({effectiveLocalities.length})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Create new neighbourhoods or edit ward metadata and activation state
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowNewLocality((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800 dark:bg-teal-600"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{showNewLocality ? 'Close Form' : 'New Locality'}</span>
            </button>
          </div>

          {showNewLocality && (
            <form
              onSubmit={(e) => void handleCreateLocality(e)}
              className="mt-4 space-y-3 rounded-2xl border border-teal-200 bg-teal-50/35 p-4 dark:border-teal-800/60 dark:bg-teal-950/20"
            >
              <h3 className="font-display text-xs font-bold uppercase tracking-wide text-teal-800 dark:text-teal-300">
                Create New Locality
              </h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                    Locality Slug ID
                  </label>
                  <input
                    type="text"
                    required
                    value={newLocId}
                    onChange={(e) => setNewLocId(e.target.value)}
                    placeholder="e.g. cedar-park"
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                    Locality Name
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={newLocName}
                    onChange={(e) => setNewLocName(e.target.value)}
                    placeholder="e.g. Cedar Park"
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                    Ward Code
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={40}
                    value={newLocWard}
                    onChange={(e) => setNewLocWard(e.target.value)}
                    placeholder="e.g. Ward 7"
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                    City
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={newLocCity}
                    onChange={(e) => setNewLocCity(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                    State / Region
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={newLocState}
                    onChange={(e) => setNewLocState(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                  Description
                </label>
                <textarea
                  rows={2}
                  required
                  maxLength={500}
                  value={newLocSummary}
                  onChange={(e) => setNewLocSummary(e.target.value)}
                  placeholder="Describe the locality boundaries, parks, and community character..."
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <input
                  type="text"
                  maxLength={160}
                  value={newLocOffice}
                  onChange={(e) => setNewLocOffice(e.target.value)}
                  placeholder="Municipal Office Name"
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
                <input
                  type="text"
                  maxLength={100}
                  value={newLocHours}
                  onChange={(e) => setNewLocHours(e.target.value)}
                  placeholder="Office Hours"
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
                <input
                  type="text"
                  maxLength={40}
                  value={newLocPhone}
                  onChange={(e) => setNewLocPhone(e.target.value)}
                  placeholder="Non-emergency Phone"
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={newLocActive}
                  onChange={(e) => setNewLocActive(e.target.checked)}
                  className="h-4 w-4 accent-teal-700"
                />
                <span>Active locality (visible for resident onboarding and feeds)</span>
              </label>

              {locFormError && (
                <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
                  {locFormError}
                </p>
              )}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowNewLocality(false)}
                  className="rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-200/70 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingNewLoc}
                  className="rounded-lg bg-teal-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50 dark:bg-teal-600"
                >
                  {savingNewLoc ? 'Creating...' : 'Create Locality'}
                </button>
              </div>
            </form>
          )}

          <ul className="mt-4 space-y-3">
            {effectiveLocalities.map((loc) => {
              const isEditing = editingLocId === loc.id;
              return (
                <li
                  key={loc.id}
                  className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <MapPin className="h-4 w-4 text-teal-700 dark:text-teal-400" />
                        <span className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                          {loc.name} · {loc.wardCode}
                        </span>
                        <span
                          className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                            loc.active
                              ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                              : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                          }`}
                        >
                          {loc.active ? 'Active' : 'Inactive'}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        ID: <span className="font-mono-tabular">{loc.id}</span> · {loc.city},{' '}
                        {loc.state}
                      </p>
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                        {loc.summary}
                      </p>
                      {loc.municipalOffice && (
                        <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                          <Building2 className="h-3.5 w-3.5" />
                          <span>
                            {loc.municipalOffice} · {loc.officeHours} · {loc.nonEmergencyPhone}
                          </span>
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => (isEditing ? setEditingLocId(null) : openLocalityEditor(loc))}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>{isEditing ? 'Cancel' : 'Edit'}</span>
                    </button>
                  </div>

                  {isEditing && (
                    <form
                      onSubmit={(e) => void handleSaveLocalityEdit(e, loc)}
                      className="mt-3 space-y-3 border-t border-slate-100 pt-3 dark:border-slate-800"
                    >
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <input
                          type="text"
                          required
                          maxLength={100}
                          value={editLocName}
                          onChange={(e) => setEditLocName(e.target.value)}
                          placeholder="Locality Name"
                          className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                        />
                        <input
                          type="text"
                          required
                          maxLength={40}
                          value={editLocWard}
                          onChange={(e) => setEditLocWard(e.target.value)}
                          placeholder="Ward Code"
                          className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                        />
                        <input
                          type="text"
                          required
                          maxLength={80}
                          value={editLocCity}
                          onChange={(e) => setEditLocCity(e.target.value)}
                          placeholder="City"
                          className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                        />
                        <input
                          type="text"
                          required
                          maxLength={80}
                          value={editLocState}
                          onChange={(e) => setEditLocState(e.target.value)}
                          placeholder="State"
                          className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                        />
                      </div>

                      <textarea
                        rows={2}
                        required
                        maxLength={500}
                        value={editLocSummary}
                        onChange={(e) => setEditLocSummary(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <input
                          type="text"
                          maxLength={160}
                          value={editLocOffice}
                          onChange={(e) => setEditLocOffice(e.target.value)}
                          placeholder="Municipal Office"
                          className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                        />
                        <input
                          type="text"
                          maxLength={100}
                          value={editLocHours}
                          onChange={(e) => setEditLocHours(e.target.value)}
                          placeholder="Office Hours"
                          className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                        />
                        <input
                          type="text"
                          maxLength={40}
                          value={editLocPhone}
                          onChange={(e) => setEditLocPhone(e.target.value)}
                          placeholder="Phone"
                          className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                        />
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                          <input
                            type="checkbox"
                            checked={editLocActive}
                            onChange={(e) => setEditLocActive(e.target.checked)}
                            className="h-4 w-4 accent-teal-700"
                          />
                          <span>Locality Active</span>
                        </label>

                        <button
                          type="submit"
                          disabled={savingEditLoc}
                          className="rounded-lg bg-teal-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50 dark:bg-teal-600"
                        >
                          {savingEditLoc ? 'Saving...' : 'Save Locality Changes'}
                        </button>
                      </div>
                    </form>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {!isLoadingAdminConsole && adminUsers.length === 0 && tab === 'overview' && (
        <div className="mx-4 my-4 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800 sm:mx-5 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>No user profiles loaded yet. Click Refresh to sync console records.</span>
        </div>
      )}
    </div>
  );
};
