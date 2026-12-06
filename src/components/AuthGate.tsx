import React, { useState } from 'react';
import { CheckCircle2, LogOut, MapPin, ShieldCheck } from 'lucide-react';
import { CommunityTopic } from '../types/community';
import { useNeighbourhood } from '../context/NeighbourhoodContext';
import { BrandMark } from './BrandMark';
import { ADMIN_BOOTSTRAP_EMAIL, isBootstrapAdminEmail } from '../services/firebaseConfig';

export const AuthGate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    authReady,
    firebaseUser,
    profileLoaded,
    userOrNull,
    isSigningIn,
    authError,
    signInWithGoogle,
    signOutAccount,
    completeOnboarding,
    localities,
  } = useNeighbourhood();

  const [fullName, setFullName] = useState('');
  const [selectedLocalityId, setSelectedLocalityId] = useState('');
  const [streetBlock, setStreetBlock] = useState('');
  const [bio, setBio] = useState('');
  const [verificationNote, setVerificationNote] = useState('');
  const [interests, setInterests] = useState<CommunityTopic[]>([
    CommunityTopic.Environment,
    CommunityTopic.Traffic,
  ]);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  if (!authReady || (firebaseUser && !profileLoaded)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 dark:bg-slate-950">
        <div className="flex flex-col items-center gap-3 text-center">
          <BrandMark className="h-10 w-10 animate-pulse" />
          <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
            Connecting to your Neighbourhood...
          </p>
        </div>
      </div>
    );
  }

  if (!firebaseUser) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-3">
            <BrandMark className="h-10 w-10 shrink-0" />
            <div>
              <h1 className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                Neighbourhood
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Hyperlocal community & civic participation network
              </p>
            </div>
          </div>

          <p className="mt-5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            Sign in with your Google account to connect with verified residents in your ward,
            report local civic issues, follow municipal alerts, and join neighbourhood events.
          </p>

          <ul className="mt-4 space-y-2.5 border-y border-slate-100 py-4 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-300">
            <li className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 shrink-0 text-teal-700 dark:text-teal-400" />
              <span>Verified ward residency protects neighbourhood conversations</span>
            </li>
            <li className="flex items-center gap-2">
              <MapPin className="h-4 w-4 shrink-0 text-teal-700 dark:text-teal-400" />
              <span>Dedicated updates, events, and civic issue tracking per locality</span>
            </li>
          </ul>

          {authError && (
            <p className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
              {authError}
            </p>
          )}

          <button
            type="button"
            disabled={isSigningIn}
            onClick={() => void signInWithGoogle()}
            className="mt-5 flex min-h-[44px] w-full items-center justify-center gap-2.5 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:bg-teal-600 dark:hover:bg-teal-500"
          >
            <span>{isSigningIn ? 'Signing in...' : 'Continue with Google'}</span>
          </button>
        </div>
      </div>
    );
  }

  if (!userOrNull) {
    const defaultName = fullName || firebaseUser.displayName || '';
    const effectiveLocalityId = selectedLocalityId || localities[0]?.id || '';
    const isBootstrapAdmin = isBootstrapAdminEmail(firebaseUser.email);

    const toggleInterest = (topic: CommunityTopic) => {
      setInterests((prev) =>
        prev.includes(topic) ? prev.filter((t) => t !== topic) : [...prev, topic].slice(0, 10)
      );
    };

    const handleSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      setFormError(null);
      const trimmedName = (fullName || firebaseUser.displayName || '').trim();
      if (!trimmedName) {
        setFormError('Please enter your full name.');
        return;
      }
      if (localities.length > 0 && !effectiveLocalityId) {
        setFormError('Please choose a locality.');
        return;
      }
      if (!streetBlock.trim()) {
        setFormError('Please enter your street block or nearest cross-street for verification.');
        return;
      }

      setSubmitting(true);
      try {
        await completeOnboarding({
          fullName: trimmedName,
          email: firebaseUser.email || '',
          profileImage: firebaseUser.photoURL || undefined,
          localityId: effectiveLocalityId,
          streetBlock: streetBlock.trim(),
          bio: bio.trim(),
          interests,
          verificationNote: verificationNote.trim() || undefined,
        });
      } catch (err) {
        setFormError(err instanceof Error ? err.message : 'Unable to save profile.');
      } finally {
        setSubmitting(false);
      }
    };

    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
        <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-7 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
            <div className="flex items-center gap-3">
              <BrandMark className="h-9 w-9 shrink-0" />
              <div>
                <h1 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                  Complete Resident Profile
                </h1>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Signed in as {firebaseUser.email}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void signOutAccount()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sign out</span>
            </button>
          </div>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="onboard-name"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Full Name
              </label>
              <input
                id="onboard-name"
                type="text"
                required
                maxLength={100}
                value={defaultName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Your display name"
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div>
              <label
                htmlFor="onboard-locality"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Residential Locality
              </label>
              {localities.length > 0 ? (
                <select
                  id="onboard-locality"
                  value={effectiveLocalityId}
                  onChange={(e) => setSelectedLocalityId(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  {localities.map((loc) => (
                    <option key={loc.id} value={loc.id}>
                      {loc.name} · {loc.wardCode} ({loc.city})
                    </option>
                  ))}
                </select>
              ) : (
                <p className="mt-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300">
                  Localities have not been initialized yet. Sign in with an administrator account (
                  {ADMIN_BOOTSTRAP_EMAIL}) first to seed ward directories.
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="onboard-block"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Street Block / Nearest Cross-Street
              </label>
              <input
                id="onboard-block"
                type="text"
                required
                maxLength={120}
                value={streetBlock}
                onChange={(e) => setStreetBlock(e.target.value)}
                placeholder="e.g. 400 Block of Laurel Ave"
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            {!isBootstrapAdmin && (
              <div>
                <label
                  htmlFor="onboard-note"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Verification Note (optional)
                </label>
                <input
                  id="onboard-note"
                  type="text"
                  maxLength={300}
                  value={verificationNote}
                  onChange={(e) => setVerificationNote(e.target.value)}
                  placeholder="Optional landmark or block captain reference"
                  className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
            )}

            <div>
              <label
                htmlFor="onboard-bio"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Short Bio (optional)
              </label>
              <textarea
                id="onboard-bio"
                rows={2}
                maxLength={400}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Share what you care about in your neighbourhood..."
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div>
              <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Community Interests
              </span>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {Object.values(CommunityTopic).map((topic) => {
                  const selected = interests.includes(topic);
                  return (
                    <button
                      key={topic}
                      type="button"
                      onClick={() => toggleInterest(topic)}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                        selected
                          ? 'border-teal-700 bg-teal-50 text-teal-800 dark:border-teal-500 dark:bg-teal-950/60 dark:text-teal-300'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300'
                      }`}
                    >
                      {selected && <CheckCircle2 className="h-3.5 w-3.5" />}
                      <span>{topic}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {!isBootstrapAdmin && (
              <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs leading-relaxed text-slate-600 dark:bg-slate-950 dark:text-slate-400">
                Selecting a locality submits a residency verification request. Ward feeds unlock as
                soon as an administrator approves your request.
              </p>
            )}

            {formError && (
              <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
                {formError}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting || localities.length === 0}
              className="flex min-h-[42px] w-full items-center justify-center rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-55 dark:bg-teal-600 dark:hover:bg-teal-500"
            >
              {submitting
                ? 'Saving profile...'
                : isBootstrapAdmin
                  ? 'Enter Neighbourhood Admin Workspace'
                  : 'Create Profile & Request Verification'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return <>{children}</>;
};
