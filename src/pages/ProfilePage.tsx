import React, { useMemo, useState } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  Clock,
  Edit3,
  LogOut,
  MapPin,
  Shield,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { CommunityTopic, NavSection } from '../types/community';
import { useNeighbourhood } from '../context/NeighbourhoodContext';
import { Avatar } from '../components/Avatar';
import { PostCard } from '../components/PostCard';

type ProfileTab = 'posts' | 'saved' | 'civic' | 'admin';

export const ProfilePage: React.FC = () => {
  const {
    user,
    updateUserProfile,
    localities,
    activeLocality,
    switchLocality,
    memberships,
    activeMembershipStatus,
    isAdmin,
    isAuthority,
    isSuspended,
    navigate,
    pendingMemberships,
    reviewMembership,
    openReports,
    reviewReport,
    signOutAccount,
    posts,
    issues,
    events,
    communities,
  } = useNeighbourhood();

  const [tab, setTab] = useState<ProfileTab>('posts');
  const [editing, setEditing] = useState(false);
  const [nameInput, setNameInput] = useState(user.name);
  const [bioInput, setBioInput] = useState(user.bio);
  const [blockInput, setBlockInput] = useState(user.streetBlock);
  const [localityInput, setLocalityInput] = useState(user.localityId);
  const [interestsInput, setInterestsInput] = useState<string[]>(user.interests || []);
  const [saving, setSaving] = useState(false);

  const myPosts = useMemo(
    () => posts.filter((p) => p.authorId === user.id || p.authorHandle === user.handle),
    [posts, user.handle, user.id]
  );

  const savedPosts = useMemo(() => posts.filter((p) => p.bookmarkedByMe), [posts]);

  const myIssues = useMemo(
    () => issues.filter((i) => i.reporterId === user.id || i.reportedBy === user.name || i.upvotedByMe),
    [issues, user.id, user.name]
  );

  const myEvents = useMemo(() => events.filter((e) => e.registeredByMe), [events]);

  const joinedCommunitiesCount = useMemo(
    () => communities.filter((c) => c.joinedByMe).length,
    [communities]
  );

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameInput.trim() || saving) return;
    setSaving(true);
    try {
      const canChangeLocality = user.accountRole !== 'representative';
      await updateUserProfile({
        name: nameInput.trim(),
        bio: bioInput.trim(),
        streetBlock: blockInput.trim(),
        localityId: canChangeLocality ? localityInput : user.localityId,
        interests: interestsInput,
      });
      if (canChangeLocality && localityInput && localityInput !== activeLocality.id) {
        switchLocality(localityInput);
      }
      setEditing(false);
    } finally {
      setSaving(false);
    }
  };

  const tabs: { id: ProfileTab; label: string }[] = [
    { id: 'posts', label: `My Posts (${myPosts.length})` },
    { id: 'saved', label: `Saved (${savedPosts.length})` },
    { id: 'civic', label: 'Civic Activity' },
    ...(isAdmin
      ? [
          {
            id: 'admin' as const,
            label: `Admin Review (${pendingMemberships.length + openReports.length})`,
          },
        ]
      : []),
  ];

  return (
    <div>
      {/* Profile Cover & Header */}
      <div className="border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950">
        <div className="h-24 border-b border-slate-200 bg-teal-900 dark:border-slate-800 dark:bg-slate-900" />

        <div className="px-4 pb-5 sm:px-5">
          <div className="-mt-10 flex items-end justify-between gap-3">
            <Avatar
              name={user.name}
              src={user.avatarUrl}
              size="xl"
              className="ring-4 ring-white dark:ring-slate-950"
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setNameInput(user.name);
                  setBioInput(user.bio);
                  setBlockInput(user.streetBlock);
                  setLocalityInput(user.localityId || activeLocality.id);
                  setInterestsInput(user.interests || []);
                  setEditing((v) => !v);
                }}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
              >
                <Edit3 className="h-3.5 w-3.5" />
                <span>{editing ? 'Cancel Edit' : 'Edit Profile'}</span>
              </button>
              <button
                type="button"
                onClick={() => void signOutAccount()}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Sign out</span>
              </button>
            </div>
          </div>

          <div className="mt-3">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
                {user.name}
              </h1>
              {user.verifiedResident && (
                <CheckCircle2
                  className="h-5 w-5 text-teal-600 dark:text-teal-400"
                  aria-label="Verified Resident"
                />
              )}
              <span
                className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold capitalize ${
                  isSuspended
                    ? 'border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300'
                    : isAdmin || user.accountRole === 'representative'
                      ? 'border-teal-200 bg-teal-50 text-teal-800 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-300'
                      : activeMembershipStatus === 'approved'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : activeMembershipStatus === 'pending'
                          ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                          : 'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {isSuspended
                  ? 'Account Suspended'
                  : isAdmin
                    ? 'Platform Administrator'
                    : user.accountRole === 'representative'
                      ? 'Verified Representative'
                      : `${activeMembershipStatus} membership`}
              </span>
              {user.officialTitle && (
                <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                  {user.officialTitle}
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              @{user.handle} · {user.email} · {activeLocality.name} ({activeLocality.wardCode})
            </p>
            {(isAuthority || isAdmin) && (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {isAuthority && (
                  <button
                    type="button"
                    onClick={() => navigate(NavSection.Authority)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-800 transition-colors hover:bg-teal-100 dark:border-teal-800 dark:bg-teal-950/50 dark:text-teal-300"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>Open Rep Desk</span>
                  </button>
                )}
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => navigate(NavSection.Admin)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-teal-800 dark:bg-teal-600"
                  >
                    <Shield className="h-3.5 w-3.5" />
                    <span>Open Admin Console</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {!editing ? (
            <>
              {user.bio && (
                <p className="mt-3 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                  {user.bio}
                </p>
              )}

              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
                  <span>{user.streetBlock || 'Block not specified'}</span>
                </span>
                <span className="inline-flex items-center gap-1">
                  <CalendarDays className="h-3.5 w-3.5" />
                  <span>Resident since {user.joinedDate}</span>
                </span>
              </div>

              {user.interests && user.interests.length > 0 && (
                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  {user.interests.map((topic) => (
                    <span
                      key={topic}
                      className="rounded-md border border-teal-200 bg-teal-50/70 px-2 py-0.5 text-[11px] font-medium text-teal-800 dark:border-teal-800/60 dark:bg-teal-950/40 dark:text-teal-300"
                    >
                      #{topic}
                    </span>
                  ))}
                </div>
              )}

              {memberships.length > 0 && (
                <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                  {memberships.map((m) => {
                    const loc = localities.find((l) => l.id === m.localityId);
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => switchLocality(m.localityId)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
                      >
                        {m.status === 'approved' ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                        ) : m.status === 'pending' ? (
                          <Clock className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                        ) : (
                          <XCircle className="h-3.5 w-3.5 text-red-600 dark:text-red-400" />
                        )}
                        <span>{loc?.name || m.localityId}</span>
                        <span className="capitalize text-slate-500 dark:text-slate-400">
                          ({m.status})
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              <dl className="mt-4 flex flex-wrap items-center gap-6 border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
                <div>
                  <span className="font-mono-tabular font-bold text-slate-900 dark:text-slate-100">
                    {myPosts.length}
                  </span>{' '}
                  <span className="text-slate-500 dark:text-slate-400">Posts</span>
                </div>
                <div>
                  <span className="font-mono-tabular font-bold text-slate-900 dark:text-slate-100">
                    {joinedCommunitiesCount}
                  </span>{' '}
                  <span className="text-slate-500 dark:text-slate-400">Communities</span>
                </div>
                <div>
                  <span className="font-mono-tabular font-bold text-slate-900 dark:text-slate-100">
                    {myEvents.length}
                  </span>{' '}
                  <span className="text-slate-500 dark:text-slate-400">Upcoming RSVPs</span>
                </div>
                <div>
                  <span className="font-mono-tabular font-bold text-slate-900 dark:text-slate-100">
                    {savedPosts.length}
                  </span>{' '}
                  <span className="text-slate-500 dark:text-slate-400">Bookmarks</span>
                </div>
              </dl>
            </>
          ) : (
            <form
              onSubmit={handleSaveProfile}
              className="mt-4 space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Display Name
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Home Locality
                  </label>
                  <select
                    value={localityInput}
                    disabled={user.accountRole === 'representative'}
                    onChange={(e) => setLocalityInput(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:disabled:bg-slate-800 dark:disabled:text-slate-400"
                  >
                    {localities.map((loc) => (
                      <option key={loc.id} value={loc.id}>
                        {loc.name} · {loc.wardCode}
                      </option>
                    ))}
                  </select>
                  {user.accountRole === 'representative' && (
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      Assigned representative ward is managed by Platform Administrators.
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Street Block
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={blockInput}
                  onChange={(e) => setBlockInput(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Bio & Civic Interests
                </label>
                <textarea
                  rows={3}
                  maxLength={400}
                  value={bioInput}
                  onChange={(e) => setBioInput(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div>
                <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Community Interests
                </span>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {Object.values(CommunityTopic).map((topic) => {
                    const selected = interestsInput.some(
                      (t) => t.toLowerCase() === topic.toLowerCase()
                    );
                    return (
                      <button
                        key={topic}
                        type="button"
                        onClick={() =>
                          setInterestsInput((prev) =>
                            selected
                              ? prev.filter((t) => t.toLowerCase() !== topic.toLowerCase())
                              : [...prev, topic].slice(0, 10)
                          )
                        }
                        className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                          selected
                            ? 'border-teal-700 bg-teal-50 text-teal-800 dark:border-teal-500 dark:bg-teal-950/60 dark:text-teal-300'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300'
                        }`}
                      >
                        #{topic}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="rounded-lg px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50 dark:bg-teal-600"
                >
                  {saving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Profile Activity Tabs */}
        <div className="flex items-center overflow-x-auto border-t border-slate-200 px-4 sm:px-5 dark:border-slate-800">
          {tabs.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`shrink-0 whitespace-nowrap border-b-2 px-4 py-3 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-teal-700 text-teal-800 dark:border-teal-400 dark:text-teal-300'
                    : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {tab === 'posts' && (
        <div>
          {myPosts.length > 0 ? (
            myPosts.map((post) => <PostCard key={post.id} post={post} />)
          ) : (
            <div className="px-6 py-16 text-center text-sm text-slate-500 dark:text-slate-400">
              You have not published any neighbourhood updates yet.
            </div>
          )}
        </div>
      )}

      {tab === 'saved' && (
        <div>
          {savedPosts.length > 0 ? (
            savedPosts.map((post) => <PostCard key={post.id} post={post} />)
          ) : (
            <div className="px-6 py-16 text-center text-sm text-slate-500 dark:text-slate-400">
              Bookmark important announcements or neighbour posts to reference them here later.
            </div>
          )}
        </div>
      )}

      {tab === 'civic' && (
        <div className="divide-y divide-slate-200 dark:divide-slate-800">
          <section className="px-4 py-4 sm:px-5">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Registered Upcoming Events ({myEvents.length})
            </h2>
            {myEvents.length > 0 ? (
              <ul className="mt-3 space-y-2.5">
                {myEvents.map((evt) => (
                  <li
                    key={evt.id}
                    className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900"
                  >
                    <p className="text-xs font-semibold text-teal-700 dark:text-teal-400">
                      {evt.dateLabel} · {evt.timeRange}
                    </p>
                    <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {evt.title}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {evt.location}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                No upcoming event RSVPs.
              </p>
            )}
          </section>

          <section className="px-4 py-4 sm:px-5">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Tracked & Confirmed Civic Issues ({myIssues.length})
            </h2>
            {myIssues.length > 0 ? (
              <ul className="mt-3 space-y-2.5">
                {myIssues.map((issue) => (
                  <li
                    key={issue.id}
                    className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono-tabular font-semibold text-slate-500 dark:text-slate-400">
                        #{issue.referenceCode}
                      </span>
                      <span className="font-semibold text-teal-700 dark:text-teal-400">
                        {issue.status}
                      </span>
                    </div>
                    <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {issue.title}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {issue.location} · {issue.assignedDepartment}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                No civic issues reported or confirmed yet.
              </p>
            )}
          </section>
        </div>
      )}

      {isAdmin && tab === 'admin' && (
        <div className="divide-y divide-slate-200 dark:divide-slate-800">
          <section className="px-4 py-5 sm:px-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-teal-700 dark:text-teal-400" />
                <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Pending Residency Verifications ({pendingMemberships.length})
                </h2>
              </div>
              <button
                type="button"
                onClick={() => navigate(NavSection.Admin)}
                className="rounded-lg border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-100 dark:border-teal-800 dark:bg-teal-950/50 dark:text-teal-300"
              >
                Open Full Admin Console
              </button>
            </div>

            {pendingMemberships.length > 0 ? (
              <ul className="mt-3 space-y-3">
                {pendingMemberships.map((req) => {
                  const loc = localities.find((l) => l.id === req.localityId);
                  return (
                    <li
                      key={req.id}
                      className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {req.userName}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {req.userEmail} · {loc?.name || req.localityId} ({loc?.wardCode || ''})
                          </p>
                          <p className="mt-1.5 text-xs text-slate-700 dark:text-slate-300">
                            <span className="font-semibold">Block:</span> {req.streetBlock}
                          </p>
                          {req.verificationNote && (
                            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                              <span className="font-semibold">Note:</span> {req.verificationNote}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void reviewMembership(req, 'approved', undefined, 'resident')}
                            className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 dark:bg-teal-600"
                          >
                            Approve Resident
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void reviewMembership(req, 'approved', undefined, 'representative')
                            }
                            className="rounded-lg border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-100 dark:border-teal-800 dark:bg-teal-950/50 dark:text-teal-300"
                          >
                            Approve as Representative
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void reviewMembership(
                                req,
                                'rejected',
                                'Please verify street block inside the selected ward.'
                              )
                            }
                            className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
                          >
                            Reject
                          </button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                No pending locality verification requests right now.
              </p>
            )}
          </section>

          <section className="px-4 py-5 sm:px-5">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Open Moderation Reports ({openReports.length})
            </h2>
            {openReports.length > 0 ? (
              <ul className="mt-3 space-y-3">
                {openReports.map((rep) => (
                  <li
                    key={rep.id}
                    className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-400">
                          {rep.targetType} · {rep.reason}
                        </p>
                        <p className="font-mono-tabular mt-1 text-xs text-slate-500 dark:text-slate-400">
                          Target ID: {rep.targetId}
                        </p>
                        {rep.details && (
                          <p className="mt-1 text-xs text-slate-700 dark:text-slate-300">
                            {rep.details}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void reviewReport(rep.id, 'reviewed')}
                          className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 dark:bg-teal-600"
                        >
                          Mark Reviewed
                        </button>
                        <button
                          type="button"
                          onClick={() => void reviewReport(rep.id, 'dismissed')}
                          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                        >
                          Dismiss
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                No open moderation reports.
              </p>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
