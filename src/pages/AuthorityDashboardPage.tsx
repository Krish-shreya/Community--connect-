import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Clock,
  Hammer,
  ImagePlus,
  MapPin,
  Megaphone,
  MessageSquare,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import { CivicIssue, IssueStatus, NavSection, PostCategory } from '../types/community';
import { useNeighbourhood } from '../context/NeighbourhoodContext';
import { uploadCommunityImage } from '../services/firestoreService';
import { Avatar } from '../components/Avatar';
import { PostCard } from '../components/PostCard';
import { ResilientImage } from '../components/ResilientImage';

type AuthorityTab = 'issues' | 'announcements' | 'feedback';
type IssueFilter = 'all' | 'pending' | IssueStatus;

const ISSUE_STATUS_STYLE: Record<IssueStatus, string> = {
  [IssueStatus.Submitted]:
    'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
  [IssueStatus.Acknowledged]:
    'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/50 dark:text-amber-300',
  [IssueStatus.InProgress]:
    'border-teal-200 bg-teal-50 text-teal-800 dark:border-teal-800/60 dark:bg-teal-950/50 dark:text-teal-300',
  [IssueStatus.Resolved]:
    'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300',
  [IssueStatus.Reopened]:
    'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-300',
};

const DEPARTMENTS = [
  'Ward Civic Intake Desk',
  'Public Works & Roadways',
  'Water & Stormwater Engineering',
  'Street Lighting & Utilities',
  'Sanitation & Waste Management',
  'Parks & Urban Forestry',
];

interface FeedbackItem {
  id: string;
  kind: 'issue' | 'post';
  parentId: string;
  parentLabel: string;
  authorName: string;
  authorHandle: string;
  authorAvatarUrl?: string;
  authorVerified?: boolean;
  authorRole?: string;
  content: string;
  timestamp: string;
  createdAtMs: number;
}

export const AuthorityDashboardPage: React.FC = () => {
  const {
    user,
    isAdmin,
    isAuthority,
    activeLocality,
    localityIssues,
    localityPosts,
    updateIssueStatus,
    addCommentToIssue,
    addCommentToPost,
    createPost,
    navigate,
    showToast,
  } = useNeighbourhood();

  const [tab, setTab] = useState<AuthorityTab>('issues');
  const [issueFilter, setIssueFilter] = useState<IssueFilter>('all');
  const [issueSearch, setIssueSearch] = useState('');

  // Inline issue triage state
  const [editingIssueId, setEditingIssueId] = useState<string | null>(null);
  const [nextStatus, setNextStatus] = useState<IssueStatus>(IssueStatus.Acknowledged);
  const [officialNote, setOfficialNote] = useState('');
  const [departmentInput, setDepartmentInput] = useState('');
  const [savingIssueId, setSavingIssueId] = useState<string | null>(null);

  // Inline issue comment reply
  const [openThreadIssueId, setOpenThreadIssueId] = useState<string | null>(null);
  const [issueReplyText, setIssueReplyText] = useState<Record<string, string>>({});
  const [sendingIssueReplyId, setSendingIssueReplyId] = useState<string | null>(null);

  // Feedback quick-reply state
  const [feedbackReplyDrafts, setFeedbackReplyDrafts] = useState<Record<string, string>>({});
  const [sendingFeedbackId, setSendingFeedbackId] = useState<string | null>(null);

  // Official Announcement / Development Update composer state
  const [bulletinMode, setBulletinMode] = useState<'announcement' | 'development' | 'critical'>(
    'announcement'
  );
  const [bulletinContent, setBulletinContent] = useState('');
  const [bulletinLocation, setBulletinLocation] = useState('');
  const [bulletinImageUrl, setBulletinImageUrl] = useState<string | undefined>(undefined);
  const [bulletinImageAlt, setBulletinImageAlt] = useState('');
  const [uploadingBulletinImg, setUploadingBulletinImg] = useState(false);
  const [publishingBulletin, setPublishingBulletin] = useState(false);
  const bulletinFileRef = useRef<HTMLInputElement | null>(null);

  const metrics = useMemo(() => {
    const total = localityIssues.length;
    const pending = localityIssues.filter(
      (i) => i.status === IssueStatus.Submitted || i.status === IssueStatus.Reopened
    ).length;
    const acknowledged = localityIssues.filter(
      (i) => i.status === IssueStatus.Acknowledged
    ).length;
    const inProgress = localityIssues.filter(
      (i) => i.status === IssueStatus.InProgress
    ).length;
    const resolved = localityIssues.filter((i) => i.status === IssueStatus.Resolved).length;
    return { total, pending, acknowledged, inProgress, resolved };
  }, [localityIssues]);

  const filteredIssues = useMemo(() => {
    const q = issueSearch.trim().toLowerCase();
    return localityIssues.filter((issue) => {
      if (issueFilter === 'pending') {
        if (
          issue.status !== IssueStatus.Submitted &&
          issue.status !== IssueStatus.Reopened
        ) {
          return false;
        }
      } else if (issueFilter !== 'all' && issue.status !== issueFilter) {
        return false;
      }

      if (!q) return true;
      return (
        issue.title.toLowerCase().includes(q) ||
        issue.referenceCode.toLowerCase().includes(q) ||
        issue.location.toLowerCase().includes(q) ||
        issue.category.toLowerCase().includes(q)
      );
    });
  }, [issueFilter, issueSearch, localityIssues]);

  const officialBulletins = useMemo(
    () =>
      localityPosts.filter(
        (p) =>
          p.category === PostCategory.OfficialAnnouncement ||
          p.category === PostCategory.CriticalAlert
      ),
    [localityPosts]
  );

  const recentFeedback = useMemo(() => {
    const items: FeedbackItem[] = [];

    localityIssues.forEach((issue) => {
      (issue.comments || []).forEach((c) => {
        items.push({
          id: `ic_${c.id}`,
          kind: 'issue',
          parentId: issue.id,
          parentLabel: `Issue #${issue.referenceCode} · ${issue.title}`,
          authorName: c.authorName,
          authorHandle: c.authorHandle,
          authorAvatarUrl: c.authorAvatarUrl,
          authorVerified: c.authorVerified,
          authorRole: c.authorRole,
          content: c.content,
          timestamp: c.timestamp,
          createdAtMs: c.createdAtMs,
        });
      });
    });

    localityPosts.forEach((post) => {
      post.comments.forEach((c) => {
        items.push({
          id: `pc_${c.id}`,
          kind: 'post',
          parentId: post.id,
          parentLabel: `${post.category}: "${post.content.slice(0, 56)}${
            post.content.length > 56 ? '...' : ''
          }"`,
          authorName: c.authorName,
          authorHandle: c.authorHandle,
          authorAvatarUrl: c.authorAvatarUrl,
          authorVerified: c.authorVerified,
          authorRole: c.authorRole,
          content: c.content,
          timestamp: c.timestamp,
          createdAtMs: c.createdAtMs || post.createdAtMs,
        });
      });
    });

    return items.sort((a, b) => b.createdAtMs - a.createdAtMs).slice(0, 30);
  }, [localityIssues, localityPosts]);

  if (!isAuthority) {
    return (
      <div className="px-6 py-16 text-center">
        <ShieldCheck className="mx-auto h-10 w-10 text-slate-400" />
        <h1 className="mt-3 font-display text-lg font-bold text-slate-900 dark:text-slate-100">
          Verified Representative Access Required
        </h1>
        <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-500 dark:text-slate-400">
          The Representative Desk is restricted to verified civic representatives assigned to{' '}
          {activeLocality.name} or platform administrators.
        </p>
        <button
          type="button"
          onClick={() => navigate(NavSection.Home)}
          className="mt-5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 dark:bg-teal-600"
        >
          Return to Community Feed
        </button>
      </div>
    );
  }

  const openTriageEditor = (issue: CivicIssue) => {
    setEditingIssueId(issue.id);
    setNextStatus(
      issue.status === IssueStatus.Submitted ? IssueStatus.Acknowledged : issue.status
    );
    setOfficialNote(issue.officialNote || '');
    setDepartmentInput(issue.assignedDepartment || DEPARTMENTS[0]);
  };

  const handleQuickAcknowledge = async (issue: CivicIssue) => {
    if (savingIssueId) return;
    setSavingIssueId(issue.id);
    try {
      await updateIssueStatus(
        issue,
        IssueStatus.Acknowledged,
        'Complaint acknowledged by ward representative and queued for field inspection.',
        issue.assignedDepartment || DEPARTMENTS[0]
      );
    } finally {
      setSavingIssueId(null);
    }
  };

  const handleSaveTriage = async (e: React.FormEvent, issue: CivicIssue) => {
    e.preventDefault();
    if (savingIssueId) return;
    setSavingIssueId(issue.id);
    try {
      await updateIssueStatus(
        issue,
        nextStatus,
        officialNote.trim() || `Status updated to ${nextStatus} by ${user.name}.`,
        departmentInput.trim() || issue.assignedDepartment
      );
      setEditingIssueId(null);
    } finally {
      setSavingIssueId(null);
    }
  };

  const handleSendIssueReply = async (e: React.FormEvent, issueId: string) => {
    e.preventDefault();
    const text = (issueReplyText[issueId] || '').trim();
    if (!text || sendingIssueReplyId) return;
    setSendingIssueReplyId(issueId);
    try {
      await addCommentToIssue(issueId, text);
      setIssueReplyText((prev) => ({ ...prev, [issueId]: '' }));
    } finally {
      setSendingIssueReplyId(null);
    }
  };

  const handleSendFeedbackReply = async (e: React.FormEvent, item: FeedbackItem) => {
    e.preventDefault();
    const text = (feedbackReplyDrafts[item.id] || '').trim();
    if (!text || sendingFeedbackId) return;
    setSendingFeedbackId(item.id);
    try {
      if (item.kind === 'issue') {
        await addCommentToIssue(item.parentId, text);
      } else {
        await addCommentToPost(item.parentId, text);
      }
      setFeedbackReplyDrafts((prev) => ({ ...prev, [item.id]: '' }));
    } finally {
      setSendingFeedbackId(null);
    }
  };

  const handleBulletinImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingBulletinImg(true);
    try {
      const url = await uploadCommunityImage(user.id, file);
      setBulletinImageUrl(url);
      setBulletinImageAlt(file.name);
      showToast('Attachment uploaded');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to upload image');
    } finally {
      setUploadingBulletinImg(false);
    }
  };

  const handlePublishBulletin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bulletinContent.trim() || publishingBulletin || uploadingBulletinImg) return;
    setPublishingBulletin(true);
    try {
      const category =
        bulletinMode === 'critical'
          ? PostCategory.CriticalAlert
          : PostCategory.OfficialAnnouncement;
      const tags =
        bulletinMode === 'development'
          ? ['DevelopmentUpdate', 'WardInfrastructure']
          : bulletinMode === 'critical'
            ? ['CriticalAlert', 'SafetyAdvisory']
            : ['OfficialUpdate'];

      await createPost({
        category,
        content: bulletinContent.trim(),
        locationTag:
          bulletinLocation.trim() || `${activeLocality.name} (${activeLocality.wardCode})`,
        imageUrl: bulletinImageUrl,
        imageAlt: bulletinImageAlt || undefined,
        topicTags: tags,
      });
      setBulletinContent('');
      setBulletinLocation('');
      setBulletinImageUrl(undefined);
      setBulletinImageAlt('');
      if (bulletinFileRef.current) bulletinFileRef.current.value = '';
    } finally {
      setPublishingBulletin(false);
    }
  };

  return (
    <div>
      {/* Sticky Header */}
      <header className="sticky top-13 z-20 border-b border-slate-200 bg-white/95 backdrop-blur-xs lg:top-0 dark:border-slate-800 dark:bg-slate-950/95">
        <div className="flex flex-wrap items-start justify-between gap-3 px-4 py-4 sm:px-5">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
                Representative Desk
              </h1>
              <span className="inline-flex items-center gap-1 rounded-md border border-teal-200 bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-800 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-300">
                <ShieldCheck className="h-3 w-3" />
                <span>
                  {isAdmin
                    ? 'Ward Administrator'
                    : user.officialTitle || 'Verified Representative'}
                </span>
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Authority scoped to {activeLocality.name} ({activeLocality.wardCode}) ·{' '}
              {activeLocality.city}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setTab('announcements')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500"
          >
            <Megaphone className="h-3.5 w-3.5" />
            <span>Publish Official Update</span>
          </button>
        </div>

        {/* Summary Metrics Strip */}
        <div className="grid grid-cols-2 gap-2 border-t border-slate-100 px-4 py-3 sm:grid-cols-5 sm:px-5 dark:border-slate-800/80">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Total Issues</p>
            <p className="font-mono-tabular mt-0.5 text-lg font-bold text-slate-900 dark:text-slate-100">
              {metrics.total}
            </p>
          </div>
          <div className="rounded-xl border border-rose-200/80 bg-rose-50/60 p-2.5 dark:border-rose-900/60 dark:bg-rose-950/30">
            <p className="text-[11px] font-medium text-rose-700 dark:text-rose-300">Pending</p>
            <p className="font-mono-tabular mt-0.5 text-lg font-bold text-rose-900 dark:text-rose-200">
              {metrics.pending}
            </p>
          </div>
          <div className="rounded-xl border border-amber-200/80 bg-amber-50/60 p-2.5 dark:border-amber-900/60 dark:bg-amber-950/30">
            <p className="text-[11px] font-medium text-amber-700 dark:text-amber-300">Acknowledged</p>
            <p className="font-mono-tabular mt-0.5 text-lg font-bold text-amber-900 dark:text-amber-200">
              {metrics.acknowledged}
            </p>
          </div>
          <div className="rounded-xl border border-teal-200/80 bg-teal-50/60 p-2.5 dark:border-teal-900/60 dark:bg-teal-950/30">
            <p className="text-[11px] font-medium text-teal-700 dark:text-teal-300">In Progress</p>
            <p className="font-mono-tabular mt-0.5 text-lg font-bold text-teal-900 dark:text-teal-200">
              {metrics.inProgress}
            </p>
          </div>
          <div className="col-span-2 rounded-xl border border-emerald-200/80 bg-emerald-50/60 p-2.5 sm:col-span-1 dark:border-emerald-900/60 dark:bg-emerald-950/30">
            <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">Resolved</p>
            <p className="font-mono-tabular mt-0.5 text-lg font-bold text-emerald-900 dark:text-emerald-200">
              {metrics.resolved}
            </p>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1 overflow-x-auto border-t border-slate-200 px-3 sm:px-5 dark:border-slate-800">
          {(
            [
              { id: 'issues', label: `Civic Complaints (${localityIssues.length})` },
              { id: 'announcements', label: `Official Updates (${officialBulletins.length})` },
              { id: 'feedback', label: `Resident Feedback (${recentFeedback.length})` },
            ] as { id: AuthorityTab; label: string }[]
          ).map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`shrink-0 whitespace-nowrap border-b-2 px-3.5 py-2.5 text-xs font-semibold transition-colors ${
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

      {/* Tab 1: Civic Issue Triage */}
      {tab === 'issues' && (
        <div>
          <div className="space-y-2.5 border-b border-slate-200 bg-slate-50/70 px-4 py-3 sm:px-5 dark:border-slate-800 dark:bg-slate-900/50">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={issueSearch}
                onChange={(e) => setIssueSearch(e.target.value)}
                placeholder={`Filter ${activeLocality.name} complaints by reference, title, or street...`}
                className="w-full rounded-xl border border-slate-200 bg-white py-2 pr-3 pl-9 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'pending', label: `Pending (${metrics.pending})` },
                  { id: IssueStatus.Acknowledged, label: 'Acknowledged' },
                  { id: IssueStatus.InProgress, label: 'In Progress' },
                  { id: IssueStatus.Resolved, label: 'Resolved' },
                  { id: IssueStatus.Reopened, label: 'Reopened' },
                ] as { id: IssueFilter; label: string }[]
              ).map((f) => {
                const active = issueFilter === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setIssueFilter(f.id)}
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

          {filteredIssues.length > 0 ? (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {filteredIssues.map((issue) => {
                const isPendingAction =
                  issue.status === IssueStatus.Submitted ||
                  issue.status === IssueStatus.Reopened;
                const isEditing = editingIssueId === issue.id;
                const isThreadOpen = openThreadIssueId === issue.id;
                const issueComments = issue.comments || [];

                return (
                  <article key={issue.id} className="bg-white px-4 py-4 sm:px-5 dark:bg-slate-950">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-mono-tabular font-semibold text-slate-500 dark:text-slate-400">
                            #{issue.referenceCode}
                          </span>
                          <span
                            className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                              ISSUE_STATUS_STYLE[issue.status]
                            }`}
                          >
                            {issue.status}
                          </span>
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                            {issue.category}
                          </span>
                          <span className="font-mono-tabular text-slate-500 dark:text-slate-400">
                            {issue.upvotes} supporters
                          </span>
                        </div>

                        <h2 className="mt-1.5 font-display text-[15px] font-bold text-slate-900 dark:text-slate-100">
                          {issue.title}
                        </h2>
                        <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                          {issue.description}
                        </p>

                        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
                            <span>{issue.location}</span>
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Building2 className="h-3.5 w-3.5" />
                            <span>{issue.assignedDepartment}</span>
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5" />
                            <span>Reported {issue.reportedAt} by {issue.reportedBy}</span>
                          </span>
                        </div>
                      </div>
                    </div>

                    {issue.officialNote && (
                      <div className="mt-3 rounded-xl border border-teal-200/80 bg-teal-50/50 px-3 py-2 text-xs text-teal-900 dark:border-teal-800/50 dark:bg-teal-950/30 dark:text-teal-200">
                        <span className="font-semibold">Latest Official Explanation:</span>{' '}
                        {issue.officialNote}
                      </div>
                    )}

                    {/* Action Toolbar */}
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      {isPendingAction && (
                        <button
                          type="button"
                          disabled={savingIssueId === issue.id}
                          onClick={() => void handleQuickAcknowledge(issue)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-amber-700 disabled:opacity-50"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>
                            {savingIssueId === issue.id ? 'Updating...' : 'Acknowledge Complaint'}
                          </span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          isEditing ? setEditingIssueId(null) : openTriageEditor(issue)
                        }
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                          isEditing
                            ? 'border-teal-700 bg-teal-50 text-teal-800 dark:border-teal-500 dark:bg-teal-950/60 dark:text-teal-300'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                        }`}
                      >
                        <Wrench className="h-3.5 w-3.5" />
                        <span>{isEditing ? 'Close Status Editor' : 'Update Status & Progress'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setOpenThreadIssueId((prev) => (prev === issue.id ? null : issue.id))
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                      >
                        <MessageSquare className="h-3.5 w-3.5" />
                        <span>Resident Comments ({issueComments.length})</span>
                      </button>
                    </div>

                    {/* Expandable Status & Progress Explanation Form */}
                    {isEditing && (
                      <form
                        onSubmit={(e) => void handleSaveTriage(e, issue)}
                        className="mt-3 space-y-3 rounded-xl border border-teal-200 bg-teal-50/40 p-3.5 dark:border-teal-800/60 dark:bg-teal-950/20"
                      >
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                              Complaint Status
                            </label>
                            <select
                              value={nextStatus}
                              onChange={(e) => setNextStatus(e.target.value as IssueStatus)}
                              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            >
                              {Object.values(IssueStatus).map((st) => (
                                <option key={st} value={st}>
                                  {st}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                              Assigned Department
                            </label>
                            <select
                              value={departmentInput || DEPARTMENTS[0]}
                              onChange={(e) => setDepartmentInput(e.target.value)}
                              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            >
                              {departmentInput && !DEPARTMENTS.includes(departmentInput) && (
                                <option value={departmentInput}>{departmentInput}</option>
                              )}
                              {DEPARTMENTS.map((dept) => (
                                <option key={dept} value={dept}>
                                  {dept}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                            Official Progress Explanation (visible to residents & logged in timeline)
                          </label>
                          <textarea
                            rows={2}
                            maxLength={500}
                            required
                            value={officialNote}
                            onChange={(e) => setOfficialNote(e.target.value)}
                            placeholder="Explain inspection findings, scheduled crew dispatch, or resolution details..."
                            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                          />
                        </div>

                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingIssueId(null)}
                            className="rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-200/70 dark:text-slate-300"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            disabled={savingIssueId === issue.id}
                            className="rounded-lg bg-teal-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50 dark:bg-teal-600"
                          >
                            {savingIssueId === issue.id ? 'Saving...' : 'Publish Progress Update'}
                          </button>
                        </div>
                      </form>
                    )}

                    {/* Expandable Resident Comments & Representative Response */}
                    {isThreadOpen && (
                      <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/50">
                        {issueComments.length > 0 ? (
                          <ul className="space-y-2.5">
                            {issueComments.map((c) => (
                              <li key={c.id} className="flex items-start gap-2 text-xs">
                                <Avatar name={c.authorName} src={c.authorAvatarUrl} size="sm" />
                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                                      {c.authorName}
                                    </span>
                                    {c.authorVerified && (
                                      <CheckCircle2 className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                                    )}
                                    {c.authorRole && (
                                      <span className="rounded bg-teal-50 px-1.5 py-0.5 text-[10px] font-semibold text-teal-800 dark:bg-teal-950/60 dark:text-teal-300">
                                        {c.authorRole}
                                      </span>
                                    )}
                                    <span className="text-slate-400">{c.timestamp}</span>
                                  </div>
                                  <p className="mt-0.5 text-slate-700 dark:text-slate-300">
                                    {c.content}
                                  </p>
                                </div>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            No resident comments on this issue yet.
                          </p>
                        )}

                        <form
                          onSubmit={(e) => void handleSendIssueReply(e, issue.id)}
                          className="mt-3 flex items-center gap-2"
                        >
                          <input
                            type="text"
                            maxLength={500}
                            value={issueReplyText[issue.id] || ''}
                            onChange={(e) =>
                              setIssueReplyText((prev) => ({
                                ...prev,
                                [issue.id]: e.target.value,
                              }))
                            }
                            placeholder="Respond to residents as Verified Representative..."
                            className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                          />
                          <button
                            type="submit"
                            disabled={
                              !(issueReplyText[issue.id] || '').trim() ||
                              sendingIssueReplyId === issue.id
                            }
                            className="inline-flex items-center gap-1 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-45 dark:bg-teal-600"
                          >
                            <Send className="h-3 w-3" />
                            <span>Reply</span>
                          </button>
                        </form>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="px-6 py-16 text-center text-sm text-slate-500 dark:text-slate-400">
              No civic complaints match the selected filter in {activeLocality.name}.
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Official Announcements & Development Updates */}
      {tab === 'announcements' && (
        <div>
          <form
            onSubmit={(e) => void handlePublishBulletin(e)}
            className="border-b border-slate-200 bg-white px-4 py-4 sm:px-5 dark:border-slate-800 dark:bg-slate-950"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                Publish Official Communication for {activeLocality.name}
              </h2>
              <span className="text-[11px] font-semibold text-teal-700 dark:text-teal-400">
                Verified Official Badge Applied
              </span>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
              <button
                type="button"
                onClick={() => setBulletinMode('announcement')}
                className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs font-semibold transition-colors ${
                  bulletinMode === 'announcement'
                    ? 'border-teal-700 bg-teal-50 text-teal-900 dark:border-teal-500 dark:bg-teal-950/60 dark:text-teal-200'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                }`}
              >
                <Megaphone className="h-4 w-4 shrink-0 text-teal-700 dark:text-teal-400" />
                <span>Official Announcement</span>
              </button>

              <button
                type="button"
                onClick={() => setBulletinMode('development')}
                className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs font-semibold transition-colors ${
                  bulletinMode === 'development'
                    ? 'border-teal-700 bg-teal-50 text-teal-900 dark:border-teal-500 dark:bg-teal-950/60 dark:text-teal-200'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                }`}
              >
                <Hammer className="h-4 w-4 shrink-0 text-teal-700 dark:text-teal-400" />
                <span>Development Update</span>
              </button>

              <button
                type="button"
                onClick={() => setBulletinMode('critical')}
                className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs font-semibold transition-colors ${
                  bulletinMode === 'critical'
                    ? 'border-red-600 bg-red-50 text-red-900 dark:border-red-500 dark:bg-red-950/50 dark:text-red-200'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                }`}
              >
                <AlertTriangle className="h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
                <span>Critical Safety Alert</span>
              </button>
            </div>

            <textarea
              rows={3}
              maxLength={600}
              required
              value={bulletinContent}
              onChange={(e) => setBulletinContent(e.target.value)}
              placeholder={
                bulletinMode === 'development'
                  ? `Share ward infrastructure progress, street resurfacing timelines, or capital project milestones for ${activeLocality.name}...`
                  : bulletinMode === 'critical'
                    ? `Issue an urgent safety, utility outage, or road closure advisory for ${activeLocality.name}...`
                    : `Publish an official ward announcement or municipal notice for ${activeLocality.name}...`
              }
              className="mt-3 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />

            {bulletinImageUrl && (
              <div className="relative mt-2.5 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800">
                <ResilientImage
                  src={bulletinImageUrl}
                  alt={bulletinImageAlt || 'Official attachment'}
                  className="max-h-52 w-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => {
                    setBulletinImageUrl(undefined);
                    setBulletinImageAlt('');
                  }}
                  aria-label="Remove attachment"
                  className="absolute top-2 right-2 rounded-full bg-slate-900/75 p-1.5 text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  maxLength={120}
                  value={bulletinLocation}
                  onChange={(e) => setBulletinLocation(e.target.value)}
                  placeholder="Affected corridor or landmark (optional)"
                  className="w-56 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
                <input
                  ref={bulletinFileRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handleBulletinImageUpload(e)}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploadingBulletinImg}
                  onClick={() => bulletinFileRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                >
                  <ImagePlus className="h-3.5 w-3.5" />
                  <span>{uploadingBulletinImg ? 'Uploading...' : 'Attach Image'}</span>
                </button>
              </div>

              <button
                type="submit"
                disabled={!bulletinContent.trim() || publishingBulletin || uploadingBulletinImg}
                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white transition-colors disabled:opacity-45 ${
                  bulletinMode === 'critical'
                    ? 'bg-red-600 hover:bg-red-700'
                    : 'bg-teal-700 hover:bg-teal-800 dark:bg-teal-600'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>
                  {publishingBulletin
                    ? 'Publishing...'
                    : bulletinMode === 'critical'
                      ? 'Broadcast Critical Alert'
                      : bulletinMode === 'development'
                        ? 'Publish Development Update'
                        : 'Publish Official Announcement'}
                </span>
              </button>
            </div>
          </form>

          <div>
            {officialBulletins.length > 0 ? (
              officialBulletins.map((post) => <PostCard key={post.id} post={post} />)
            ) : (
              <div className="px-6 py-14 text-center text-sm text-slate-500 dark:text-slate-400">
                No official announcements or development updates published yet in{' '}
                {activeLocality.name}.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 3: Recent Resident Feedback */}
      {tab === 'feedback' && (
        <div>
          {recentFeedback.length > 0 ? (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {recentFeedback.map((item) => (
                <div key={item.id} className="bg-white px-4 py-4 sm:px-5 dark:bg-slate-950">
                  <div className="flex items-start gap-3">
                    <Avatar name={item.authorName} src={item.authorAvatarUrl} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            {item.authorName}
                          </span>
                          {item.authorVerified && (
                            <CheckCircle2 className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                          )}
                          {item.authorRole && (
                            <span className="rounded bg-teal-50 px-1.5 py-0.5 text-[10px] font-semibold text-teal-800 dark:bg-teal-950/60 dark:text-teal-300">
                              {item.authorRole}
                            </span>
                          )}
                          <span className="text-slate-400">@{item.authorHandle}</span>
                          <span className="text-slate-300 dark:text-slate-700">·</span>
                          <span className="text-slate-500 dark:text-slate-400">{item.timestamp}</span>
                        </div>
                        <span
                          className={`rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                            item.kind === 'issue'
                              ? 'bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                              : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                          }`}
                        >
                          {item.kind === 'issue' ? 'Civic Issue Feedback' : 'Post Discussion'}
                        </span>
                      </div>

                      <p className="mt-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        On: {item.parentLabel}
                      </p>
                      <p className="mt-1.5 text-sm text-slate-800 dark:text-slate-200">
                        {item.content}
                      </p>

                      <form
                        onSubmit={(e) => void handleSendFeedbackReply(e, item)}
                        className="mt-2.5 flex items-center gap-2"
                      >
                        <input
                          type="text"
                          maxLength={500}
                          value={feedbackReplyDrafts[item.id] || ''}
                          onChange={(e) =>
                            setFeedbackReplyDrafts((prev) => ({
                              ...prev,
                              [item.id]: e.target.value,
                            }))
                          }
                          placeholder="Reply directly as Verified Representative..."
                          className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        />
                        <button
                          type="submit"
                          disabled={
                            !(feedbackReplyDrafts[item.id] || '').trim() ||
                            sendingFeedbackId === item.id
                          }
                          className="inline-flex items-center gap-1 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-45 dark:bg-teal-600"
                        >
                          <Send className="h-3 w-3" />
                          <span>Respond</span>
                        </button>
                      </form>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="px-6 py-16 text-center text-sm text-slate-500 dark:text-slate-400">
              No resident feedback or replies recorded yet in {activeLocality.name}.
            </div>
          )}
        </div>
      )}
    </div>
  );
};
