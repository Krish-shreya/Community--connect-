import React from 'react';
import { LogOut, Moon, RefreshCw, Sun } from 'lucide-react';
import { useNeighbourhood } from '../context/NeighbourhoodContext';
import { FIREBASE_PROJECT_INFO, isFirebaseConfigured } from '../services/firebaseConfig';

interface ToggleRowProps {
  label: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}

const ToggleRow: React.FC<ToggleRowProps> = ({ label, description, checked, onChange }) => (
  <div className="flex items-center justify-between gap-4 py-3.5">
    <div className="min-w-0">
      <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{label}</p>
      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{description}</p>
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
        checked ? 'bg-teal-700 dark:bg-teal-600' : 'bg-slate-300 dark:bg-slate-700'
      }`}
    >
      <span
        className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
          checked ? 'translate-x-6' : 'translate-x-1'
        }`}
      />
    </button>
  </div>
);

export const SettingsPage: React.FC = () => {
  const {
    settings,
    updateSettings,
    localities,
    activeLocality,
    switchLocality,
    user,
    isAdmin,
    seedWardDirectory,
    signOutAccount,
  } = useNeighbourhood();

  const firebaseReady = isFirebaseConfigured();

  return (
    <div>
      <header className="sticky top-13 z-20 border-b border-slate-200 bg-white/95 px-4 py-4 backdrop-blur-xs sm:px-5 lg:top-0 dark:border-slate-800 dark:bg-slate-950/95">
        <h1 className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Settings & Preferences
        </h1>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          Manage appearance, locality defaults, alert channels, and account session
        </p>
      </header>

      <div className="divide-y divide-slate-200 dark:divide-slate-800">
        {/* Appearance */}
        <section className="px-4 py-5 sm:px-5">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            Appearance & Feed Density
          </h2>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => updateSettings({ theme: 'light' })}
              className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-semibold transition-colors ${
                settings.theme === 'light'
                  ? 'border-teal-700 bg-teal-50 text-teal-800 dark:border-teal-500 dark:bg-teal-950/50 dark:text-teal-300'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
              }`}
            >
              <Sun className="h-4 w-4" />
              <span>Light Theme</span>
            </button>
            <button
              type="button"
              onClick={() => updateSettings({ theme: 'dark' })}
              className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-semibold transition-colors ${
                settings.theme === 'dark'
                  ? 'border-teal-700 bg-teal-50 text-teal-800 dark:border-teal-500 dark:bg-teal-950/50 dark:text-teal-300'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
              }`}
            >
              <Moon className="h-4 w-4" />
              <span>Dark Theme</span>
            </button>
          </div>

          <div className="mt-4 border-t border-slate-100 pt-1 dark:border-slate-800">
            <ToggleRow
              label="Compact Feed Spacing"
              description="Show slightly tighter vertical spacing between posts in your locality timeline."
              checked={settings.compactFeed}
              onChange={(compactFeed) => updateSettings({ compactFeed })}
            />
          </div>
        </section>

        {/* Locality & Privacy */}
        <section className="px-4 py-5 sm:px-5">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            Locality & Privacy
          </h2>

          <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="settings-locality"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Active Locality Feed
              </label>
              <select
                id="settings-locality"
                value={activeLocality.id}
                onChange={(e) => switchLocality(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                {localities.map((loc) => (
                  <option key={loc.id} value={loc.id}>
                    {loc.name} · {loc.wardCode}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="settings-visibility"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Profile Visibility
              </label>
              <select
                id="settings-visibility"
                value={settings.profileVisibility}
                onChange={(e) =>
                  updateSettings({
                    profileVisibility: e.target.value as 'locality' | 'city',
                  })
                }
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                <option value="locality">Verified neighbours in my ward only</option>
                <option value="city">All Portland Metro localities</option>
              </select>
            </div>
          </div>
        </section>

        {/* Notifications */}
        <section className="px-4 py-5 sm:px-5">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            Civic Alert & Notification Channels
          </h2>
          <div className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
            <ToggleRow
              label="Critical Alert Push Notifications"
              description="Immediate alerts for water mains, road closures, and severe weather advisories."
              checked={settings.criticalAlertsPush}
              onChange={(criticalAlertsPush) => updateSettings({ criticalAlertsPush })}
            />
            <ToggleRow
              label="Critical Alert Email Copies"
              description="Send official ward emergency notices to your verified resident email."
              checked={settings.criticalAlertsEmail}
              onChange={(criticalAlertsEmail) => updateSettings({ criticalAlertsEmail })}
            />
            <ToggleRow
              label="Civic Issue Progress Updates"
              description="Notify when issues you reported or confirmed change status."
              checked={settings.civicIssueUpdates}
              onChange={(civicIssueUpdates) => updateSettings({ civicIssueUpdates })}
            />
            <ToggleRow
              label="Event Reminders"
              description="24-hour reminder for local town halls and workdays you registered for."
              checked={settings.eventReminders}
              onChange={(eventReminders) => updateSettings({ eventReminders })}
            />
            <ToggleRow
              label="Weekly Ward Digest"
              description="Sunday summary of top discussions and upcoming events."
              checked={settings.weeklyDigest}
              onChange={(weeklyDigest) => updateSettings({ weeklyDigest })}
            />
          </div>
        </section>

        {/* Account & Firebase Sync */}
        <section className="px-4 py-5 sm:px-5">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            Account & Cloud Sync
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            Signed in as <span className="font-semibold text-slate-800 dark:text-slate-200">{user.email}</span>{' '}
            ({user.accountRole}).{' '}
            {firebaseReady
              ? `Synced with Firebase project ${FIREBASE_PROJECT_INFO.projectId}.`
              : 'Firebase configuration missing.'}
          </p>

          <div className="mt-3 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void signOutAccount()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sign Out</span>
            </button>

            {isAdmin && (
              <button
                type="button"
                onClick={() => void seedWardDirectory()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50 px-3.5 py-2 text-xs font-semibold text-teal-800 transition-colors hover:bg-teal-100 dark:border-teal-800 dark:bg-teal-950/50 dark:text-teal-300"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Sync Initial Ward Directory</span>
              </button>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
