import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { FIREBASE_PROJECT_INFO, FirestoreErrorInfo } from '../services/firebaseConfig';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  parsedInfo: FirestoreErrorInfo | null;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = {
      hasError: false,
      message: '',
      parsedInfo: null,
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let parsedInfo: FirestoreErrorInfo | null = null;
    try {
      const candidate = JSON.parse(error.message) as FirestoreErrorInfo;
      if (candidate && candidate.operationType && candidate.error) {
        parsedInfo = candidate;
      }
    } catch {
      parsedInfo = null;
    }

    return {
      hasError: true,
      message: parsedInfo ? parsedInfo.error : error.message || 'An unexpected error occurred.',
      parsedInfo,
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('Neighbourhood ErrorBoundary:', error, info.componentStack);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const isQuotaError =
      this.state.message.includes('Quota exceeded') ||
      this.state.message.includes('Free daily');

    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-600 dark:bg-red-950/50 dark:text-red-400">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                Unable to complete community request
              </h1>
              <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                {isQuotaError
                  ? 'Daily Firebase free-tier quota was reached. Quota resets daily at midnight Pacific Time.'
                  : this.state.message}
              </p>

              {this.state.parsedInfo && (
                <p className="font-mono-tabular mt-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs text-slate-500 dark:bg-slate-950 dark:text-slate-400">
                  {this.state.parsedInfo.operationType.toUpperCase()} ·{' '}
                  {this.state.parsedInfo.path || 'unknown path'}
                </p>
              )}

              {isQuotaError && (
                <a
                  href={`https://console.firebase.google.com/project/${FIREBASE_PROJECT_INFO.projectId}/firestore/databases/${FIREBASE_PROJECT_INFO.firestoreDatabaseId}/data?openUpgradeDialog=true`}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-2 inline-block text-xs font-semibold text-teal-700 hover:underline dark:text-teal-400"
                >
                  Open Firebase Database Usage →
                </a>
              )}

              <button
                type="button"
                onClick={() => window.location.reload()}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-teal-800 dark:bg-teal-600"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Reload Neighbourhood</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }
}
