import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { User as FirebaseUser, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import type { DocumentData, QueryDocumentSnapshot } from 'firebase/firestore';
import {
  AdminActivityItem,
  CivicIssue,
  CommunityGroup,
  EventCategory,
  EventPledgeRecord,
  EventVolunteerSignup,
  FocusedEntityTarget,
  IssueCategory,
  IssueComment,
  IssueCoordinates,
  IssueStatus,
  LocalEvent,
  Locality,
  MembershipRecord,
  MembershipStatus,
  NavSection,
  NotificationItem,
  NotificationType,
  Post,
  PostCategory,
  PostComment,
  ReportRecord,
  Representative,
  UserProfile,
  UserSettings,
  VolunteerRole,
} from '../types/community';
import { INITIAL_SETTINGS } from '../data/sampleData';
import { auth, googleProvider, isBootstrapAdminEmail } from '../services/firebaseConfig';
import {
  LocalityMutationInput,
  OnboardingProfileInput,
  UpdateEventPayload,
  addCommentTransaction,
  addIssueCommentTransaction,
  assignUserRoleAndLocalityAdmin,
  createEventBatch,
  createEventPledgeDoc,
  createIssueBatch,
  createLocalityAdmin,
  createPostDoc,
  createUserProfileWithMembership,
  deleteCommentTransaction,
  deleteEventPledgeDoc,
  deleteIssueCommentTransaction,
  deletePostDoc,
  ensureLocalityMemberIndex,
  fetchActiveLocalities,
  fetchAllLocalitiesForAdmin,
  fetchAllReportsForAdmin,
  fetchAllUsersForAdmin,
  fetchLocalityDataBundle,
  fetchMoreLocalityPosts,
  fetchOpenReportsForAdmin,
  fetchPendingMembershipsForAdmin,
  fetchPlatformActivityAdmin,
  fetchSinglePostDoc,
  fetchUserMemberships,
  fetchUserProfile,
  incrementPostSharesDoc,
  markAllNotificationsReadBatch,
  markNotificationReadDoc,
  moderateDeleteReportedContentAdmin,
  notifyCivicIssueSupport,
  notifyEventRegistrationConfirmed,
  notifyLocalityBulletin,
  notifyPostComments,
  notifyPostLike,
  reviewMembershipRequest,
  reviewModerationReportAdmin,
  seedInitialNeighbourhoodData,
  setUserSuspensionAdmin,
  signUpEventVolunteerDoc,
  submitLocalityMembershipRequest,
  submitModerationReportDoc,
  subscribeLocalityComments,
  subscribeLocalityEventPledges,
  subscribeLocalityEventVolunteers,
  subscribeLocalityEvents,
  subscribeLocalityIssueComments,
  subscribeLocalityIssues,
  subscribeLocalityPosts,
  subscribeNotifications,
  subscribeUserMemberships,
  subscribeUserProfile,
  toggleEventRsvpTransaction,
  toggleIssueSupportTransaction,
  togglePostBookmarkTransaction,
  togglePostLikeTransaction,
  togglePostPinAdmin,
  toggleTopicJoinBatch,
  updateEventDoc,
  updateIssueStatusAuthority,
  updateLocalityAdmin,
  updatePostDoc,
  updateUserInterestsDoc,
  updateUserProfileDoc,
  withdrawEventVolunteerDoc,
} from '../services/firestoreService';
import { isRegistrationDeadlinePassed } from '../utils/eventUtils';

const SETTINGS_STORAGE_PREFIX = 'neighbourhood_prefs_v2_';
const FOLLOW_STORAGE_PREFIX = 'neighbourhood_reps_v1_';

interface NewPostInput {
  category: PostCategory;
  content: string;
  locationTag?: string;
  imageUrl?: string;
  imageAlt?: string;
  topicTags?: string[];
}

interface NewIssueInput {
  title: string;
  description: string;
  category: IssueCategory;
  location: string;
  coordinates?: IssueCoordinates;
  imageUrl?: string;
}

export interface NewEventInput {
  title: string;
  description: string;
  category: EventCategory;
  eventDate: string;
  startTime: string;
  endTime: string;
  venue: string;
  location: string;
  organizerContact?: string;
  capacity: number;
  registrationDeadline?: string;
  isPaid: boolean;
  ticketPriceLabel?: string;
  imageUrl?: string;
  imageAlt?: string;
  volunteerRoles?: Array<{ title: string; spotsTotal: number; description?: string }>;
  fundraising?: {
    purpose: string;
    goalAmount: number;
    currency?: string;
    instructions?: string;
  };
}

interface UpdatePostInput {
  content: string;
  category: PostCategory;
  locationTag?: string;
  topicTags?: string[];
  imageUrl?: string | null;
  imageAlt?: string | null;
}

interface NeighbourhoodContextValue {
  authReady: boolean;
  firebaseUser: FirebaseUser | null;
  profileLoaded: boolean;
  isSigningIn: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  signOutAccount: () => Promise<void>;
  completeOnboarding: (input: Omit<OnboardingProfileInput, 'uid'>) => Promise<void>;
  isAdmin: boolean;
  isAuthority: boolean;
  isSuspended: boolean;
  activeSection: NavSection;
  navigate: (section: NavSection) => void;
  exploreQuery: string;
  setExploreQuery: (q: string) => void;
  openExploreWithQuery: (q: string) => void;
  localities: Locality[];
  activeLocality: Locality;
  switchLocality: (localityId: string) => void;
  activeMembershipStatus: MembershipStatus;
  activeMembershipRecord: MembershipRecord | null;
  memberships: MembershipRecord[];
  hasApprovedLocalityAccess: boolean;
  requestLocalityVerification: (params: {
    localityId: string;
    streetBlock: string;
    verificationNote?: string;
  }) => Promise<void>;
  pendingMemberships: MembershipRecord[];
  reviewMembership: (
    membership: MembershipRecord,
    decision: 'approved' | 'rejected',
    note?: string,
    grantRole?: 'resident' | 'representative'
  ) => Promise<void>;
  openReports: ReportRecord[];
  allReports: ReportRecord[];
  adminUsers: UserProfile[];
  adminLocalities: Locality[];
  platformActivity: AdminActivityItem[];
  platformActivityCounts: { posts: number; issues: number; events: number };
  isLoadingAdminConsole: boolean;
  loadAdminConsoleData: () => Promise<void>;
  assignRepresentativeRole: (params: {
    targetUser: UserProfile;
    nextRole: 'resident' | 'representative';
    localityId: string;
    officialTitle?: string;
    department?: string;
  }) => Promise<void>;
  toggleUserSuspension: (params: {
    targetUser: UserProfile;
    suspended: boolean;
    reason?: string;
  }) => Promise<void>;
  createLocalityRecord: (input: LocalityMutationInput) => Promise<void>;
  updateLocalityRecord: (
    localityId: string,
    input: Omit<LocalityMutationInput, 'localityId'>
  ) => Promise<void>;
  moderateReportAndDeleteContent: (report: ReportRecord) => Promise<void>;
  submitReport: (params: {
    targetType: 'post' | 'comment' | 'issue';
    targetId: string;
    reason: string;
    details?: string;
  }) => Promise<void>;
  reviewReport: (reportId: string, status: 'reviewed' | 'dismissed') => Promise<void>;
  updateIssueStatus: (
    issue: CivicIssue,
    nextStatus: IssueStatus,
    officialNote: string,
    assignedDepartment?: string
  ) => Promise<void>;
  seedWardDirectory: () => Promise<void>;
  isLoadingFeed: boolean;
  isLoadingMorePosts: boolean;
  hasMorePosts: boolean;
  loadMorePosts: () => Promise<void>;
  user: UserProfile;
  userOrNull: UserProfile | null;
  updateUserProfile: (patch: Partial<UserProfile>) => Promise<void>;
  followedTopics: string[];
  toggleFollowTopic: (topic: string) => Promise<void>;
  settings: UserSettings;
  updateSettings: (patch: Partial<UserSettings>) => void;
  posts: Post[];
  localityPosts: Post[];
  createPost: (input: NewPostInput) => Promise<void>;
  updatePost: (postId: string, patch: UpdatePostInput) => Promise<void>;
  deletePost: (postId: string) => Promise<void>;
  togglePinPost: (postId: string) => Promise<void>;
  toggleLikePost: (postId: string) => Promise<void>;
  toggleBookmarkPost: (postId: string) => Promise<void>;
  sharePost: (postId: string) => Promise<void>;
  addCommentToPost: (
    postId: string,
    content: string,
    replyTo?: { commentId: string; authorId: string; authorName: string }
  ) => Promise<void>;
  deleteCommentFromPost: (postId: string, commentId: string) => Promise<void>;
  issues: CivicIssue[];
  localityIssues: CivicIssue[];
  createCivicIssue: (input: NewIssueInput) => Promise<void>;
  toggleUpvoteIssue: (issueId: string) => Promise<void>;
  addCommentToIssue: (issueId: string, content: string) => Promise<void>;
  deleteCommentFromIssue: (issueId: string, commentId: string) => Promise<void>;
  events: LocalEvent[];
  localityEvents: LocalEvent[];
  toggleEventRegistration: (eventId: string) => Promise<void>;
  createLocalEvent: (input: NewEventInput) => Promise<void>;
  updateLocalEvent: (
    eventId: string,
    patch: Omit<UpdateEventPayload, 'eventId' | 'localityId' | 'currentAttendeesCount' | 'actor'>
  ) => Promise<void>;
  signUpForVolunteerRole: (eventId: string, role: VolunteerRole, note?: string) => Promise<void>;
  withdrawVolunteerRole: (signupId: string) => Promise<void>;
  submitEventPledge: (eventId: string, amount: number, note?: string) => Promise<void>;
  removeEventPledge: (pledgeId: string) => Promise<void>;
  communities: CommunityGroup[];
  localityCommunities: CommunityGroup[];
  toggleJoinCommunity: (communityId: string) => Promise<void>;
  notifications: NotificationItem[];
  unreadNotificationCount: number;
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  focusedTarget: FocusedEntityTarget | null;
  clearFocusedTarget: () => void;
  navigateToNotificationTarget: (item: NotificationItem) => Promise<void>;
  representatives: Representative[];
  localityRepresentatives: Representative[];
  toggleFollowRepresentative: (repId: string) => void;
  composerOpenRequest: number;
  requestComposerFocus: () => void;
  issueModalOpen: boolean;
  setIssueModalOpen: (open: boolean) => void;
  toastMessage: string | null;
  showToast: (msg: string) => void;
  refreshLocalityData: () => Promise<void>;
}

const FALLBACK_LOCALITY: Locality = {
  id: 'unassigned',
  name: 'Neighbourhood',
  wardCode: 'Directory',
  city: 'Civic Network',
  state: 'OR',
  active: true,
  residentsCount: 0,
  activeHouseholds: 0,
  municipalOffice: 'Community Desk',
  officeHours: 'Mon–Fri, 9:00 AM – 5:00 PM',
  nonEmergencyPhone: '(503) 555-0100',
  summary: 'Select or request verification in a local ward to connect with verified neighbours.',
};

const FALLBACK_USER: UserProfile = {
  id: 'guest',
  name: 'Guest Resident',
  handle: 'resident',
  bio: '',
  localityId: '',
  streetBlock: '',
  joinedDate: 'Recently',
  verifiedResident: false,
  membershipStatus: 'none',
  accountRole: 'resident',
  interests: [],
  email: '',
};

const NeighbourhoodContext = createContext<NeighbourhoodContextValue | null>(null);

function parseHashSection(): NavSection {
  const raw = window.location.hash.replace(/^#\/?/, '').trim().toLowerCase();
  const values = Object.values(NavSection) as string[];
  if (values.includes(raw)) {
    return raw as NavSection;
  }
  return NavSection.Home;
}

function loadUserSettings(uid: string | undefined): UserSettings {
  if (!uid) return INITIAL_SETTINGS;
  try {
    const raw = localStorage.getItem(`${SETTINGS_STORAGE_PREFIX}${uid}`);
    if (!raw) return INITIAL_SETTINGS;
    return { ...INITIAL_SETTINGS, ...(JSON.parse(raw) as Partial<UserSettings>) };
  } catch {
    return INITIAL_SETTINGS;
  }
}

function loadFollowedRepIds(uid: string | undefined): Set<string> {
  if (!uid) return new Set();
  try {
    const raw = localStorage.getItem(`${FOLLOW_STORAGE_PREFIX}${uid}`);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? new Set(arr.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

export const NeighbourhoodProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [localities, setLocalities] = useState<Locality[]>([]);
  const [activeLocalityId, setActiveLocalityId] = useState<string>('');
  const [memberships, setMemberships] = useState<MembershipRecord[]>([]);
  const [pendingMemberships, setPendingMemberships] = useState<MembershipRecord[]>([]);
  const [openReports, setOpenReports] = useState<ReportRecord[]>([]);
  const [allReports, setAllReports] = useState<ReportRecord[]>([]);
  const [adminUsers, setAdminUsers] = useState<UserProfile[]>([]);
  const [adminLocalities, setAdminLocalities] = useState<Locality[]>([]);
  const [platformActivity, setPlatformActivity] = useState<AdminActivityItem[]>([]);
  const [platformActivityCounts, setPlatformActivityCounts] = useState<{
    posts: number;
    issues: number;
    events: number;
  }>({ posts: 0, issues: 0, events: 0 });
  const [isLoadingAdminConsole, setIsLoadingAdminConsole] = useState<boolean>(false);

  const [rawPosts, setRawPosts] = useState<Post[]>([]);
  const [postCommentsMap, setPostCommentsMap] = useState<Map<string, PostComment[]>>(() => new Map());
  const [rawIssues, setRawIssues] = useState<CivicIssue[]>([]);
  const [issueCommentsMap, setIssueCommentsMap] = useState<Map<string, IssueComment[]>>(() => new Map());
  const [rawEvents, setRawEvents] = useState<LocalEvent[]>([]);
  const [eventVolunteers, setEventVolunteers] = useState<EventVolunteerSignup[]>([]);
  const [eventPledges, setEventPledges] = useState<EventPledgeRecord[]>([]);
  const [communities, setCommunities] = useState<CommunityGroup[]>([]);
  const [representatives, setRepresentatives] = useState<Representative[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [focusedTarget, setFocusedTarget] = useState<FocusedEntityTarget | null>(null);

  const [settings, setSettings] = useState<UserSettings>(INITIAL_SETTINGS);
  const [followedRepIds, setFollowedRepIds] = useState<Set<string>>(new Set());

  const [activeSection, setActiveSection] = useState<NavSection>(() => parseHashSection());
  const [exploreQuery, setExploreQuery] = useState<string>('');
  const [isLoadingFeed, setIsLoadingFeed] = useState<boolean>(false);
  const [isLoadingMorePosts, setIsLoadingMorePosts] = useState<boolean>(false);
  const [hasMorePosts, setHasMorePosts] = useState<boolean>(false);
  const lastPostDocRef = useRef<QueryDocumentSnapshot<DocumentData> | null>(null);
  const extraPostIdsRef = useRef<Set<string>>(new Set());
  const inFlightPostLocksRef = useRef<Set<string>>(new Set());
  const notifiedLikesRef = useRef<Set<string>>(new Set());
  const notifiedIssueSupportRef = useRef<Set<string>>(new Set());
  const focusedTimerRef = useRef<number | null>(null);
  const [composerOpenRequest, setComposerOpenRequest] = useState<number>(0);
  const [issueModalOpen, setIssueModalOpen] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 3400);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [settings.theme]);

  useEffect(() => {
    const onHashChange = () => setActiveSection(parseHashSection());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const [bootstrapError, setBootstrapError] = useState<Error | null>(null);
  if (bootstrapError) {
    throw bootstrapError;
  }

  // Auth listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      setFirebaseUser(fbUser);
      setAuthError(null);
      setBootstrapError(null);

      if (!fbUser) {
        setUserProfile(null);
        setMemberships([]);
        setPendingMemberships([]);
        setOpenReports([]);
        setAllReports([]);
        setAdminUsers([]);
        setAdminLocalities([]);
        setPlatformActivity([]);
        setPlatformActivityCounts({ posts: 0, issues: 0, events: 0 });
        setLocalities([]);
        setRawPosts([]);
        setPostCommentsMap(new Map());
        extraPostIdsRef.current.clear();
        setRawIssues([]);
        setIssueCommentsMap(new Map());
        setRawEvents([]);
        setEventVolunteers([]);
        setEventPledges([]);
        setCommunities([]);
        setRepresentatives([]);
        setNotifications([]);
        setFocusedTarget(null);
        setActiveLocalityId('');
        setSettings(INITIAL_SETTINGS);
        setProfileLoaded(true);
        setAuthReady(true);
        return;
      }

      setProfileLoaded(false);
      setSettings(loadUserSettings(fbUser.uid));
      setFollowedRepIds(loadFollowedRepIds(fbUser.uid));

      try {
        if (isBootstrapAdminEmail(fbUser.email)) {
          await seedInitialNeighbourhoodData(fbUser.uid);
        }

        const [locs, loadedProfile, loadedMemberships] = await Promise.all([
          fetchActiveLocalities(),
          fetchUserProfile(fbUser.uid),
          fetchUserMemberships(fbUser.uid),
        ]);

        setLocalities(locs);
        setUserProfile(loadedProfile);
        setMemberships(loadedMemberships);

        const initialLocId =
          loadedProfile?.localityId ||
          loadedMemberships.find((m) => m.status === 'approved')?.localityId ||
          locs[0]?.id ||
          '';
        setActiveLocalityId(initialLocId);
      } catch (error) {
        setBootstrapError(error instanceof Error ? error : new Error(String(error)));
      } finally {
        setProfileLoaded(true);
        setAuthReady(true);
      }
    });

    return () => unsubscribe();
  }, []);

  // Private notifications, profile, and membership listeners (strictly gated on authReady && uid)
  const signedInProfileId = userProfile?.id;
  useEffect(() => {
    const uid = firebaseUser?.uid;
    if (!authReady || !uid || !signedInProfileId) {
      setNotifications([]);
      return;
    }
    const unsubNotifs = subscribeNotifications(uid, setNotifications, (err) => setBootstrapError(err));
    const unsubProfile = subscribeUserProfile(
      uid,
      (liveProfile) => {
        if (liveProfile) {
          setUserProfile(liveProfile);
        }
      },
      (err) => setBootstrapError(err)
    );
    const unsubMemberships = subscribeUserMemberships(
      uid,
      setMemberships,
      (err) => setBootstrapError(err)
    );
    return () => {
      unsubNotifs();
      unsubProfile();
      unsubMemberships();
    };
  }, [authReady, firebaseUser?.uid, signedInProfileId]);

  const isAdmin = useMemo(() => {
    if (!firebaseUser) return false;
    return (
      isBootstrapAdminEmail(firebaseUser.email) ||
      userProfile?.accountRole === 'admin'
    );
  }, [firebaseUser, userProfile?.accountRole]);

  const isSuspended = useMemo(() => {
    if (!userProfile || isAdmin) return false;
    return Boolean(userProfile.suspended);
  }, [isAdmin, userProfile]);

  const activeLocality = useMemo(
    () => localities.find((l) => l.id === activeLocalityId) || localities[0] || FALLBACK_LOCALITY,
    [localities, activeLocalityId]
  );

  const activeMembershipRecord = useMemo(
    () => memberships.find((m) => m.localityId === activeLocalityId) || null,
    [memberships, activeLocalityId]
  );

  const activeMembershipStatus: MembershipStatus = useMemo(() => {
    if (isAdmin) return 'approved';
    if (activeMembershipRecord) return activeMembershipRecord.status;
    if (userProfile?.localityId === activeLocalityId) return userProfile.membershipStatus;
    return 'none';
  }, [activeLocalityId, activeMembershipRecord, isAdmin, userProfile]);

  const hasApprovedLocalityAccess = useMemo(() => {
    if (!authReady || !firebaseUser || !userProfile || isSuspended) return false;
    if (isAdmin && Boolean(activeLocalityId)) return true;
    return (
      activeMembershipStatus === 'approved' &&
      Boolean(activeLocalityId) &&
      userProfile.localityId === activeLocalityId &&
      userProfile.membershipStatus === 'approved'
    );
  }, [activeLocalityId, activeMembershipStatus, authReady, firebaseUser, isAdmin, isSuspended, userProfile]);

  const isAuthority = useMemo(() => {
    if (isAdmin) return true;
    if (isSuspended) return false;
    return (
      userProfile?.accountRole === 'representative' &&
      activeMembershipStatus === 'approved' &&
      userProfile.localityId === activeLocalityId
    );
  }, [activeLocalityId, activeMembershipStatus, isAdmin, isSuspended, userProfile]);

  // Ensure current user appears in privacy-safe localityMembers index for bulletin fan-out
  useEffect(() => {
    const uid = firebaseUser?.uid;
    if (!authReady || !uid || !hasApprovedLocalityAccess || !activeLocalityId || isSuspended) {
      return;
    }
    void ensureLocalityMemberIndex(uid, activeLocalityId);
  }, [activeLocalityId, authReady, firebaseUser?.uid, hasApprovedLocalityAccess, isSuspended]);

  const loadLocalityBundle = useCallback(async () => {
    const uid = firebaseUser?.uid;
    if (!uid || !userProfile || !hasApprovedLocalityAccess || !activeLocalityId) {
      setRawPosts([]);
      setPostCommentsMap(new Map());
      extraPostIdsRef.current.clear();
      setRawIssues([]);
      setIssueCommentsMap(new Map());
      setRawEvents([]);
      setEventVolunteers([]);
      setEventPledges([]);
      setCommunities([]);
      setRepresentatives([]);
      lastPostDocRef.current = null;
      setHasMorePosts(false);
      return;
    }

    setIsLoadingFeed(true);
    extraPostIdsRef.current.clear();
    try {
      const bundle = await fetchLocalityDataBundle(uid, activeLocalityId);
      setRawPosts(bundle.posts);
      const initialPostComments = new Map<string, PostComment[]>();
      bundle.posts.forEach((p) => {
        if (p.comments && p.comments.length > 0) {
          initialPostComments.set(p.id, p.comments);
        }
      });
      setPostCommentsMap(initialPostComments);
      lastPostDocRef.current = bundle.lastPostDoc;
      setHasMorePosts(bundle.hasMorePosts);
      setRawIssues(bundle.issues);
      const initialComments = new Map<string, IssueComment[]>();
      bundle.issues.forEach((issue) => {
        if (issue.comments && issue.comments.length > 0) {
          initialComments.set(issue.id, issue.comments);
        }
      });
      setIssueCommentsMap(initialComments);
      setRawEvents(bundle.events);
      setEventVolunteers(bundle.eventVolunteers);
      setEventPledges(bundle.eventPledges);
      setCommunities(bundle.communities);
      setRepresentatives(
        bundle.representatives.map((r) => ({
          ...r,
          following: followedRepIds.has(r.id),
        }))
      );

      if (isAdmin) {
        const [pending, reports] = await Promise.all([
          fetchPendingMembershipsForAdmin(),
          fetchOpenReportsForAdmin(),
        ]);
        setPendingMemberships(pending);
        setOpenReports(reports);
      }
    } finally {
      setIsLoadingFeed(false);
    }
  }, [activeLocalityId, firebaseUser?.uid, followedRepIds, hasApprovedLocalityAccess, isAdmin, userProfile]);

  useEffect(() => {
    void loadLocalityBundle().catch((error) => {
      setBootstrapError(error instanceof Error ? error : new Error(String(error)));
    });
  }, [loadLocalityBundle]);

  // Real-time listeners for Posts, Comments, Civic Issues, Events, Volunteers & Pledges
  useEffect(() => {
    const uid = firebaseUser?.uid;
    if (!authReady || !uid || !userProfile || !hasApprovedLocalityAccess || !activeLocalityId) {
      return;
    }
    const handleSubscriptionError = (err: Error) => {
      setBootstrapError(err);
    };
    const unsubPosts = subscribeLocalityPosts(
      uid,
      activeLocalityId,
      (livePosts) => {
        setRawPosts((prev) => {
          const liveIds = new Set(livePosts.map((p) => p.id));
          const prevMap = new Map(prev.map((p) => [p.id, p]));
          const mergedLive = livePosts.map((lp) => {
            const prevPost = prevMap.get(lp.id);
            return prevPost && prevPost.comments.length > 0 && lp.comments.length === 0
              ? { ...lp, comments: prevPost.comments }
              : lp;
          });
          const extras = prev.filter(
            (p) =>
              !liveIds.has(p.id) &&
              p.localityId === activeLocalityId &&
              extraPostIdsRef.current.has(p.id)
          );
          return [...mergedLive, ...extras].sort((a, b) => b.createdAtMs - a.createdAtMs);
        });
      },
      handleSubscriptionError
    );
    const unsubPostComments = subscribeLocalityComments(
      activeLocalityId,
      setPostCommentsMap,
      handleSubscriptionError
    );
    const unsubIssues = subscribeLocalityIssues(
      uid,
      activeLocalityId,
      setRawIssues,
      handleSubscriptionError
    );
    const unsubIssueComments = subscribeLocalityIssueComments(
      activeLocalityId,
      setIssueCommentsMap,
      handleSubscriptionError
    );
    const unsubEvents = subscribeLocalityEvents(
      uid,
      activeLocalityId,
      setRawEvents,
      handleSubscriptionError
    );
    const unsubVolunteers = subscribeLocalityEventVolunteers(
      activeLocalityId,
      setEventVolunteers,
      handleSubscriptionError
    );
    const unsubPledges = subscribeLocalityEventPledges(
      activeLocalityId,
      setEventPledges,
      handleSubscriptionError
    );
    return () => {
      unsubPosts();
      unsubPostComments();
      unsubIssues();
      unsubIssueComments();
      unsubEvents();
      unsubVolunteers();
      unsubPledges();
    };
  }, [activeLocalityId, authReady, firebaseUser?.uid, hasApprovedLocalityAccess, userProfile]);

  const posts = useMemo(
    () =>
      rawPosts.map((post) => {
        const liveComments = postCommentsMap.get(post.id);
        return {
          ...post,
          comments: liveComments ?? post.comments ?? [],
          commentsCount: liveComments ? liveComments.length : post.commentsCount ?? 0,
        };
      }),
    [postCommentsMap, rawPosts]
  );

  const issues = useMemo(
    () =>
      rawIssues.map((issue) => {
        const liveComments = issueCommentsMap.get(issue.id);
        return {
          ...issue,
          comments: liveComments ?? issue.comments ?? [],
          commentsCount: liveComments ? liveComments.length : issue.commentsCount ?? 0,
        };
      }),
    [issueCommentsMap, rawIssues]
  );

  const events = useMemo(() => {
    const volunteersByEvent = new Map<string, EventVolunteerSignup[]>();
    eventVolunteers.forEach((signup) => {
      const list = volunteersByEvent.get(signup.eventId) || [];
      list.push(signup);
      volunteersByEvent.set(signup.eventId, list);
    });

    const pledgesByEvent = new Map<string, EventPledgeRecord[]>();
    eventPledges.forEach((pledge) => {
      const list = pledgesByEvent.get(pledge.eventId) || [];
      list.push(pledge);
      pledgesByEvent.set(pledge.eventId, list);
    });

    return rawEvents.map((evt) => {
      const signups = volunteersByEvent.get(evt.id) || [];
      const pledges = pledgesByEvent.get(evt.id) || [];
      const pledgedTotal = pledges.reduce((sum, p) => sum + p.amount, 0);
      return {
        ...evt,
        volunteerSignups: signups,
        pledges,
        pledgedTotal,
      };
    });
  }, [eventPledges, eventVolunteers, rawEvents]);

  const loadMorePosts = useCallback(async () => {
    const uid = firebaseUser?.uid;
    const cursor = lastPostDocRef.current;
    if (!uid || !activeLocalityId || !hasApprovedLocalityAccess || !cursor || isLoadingMorePosts) {
      return;
    }
    setIsLoadingMorePosts(true);
    try {
      const nextPage = await fetchMoreLocalityPosts(uid, activeLocalityId, cursor);
      lastPostDocRef.current = nextPage.lastPostDoc;
      setHasMorePosts(nextPage.hasMorePosts);
      nextPage.posts.forEach((p) => {
        extraPostIdsRef.current.add(p.id);
      });
      setRawPosts((prev) => {
        const existingIds = new Set(prev.map((p) => p.id));
        const additions = nextPage.posts.filter((p) => !existingIds.has(p.id));
        return [...prev, ...additions].sort((a, b) => b.createdAtMs - a.createdAtMs);
      });
    } finally {
      setIsLoadingMorePosts(false);
    }
  }, [activeLocalityId, firebaseUser?.uid, hasApprovedLocalityAccess, isLoadingMorePosts]);

  const signInWithGoogle = useCallback(async () => {
    setIsSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unable to sign in with Google.';
      setAuthError(msg);
    } finally {
      setIsSigningIn(false);
    }
  }, []);

  const signOutAccount = useCallback(async () => {
    await signOut(auth);
    setActiveSection(NavSection.Home);
    window.location.hash = '#/home';
    showToast('Signed out of Neighbourhood');
  }, [showToast]);

  const completeOnboarding = useCallback(
    async (input: Omit<OnboardingProfileInput, 'uid'>) => {
      if (!firebaseUser) return;
      const created = await createUserProfileWithMembership({
        ...input,
        uid: firebaseUser.uid,
      });
      const updatedMemberships = await fetchUserMemberships(firebaseUser.uid);
      setUserProfile(created);
      setMemberships(updatedMemberships);
      setActiveLocalityId(created.localityId || localities[0]?.id || '');
      showToast(
        created.membershipStatus === 'approved'
          ? 'Welcome to Neighbourhood!'
          : 'Profile created. Residency verification request submitted.'
      );
    },
    [firebaseUser, localities, showToast]
  );

  const navigate = useCallback((section: NavSection) => {
    setActiveSection(section);
    window.location.hash = `#/${section}`;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const openExploreWithQuery = useCallback(
    (q: string) => {
      setExploreQuery(q);
      navigate(NavSection.Explore);
    },
    [navigate]
  );

  const activateLocality = useCallback(
    async (localityId: string, silent = false) => {
      if (!localityId || localityId === activeLocalityId) return;
      if (
        !isAdmin &&
        userProfile &&
        userProfile.accountRole === 'representative' &&
        localityId !== userProfile.localityId
      ) {
        if (!silent) {
          showToast('Verified representatives remain scoped to their assigned ward');
        }
        return;
      }

      const targetMembership = memberships.find((m) => m.localityId === localityId);
      if (
        !isAdmin &&
        userProfile &&
        userProfile.accountRole !== 'representative' &&
        targetMembership?.status === 'approved' &&
        userProfile.localityId !== localityId
      ) {
        try {
          const updated = await updateUserProfileDoc(
            userProfile.id,
            userProfile,
            { localityId },
            memberships
          );
          if (updated) {
            setUserProfile(updated);
          }
        } catch (err) {
          setBootstrapError(err instanceof Error ? err : new Error(String(err)));
          return;
        }
      }

      setActiveLocalityId(localityId);
      if (!silent) {
        const nextLoc = localities.find((l) => l.id === localityId);
        if (nextLoc) {
          showToast(`Switched view to ${nextLoc.name} (${nextLoc.wardCode})`);
        }
      }
    },
    [activeLocalityId, isAdmin, localities, memberships, showToast, userProfile]
  );

  const switchLocality = useCallback(
    (localityId: string) => {
      void activateLocality(localityId, false);
    },
    [activateLocality]
  );

  const requestLocalityVerification = useCallback(
    async (params: { localityId: string; streetBlock: string; verificationNote?: string }) => {
      if (!userProfile) return;
      await submitLocalityMembershipRequest({
        user: userProfile,
        localityId: params.localityId,
        streetBlock: params.streetBlock,
        verificationNote: params.verificationNote,
      });
      const [freshProfile, freshMemberships] = await Promise.all([
        fetchUserProfile(userProfile.id),
        fetchUserMemberships(userProfile.id),
      ]);
      if (freshProfile) setUserProfile(freshProfile);
      setMemberships(freshMemberships);
      setActiveLocalityId(params.localityId);
      showToast('Verification request submitted for administrator review');
    },
    [showToast, userProfile]
  );

  const reviewMembership = useCallback(
    async (
      membership: MembershipRecord,
      decision: 'approved' | 'rejected',
      note?: string,
      grantRole?: 'resident' | 'representative'
    ) => {
      if (!userProfile || !isAdmin) return;
      const locName =
        localities.find((l) => l.id === membership.localityId)?.name || membership.localityId;
      await reviewMembershipRequest({
        adminUid: userProfile.id,
        adminName: userProfile.name,
        membership,
        localityName: locName,
        decision,
        note,
        grantRole,
      });
      setPendingMemberships((prev) => prev.filter((m) => m.id !== membership.id));
      if (membership.userId === userProfile.id) {
        const freshMemberships = await fetchUserMemberships(userProfile.id);
        setMemberships(freshMemberships);
      }
      showToast(
        decision === 'approved'
          ? grantRole === 'representative'
            ? `Approved ${membership.userName} as Verified Representative in ${locName}`
            : `Approved ${membership.userName} for ${locName}`
          : `Updated verification status for ${membership.userName}`
      );
    },
    [isAdmin, localities, showToast, userProfile]
  );

  const submitReport = useCallback(
    async (params: {
      targetType: 'post' | 'comment' | 'issue';
      targetId: string;
      reason: string;
      details?: string;
    }) => {
      if (!userProfile || !hasApprovedLocalityAccess) return;
      await submitModerationReportDoc({
        localityId: activeLocalityId,
        reporterId: userProfile.id,
        targetType: params.targetType,
        targetId: params.targetId,
        reason: params.reason,
        details: params.details,
      });
      if (isAdmin) {
        const refreshed = await fetchOpenReportsForAdmin();
        setOpenReports(refreshed);
      }
      showToast('Report submitted to ward moderators');
    },
    [activeLocalityId, hasApprovedLocalityAccess, isAdmin, showToast, userProfile]
  );

  const reviewReport = useCallback(
    async (reportId: string, status: 'reviewed' | 'dismissed') => {
      if (!userProfile || !isAdmin) return;
      await reviewModerationReportAdmin({
        reportId,
        adminUid: userProfile.id,
        status,
      });
      setOpenReports((prev) => prev.filter((r) => r.id !== reportId));
      setAllReports((prev) =>
        prev.map((r) => (r.id === reportId ? { ...r, status, reviewedBy: userProfile.id } : r))
      );
      showToast(`Report marked as ${status}`);
    },
    [isAdmin, showToast, userProfile]
  );

  const loadAdminConsoleData = useCallback(async () => {
    if (!isAdmin) return;
    setIsLoadingAdminConsole(true);
    try {
      const [pending, reportsAll, usersAll, locsAll, activityRes] = await Promise.all([
        fetchPendingMembershipsForAdmin(),
        fetchAllReportsForAdmin(),
        fetchAllUsersForAdmin(),
        fetchAllLocalitiesForAdmin(),
        fetchPlatformActivityAdmin(),
      ]);
      setPendingMemberships(pending);
      setAllReports(reportsAll);
      setOpenReports(reportsAll.filter((r) => r.status === 'open'));
      setAdminUsers(usersAll);
      setAdminLocalities(locsAll);
      setPlatformActivity(activityRes.items);
      setPlatformActivityCounts(activityRes.counts);
    } finally {
      setIsLoadingAdminConsole(false);
    }
  }, [isAdmin]);

  const assignRepresentativeRole = useCallback(
    async (params: {
      targetUser: UserProfile;
      nextRole: 'resident' | 'representative';
      localityId: string;
      officialTitle?: string;
      department?: string;
    }) => {
      if (!userProfile || !isAdmin) return;
      const locName =
        adminLocalities.find((l) => l.id === params.localityId)?.name ||
        localities.find((l) => l.id === params.localityId)?.name ||
        params.localityId;

      await assignUserRoleAndLocalityAdmin({
        adminUid: userProfile.id,
        adminName: userProfile.name,
        targetUser: params.targetUser,
        nextRole: params.nextRole,
        localityId: params.localityId,
        localityName: locName,
        officialTitle: params.officialTitle,
        department: params.department,
      });

      setAdminUsers((prev) =>
        prev.map((u) =>
          u.id === params.targetUser.id
            ? {
                ...u,
                accountRole: params.nextRole,
                localityId: params.localityId,
                membershipStatus: 'approved',
                verifiedResident: true,
                officialTitle:
                  params.nextRole === 'representative'
                    ? params.officialTitle?.trim() || 'Verified Ward Representative'
                    : undefined,
              }
            : u
        )
      );
      await loadLocalityBundle();
      showToast(
        params.nextRole === 'representative'
          ? `Verified ${params.targetUser.name} as Representative for ${locName}`
          : `Updated ${params.targetUser.name} to Resident in ${locName}`
      );
    },
    [adminLocalities, isAdmin, loadLocalityBundle, localities, showToast, userProfile]
  );

  const toggleUserSuspension = useCallback(
    async (params: { targetUser: UserProfile; suspended: boolean; reason?: string }) => {
      if (!userProfile || !isAdmin) return;
      if (params.targetUser.accountRole === 'admin' || params.targetUser.id === userProfile.id) {
        showToast('Administrator accounts cannot be suspended');
        return;
      }
      await setUserSuspensionAdmin({
        targetUserId: params.targetUser.id,
        suspended: params.suspended,
        reason: params.reason,
      });
      setAdminUsers((prev) =>
        prev.map((u) =>
          u.id === params.targetUser.id
            ? {
                ...u,
                suspended: params.suspended,
                suspensionReason: params.suspended
                  ? params.reason?.trim() || 'Account suspended by platform administrator.'
                  : undefined,
              }
            : u
        )
      );
      showToast(
        params.suspended
          ? `Suspended account for ${params.targetUser.name}`
          : `Reinstated account for ${params.targetUser.name}`
      );
    },
    [isAdmin, showToast, userProfile]
  );

  const createLocalityRecord = useCallback(
    async (input: LocalityMutationInput) => {
      if (!isAdmin) return;
      await createLocalityAdmin(input);
      const [activeLocs, allLocs] = await Promise.all([
        fetchActiveLocalities(),
        fetchAllLocalitiesForAdmin(),
      ]);
      setLocalities(activeLocs);
      setAdminLocalities(allLocs);
      showToast(`Created locality ${input.name.trim()}`);
    },
    [isAdmin, showToast]
  );

  const updateLocalityRecord = useCallback(
    async (localityId: string, input: Omit<LocalityMutationInput, 'localityId'>) => {
      if (!isAdmin) return;
      await updateLocalityAdmin(localityId, input);
      const [activeLocs, allLocs] = await Promise.all([
        fetchActiveLocalities(),
        fetchAllLocalitiesForAdmin(),
      ]);
      setLocalities(activeLocs);
      setAdminLocalities(allLocs);
      showToast(`Updated locality ${input.name.trim()}`);
    },
    [isAdmin, showToast]
  );

  const moderateReportAndDeleteContent = useCallback(
    async (report: ReportRecord) => {
      if (!userProfile || !isAdmin) return;
      await moderateDeleteReportedContentAdmin({
        report,
        adminUid: userProfile.id,
      });
      setOpenReports((prev) => prev.filter((r) => r.id !== report.id));
      setAllReports((prev) =>
        prev.map((r) =>
          r.id === report.id ? { ...r, status: 'reviewed', reviewedBy: userProfile.id } : r
        )
      );
      if (report.targetType === 'post') {
        extraPostIdsRef.current.delete(report.targetId);
        setRawPosts((prev) => prev.filter((p) => p.id !== report.targetId));
      } else if (report.targetType === 'issue') {
        setRawIssues((prev) => prev.filter((i) => i.id !== report.targetId));
      } else {
        setPostCommentsMap((prev) => {
          const next = new Map(prev);
          next.forEach((list, pid) => {
            next.set(
              pid,
              list.filter((c) => c.id !== report.targetId)
            );
          });
          return next;
        });
      }
      showToast('Reported content removed and report closed');
    },
    [isAdmin, showToast, userProfile]
  );

  const updateIssueStatus = useCallback(
    async (
      issue: CivicIssue,
      nextStatus: IssueStatus,
      officialNote: string,
      assignedDepartment?: string
    ) => {
      if (!userProfile || !isAuthority) return;
      const actorTitle = isAdmin
        ? 'Ward Administrator'
        : userProfile.officialTitle || 'Verified Representative';
      await updateIssueStatusAuthority({
        issue,
        nextStatus,
        officialNote,
        assignedDepartment,
        actorUid: userProfile.id,
        actorName: `${userProfile.name} · ${actorTitle}`,
        actorAvatarUrl: userProfile.avatarUrl,
      });
      showToast(`Issue #${issue.referenceCode} updated to ${nextStatus}`);
    },
    [isAdmin, isAuthority, showToast, userProfile]
  );

  const seedWardDirectory = useCallback(async () => {
    if (!firebaseUser || !isAdmin) return;
    const seeded = await seedInitialNeighbourhoodData(firebaseUser.uid);
    const [locs, allLocs] = await Promise.all([
      fetchActiveLocalities(),
      fetchAllLocalitiesForAdmin(),
    ]);
    setLocalities(locs);
    setAdminLocalities(allLocs);
    if (!activeLocalityId && locs[0]) {
      setActiveLocalityId(locs[0].id);
    }
    showToast(seeded ? 'Ward directory and sample civic records initialized' : 'Ward directory already initialized');
  }, [activeLocalityId, firebaseUser, isAdmin, showToast]);

  const updateUserProfile = useCallback(
    async (patch: Partial<UserProfile>) => {
      if (!userProfile) return;
      const updated = await updateUserProfileDoc(
        userProfile.id,
        userProfile,
        {
          name: patch.name,
          bio: patch.bio,
          streetBlock: patch.streetBlock,
          localityId: patch.localityId,
          interests: patch.interests,
          avatarUrl: patch.avatarUrl,
        },
        memberships
      );
      if (updated) {
        setUserProfile(updated);
      }
      showToast('Profile details saved');
    },
    [memberships, showToast, userProfile]
  );

  const updateSettings = useCallback(
    (patch: Partial<UserSettings>) => {
      setSettings((prev) => {
        const next = { ...prev, ...patch };
        if (firebaseUser?.uid) {
          try {
            localStorage.setItem(`${SETTINGS_STORAGE_PREFIX}${firebaseUser.uid}`, JSON.stringify(next));
          } catch {
            // Ignore local storage quota errors
          }
        }
        return next;
      });
      showToast('Preferences updated');
    },
    [firebaseUser?.uid, showToast]
  );

  const followedTopics = useMemo(() => userProfile?.interests || [], [userProfile?.interests]);

  const toggleFollowTopic = useCallback(
    async (topic: string) => {
      if (!userProfile) return;
      const cleanTopic = topic.replace(/^#/, '').trim();
      if (!cleanTopic) return;

      const exists = followedTopics.some((t) => t.toLowerCase() === cleanTopic.toLowerCase());
      if (!exists && followedTopics.length >= 10) {
        showToast('You can follow up to 10 topics at once');
        return;
      }

      const nextInterests = exists
        ? followedTopics.filter((t) => t.toLowerCase() !== cleanTopic.toLowerCase())
        : [...followedTopics, cleanTopic];

      setUserProfile((prev) => (prev ? { ...prev, interests: nextInterests } : prev));
      try {
        const saved = await updateUserInterestsDoc(userProfile.id, nextInterests);
        setUserProfile((prev) => (prev ? { ...prev, interests: saved } : prev));
        showToast(exists ? `Unfollowed #${cleanTopic}` : `Following #${cleanTopic}`);
      } catch {
        setUserProfile((prev) => (prev ? { ...prev, interests: followedTopics } : prev));
        showToast('Unable to update followed topics');
      }
    },
    [followedTopics, showToast, userProfile]
  );

  const createPost = useCallback(
    async (input: NewPostInput) => {
      if (!userProfile || !hasApprovedLocalityAccess) {
        showToast('Verified locality membership is required to post');
        return;
      }
      const cleanTags = Array.from(
        new Set(
          (input.topicTags || [])
            .map((t) => t.replace(/^#/, '').trim().slice(0, 40))
            .filter(Boolean)
        )
      ).slice(0, 10);

      const postId = await createPostDoc({
        user: userProfile,
        locality: activeLocality,
        category: input.category,
        content: input.content,
        locationTag: input.locationTag,
        imageUrl: input.imageUrl,
        imageAlt: input.imageAlt,
        topicTags: cleanTags,
      });

      const effectiveCategory =
        !isAuthority &&
        (input.category === PostCategory.CriticalAlert ||
          input.category === PostCategory.OfficialAnnouncement)
          ? PostCategory.CommunityUpdate
          : input.category;

      const now = Date.now();
      const authorRole = isAdmin
        ? 'Ward Administrator'
        : isAuthority
          ? userProfile.officialTitle || 'Verified Representative'
          : 'Verified Resident';
      const optimisticPost: Post = {
        id: postId,
        localityId: activeLocality.id,
        authorId: userProfile.id,
        authorName: userProfile.name,
        authorHandle: userProfile.handle,
        authorRole,
        authorVerified: isAuthority,
        authorAvatarUrl: userProfile.avatarUrl,
        category: effectiveCategory,
        content: input.content.trim(),
        timestamp: 'Just now',
        createdAtMs: now,
        updatedAtMs: now,
        locationTag: input.locationTag?.trim() || `${activeLocality.name} ${activeLocality.wardCode}`,
        imageUrl: input.imageUrl,
        imageAlt: input.imageAlt || 'Resident community post attachment',
        likes: 0,
        likedByMe: false,
        bookmarks: 0,
        bookmarkedByMe: false,
        shares: 0,
        commentsCount: 0,
        comments: [],
        topicTags: cleanTags,
      };

      setRawPosts((prev) =>
        prev.some((p) => p.id === postId) ? prev : [optimisticPost, ...prev]
      );
      showToast('Published to your neighbourhood feed');

      if (
        effectiveCategory === PostCategory.OfficialAnnouncement ||
        effectiveCategory === PostCategory.CriticalAlert
      ) {
        void notifyLocalityBulletin({
          postId,
          localityId: activeLocality.id,
          localityName: activeLocality.name,
          category: effectiveCategory,
          content: input.content,
          actor: userProfile,
        });
      }
    },
    [activeLocality, hasApprovedLocalityAccess, isAdmin, isAuthority, showToast, userProfile]
  );

  const updatePost = useCallback(
    async (postId: string, patch: UpdatePostInput) => {
      if (!userProfile || !hasApprovedLocalityAccess) return;
      const target = posts.find((p) => p.id === postId);
      if (!target) return;
      if (target.authorId !== userProfile.id && !isAdmin) {
        showToast('Only the post author or an administrator can edit this post');
        return;
      }

      const cleanTags = Array.from(
        new Set(
          (patch.topicTags || [])
            .map((t) => t.replace(/^#/, '').trim().slice(0, 40))
            .filter(Boolean)
        )
      ).slice(0, 10);

      await updatePostDoc({
        postId,
        isAuthority,
        currentCategory: target.category,
        content: patch.content,
        category: patch.category,
        locationTag: patch.locationTag,
        topicTags: cleanTags,
        imageUrl: patch.imageUrl,
        imageAlt: patch.imageAlt,
      });

      const nextCategory =
        isAuthority ||
        patch.category === target.category ||
        patch.category === PostCategory.CommunityUpdate ||
        patch.category === PostCategory.Discussion
          ? patch.category
          : target.category;

      setRawPosts((prev) =>
        prev.map((p) =>
          p.id === postId
            ? {
                ...p,
                content: patch.content.trim(),
                category: nextCategory,
                locationTag:
                  patch.locationTag !== undefined
                    ? patch.locationTag.trim() || undefined
                    : p.locationTag,
                topicTags: cleanTags,
                imageUrl:
                  patch.imageUrl === null
                    ? undefined
                    : patch.imageUrl !== undefined
                      ? patch.imageUrl
                      : p.imageUrl,
                imageAlt:
                  patch.imageUrl === null
                    ? undefined
                    : patch.imageAlt !== undefined
                      ? patch.imageAlt || undefined
                      : p.imageAlt,
                updatedAtMs: Date.now(),
              }
            : p
        )
      );
      showToast('Post updated');

      if (
        nextCategory !== target.category &&
        (nextCategory === PostCategory.OfficialAnnouncement ||
          nextCategory === PostCategory.CriticalAlert)
      ) {
        const targetLocality =
          localities.find((l) => l.id === target.localityId) || activeLocality;
        void notifyLocalityBulletin({
          postId,
          localityId: target.localityId,
          localityName: targetLocality.name,
          category: nextCategory,
          content: patch.content,
          actor: userProfile,
        });
      }
    },
    [activeLocality, hasApprovedLocalityAccess, isAdmin, isAuthority, localities, posts, showToast, userProfile]
  );

  const deletePost = useCallback(
    async (postId: string) => {
      if (!userProfile || !hasApprovedLocalityAccess) return;
      const target = posts.find((p) => p.id === postId);
      if (!target) return;
      if (target.authorId !== userProfile.id && !isAdmin) {
        showToast('Only the post author or an authorized moderator can delete this post');
        return;
      }

      await deletePostDoc(postId);
      extraPostIdsRef.current.delete(postId);
      setRawPosts((prev) => prev.filter((p) => p.id !== postId));
      showToast('Post deleted');
    },
    [hasApprovedLocalityAccess, isAdmin, posts, showToast, userProfile]
  );

  const togglePinPost = useCallback(
    async (postId: string) => {
      if (!userProfile || !isAuthority) return;
      const target = posts.find((p) => p.id === postId);
      if (!target) return;
      const nextPinned = !Boolean(target.pinned);
      await togglePostPinAdmin(postId, nextPinned);
      setRawPosts((prev) =>
        prev.map((p) => (p.id === postId ? { ...p, pinned: nextPinned } : p))
      );
      showToast(nextPinned ? 'Announcement pinned to top of feed' : 'Announcement unpinned');
    },
    [isAuthority, posts, showToast, userProfile]
  );

  const toggleLikePost = useCallback(
    async (postId: string) => {
      if (!userProfile || !hasApprovedLocalityAccess) return;
      const lockKey = `like:${postId}`;
      if (inFlightPostLocksRef.current.has(lockKey)) return;

      const target = posts.find((p) => p.id === postId);
      if (!target) return;

      const prevLiked = target.likedByMe;
      const prevLikes = target.likes;
      const nextLiked = !prevLiked;
      const nextLikes = nextLiked ? prevLikes + 1 : Math.max(0, prevLikes - 1);

      inFlightPostLocksRef.current.add(lockKey);
      setRawPosts((prev) =>
        prev.map((p) => (p.id === postId ? { ...p, likedByMe: nextLiked, likes: nextLikes } : p))
      );

      try {
        const authoritative = await togglePostLikeTransaction({
          postId,
          uid: userProfile.id,
        });
        setRawPosts((prev) =>
          prev.map((p) =>
            p.id === postId
              ? { ...p, likedByMe: authoritative.liked, likes: authoritative.likesCount }
              : p
          )
        );
        if (authoritative.liked && !notifiedLikesRef.current.has(postId)) {
          notifiedLikesRef.current.add(postId);
          void notifyPostLike({ post: target, actor: userProfile });
        }
      } catch (err) {
        setRawPosts((prev) =>
          prev.map((p) => (p.id === postId ? { ...p, likedByMe: prevLiked, likes: prevLikes } : p))
        );
        throw err;
      } finally {
        inFlightPostLocksRef.current.delete(lockKey);
      }
    },
    [hasApprovedLocalityAccess, posts, userProfile]
  );

  const toggleBookmarkPost = useCallback(
    async (postId: string) => {
      if (!userProfile || !hasApprovedLocalityAccess) return;
      const lockKey = `bm:${postId}`;
      if (inFlightPostLocksRef.current.has(lockKey)) return;

      const target = posts.find((p) => p.id === postId);
      if (!target) return;

      const prevBookmarked = target.bookmarkedByMe;
      const prevBookmarks = target.bookmarks;
      const nextBookmarked = !prevBookmarked;
      const nextBookmarks = nextBookmarked
        ? prevBookmarks + 1
        : Math.max(0, prevBookmarks - 1);

      inFlightPostLocksRef.current.add(lockKey);
      setRawPosts((prev) =>
        prev.map((p) =>
          p.id === postId
            ? { ...p, bookmarkedByMe: nextBookmarked, bookmarks: nextBookmarks }
            : p
        )
      );
      showToast(prevBookmarked ? 'Removed from saved posts' : 'Saved to your bookmarks');

      try {
        const authoritative = await togglePostBookmarkTransaction({
          postId,
          uid: userProfile.id,
        });
        setRawPosts((prev) =>
          prev.map((p) =>
            p.id === postId
              ? {
                  ...p,
                  bookmarkedByMe: authoritative.bookmarked,
                  bookmarks: authoritative.bookmarksCount,
                }
              : p
          )
        );
      } catch (err) {
        setRawPosts((prev) =>
          prev.map((p) =>
            p.id === postId
              ? { ...p, bookmarkedByMe: prevBookmarked, bookmarks: prevBookmarks }
              : p
          )
        );
        throw err;
      } finally {
        inFlightPostLocksRef.current.delete(lockKey);
      }
    },
    [hasApprovedLocalityAccess, posts, showToast, userProfile]
  );

  const sharePost = useCallback(
    async (postId: string) => {
      if (!userProfile || !hasApprovedLocalityAccess) return;
      setRawPosts((prev) =>
        prev.map((p) => (p.id === postId ? { ...p, shares: p.shares + 1 } : p))
      );
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard
          .writeText(`${window.location.origin}/#/home?post=${postId}`)
          .catch(() => {});
      }
      showToast('Post link copied to clipboard');
      await incrementPostSharesDoc(postId);
    },
    [hasApprovedLocalityAccess, showToast, userProfile]
  );

  const addCommentToPost = useCallback(
    async (
      postId: string,
      content: string,
      replyTo?: { commentId: string; authorId: string; authorName: string }
    ) => {
      const trimmed = content.trim();
      if (!trimmed || !userProfile || !hasApprovedLocalityAccess) return;

      const targetPost = posts.find((p) => p.id === postId);

      const { commentId, commentsCount } = await addCommentTransaction({
        postId,
        localityId: activeLocalityId,
        user: userProfile,
        content: trimmed,
        replyTo,
      });

      const newComment: PostComment = {
        id: commentId,
        postId,
        localityId: activeLocalityId,
        authorId: userProfile.id,
        authorName: userProfile.name,
        authorHandle: userProfile.handle,
        authorRole: isAdmin
          ? 'Ward Administrator'
          : isAuthority
            ? userProfile.officialTitle || 'Verified Representative'
            : undefined,
        authorVerified: isAuthority,
        authorAvatarUrl: userProfile.avatarUrl,
        content: trimmed,
        timestamp: 'Just now',
        createdAtMs: Date.now(),
        replyToCommentId: replyTo?.commentId,
        replyToAuthorId: replyTo?.authorId,
        replyToAuthorName: replyTo?.authorName,
      };

      setPostCommentsMap((prev) => {
        const next = new Map(prev);
        const existing = next.get(postId) || [];
        if (!existing.some((c) => c.id === commentId)) {
          next.set(postId, [...existing, newComment]);
        }
        return next;
      });
      setRawPosts((prev) =>
        prev.map((p) => (p.id === postId ? { ...p, commentsCount } : p))
      );
      showToast(replyTo ? `Replied to ${replyTo.authorName}` : 'Reply posted');

      if (targetPost) {
        void notifyPostComments({
          post: targetPost,
          commentId,
          content: trimmed,
          actor: userProfile,
          replyTo,
        });
      }
    },
    [activeLocalityId, hasApprovedLocalityAccess, isAdmin, isAuthority, posts, showToast, userProfile]
  );

  const deleteCommentFromPost = useCallback(
    async (postId: string, commentId: string) => {
      if (!userProfile || !hasApprovedLocalityAccess) return;
      const targetPost = posts.find((p) => p.id === postId);
      const targetComment = targetPost?.comments.find((c) => c.id === commentId);
      if (!targetPost || !targetComment) return;
      if (targetComment.authorId !== userProfile.id && !isAdmin) {
        showToast('You can only delete your own comments');
        return;
      }

      const { commentsCount } = await deleteCommentTransaction({ postId, commentId });
      setPostCommentsMap((prev) => {
        const next = new Map(prev);
        next.set(
          postId,
          (next.get(postId) || []).filter((c) => c.id !== commentId)
        );
        return next;
      });
      setRawPosts((prev) =>
        prev.map((p) => (p.id === postId ? { ...p, commentsCount } : p))
      );
      showToast('Comment deleted');
    },
    [hasApprovedLocalityAccess, isAdmin, posts, showToast, userProfile]
  );

  const createCivicIssue = useCallback(
    async (input: NewIssueInput) => {
      if (!userProfile || !hasApprovedLocalityAccess) return;
      const prefix = activeLocality.name.slice(0, 3).toUpperCase() || 'WRD';
      const num = 420 + issues.length + Math.floor(Math.random() * 50);
      const referenceCode = `${prefix}-${num}`;

      await createIssueBatch({
        user: userProfile,
        locality: activeLocality,
        referenceCode,
        title: input.title,
        description: input.description,
        category: input.category,
        location: input.location,
        coordinates: input.coordinates,
        imageUrl: input.imageUrl,
      });

      showToast(`Submitted civic report #${referenceCode}`);
    },
    [activeLocality, hasApprovedLocalityAccess, issues.length, showToast, userProfile]
  );

  const toggleUpvoteIssue = useCallback(
    async (issueId: string) => {
      if (!userProfile || !hasApprovedLocalityAccess) return;
      const lockKey = `issue-support:${issueId}`;
      if (inFlightPostLocksRef.current.has(lockKey)) return;

      const target = rawIssues.find((i) => i.id === issueId);
      if (!target) return;
      if (target.status === IssueStatus.Resolved) {
        showToast('Resolved issues cannot be modified');
        return;
      }

      const prevSupported = target.upvotedByMe;
      const prevUpvotes = target.upvotes;
      const nextSupported = !prevSupported;
      const nextUpvotes = nextSupported ? prevUpvotes + 1 : Math.max(0, prevUpvotes - 1);

      inFlightPostLocksRef.current.add(lockKey);
      setRawIssues((prev) =>
        prev.map((i) =>
          i.id === issueId ? { ...i, upvotedByMe: nextSupported, upvotes: nextUpvotes } : i
        )
      );

      try {
        const authoritative = await toggleIssueSupportTransaction({
          issueId,
          uid: userProfile.id,
        });
        setRawIssues((prev) =>
          prev.map((i) =>
            i.id === issueId
              ? { ...i, upvotedByMe: authoritative.supported, upvotes: authoritative.upvotes }
              : i
          )
        );
        if (authoritative.supported && !notifiedIssueSupportRef.current.has(issueId)) {
          notifiedIssueSupportRef.current.add(issueId);
          void notifyCivicIssueSupport({ issue: target, actor: userProfile });
        }
      } catch (err) {
        setRawIssues((prev) =>
          prev.map((i) =>
            i.id === issueId ? { ...i, upvotedByMe: prevSupported, upvotes: prevUpvotes } : i
          )
        );
        showToast('Unable to update issue support');
        throw err;
      } finally {
        inFlightPostLocksRef.current.delete(lockKey);
      }
    },
    [hasApprovedLocalityAccess, rawIssues, showToast, userProfile]
  );

  const addCommentToIssue = useCallback(
    async (issueId: string, content: string) => {
      const trimmed = content.trim();
      if (!trimmed || !userProfile || !hasApprovedLocalityAccess) return;

      const { commentId, commentsCount } = await addIssueCommentTransaction({
        issueId,
        localityId: activeLocalityId,
        user: userProfile,
        content: trimmed,
      });

      const newComment: IssueComment = {
        id: commentId,
        issueId,
        localityId: activeLocalityId,
        authorId: userProfile.id,
        authorName: userProfile.name,
        authorHandle: userProfile.handle,
        authorRole: isAdmin
          ? 'Ward Administrator'
          : isAuthority
            ? userProfile.officialTitle || 'Verified Representative'
            : undefined,
        authorVerified: isAuthority,
        authorAvatarUrl: userProfile.avatarUrl,
        content: trimmed,
        timestamp: 'Just now',
        createdAtMs: Date.now(),
      };

      setIssueCommentsMap((prev) => {
        const next = new Map(prev);
        const existing = next.get(issueId) || [];
        if (!existing.some((c) => c.id === commentId)) {
          next.set(issueId, [...existing, newComment]);
        }
        return next;
      });
      setRawIssues((prev) =>
        prev.map((i) => (i.id === issueId ? { ...i, commentsCount } : i))
      );
      showToast('Comment added to civic issue');
    },
    [activeLocalityId, hasApprovedLocalityAccess, isAdmin, isAuthority, showToast, userProfile]
  );

  const deleteCommentFromIssue = useCallback(
    async (issueId: string, commentId: string) => {
      if (!userProfile || !hasApprovedLocalityAccess) return;
      const existingList = issueCommentsMap.get(issueId) || [];
      const targetComment = existingList.find((c) => c.id === commentId);
      if (!targetComment) return;
      if (targetComment.authorId !== userProfile.id && !isAdmin) {
        showToast('You can only delete your own comments');
        return;
      }

      const { commentsCount } = await deleteIssueCommentTransaction({ issueId, commentId });
      setIssueCommentsMap((prev) => {
        const next = new Map(prev);
        next.set(
          issueId,
          (next.get(issueId) || []).filter((c) => c.id !== commentId)
        );
        return next;
      });
      setRawIssues((prev) =>
        prev.map((i) => (i.id === issueId ? { ...i, commentsCount } : i))
      );
      showToast('Comment deleted');
    },
    [hasApprovedLocalityAccess, isAdmin, issueCommentsMap, showToast, userProfile]
  );

  const toggleEventRegistration = useCallback(
    async (eventId: string) => {
      if (!userProfile || !hasApprovedLocalityAccess) return;
      const lockKey = `event-rsvp:${eventId}`;
      if (inFlightPostLocksRef.current.has(lockKey)) return;

      const target = rawEvents.find((e) => e.id === eventId);
      if (!target) return;

      if (!target.registeredByMe && isRegistrationDeadlinePassed(target)) {
        showToast('Registration is closed for this event');
        return;
      }

      if (!target.registeredByMe && target.attendeesCount >= target.capacity) {
        showToast('This event has reached full capacity');
        return;
      }

      const prevRegistered = target.registeredByMe;
      const prevCount = target.attendeesCount;
      const nextRegistered = !prevRegistered;
      const nextCount = nextRegistered ? prevCount + 1 : Math.max(0, prevCount - 1);

      inFlightPostLocksRef.current.add(lockKey);
      setRawEvents((prev) =>
        prev.map((evt) =>
          evt.id === eventId
            ? { ...evt, registeredByMe: nextRegistered, attendeesCount: nextCount }
            : evt
        )
      );

      try {
        const authoritative = await toggleEventRsvpTransaction({
          eventId,
          uid: userProfile.id,
        });
        setRawEvents((prev) =>
          prev.map((evt) =>
            evt.id === eventId
              ? {
                  ...evt,
                  registeredByMe: authoritative.registered,
                  attendeesCount: authoritative.attendeesCount,
                }
              : evt
          )
        );
        showToast(
          authoritative.registered
            ? `Registration confirmed for ${target.title}`
            : `Registration canceled for ${target.title}`
        );
        if (authoritative.registered) {
          void notifyEventRegistrationConfirmed({ event: { ...target }, actor: userProfile });
        }
      } catch (err) {
        setRawEvents((prev) =>
          prev.map((evt) =>
            evt.id === eventId
              ? { ...evt, registeredByMe: prevRegistered, attendeesCount: prevCount }
              : evt
          )
        );
        showToast('Unable to update event registration');
        throw err;
      } finally {
        inFlightPostLocksRef.current.delete(lockKey);
      }
    },
    [hasApprovedLocalityAccess, rawEvents, showToast, userProfile]
  );

  const createLocalEvent = useCallback(
    async (input: NewEventInput) => {
      if (!userProfile || !hasApprovedLocalityAccess) {
        showToast('Verified locality membership is required to publish events');
        return;
      }
      await createEventBatch({
        user: userProfile,
        localityId: activeLocalityId,
        title: input.title,
        description: input.description,
        category: input.category,
        eventDate: input.eventDate,
        startTime: input.startTime,
        endTime: input.endTime,
        venue: input.venue,
        location: input.location,
        organizerContact: input.organizerContact,
        capacity: input.capacity,
        registrationDeadline: input.registrationDeadline,
        isPaid: input.isPaid,
        ticketPriceLabel: input.ticketPriceLabel,
        imageUrl: input.imageUrl,
        imageAlt: input.imageAlt,
        volunteerRoles: input.volunteerRoles,
        fundraising: input.fundraising,
      });
      showToast(`Published event "${input.title.trim()}"`);
    },
    [activeLocalityId, hasApprovedLocalityAccess, showToast, userProfile]
  );

  const updateLocalEvent = useCallback(
    async (
      eventId: string,
      patch: Omit<UpdateEventPayload, 'eventId' | 'localityId' | 'currentAttendeesCount' | 'actor'>
    ) => {
      if (!userProfile || !hasApprovedLocalityAccess) return;
      const target = rawEvents.find((e) => e.id === eventId);
      if (!target) return;
      if (target.organizerId !== userProfile.id && !isAdmin) {
        showToast('Only the event organiser or an administrator can edit this event');
        return;
      }
      await updateEventDoc({
        ...patch,
        eventId,
        localityId: target.localityId,
        currentAttendeesCount: target.attendeesCount,
        actor: userProfile,
      });
      showToast('Event updated and registered attendees notified');
    },
    [hasApprovedLocalityAccess, isAdmin, rawEvents, showToast, userProfile]
  );

  const signUpForVolunteerRole = useCallback(
    async (eventId: string, role: VolunteerRole, note?: string) => {
      if (!userProfile || !hasApprovedLocalityAccess) return;
      const targetEvent = events.find((e) => e.id === eventId);
      if (!targetEvent) return;
      const existingForRole = (targetEvent.volunteerSignups || []).filter(
        (s) => s.roleId === role.id
      );
      if (existingForRole.some((s) => s.userId === userProfile.id)) {
        showToast(`You are already signed up as ${role.title}`);
        return;
      }
      if (existingForRole.length >= role.spotsTotal) {
        showToast(`All volunteer spots for ${role.title} are filled`);
        return;
      }
      await signUpEventVolunteerDoc({
        eventId,
        localityId: activeLocalityId,
        role,
        user: userProfile,
        note,
      });
      showToast(`Signed up to volunteer: ${role.title}`);
    },
    [activeLocalityId, events, hasApprovedLocalityAccess, showToast, userProfile]
  );

  const withdrawVolunteerRole = useCallback(
    async (signupId: string) => {
      if (!userProfile || !hasApprovedLocalityAccess) return;
      await withdrawEventVolunteerDoc(signupId);
      showToast('Withdrew from volunteer shift');
    },
    [hasApprovedLocalityAccess, showToast, userProfile]
  );

  const submitEventPledge = useCallback(
    async (eventId: string, amount: number, note?: string) => {
      if (!userProfile || !hasApprovedLocalityAccess) return;
      if (!Number.isFinite(amount) || amount <= 0) return;
      await createEventPledgeDoc({
        eventId,
        localityId: activeLocalityId,
        user: userProfile,
        amount,
        note,
      });
      showToast(`Recorded community pledge of $${Math.round(amount).toLocaleString()} (offline)`);
    },
    [activeLocalityId, hasApprovedLocalityAccess, showToast, userProfile]
  );

  const removeEventPledge = useCallback(
    async (pledgeId: string) => {
      if (!userProfile || !hasApprovedLocalityAccess) return;
      await deleteEventPledgeDoc(pledgeId);
      showToast('Removed fundraising pledge');
    },
    [hasApprovedLocalityAccess, showToast, userProfile]
  );

  const toggleJoinCommunity = useCallback(
    async (communityId: string) => {
      if (!userProfile || !hasApprovedLocalityAccess) return;
      const target = communities.find((c) => c.id === communityId);
      if (!target) return;

      const nextJoined = !target.joinedByMe;
      const nextCount = nextJoined ? target.membersCount + 1 : Math.max(0, target.membersCount - 1);

      setCommunities((prev) =>
        prev.map((comm) =>
          comm.id === communityId
            ? { ...comm, joinedByMe: nextJoined, membersCount: nextCount }
            : comm
        )
      );
      showToast(target.joinedByMe ? `Left ${target.name}` : `Joined ${target.name}`);

      await toggleTopicJoinBatch({
        topicId: communityId,
        uid: userProfile.id,
        currentlyJoined: target.joinedByMe,
        currentMembers: target.membersCount,
      });
    },
    [communities, hasApprovedLocalityAccess, showToast, userProfile]
  );

  const markNotificationRead = useCallback(async (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    await markNotificationReadDoc(id);
  }, []);

  const markAllNotificationsRead = useCallback(async () => {
    const unreadIds = notifications.filter((n) => !n.read).map((n) => n.id);
    if (unreadIds.length === 0) return;
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    await markAllNotificationsReadBatch(unreadIds);
    showToast('All notifications marked as read');
  }, [notifications, showToast]);

  const clearFocusedTarget = useCallback(() => {
    if (focusedTimerRef.current) {
      window.clearTimeout(focusedTimerRef.current);
      focusedTimerRef.current = null;
    }
    setFocusedTarget(null);
  }, []);

  const navigateToNotificationTarget = useCallback(
    async (item: NotificationItem) => {
      if (!item.read) {
        void markNotificationRead(item.id);
      }

      if (item.localityId && item.localityId !== activeLocalityId) {
        const canAccessTargetLocality =
          isAdmin ||
          memberships.some((m) => m.localityId === item.localityId && m.status === 'approved');
        if (canAccessTargetLocality) {
          await activateLocality(item.localityId, true);
        }
      }

      if (
        (item.targetType === 'post' || item.targetType === 'comment') &&
        item.targetId &&
        firebaseUser?.uid &&
        !posts.some((p) => p.id === item.targetId)
      ) {
        const fetched = await fetchSinglePostDoc(firebaseUser.uid, item.targetId);
        if (fetched) {
          extraPostIdsRef.current.add(fetched.id);
          setRawPosts((prev) => {
            if (prev.some((p) => p.id === fetched.id)) return prev;
            return [fetched, ...prev].sort((a, b) => b.createdAtMs - a.createdAtMs);
          });
          if (fetched.comments.length > 0) {
            setPostCommentsMap((prev) => {
              const next = new Map(prev);
              next.set(fetched.id, fetched.comments);
              return next;
            });
          }
        }
      }

      if (item.targetType && item.targetId && item.targetType !== 'membership') {
        if (focusedTimerRef.current) {
          window.clearTimeout(focusedTimerRef.current);
        }
        setFocusedTarget({
          targetType: item.targetType,
          targetId: item.targetId,
          targetCommentId: item.targetCommentId,
          nonce: Date.now(),
        });
        focusedTimerRef.current = window.setTimeout(() => {
          setFocusedTarget(null);
          focusedTimerRef.current = null;
        }, 5500);
        setActiveSection(item.targetSection);
        window.location.hash = `#/${item.targetSection}`;
      } else {
        clearFocusedTarget();
        navigate(item.targetSection);
      }
    },
    [
      activateLocality,
      activeLocalityId,
      clearFocusedTarget,
      firebaseUser?.uid,
      isAdmin,
      markNotificationRead,
      memberships,
      navigate,
      posts,
    ]
  );

  const toggleFollowRepresentative = useCallback(
    (repId: string) => {
      setRepresentatives((prev) => {
        const target = prev.find((r) => r.id === repId);
        if (target) {
          showToast(target.following ? `Unfollowed ${target.name}` : `Following ${target.name}`);
        }
        return prev.map((rep) => (rep.id === repId ? { ...rep, following: !rep.following } : rep));
      });
      setFollowedRepIds((prev) => {
        const next = new Set(prev);
        if (next.has(repId)) next.delete(repId);
        else next.add(repId);
        if (firebaseUser?.uid) {
          try {
            localStorage.setItem(
              `${FOLLOW_STORAGE_PREFIX}${firebaseUser.uid}`,
              JSON.stringify(Array.from(next))
            );
          } catch {
            // Ignore localStorage quota
          }
        }
        return next;
      });
    },
    [firebaseUser?.uid, showToast]
  );

  const requestComposerFocus = useCallback(() => {
    navigate(NavSection.Home);
    setComposerOpenRequest((c) => c + 1);
  }, [navigate]);

  const localityPosts = useMemo(
    () => posts.filter((p) => p.localityId === activeLocalityId),
    [posts, activeLocalityId]
  );

  const localityIssues = useMemo(
    () => issues.filter((i) => i.localityId === activeLocalityId),
    [issues, activeLocalityId]
  );

  const localityEvents = useMemo(
    () => events.filter((e) => e.localityId === activeLocalityId),
    [events, activeLocalityId]
  );

  const localityCommunities = useMemo(
    () => communities.filter((c) => c.localityId === activeLocalityId),
    [communities, activeLocalityId]
  );

  const localityRepresentatives = useMemo(
    () => representatives.filter((r) => r.localityId === activeLocalityId),
    [representatives, activeLocalityId]
  );

  const unreadNotificationCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const value: NeighbourhoodContextValue = {
    authReady,
    firebaseUser,
    profileLoaded,
    isSigningIn,
    authError,
    signInWithGoogle,
    signOutAccount,
    completeOnboarding,
    isAdmin,
    isAuthority,
    isSuspended,
    activeSection,
    navigate,
    exploreQuery,
    setExploreQuery,
    openExploreWithQuery,
    localities,
    activeLocality,
    switchLocality,
    activeMembershipStatus,
    activeMembershipRecord,
    memberships,
    hasApprovedLocalityAccess,
    requestLocalityVerification,
    pendingMemberships,
    reviewMembership,
    openReports,
    allReports,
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
    moderateReportAndDeleteContent,
    submitReport,
    reviewReport,
    updateIssueStatus,
    seedWardDirectory,
    isLoadingFeed,
    isLoadingMorePosts,
    hasMorePosts,
    loadMorePosts,
    user: userProfile || FALLBACK_USER,
    userOrNull: userProfile,
    updateUserProfile,
    followedTopics,
    toggleFollowTopic,
    settings,
    updateSettings,
    posts,
    localityPosts,
    createPost,
    updatePost,
    deletePost,
    togglePinPost,
    toggleLikePost,
    toggleBookmarkPost,
    sharePost,
    addCommentToPost,
    deleteCommentFromPost,
    issues,
    localityIssues,
    createCivicIssue,
    toggleUpvoteIssue,
    addCommentToIssue,
    deleteCommentFromIssue,
    events,
    localityEvents,
    toggleEventRegistration,
    createLocalEvent,
    updateLocalEvent,
    signUpForVolunteerRole,
    withdrawVolunteerRole,
    submitEventPledge,
    removeEventPledge,
    communities,
    localityCommunities,
    toggleJoinCommunity,
    notifications,
    unreadNotificationCount,
    markNotificationRead,
    markAllNotificationsRead,
    focusedTarget,
    clearFocusedTarget,
    navigateToNotificationTarget,
    representatives,
    localityRepresentatives,
    toggleFollowRepresentative,
    composerOpenRequest,
    requestComposerFocus,
    issueModalOpen,
    setIssueModalOpen,
    toastMessage,
    showToast,
    refreshLocalityData: loadLocalityBundle,
  };

  return <NeighbourhoodContext.Provider value={value}>{children}</NeighbourhoodContext.Provider>;
};

export function useNeighbourhood(): NeighbourhoodContextValue {
  const ctx = useContext(NeighbourhoodContext);
  if (!ctx) {
    throw new Error('useNeighbourhood must be used within NeighbourhoodProvider');
  }
  return ctx;
}
