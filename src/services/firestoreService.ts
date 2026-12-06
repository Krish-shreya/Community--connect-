import {
  Timestamp,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type QueryDocumentSnapshot,
  type Unsubscribe,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import {
  FIREBASE_PROJECT_INFO,
  FIRESTORE_COLLECTIONS,
  OperationType,
  buildFirestoreError,
  db,
  handleFirestoreError,
  isBootstrapAdminEmail,
  storage,
} from './firebaseConfig';
import {
  AccountRole,
  AdminActivityItem,
  CivicIssue,
  CommunityGroup,
  CommunityTopic,
  EventCategory,
  EventFundraising,
  EventPledgeRecord,
  EventVolunteerSignup,
  IssueCategory,
  IssueComment,
  IssueCoordinates,
  IssueProgressStep,
  IssueStatus,
  LocalEvent,
  Locality,
  MembershipRecord,
  MembershipStatus,
  NavSection,
  NotificationItem,
  NotificationTargetType,
  NotificationType,
  Post,
  PostCategory,
  PostComment,
  ReportRecord,
  ReportedContentPreview,
  Representative,
  UserProfile,
  VolunteerRole,
} from '../types/community';
import {
  INITIAL_COMMUNITIES,
  INITIAL_EVENTS,
  INITIAL_ISSUES,
  INITIAL_LOCALITIES,
  INITIAL_POSTS,
  INITIAL_REPRESENTATIVES,
} from '../data/sampleData';
import {
  formatDateLabelFromIso,
  formatTimeRange,
  inferEventDateFromLabel,
  normalizeEventCategory,
  sanitizeRoleId,
} from '../utils/eventUtils';

function toMillis(ts: unknown): number {
  if (ts instanceof Timestamp) {
    return ts.toMillis();
  }
  if (typeof ts === 'number') return ts;
  if (ts && typeof ts === 'object' && 'seconds' in ts) {
    return Number((ts as { seconds: number }).seconds) * 1000;
  }
  return Date.now();
}

export function formatRelativeTime(ms: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function deriveHandle(fullName: string, email: string): string {
  const base = (email.split('@')[0] || fullName)
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '');
  return (base || 'resident').slice(0, 40);
}

function cleanStr(val: string | undefined, maxLen: number): string | undefined {
  if (!val) return undefined;
  const trimmed = val.trim();
  if (!trimmed) return undefined;
  return trimmed.slice(0, maxLen);
}

function sanitizeUrl(url: string | undefined): string | undefined {
  const trimmed = cleanStr(url, 500);
  if (!trimmed) return undefined;
  if (trimmed.startsWith('data:')) return undefined;
  return trimmed;
}

function mapUserDoc(uid: string, data: Record<string, unknown>): UserProfile {
  const createdMs = toMillis(data.createdAt);
  const fullName = String(data.fullName || 'Neighbourhood Resident');
  const email = String(data.email || '');
  const accountRole = (data.accountRole as AccountRole) || 'resident';
  const membershipStatus = (data.membershipStatus as MembershipStatus) || 'none';
  return {
    id: uid,
    name: fullName,
    handle: deriveHandle(fullName, email),
    bio: String(data.bio || ''),
    localityId: String(data.localityId || ''),
    streetBlock: String(data.streetBlock || ''),
    joinedDate: new Date(createdMs).toLocaleDateString('en-US', {
      month: 'long',
      year: 'numeric',
    }),
    verifiedResident: membershipStatus === 'approved' || accountRole === 'admin' || accountRole === 'representative',
    membershipStatus,
    accountRole,
    officialTitle: typeof data.officialTitle === 'string' && data.officialTitle ? data.officialTitle : undefined,
    suspended: Boolean(data.suspended),
    suspensionReason:
      typeof data.suspensionReason === 'string' && data.suspensionReason ? data.suspensionReason : undefined,
    avatarUrl: typeof data.profileImage === 'string' ? data.profileImage : undefined,
    interests: Array.isArray(data.interests) ? data.interests.map((v) => String(v)) : [],
    email,
  };
}

function isUserAuthorityForLocality(user: UserProfile, localityId: string): boolean {
  if (user.accountRole === 'admin') return true;
  return (
    user.accountRole === 'representative' &&
    user.localityId === localityId &&
    user.membershipStatus === 'approved' &&
    !user.suspended
  );
}

function mapLocalityDoc(id: string, data: Record<string, unknown>): Locality {
  return {
    id,
    name: String(data.name || ''),
    wardCode: String(data.wardCode || ''),
    city: String(data.city || ''),
    state: String(data.state || 'OR'),
    active: Boolean(data.active ?? true),
    residentsCount: Number(data.residentsCount || 0),
    activeHouseholds: Number(data.activeHouseholds || 0),
    municipalOffice: String(data.municipalOffice || ''),
    officeHours: String(data.officeHours || ''),
    nonEmergencyPhone: String(data.nonEmergencyPhone || ''),
    summary: String(data.description || ''),
  };
}

function mapMembershipDoc(id: string, data: Record<string, unknown>): MembershipRecord {
  return {
    id,
    userId: String(data.userId || ''),
    userName: String(data.userName || ''),
    userEmail: String(data.userEmail || ''),
    localityId: String(data.localityId || ''),
    streetBlock: String(data.streetBlock || ''),
    verificationNote: typeof data.verificationNote === 'string' ? data.verificationNote : undefined,
    status: (data.status as MembershipRecord['status']) || 'pending',
    reviewedBy: typeof data.reviewedBy === 'string' ? data.reviewedBy : undefined,
    createdAtMs: toMillis(data.createdAt),
    updatedAtMs: toMillis(data.updatedAt),
  };
}

export async function fetchActiveLocalities(): Promise<Locality[]> {
  const path = FIRESTORE_COLLECTIONS.localities;
  try {
    const q = query(collection(db, path), where('active', '==', true), limit(25));
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapLocalityDoc(d.id, d.data()));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `${FIRESTORE_COLLECTIONS.users}/${uid}`;
  try {
    const snap = await getDoc(doc(db, FIRESTORE_COLLECTIONS.users, uid));
    if (!snap.exists()) return null;
    return mapUserDoc(snap.id, snap.data());
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribeUserProfile(
  uid: string,
  onData: (profile: UserProfile | null) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const path = `${FIRESTORE_COLLECTIONS.users}/${uid}`;
  return onSnapshot(
    doc(db, FIRESTORE_COLLECTIONS.users, uid),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData(mapUserDoc(snap.id, snap.data()));
    },
    (error) => {
      const err = buildFirestoreError(error, OperationType.GET, path);
      onError?.(err);
    }
  );
}

export interface OnboardingProfileInput {
  uid: string;
  fullName: string;
  email: string;
  profileImage?: string;
  localityId: string;
  streetBlock: string;
  bio: string;
  interests: string[];
  verificationNote?: string;
}

export async function createUserProfileWithMembership(
  input: OnboardingProfileInput
): Promise<UserProfile> {
  const userPath = `${FIRESTORE_COLLECTIONS.users}/${input.uid}`;
  const isBootstrapAdmin = isBootstrapAdminEmail(input.email);
  const accountRole: AccountRole = isBootstrapAdmin ? 'admin' : 'resident';
  const hasLocality = Boolean(input.localityId);
  const membershipStatus: MembershipStatus = isBootstrapAdmin
    ? 'approved'
    : hasLocality
      ? 'pending'
      : 'none';

  const fullName = input.fullName.trim().slice(0, 100) || 'Neighbourhood Resident';
  const email = input.email.trim().slice(0, 160);
  const streetBlock = cleanStr(input.streetBlock, 120) || 'Pending block verification';
  const bio = cleanStr(input.bio, 400);
  const profileImage = sanitizeUrl(input.profileImage);
  const interests = input.interests.slice(0, 10);

  const userPayload: Record<string, unknown> = {
    userId: input.uid,
    fullName,
    email,
    localityId: input.localityId,
    membershipStatus,
    accountRole,
    interests,
    streetBlock,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (profileImage) userPayload.profileImage = profileImage;
  if (bio) userPayload.bio = bio;

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, FIRESTORE_COLLECTIONS.users, input.uid), userPayload);

    if (hasLocality) {
      const membershipId = `${input.uid}_${input.localityId}`;
      const membershipPayload: Record<string, unknown> = {
        userId: input.uid,
        userName: fullName,
        userEmail: email,
        localityId: input.localityId,
        streetBlock,
        status: isBootstrapAdmin ? 'approved' : 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      const note = cleanStr(input.verificationNote, 300);
      if (note) membershipPayload.verificationNote = note;
      if (isBootstrapAdmin) membershipPayload.reviewedBy = input.uid;

      batch.set(doc(db, FIRESTORE_COLLECTIONS.memberships, membershipId), membershipPayload);

      if (isBootstrapAdmin) {
        batch.set(doc(db, FIRESTORE_COLLECTIONS.localityMembers, membershipId), {
          userId: input.uid,
          localityId: input.localityId,
          updatedAt: serverTimestamp(),
        });
      }
    }

    await batch.commit();
    const created = await fetchUserProfile(input.uid);
    if (!created) {
      throw new Error('User profile was created but could not be read back.');
    }
    return created;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export async function updateUserProfileDoc(
  uid: string,
  currentUser: UserProfile,
  patch: {
    name?: string;
    bio?: string;
    streetBlock?: string;
    localityId?: string;
    interests?: string[];
    avatarUrl?: string;
  },
  existingMemberships: MembershipRecord[]
): Promise<UserProfile | null> {
  const path = `${FIRESTORE_COLLECTIONS.users}/${uid}`;
  try {
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };

    if (patch.name !== undefined) {
      payload.fullName = patch.name.trim().slice(0, 100) || currentUser.name;
    }
    if (patch.bio !== undefined) {
      payload.bio = patch.bio.trim().slice(0, 400);
    }
    if (patch.streetBlock !== undefined) {
      payload.streetBlock = patch.streetBlock.trim().slice(0, 120);
    }
    if (patch.interests !== undefined) {
      payload.interests = patch.interests.slice(0, 10);
    }
    if (patch.avatarUrl !== undefined) {
      const safe = sanitizeUrl(patch.avatarUrl);
      if (safe) payload.profileImage = safe;
    }

    if (
      patch.localityId !== undefined &&
      patch.localityId !== currentUser.localityId &&
      currentUser.accountRole !== 'representative'
    ) {
      payload.localityId = patch.localityId;
      if (currentUser.accountRole !== 'admin') {
        const match = existingMemberships.find((m) => m.localityId === patch.localityId);
        if (match?.status === 'approved') {
          payload.membershipStatus = 'approved';
        } else if (match?.status === 'pending') {
          payload.membershipStatus = 'pending';
        } else {
          payload.membershipStatus = 'none';
        }
      }
    }

    await updateDoc(doc(db, FIRESTORE_COLLECTIONS.users, uid), payload);
    return await fetchUserProfile(uid);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateUserInterestsDoc(uid: string, interests: string[]): Promise<string[]> {
  const path = `${FIRESTORE_COLLECTIONS.users}/${uid}`;
  const normalized = Array.from(
    new Set(
      interests
        .map((t) => t.trim().slice(0, 40))
        .filter(Boolean)
    )
  ).slice(0, 10);

  try {
    await updateDoc(doc(db, FIRESTORE_COLLECTIONS.users, uid), {
      interests: normalized,
      updatedAt: serverTimestamp(),
    });
    return normalized;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchUserMemberships(uid: string): Promise<MembershipRecord[]> {
  const path = FIRESTORE_COLLECTIONS.memberships;
  try {
    const q = query(collection(db, path), where('userId', '==', uid), limit(20));
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapMembershipDoc(d.id, d.data()));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeUserMemberships(
  uid: string,
  onData: (memberships: MembershipRecord[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const path = FIRESTORE_COLLECTIONS.memberships;
  const q = query(collection(db, path), where('userId', '==', uid), limit(25));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => mapMembershipDoc(d.id, d.data())));
    },
    (error) => {
      const err = buildFirestoreError(error, OperationType.LIST, path);
      onError?.(err);
    }
  );
}

export async function submitLocalityMembershipRequest(params: {
  user: UserProfile;
  localityId: string;
  streetBlock: string;
  verificationNote?: string;
}): Promise<void> {
  const membershipId = `${params.user.id}_${params.localityId}`;
  const path = `${FIRESTORE_COLLECTIONS.memberships}/${membershipId}`;
  const isAdminUser = params.user.accountRole === 'admin';
  const streetBlock = params.streetBlock.trim().slice(0, 120) || 'Ward Street Block';
  const note = cleanStr(params.verificationNote, 300);

  try {
    const existingSnap = await getDoc(doc(db, FIRESTORE_COLLECTIONS.memberships, membershipId));
    const batch = writeBatch(db);

    if (existingSnap.exists()) {
      const updatePayload: Record<string, unknown> = {
        streetBlock,
        status: isAdminUser ? 'approved' : 'pending',
        updatedAt: serverTimestamp(),
      };
      if (note !== undefined) updatePayload.verificationNote = note;
      if (isAdminUser) updatePayload.reviewedBy = params.user.id;
      batch.update(doc(db, FIRESTORE_COLLECTIONS.memberships, membershipId), updatePayload);
    } else {
      const createPayload: Record<string, unknown> = {
        userId: params.user.id,
        userName: params.user.name.slice(0, 100),
        userEmail: params.user.email.slice(0, 160),
        localityId: params.localityId,
        streetBlock,
        status: isAdminUser ? 'approved' : 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (note) createPayload.verificationNote = note;
      if (isAdminUser) createPayload.reviewedBy = params.user.id;
      batch.set(doc(db, FIRESTORE_COLLECTIONS.memberships, membershipId), createPayload);
    }

    if (
      params.user.accountRole !== 'representative' ||
      params.localityId === params.user.localityId
    ) {
      batch.update(doc(db, FIRESTORE_COLLECTIONS.users, params.user.id), {
        localityId: params.localityId,
        streetBlock,
        membershipStatus: isAdminUser ? 'approved' : 'pending',
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(doc(db, FIRESTORE_COLLECTIONS.users, params.user.id), {
        streetBlock,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchPendingMembershipsForAdmin(): Promise<MembershipRecord[]> {
  const path = FIRESTORE_COLLECTIONS.memberships;
  try {
    const q = query(collection(db, path), where('status', '==', 'pending'), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapMembershipDoc(d.id, d.data()))
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function reviewMembershipRequest(params: {
  adminUid: string;
  adminName: string;
  membership: MembershipRecord;
  localityName: string;
  decision: 'approved' | 'rejected';
  note?: string;
  grantRole?: 'resident' | 'representative';
}): Promise<void> {
  const path = `${FIRESTORE_COLLECTIONS.memberships}/${params.membership.id}`;
  try {
    const batch = writeBatch(db);
    const membershipUpdate: Record<string, unknown> = {
      status: params.decision,
      reviewedBy: params.adminUid,
      updatedAt: serverTimestamp(),
    };
    const cleanedNote = cleanStr(params.note, 300);
    if (cleanedNote) {
      membershipUpdate.verificationNote = cleanedNote;
    }

    batch.update(doc(db, FIRESTORE_COLLECTIONS.memberships, params.membership.id), membershipUpdate);

    const userSnap = await getDoc(doc(db, FIRESTORE_COLLECTIONS.users, params.membership.userId));
    const uData = userSnap.exists() ? userSnap.data() : null;
    if (uData) {
      if (params.decision === 'approved' || uData.localityId === params.membership.localityId) {
        const userPatch: Record<string, unknown> = {
          localityId: params.membership.localityId,
          membershipStatus: params.decision,
          updatedAt: serverTimestamp(),
        };
        if (
          params.decision === 'approved' &&
          params.grantRole &&
          uData.accountRole !== 'admin'
        ) {
          userPatch.accountRole = params.grantRole;
          if (params.grantRole === 'representative' && !uData.officialTitle) {
            userPatch.officialTitle = 'Verified Ward Representative';
          }
        }
        batch.update(doc(db, FIRESTORE_COLLECTIONS.users, params.membership.userId), userPatch);
      }
    }

    if (params.decision === 'approved' && params.grantRole === 'representative') {
      const repId = `rep_user_${params.membership.userId}`;
      const repRef = doc(db, FIRESTORE_COLLECTIONS.representatives, repId);
      const existingRep = await getDoc(repRef);
      if (existingRep.exists() && existingRep.data().localityId !== params.membership.localityId) {
        await deleteDoc(repRef);
      }
      const repPayload: Record<string, unknown> = {
        localityId: params.membership.localityId,
        name: params.membership.userName.slice(0, 100),
        handle: deriveHandle(params.membership.userName, params.membership.userEmail),
        role:
          (typeof uData?.officialTitle === 'string' && uData.officialTitle) ||
          'Verified Ward Representative',
        department: 'Ward Civic Liaison',
        verified: true,
        officeHours: 'Mon–Fri, 9:00 AM – 5:00 PM',
        email: params.membership.userEmail.slice(0, 160),
      };
      if (typeof uData?.profileImage === 'string' && uData.profileImage) {
        repPayload.avatarUrl = uData.profileImage.slice(0, 500);
      }
      batch.set(repRef, repPayload);
    }

    if (params.decision === 'approved') {
      batch.set(doc(db, FIRESTORE_COLLECTIONS.localityMembers, params.membership.id), {
        userId: params.membership.userId,
        localityId: params.membership.localityId,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.delete(doc(db, FIRESTORE_COLLECTIONS.localityMembers, params.membership.id));
    }

    const notifRef = doc(collection(db, FIRESTORE_COLLECTIONS.notifications));
    batch.set(notifRef, {
      userId: params.membership.userId,
      localityId: params.membership.localityId,
      type: NotificationType.Membership,
      title:
        params.decision === 'approved'
          ? `Residency approved in ${params.localityName}`
          : `Membership update for ${params.localityName}`,
      body:
        params.decision === 'approved'
          ? params.grantRole === 'representative'
            ? `Your residency and verified representative access in ${params.localityName} have been approved.`
            : `Your residency in ${params.localityName} has been approved. You now have full access to local discussions, civic reporting, and events.`
          : cleanedNote || `Your membership request for ${params.localityName} was not approved. Please review your block details.`,
      targetSection:
        params.decision === 'approved'
          ? params.grantRole === 'representative'
            ? NavSection.Authority
            : NavSection.Home
          : NavSection.Profile,
      targetType: 'membership',
      targetId: params.membership.id,
      actorId: params.adminUid,
      actorName: params.adminName.trim().slice(0, 100) || 'Ward Administrator',
      read: false,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function ensureLocalityMemberIndex(uid: string, localityId: string): Promise<void> {
  if (!uid || !localityId) return;
  const memberId = `${uid}_${localityId}`;
  try {
    const memberRef = doc(db, FIRESTORE_COLLECTIONS.localityMembers, memberId);
    const snap = await getDoc(memberRef);
    if (!snap.exists()) {
      await setDoc(memberRef, {
        userId: uid,
        localityId,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    console.warn('Could not sync locality member index:', error);
  }
}

export async function fetchLocalityMemberIds(localityId: string): Promise<string[]> {
  if (!localityId) return [];
  try {
    const q = query(
      collection(db, FIRESTORE_COLLECTIONS.localityMembers),
      where('localityId', '==', localityId),
      limit(200)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => String(d.data().userId || '').trim())
      .filter(Boolean);
  } catch (error) {
    console.warn('Could not fetch locality member IDs:', error);
    return [];
  }
}

async function fetchExistingDocIds(collectionPath: string): Promise<Set<string>> {
  const snap = await getDocs(query(collection(db, collectionPath), limit(200)));
  return new Set(snap.docs.map((d) => d.id));
}

export async function seedInitialNeighbourhoodData(adminUid: string): Promise<boolean> {
  const sentinelRef = doc(db, FIRESTORE_COLLECTIONS.meta, 'seed_v1');
  try {
    const sentinelSnap = await getDoc(sentinelRef);
    if (sentinelSnap.exists() && sentinelSnap.data()?.seeded === true) {
      return false;
    }

    const [
      existingLocalities,
      existingReps,
      existingTopics,
      existingPosts,
      existingIssues,
      existingEvents,
      existingComments,
    ] = await Promise.all([
      fetchExistingDocIds(FIRESTORE_COLLECTIONS.localities),
      fetchExistingDocIds(FIRESTORE_COLLECTIONS.representatives),
      fetchExistingDocIds(FIRESTORE_COLLECTIONS.topics),
      fetchExistingDocIds(FIRESTORE_COLLECTIONS.posts),
      fetchExistingDocIds(FIRESTORE_COLLECTIONS.issues),
      fetchExistingDocIds(FIRESTORE_COLLECTIONS.events),
      fetchExistingDocIds(FIRESTORE_COLLECTIONS.comments),
    ]);

    // Batch 1: Missing Localities, Representatives, Topics
    const batch1 = writeBatch(db);
    let batch1Writes = 0;

    for (const loc of INITIAL_LOCALITIES) {
      if (existingLocalities.has(loc.id)) continue;
      batch1.set(doc(db, FIRESTORE_COLLECTIONS.localities, loc.id), {
        localityId: loc.id,
        name: loc.name,
        wardCode: loc.wardCode,
        city: loc.city,
        state: 'Oregon',
        description: loc.summary,
        active: true,
        residentsCount: loc.residentsCount,
        activeHouseholds: loc.activeHouseholds,
        municipalOffice: loc.municipalOffice,
        officeHours: loc.officeHours,
        nonEmergencyPhone: loc.nonEmergencyPhone,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch1Writes += 1;
    }

    for (const rep of INITIAL_REPRESENTATIVES) {
      if (existingReps.has(rep.id)) continue;
      const repPayload: Record<string, unknown> = {
        localityId: rep.localityId,
        name: rep.name,
        handle: rep.handle,
        role: rep.role,
        department: rep.department,
        verified: rep.verified,
        officeHours: rep.officeHours,
        email: rep.email,
      };
      if (rep.avatarUrl) repPayload.avatarUrl = rep.avatarUrl;
      batch1.set(doc(db, FIRESTORE_COLLECTIONS.representatives, rep.id), repPayload);
      batch1Writes += 1;
    }

    for (const comm of INITIAL_COMMUNITIES) {
      if (existingTopics.has(comm.id)) continue;
      batch1.set(doc(db, FIRESTORE_COLLECTIONS.topics, comm.id), {
        localityId: comm.localityId,
        name: comm.name,
        topic: comm.topic,
        description: comm.description,
        membersCount: comm.membersCount,
        postsThisWeek: comm.postsThisWeek,
        leadName: comm.leadName,
        nextMeetup: comm.nextMeetup,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch1Writes += 1;
    }

    if (batch1Writes > 0) {
      await batch1.commit();
    }

    // Batch 2: Missing Posts, Issues, Events
    const batch2 = writeBatch(db);
    let batch2Writes = 0;

    for (const post of INITIAL_POSTS) {
      if (existingPosts.has(post.id)) continue;
      const postPayload: Record<string, unknown> = {
        localityId: post.localityId,
        authorId: post.authorId,
        authorName: post.authorName,
        authorHandle: post.authorHandle,
        authorVerified: post.authorVerified,
        category: post.category,
        content: post.content,
        pinned: Boolean(post.pinned),
        likesCount: post.likes,
        bookmarksCount: post.bookmarks,
        sharesCount: post.shares,
        commentsCount: post.comments.length,
        topicTags: post.topicTags.slice(0, 10),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (post.authorRole) postPayload.authorRole = post.authorRole;
      if (post.authorAvatarUrl) postPayload.authorAvatarUrl = post.authorAvatarUrl;
      if (post.imageUrl) postPayload.imageUrl = post.imageUrl;
      if (post.imageAlt) postPayload.imageAlt = post.imageAlt;
      if (post.locationTag) postPayload.locationTag = post.locationTag;
      batch2.set(doc(db, FIRESTORE_COLLECTIONS.posts, post.id), postPayload);
      batch2Writes += 1;
    }

    for (const issue of INITIAL_ISSUES) {
      if (existingIssues.has(issue.id)) continue;
      const issuePayload: Record<string, unknown> = {
        localityId: issue.localityId,
        referenceCode: issue.referenceCode,
        title: issue.title,
        description: issue.description,
        category: issue.category,
        status: issue.status,
        location: issue.location,
        reporterId: adminUid,
        reportedBy: issue.reportedBy,
        assignedDepartment: issue.assignedDepartment,
        upvotes: issue.upvotes,
        commentsCount: issue.commentsCount ?? 0,
        progressHistory: issue.progressHistory || [],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (issue.coordinates) issuePayload.coordinates = issue.coordinates;
      if (issue.imageUrl) issuePayload.imageUrl = issue.imageUrl;
      if (issue.imageAlt) issuePayload.imageAlt = issue.imageAlt;
      if (issue.officialNote) issuePayload.officialNote = issue.officialNote;
      batch2.set(doc(db, FIRESTORE_COLLECTIONS.issues, issue.id), issuePayload);
      batch2Writes += 1;
    }

    for (const evt of INITIAL_EVENTS) {
      if (existingEvents.has(evt.id)) continue;
      const evtPayload: Record<string, unknown> = {
        localityId: evt.localityId,
        title: evt.title,
        description: evt.description,
        dateLabel: evt.dateLabel,
        timeRange: evt.timeRange,
        location: evt.location,
        organizerId: adminUid,
        organizerName: evt.organizerName,
        organizerVerified: evt.organizerVerified,
        category: evt.category,
        attendeesCount: evt.attendeesCount,
        capacity: evt.capacity,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (evt.eventDate) evtPayload.eventDate = evt.eventDate;
      if (evt.startTime) evtPayload.startTime = evt.startTime;
      if (evt.endTime) evtPayload.endTime = evt.endTime;
      if (evt.venue) evtPayload.venue = evt.venue;
      if (evt.organizerContact) evtPayload.organizerContact = evt.organizerContact;
      if (evt.registrationDeadline) evtPayload.registrationDeadline = evt.registrationDeadline;
      if (evt.isPaid !== undefined) evtPayload.isPaid = evt.isPaid;
      if (evt.ticketPriceLabel) evtPayload.ticketPriceLabel = evt.ticketPriceLabel;
      if (evt.volunteerRoles && evt.volunteerRoles.length > 0) {
        evtPayload.volunteerRoles = evt.volunteerRoles;
      }
      if (evt.fundraising) evtPayload.fundraising = evt.fundraising;
      if (evt.imageUrl) evtPayload.imageUrl = evt.imageUrl;
      if (evt.imageAlt) evtPayload.imageAlt = evt.imageAlt;
      batch2.set(doc(db, FIRESTORE_COLLECTIONS.events, evt.id), evtPayload);
      batch2Writes += 1;
    }

    if (batch2Writes > 0) {
      await batch2.commit();
    }

    // Batch 3: Missing seed comments + sentinel
    const batch3 = writeBatch(db);
    for (const post of INITIAL_POSTS) {
      for (const c of post.comments) {
        if (existingComments.has(c.id)) continue;
        if (existingComments.size >= 200) {
          const commentCheck = await getDoc(doc(db, FIRESTORE_COLLECTIONS.comments, c.id));
          if (commentCheck.exists()) continue;
        }
        const cPayload: Record<string, unknown> = {
          postId: post.id,
          localityId: post.localityId,
          authorId: adminUid,
          authorName: c.authorName,
          authorHandle: c.authorHandle,
          content: c.content,
          createdAt: serverTimestamp(),
        };
        if (c.authorRole) cPayload.authorRole = c.authorRole;
        if (c.authorVerified !== undefined) cPayload.authorVerified = c.authorVerified;
        if (c.authorAvatarUrl) cPayload.authorAvatarUrl = c.authorAvatarUrl;
        batch3.set(doc(db, FIRESTORE_COLLECTIONS.comments, c.id), cPayload);
      }
    }

    batch3.set(sentinelRef, {
      seeded: true,
      seededBy: adminUid,
      updatedAt: serverTimestamp(),
    });
    await batch3.commit();
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, FIRESTORE_COLLECTIONS.meta);
  }
}

export const POST_FETCH_BATCH_SIZE = 25;

export interface LocalityBundle {
  posts: Post[];
  issues: CivicIssue[];
  events: LocalEvent[];
  eventVolunteers: EventVolunteerSignup[];
  eventPledges: EventPledgeRecord[];
  communities: CommunityGroup[];
  representatives: Representative[];
  lastPostDoc: QueryDocumentSnapshot<DocumentData> | null;
  hasMorePosts: boolean;
}

function mapCommentDoc(cDoc: QueryDocumentSnapshot<DocumentData>): PostComment {
  const d = cDoc.data();
  const createdAtMs = toMillis(d.createdAt);
  return {
    id: cDoc.id,
    postId: String(d.postId || ''),
    localityId: String(d.localityId || ''),
    authorId: String(d.authorId || ''),
    authorName: String(d.authorName || ''),
    authorHandle: String(d.authorHandle || ''),
    authorRole: typeof d.authorRole === 'string' ? d.authorRole : undefined,
    authorVerified: Boolean(d.authorVerified),
    authorAvatarUrl: typeof d.authorAvatarUrl === 'string' ? d.authorAvatarUrl : undefined,
    replyToCommentId: typeof d.replyToCommentId === 'string' ? d.replyToCommentId : undefined,
    replyToAuthorId: typeof d.replyToAuthorId === 'string' ? d.replyToAuthorId : undefined,
    replyToAuthorName: typeof d.replyToAuthorName === 'string' ? d.replyToAuthorName : undefined,
    content: String(d.content || ''),
    timestamp: formatRelativeTime(createdAtMs),
    createdAtMs,
  };
}

function mapPostDoc(
  pDoc: { id: string; data: () => DocumentData },
  fallbackLocalityId: string,
  commentsByPost: Map<string, PostComment[]>,
  likedSet: Set<string>,
  bookmarkedSet: Set<string>
): Post {
  const d = pDoc.data();
  const createdAtMs = toMillis(d.createdAt);
  const updatedAtMs = toMillis(d.updatedAt);
  return {
    id: pDoc.id,
    localityId: String(d.localityId || fallbackLocalityId),
    authorId: String(d.authorId || ''),
    authorName: String(d.authorName || ''),
    authorHandle: String(d.authorHandle || ''),
    authorRole: typeof d.authorRole === 'string' ? d.authorRole : undefined,
    authorVerified: Boolean(d.authorVerified),
    authorAvatarUrl: typeof d.authorAvatarUrl === 'string' ? d.authorAvatarUrl : undefined,
    category: (d.category as PostCategory) || PostCategory.CommunityUpdate,
    content: String(d.content || ''),
    timestamp: formatRelativeTime(createdAtMs),
    createdAtMs,
    updatedAtMs,
    imageUrl: typeof d.imageUrl === 'string' ? d.imageUrl : undefined,
    imageAlt: typeof d.imageAlt === 'string' ? d.imageAlt : undefined,
    locationTag: typeof d.locationTag === 'string' ? d.locationTag : undefined,
    pinned: Boolean(d.pinned),
    likes: Number(d.likesCount || 0),
    likedByMe: likedSet.has(pDoc.id),
    bookmarks: Number(d.bookmarksCount || 0),
    bookmarkedByMe: bookmarkedSet.has(pDoc.id),
    shares: Number(d.sharesCount || 0),
    commentsCount: Number(d.commentsCount || 0),
    comments: commentsByPost.get(pDoc.id) || [],
    topicTags: Array.isArray(d.topicTags) ? (d.topicTags as string[]) : [],
  };
}

const VALID_ISSUE_CATEGORIES = new Set<string>(Object.values(IssueCategory));
const VALID_ISSUE_STATUSES = new Set<string>(Object.values(IssueStatus));

export function normalizeIssueCategory(raw: unknown): IssueCategory {
  if (typeof raw === 'string' && VALID_ISSUE_CATEGORIES.has(raw)) {
    return raw as IssueCategory;
  }
  switch (raw) {
    case 'Roads & Sidewalks':
      return IssueCategory.RoadDamageAndPotholes;
    case 'Street Lighting':
      return IssueCategory.StreetLighting;
    case 'Waste & Sanitation':
      return IssueCategory.WasteManagement;
    case 'Water & Drainage':
      return IssueCategory.Drainage;
    case 'Parks & Trees':
    case 'Traffic Signals':
      return IssueCategory.PublicInfrastructure;
    default:
      return IssueCategory.Other;
  }
}

export function normalizeIssueStatus(raw: unknown): IssueStatus {
  if (typeof raw === 'string' && VALID_ISSUE_STATUSES.has(raw)) {
    return raw as IssueStatus;
  }
  switch (raw) {
    case 'Reported':
      return IssueStatus.Submitted;
    case 'Under Review':
      return IssueStatus.Acknowledged;
    case 'Scheduled':
      return IssueStatus.InProgress;
    default:
      return IssueStatus.Submitted;
  }
}

function mapIssueCommentDoc(cDoc: QueryDocumentSnapshot<DocumentData>): IssueComment {
  const d = cDoc.data();
  const createdAtMs = toMillis(d.createdAt);
  return {
    id: cDoc.id,
    issueId: String(d.issueId || ''),
    localityId: String(d.localityId || ''),
    authorId: String(d.authorId || ''),
    authorName: String(d.authorName || ''),
    authorHandle: String(d.authorHandle || ''),
    authorRole: typeof d.authorRole === 'string' ? d.authorRole : undefined,
    authorVerified: Boolean(d.authorVerified),
    authorAvatarUrl: typeof d.authorAvatarUrl === 'string' ? d.authorAvatarUrl : undefined,
    content: String(d.content || ''),
    timestamp: formatRelativeTime(createdAtMs),
    createdAtMs,
  };
}

function mapCoordinates(raw: unknown): IssueCoordinates | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.lat === 'number' && typeof obj.lng === 'number' && Number.isFinite(obj.lat) && Number.isFinite(obj.lng)) {
    return { lat: obj.lat, lng: obj.lng };
  }
  return undefined;
}

function mapIssueDoc(
  iDoc: QueryDocumentSnapshot<DocumentData>,
  fallbackLocalityId: string,
  supportedSet: Set<string>,
  commentsByIssue?: Map<string, IssueComment[]>
): CivicIssue {
  const d = iDoc.data();
  const createdMs = toMillis(d.createdAt);
  const updatedMs = toMillis(d.updatedAt);
  const rawHistory = Array.isArray(d.progressHistory) ? d.progressHistory : [];
  const progressHistory: IssueProgressStep[] = rawHistory.map((step, idx) => {
    const s = (step || {}) as Record<string, unknown>;
    return {
      id: typeof s.id === 'string' ? s.id : `ph-${iDoc.id}-${idx}`,
      status: normalizeIssueStatus(s.status),
      date: String(s.date || ''),
      actor: String(s.actor || ''),
      note: String(s.note || ''),
    };
  });
  const comments = commentsByIssue?.get(iDoc.id) || [];

  return {
    id: iDoc.id,
    referenceCode: String(d.referenceCode || ''),
    localityId: String(d.localityId || fallbackLocalityId),
    title: String(d.title || ''),
    description: String(d.description || ''),
    category: normalizeIssueCategory(d.category),
    status: normalizeIssueStatus(d.status),
    location: String(d.location || ''),
    coordinates: mapCoordinates(d.coordinates),
    reporterId: String(d.reporterId || ''),
    reportedBy: String(d.reportedBy || ''),
    reportedAt: new Date(createdMs).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }),
    updatedAt: formatRelativeTime(updatedMs),
    createdAtMs: createdMs,
    assignedDepartment: String(d.assignedDepartment || ''),
    upvotes: Number(d.upvotes || 0),
    upvotedByMe: supportedSet.has(iDoc.id),
    commentsCount: Number(d.commentsCount ?? comments.length),
    comments,
    imageUrl: typeof d.imageUrl === 'string' ? d.imageUrl : undefined,
    imageAlt: typeof d.imageAlt === 'string' ? d.imageAlt : undefined,
    officialNote: typeof d.officialNote === 'string' ? d.officialNote : undefined,
    progressHistory,
  };
}

function mapVolunteerRoles(raw: unknown): VolunteerRole[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined;
  const roles: VolunteerRole[] = [];
  raw.forEach((item, idx) => {
    if (!item || typeof item !== 'object') return;
    const r = item as Record<string, unknown>;
    const title = String(r.title || '').trim();
    if (!title) return;
    roles.push({
      id: typeof r.id === 'string' && r.id ? r.id : sanitizeRoleId(title, idx),
      title,
      spotsTotal: Math.max(1, Math.min(500, Number(r.spotsTotal || 1))),
      description: typeof r.description === 'string' && r.description.trim() ? r.description.trim() : undefined,
    });
  });
  return roles.length > 0 ? roles : undefined;
}

function mapFundraising(raw: unknown): EventFundraising | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const f = raw as Record<string, unknown>;
  const purpose = String(f.purpose || '').trim();
  const goalAmount = Number(f.goalAmount || 0);
  if (!purpose || !Number.isFinite(goalAmount) || goalAmount <= 0) return undefined;
  return {
    purpose,
    goalAmount,
    currency: typeof f.currency === 'string' && f.currency ? f.currency : 'USD',
    instructions:
      typeof f.instructions === 'string' && f.instructions.trim()
        ? f.instructions.trim()
        : undefined,
  };
}

function mapEventDoc(
  eDoc: QueryDocumentSnapshot<DocumentData>,
  fallbackLocalityId: string,
  attendingSet: Set<string>
): LocalEvent {
  const d = eDoc.data();
  const dateLabel = String(d.dateLabel || '');
  const eventDate =
    typeof d.eventDate === 'string' && d.eventDate.trim()
      ? d.eventDate.trim()
      : inferEventDateFromLabel(dateLabel);
  return {
    id: eDoc.id,
    localityId: String(d.localityId || fallbackLocalityId),
    title: String(d.title || ''),
    description: String(d.description || ''),
    dateLabel,
    eventDate,
    startTime: typeof d.startTime === 'string' && d.startTime ? d.startTime : undefined,
    endTime: typeof d.endTime === 'string' && d.endTime ? d.endTime : undefined,
    timeRange: String(d.timeRange || ''),
    venue: typeof d.venue === 'string' && d.venue ? d.venue : undefined,
    location: String(d.location || ''),
    organizerId: String(d.organizerId || ''),
    organizerName: String(d.organizerName || ''),
    organizerContact:
      typeof d.organizerContact === 'string' && d.organizerContact ? d.organizerContact : undefined,
    organizerVerified: Boolean(d.organizerVerified),
    category: normalizeEventCategory(d.category),
    attendeesCount: Number(d.attendeesCount || 0),
    capacity: Number(d.capacity || 50),
    registrationDeadline:
      typeof d.registrationDeadline === 'string' && d.registrationDeadline
        ? d.registrationDeadline
        : undefined,
    isPaid: Boolean(d.isPaid),
    ticketPriceLabel:
      typeof d.ticketPriceLabel === 'string' && d.ticketPriceLabel ? d.ticketPriceLabel : undefined,
    registeredByMe: attendingSet.has(eDoc.id),
    volunteerRoles: mapVolunteerRoles(d.volunteerRoles),
    fundraising: mapFundraising(d.fundraising),
    imageUrl: typeof d.imageUrl === 'string' ? d.imageUrl : undefined,
    imageAlt: typeof d.imageAlt === 'string' ? d.imageAlt : undefined,
    createdAtMs: toMillis(d.createdAt),
  };
}

function mapEventVolunteerDoc(vDoc: QueryDocumentSnapshot<DocumentData>): EventVolunteerSignup {
  const d = vDoc.data();
  return {
    id: vDoc.id,
    eventId: String(d.eventId || ''),
    localityId: String(d.localityId || ''),
    roleId: String(d.roleId || ''),
    roleTitle: String(d.roleTitle || ''),
    userId: String(d.userId || ''),
    userName: String(d.userName || ''),
    note: typeof d.note === 'string' && d.note ? d.note : undefined,
    createdAtMs: toMillis(d.createdAt),
  };
}

function mapEventPledgeDoc(pDoc: QueryDocumentSnapshot<DocumentData>): EventPledgeRecord {
  const d = pDoc.data();
  return {
    id: pDoc.id,
    eventId: String(d.eventId || ''),
    localityId: String(d.localityId || ''),
    userId: String(d.userId || ''),
    userName: String(d.userName || ''),
    amount: Number(d.amount || 0),
    note: typeof d.note === 'string' && d.note ? d.note : undefined,
    createdAtMs: toMillis(d.createdAt),
  };
}

export async function fetchLocalityDataBundle(uid: string, localityId: string): Promise<LocalityBundle> {
  try {
    const [
      postsSnap,
      commentsSnap,
      issuesSnap,
      issueCommentsSnap,
      eventsSnap,
      eventVolunteersSnap,
      eventPledgesSnap,
      topicsSnap,
      repsSnap,
    ] = await Promise.all([
      getDocs(
        query(
          collection(db, FIRESTORE_COLLECTIONS.posts),
          where('localityId', '==', localityId),
          limit(POST_FETCH_BATCH_SIZE)
        )
      ),
      getDocs(query(collection(db, FIRESTORE_COLLECTIONS.comments), where('localityId', '==', localityId), limit(150))),
      getDocs(query(collection(db, FIRESTORE_COLLECTIONS.issues), where('localityId', '==', localityId), limit(60))),
      getDocs(query(collection(db, FIRESTORE_COLLECTIONS.issueComments), where('localityId', '==', localityId), limit(200))),
      getDocs(query(collection(db, FIRESTORE_COLLECTIONS.events), where('localityId', '==', localityId), limit(60))),
      getDocs(query(collection(db, FIRESTORE_COLLECTIONS.eventVolunteers), where('localityId', '==', localityId), limit(200))),
      getDocs(query(collection(db, FIRESTORE_COLLECTIONS.eventPledges), where('localityId', '==', localityId), limit(200))),
      getDocs(query(collection(db, FIRESTORE_COLLECTIONS.topics), where('localityId', '==', localityId), limit(30))),
      getDocs(query(collection(db, FIRESTORE_COLLECTIONS.representatives), where('localityId', '==', localityId), limit(25))),
    ]);

    const [likedSet, bookmarkedSet, supportedSet, attendingSet, joinedSet] = await Promise.all([
      checkMarkers(FIRESTORE_COLLECTIONS.posts, 'likes', postsSnap.docs.map((d) => d.id), uid),
      checkMarkers(FIRESTORE_COLLECTIONS.posts, 'bookmarks', postsSnap.docs.map((d) => d.id), uid),
      checkMarkers(FIRESTORE_COLLECTIONS.issues, 'supporters', issuesSnap.docs.map((d) => d.id), uid),
      checkMarkers(FIRESTORE_COLLECTIONS.events, 'attendees', eventsSnap.docs.map((d) => d.id), uid),
      checkMarkers(FIRESTORE_COLLECTIONS.topics, 'members', topicsSnap.docs.map((d) => d.id), uid),
    ]);

    const commentsByPost = new Map<string, PostComment[]>();
    for (const cDoc of commentsSnap.docs) {
      const comment = mapCommentDoc(cDoc);
      const postId = comment.postId || '';
      const list = commentsByPost.get(postId) || [];
      list.push(comment);
      commentsByPost.set(postId, list);
    }

    commentsByPost.forEach((list) => {
      list.sort((a, b) => (a.createdAtMs || 0) - (b.createdAtMs || 0));
    });

    const commentsByIssue = new Map<string, IssueComment[]>();
    for (const cDoc of issueCommentsSnap.docs) {
      const comment = mapIssueCommentDoc(cDoc);
      const list = commentsByIssue.get(comment.issueId) || [];
      list.push(comment);
      commentsByIssue.set(comment.issueId, list);
    }
    commentsByIssue.forEach((list) => {
      list.sort((a, b) => a.createdAtMs - b.createdAtMs);
    });

    const posts: Post[] = postsSnap.docs
      .map((pDoc) => mapPostDoc(pDoc, localityId, commentsByPost, likedSet, bookmarkedSet))
      .sort((a, b) => b.createdAtMs - a.createdAtMs);

    const lastPostDoc = postsSnap.docs.length > 0 ? postsSnap.docs[postsSnap.docs.length - 1] : null;
    const hasMorePosts = postsSnap.docs.length === POST_FETCH_BATCH_SIZE;

    const issues: CivicIssue[] = issuesSnap.docs
      .map((iDoc) => mapIssueDoc(iDoc, localityId, supportedSet, commentsByIssue))
      .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));

    const events: LocalEvent[] = eventsSnap.docs
      .map((eDoc) => mapEventDoc(eDoc, localityId, attendingSet))
      .sort((a, b) => (a.eventDate || '9999-12-31').localeCompare(b.eventDate || '9999-12-31'));

    const eventVolunteers: EventVolunteerSignup[] = eventVolunteersSnap.docs
      .map((vDoc) => mapEventVolunteerDoc(vDoc))
      .sort((a, b) => a.createdAtMs - b.createdAtMs);

    const eventPledges: EventPledgeRecord[] = eventPledgesSnap.docs
      .map((pDoc) => mapEventPledgeDoc(pDoc))
      .sort((a, b) => b.createdAtMs - a.createdAtMs);

    const communities: CommunityGroup[] = topicsSnap.docs.map((tDoc) => {
      const d = tDoc.data();
      return {
        id: tDoc.id,
        localityId: String(d.localityId || localityId),
        name: String(d.name || ''),
        topic: (d.topic as CommunityTopic) || CommunityTopic.Environment,
        description: String(d.description || ''),
        membersCount: Number(d.membersCount || 0),
        postsThisWeek: Number(d.postsThisWeek || 0),
        leadName: String(d.leadName || ''),
        joinedByMe: joinedSet.has(tDoc.id),
        nextMeetup: String(d.nextMeetup || ''),
      };
    });

    const representatives: Representative[] = repsSnap.docs.map((rDoc) => {
      const d = rDoc.data();
      return {
        id: rDoc.id,
        localityId: String(d.localityId || localityId),
        name: String(d.name || ''),
        handle: String(d.handle || ''),
        role: String(d.role || ''),
        department: String(d.department || ''),
        verified: Boolean(d.verified),
        avatarUrl: typeof d.avatarUrl === 'string' ? d.avatarUrl : undefined,
        officeHours: String(d.officeHours || ''),
        email: String(d.email || ''),
        following: false,
      };
    });

    return {
      posts,
      issues,
      events,
      eventVolunteers,
      eventPledges,
      communities,
      representatives,
      lastPostDoc,
      hasMorePosts,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `locality:${localityId}`);
  }
}

export async function fetchMoreLocalityPosts(
  uid: string,
  localityId: string,
  cursor: QueryDocumentSnapshot<DocumentData>
): Promise<{
  posts: Post[];
  lastPostDoc: QueryDocumentSnapshot<DocumentData> | null;
  hasMorePosts: boolean;
}> {
  const path = FIRESTORE_COLLECTIONS.posts;
  try {
    const [postsSnap, commentsSnap] = await Promise.all([
      getDocs(
        query(
          collection(db, path),
          where('localityId', '==', localityId),
          startAfter(cursor),
          limit(POST_FETCH_BATCH_SIZE)
        )
      ),
      getDocs(
        query(
          collection(db, FIRESTORE_COLLECTIONS.comments),
          where('localityId', '==', localityId),
          limit(150)
        )
      ),
    ]);

    const postIds = postsSnap.docs.map((d) => d.id);
    const [likedSet, bookmarkedSet] = await Promise.all([
      checkMarkers(FIRESTORE_COLLECTIONS.posts, 'likes', postIds, uid),
      checkMarkers(FIRESTORE_COLLECTIONS.posts, 'bookmarks', postIds, uid),
    ]);

    const commentsByPost = new Map<string, PostComment[]>();
    for (const cDoc of commentsSnap.docs) {
      const comment = mapCommentDoc(cDoc);
      const postId = comment.postId || '';
      const list = commentsByPost.get(postId) || [];
      list.push(comment);
      commentsByPost.set(postId, list);
    }
    commentsByPost.forEach((list) => {
      list.sort((a, b) => (a.createdAtMs || 0) - (b.createdAtMs || 0));
    });

    const posts = postsSnap.docs
      .map((pDoc) => mapPostDoc(pDoc, localityId, commentsByPost, likedSet, bookmarkedSet))
      .sort((a, b) => b.createdAtMs - a.createdAtMs);

    return {
      posts,
      lastPostDoc: postsSnap.docs.length > 0 ? postsSnap.docs[postsSnap.docs.length - 1] : null,
      hasMorePosts: postsSnap.docs.length === POST_FETCH_BATCH_SIZE,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

async function checkMarkers(
  parentCollection: string,
  subcollection: string,
  docIds: string[],
  uid: string
): Promise<Set<string>> {
  const result = new Set<string>();
  if (docIds.length === 0) return result;
  const snaps = await Promise.all(
    docIds.map((id) =>
      getDoc(doc(db, parentCollection, id, subcollection, uid)).catch(() => null)
    )
  );
  snaps.forEach((snap, idx) => {
    if (snap && snap.exists()) {
      result.add(docIds[idx]);
    }
  });
  return result;
}

export function subscribeLocalityPosts(
  uid: string,
  localityId: string,
  onData: (posts: Post[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const path = FIRESTORE_COLLECTIONS.posts;
  const q = query(collection(db, path), where('localityId', '==', localityId), limit(POST_FETCH_BATCH_SIZE));
  let seq = 0;

  return onSnapshot(
    q,
    (snap) => {
      const currentSeq = ++seq;
      const docIds = snap.docs.map((d) => d.id);
      void Promise.all([
        checkMarkers(FIRESTORE_COLLECTIONS.posts, 'likes', docIds, uid),
        checkMarkers(FIRESTORE_COLLECTIONS.posts, 'bookmarks', docIds, uid),
      ])
        .then(([likedSet, bookmarkedSet]) => {
          if (currentSeq !== seq) return;
          const emptyComments = new Map<string, PostComment[]>();
          const items = snap.docs
            .map((pDoc) => mapPostDoc(pDoc, localityId, emptyComments, likedSet, bookmarkedSet))
            .sort((a, b) => b.createdAtMs - a.createdAtMs);
          onData(items);
        })
        .catch((error) => {
          const err = buildFirestoreError(error, OperationType.LIST, path);
          onError?.(err);
        });
    },
    (error) => {
      const err = buildFirestoreError(error, OperationType.LIST, path);
      onError?.(err);
    }
  );
}

export function subscribeLocalityComments(
  localityId: string,
  onData: (commentsByPost: Map<string, PostComment[]>) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const path = FIRESTORE_COLLECTIONS.comments;
  const q = query(collection(db, path), where('localityId', '==', localityId), limit(150));

  return onSnapshot(
    q,
    (snap) => {
      const grouped = new Map<string, PostComment[]>();
      for (const cDoc of snap.docs) {
        const comment = mapCommentDoc(cDoc);
        const postId = comment.postId || '';
        const list = grouped.get(postId) || [];
        list.push(comment);
        grouped.set(postId, list);
      }
      grouped.forEach((list) => {
        list.sort((a, b) => (a.createdAtMs || 0) - (b.createdAtMs || 0));
      });
      onData(grouped);
    },
    (error) => {
      const err = buildFirestoreError(error, OperationType.LIST, path);
      onError?.(err);
    }
  );
}

export async function fetchSinglePostDoc(uid: string, postId: string): Promise<Post | null> {
  if (!postId) return null;
  try {
    const postSnap = await getDoc(doc(db, FIRESTORE_COLLECTIONS.posts, postId));
    if (!postSnap.exists()) return null;
    const localityId = String(postSnap.data().localityId || '');
    const [commentsSnap, likedSet, bookmarkedSet] = await Promise.all([
      localityId
        ? getDocs(
            query(
              collection(db, FIRESTORE_COLLECTIONS.comments),
              where('localityId', '==', localityId),
              limit(150)
            )
          )
        : Promise.resolve(null),
      checkMarkers(FIRESTORE_COLLECTIONS.posts, 'likes', [postId], uid),
      checkMarkers(FIRESTORE_COLLECTIONS.posts, 'bookmarks', [postId], uid),
    ]);

    const commentsByPost = new Map<string, PostComment[]>();
    if (commentsSnap) {
      const list = commentsSnap.docs
        .map((cDoc) => mapCommentDoc(cDoc))
        .filter((c) => c.postId === postId)
        .sort((a, b) => (a.createdAtMs || 0) - (b.createdAtMs || 0));
      commentsByPost.set(postId, list);
    }

    return mapPostDoc(postSnap, localityId, commentsByPost, likedSet, bookmarkedSet);
  } catch (error) {
    console.warn('Unable to fetch target post:', error);
    return null;
  }
}

export function subscribeNotifications(
  uid: string,
  onData: (items: NotificationItem[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const path = FIRESTORE_COLLECTIONS.notifications;
  const q = query(collection(db, path), where('userId', '==', uid), limit(150));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((nDoc) => {
          const d = nDoc.data();
          const createdAtMs = toMillis(d.createdAt);
          return {
            id: nDoc.id,
            userId: String(d.userId || uid),
            localityId: String(d.localityId || ''),
            type: (d.type as NotificationType) || NotificationType.Announcement,
            title: String(d.title || ''),
            body: String(d.body || ''),
            timestamp: formatRelativeTime(createdAtMs),
            createdAtMs,
            read: Boolean(d.read),
            targetSection: (d.targetSection as NavSection) || NavSection.Home,
            targetType: typeof d.targetType === 'string' ? (d.targetType as NotificationTargetType) : undefined,
            targetId: typeof d.targetId === 'string' ? d.targetId : undefined,
            targetCommentId: typeof d.targetCommentId === 'string' ? d.targetCommentId : undefined,
            actorId: typeof d.actorId === 'string' ? d.actorId : undefined,
            actorName: String(d.actorName || ''),
            actorAvatarUrl: typeof d.actorAvatarUrl === 'string' ? d.actorAvatarUrl : undefined,
          };
        })
        .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
      onData(items);
    },
    (error) => {
      const err = buildFirestoreError(error, OperationType.LIST, path);
      onError?.(err);
    }
  );
}

export async function markNotificationReadDoc(notificationId: string): Promise<void> {
  const path = `${FIRESTORE_COLLECTIONS.notifications}/${notificationId}`;
  try {
    await updateDoc(doc(db, FIRESTORE_COLLECTIONS.notifications, notificationId), { read: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markAllNotificationsReadBatch(ids: string[]): Promise<void> {
  const uniqueIds = Array.from(new Set(ids.filter(Boolean)));
  if (uniqueIds.length === 0) return;
  const path = FIRESTORE_COLLECTIONS.notifications;
  const CHUNK_SIZE = 400;
  try {
    for (let i = 0; i < uniqueIds.length; i += CHUNK_SIZE) {
      const slice = uniqueIds.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(db);
      slice.forEach((id) => {
        batch.update(doc(db, FIRESTORE_COLLECTIONS.notifications, id), { read: true });
      });
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

interface NotificationCreateInput {
  userId: string;
  localityId: string;
  type: NotificationType;
  title: string;
  body: string;
  targetSection: NavSection;
  targetType: NotificationTargetType;
  targetId: string;
  targetCommentId?: string;
  actorId: string;
  actorName: string;
  actorAvatarUrl?: string;
}

function isValidFirestoreId(id: string | undefined): id is string {
  return Boolean(id && /^[a-zA-Z0-9_-]{1,128}$/.test(id));
}

function buildNotificationDocData(input: NotificationCreateInput): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    userId: input.userId.slice(0, 128),
    localityId: input.localityId.slice(0, 128),
    type: input.type,
    title: input.title.trim().slice(0, 160) || 'Neighbourhood Update',
    body: input.body.trim().slice(0, 400) || 'Open to view details.',
    targetSection: input.targetSection.slice(0, 40),
    targetType: input.targetType,
    targetId: input.targetId.slice(0, 128),
    actorId: input.actorId.slice(0, 128),
    actorName: input.actorName.trim().slice(0, 100) || 'Neighbour',
    read: false,
    createdAt: serverTimestamp(),
  };
  if (isValidFirestoreId(input.targetCommentId)) {
    payload.targetCommentId = input.targetCommentId;
  }
  const avatar = sanitizeUrl(input.actorAvatarUrl);
  if (avatar) {
    payload.actorAvatarUrl = avatar;
  }
  return payload;
}

async function createNotificationSafe(input: NotificationCreateInput): Promise<void> {
  if (!isValidFirestoreId(input.userId) || !isValidFirestoreId(input.localityId) || !isValidFirestoreId(input.targetId)) {
    return;
  }
  try {
    await setDoc(doc(collection(db, FIRESTORE_COLLECTIONS.notifications)), buildNotificationDocData(input));
  } catch (error) {
    console.warn('Notification dispatch skipped:', error);
  }
}

async function fanOutNotificationsSafe(
  recipientIds: string[],
  buildInput: (recipientId: string) => NotificationCreateInput
): Promise<void> {
  const uniqueIds = Array.from(new Set(recipientIds.filter((id) => isValidFirestoreId(id))));
  if (uniqueIds.length === 0) return;
  const CHUNK_SIZE = 25;
  for (let i = 0; i < uniqueIds.length; i += CHUNK_SIZE) {
    const slice = uniqueIds.slice(i, i + CHUNK_SIZE);
    try {
      const batch = writeBatch(db);
      slice.forEach((recipientId) => {
        const input = buildInput(recipientId);
        batch.set(doc(collection(db, FIRESTORE_COLLECTIONS.notifications)), buildNotificationDocData(input));
      });
      await batch.commit();
    } catch (error) {
      console.warn('Notification batch fan-out skipped:', error);
    }
  }
}

export async function notifyPostLike(params: {
  post: Post;
  actor: UserProfile;
}): Promise<void> {
  if (!params.post.authorId || params.post.authorId === params.actor.id) return;
  await createNotificationSafe({
    userId: params.post.authorId,
    localityId: params.post.localityId,
    type: NotificationType.Like,
    title: `${params.actor.name} liked your post`,
    body: params.post.content.slice(0, 180),
    targetSection: NavSection.Home,
    targetType: 'post',
    targetId: params.post.id,
    actorId: params.actor.id,
    actorName: params.actor.name,
    actorAvatarUrl: params.actor.avatarUrl,
  });
}

export async function notifyPostComments(params: {
  post: Post;
  commentId: string;
  content: string;
  actor: UserProfile;
  replyTo?: { commentId: string; authorId: string; authorName: string };
}): Promise<void> {
  const excerpt = `“${params.content.trim().slice(0, 220)}”`;
  const replyAuthorId = params.replyTo?.authorId;

  if (replyAuthorId && replyAuthorId !== params.actor.id) {
    await createNotificationSafe({
      userId: replyAuthorId,
      localityId: params.post.localityId,
      type: NotificationType.CommentReply,
      title: `${params.actor.name} replied to your comment`,
      body: excerpt,
      targetSection: NavSection.Home,
      targetType: 'comment',
      targetId: params.post.id,
      targetCommentId: params.commentId,
      actorId: params.actor.id,
      actorName: params.actor.name,
      actorAvatarUrl: params.actor.avatarUrl,
    });
  }

  if (
    params.post.authorId &&
    params.post.authorId !== params.actor.id &&
    params.post.authorId !== replyAuthorId
  ) {
    await createNotificationSafe({
      userId: params.post.authorId,
      localityId: params.post.localityId,
      type: NotificationType.Comment,
      title: `${params.actor.name} commented on your post`,
      body: excerpt,
      targetSection: NavSection.Home,
      targetType: 'comment',
      targetId: params.post.id,
      targetCommentId: params.commentId,
      actorId: params.actor.id,
      actorName: params.actor.name,
      actorAvatarUrl: params.actor.avatarUrl,
    });
  }
}

export async function notifyLocalityBulletin(params: {
  postId: string;
  localityId: string;
  localityName: string;
  category: PostCategory;
  content: string;
  actor: UserProfile;
}): Promise<void> {
  if (
    params.category !== PostCategory.OfficialAnnouncement &&
    params.category !== PostCategory.CriticalAlert
  ) {
    return;
  }
  const memberIds = await fetchLocalityMemberIds(params.localityId);
  const recipients = memberIds.filter((uid) => uid !== params.actor.id);
  const isCritical = params.category === PostCategory.CriticalAlert;

  await fanOutNotificationsSafe(recipients, (recipientId) => ({
    userId: recipientId,
    localityId: params.localityId,
    type: isCritical ? NotificationType.CriticalAlert : NotificationType.Announcement,
    title: isCritical
      ? `Critical Alert in ${params.localityName}`
      : `Official Announcement · ${params.localityName}`,
    body: params.content.trim().slice(0, 220),
    targetSection: NavSection.Announcements,
    targetType: 'post',
    targetId: params.postId,
    actorId: params.actor.id,
    actorName: params.actor.name,
    actorAvatarUrl: params.actor.avatarUrl,
  }));
}

export async function notifyCivicIssueSupport(params: {
  issue: CivicIssue;
  actor: UserProfile;
}): Promise<void> {
  if (!params.issue.reporterId || params.issue.reporterId === params.actor.id) return;
  await createNotificationSafe({
    userId: params.issue.reporterId,
    localityId: params.issue.localityId,
    type: NotificationType.CivicSupport,
    title: `${params.actor.name} supported issue #${params.issue.referenceCode}`,
    body: params.issue.title.slice(0, 200),
    targetSection: NavSection.CivicIssues,
    targetType: 'issue',
    targetId: params.issue.id,
    actorId: params.actor.id,
    actorName: params.actor.name,
    actorAvatarUrl: params.actor.avatarUrl,
  });
}

export async function notifyEventRegistrationConfirmed(params: {
  event: LocalEvent;
  actor: UserProfile;
}): Promise<void> {
  await createNotificationSafe({
    userId: params.actor.id,
    localityId: params.event.localityId,
    type: NotificationType.Event,
    title: `Registration confirmed: ${params.event.title.slice(0, 100)}`,
    body: `${params.event.dateLabel} · ${params.event.timeRange} at ${params.event.venue || params.event.location}`,
    targetSection: NavSection.Events,
    targetType: 'event',
    targetId: params.event.id,
    actorId: params.actor.id,
    actorName: params.event.organizerName || params.actor.name,
    actorAvatarUrl: params.actor.avatarUrl,
  });
}

export async function uploadCommunityImage(uid: string, file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose an image file (PNG, JPG, WebP, or GIF).');
  }
  if (file.size >= 5 * 1024 * 1024) {
    throw new Error('Image must be smaller than 5 MB.');
  }
  if (!FIREBASE_PROJECT_INFO.storageBucket) {
    throw new Error('Firebase Storage is not configured for this project.');
  }
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
  const storageRef = ref(storage, `uploads/${uid}/${Date.now()}_${safeName}`);
  try {
    await uploadBytes(storageRef, file);
    return await getDownloadURL(storageRef);
  } catch (error) {
    const code =
      error && typeof error === 'object' && 'code' in error
        ? String((error as { code?: unknown }).code)
        : '';
    if (code === 'storage/unauthorized') {
      throw new Error('Image upload permission was denied by Firebase Storage rules.');
    }
    throw new Error(
      'Image upload is unavailable for this Firebase project right now. You can continue without an image.'
    );
  }
}

export async function createPostDoc(params: {
  user: UserProfile;
  locality: Locality;
  category: PostCategory;
  content: string;
  locationTag?: string;
  imageUrl?: string;
  imageAlt?: string;
  topicTags?: string[];
}): Promise<string> {
  const postRef = doc(collection(db, FIRESTORE_COLLECTIONS.posts));
  const path = `${FIRESTORE_COLLECTIONS.posts}/${postRef.id}`;
  const isAdminUser = params.user.accountRole === 'admin';
  const isAuthorityUser = isUserAuthorityForLocality(params.user, params.locality.id);
  const safeCategory =
    !isAuthorityUser &&
    (params.category === PostCategory.CriticalAlert ||
      params.category === PostCategory.OfficialAnnouncement)
      ? PostCategory.CommunityUpdate
      : params.category;

  const authorRole = isAdminUser
    ? 'Ward Administrator'
    : isAuthorityUser
      ? (params.user.officialTitle || 'Verified Representative').slice(0, 80)
      : params.user.verifiedResident
        ? 'Verified Resident'
        : 'Resident';

  const payload: Record<string, unknown> = {
    localityId: params.locality.id,
    authorId: params.user.id,
    authorName: params.user.name.slice(0, 100),
    authorHandle: params.user.handle.slice(0, 60),
    authorRole,
    authorVerified: isAuthorityUser,
    category: safeCategory,
    content: params.content.trim().slice(0, 1000),
    locationTag: (params.locationTag?.trim() || `${params.locality.name} ${params.locality.wardCode}`).slice(0, 120),
    pinned: false,
    likesCount: 0,
    bookmarksCount: 0,
    sharesCount: 0,
    commentsCount: 0,
    topicTags: Array.from(
      new Set(
        (params.topicTags || [])
          .map((t) => t.replace(/^#/, '').trim().slice(0, 40))
          .filter(Boolean)
      )
    ).slice(0, 10),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const avatar = sanitizeUrl(params.user.avatarUrl);
  if (avatar) payload.authorAvatarUrl = avatar;
  const img = sanitizeUrl(params.imageUrl);
  if (img) payload.imageUrl = img;
  const alt = cleanStr(params.imageAlt, 200);
  if (alt && img) payload.imageAlt = alt;

  try {
    await setDoc(postRef, payload);
    return postRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updatePostDoc(params: {
  postId: string;
  isAuthority: boolean;
  currentCategory: PostCategory;
  content: string;
  category: PostCategory;
  locationTag?: string;
  topicTags?: string[];
  imageUrl?: string | null;
  imageAlt?: string | null;
}): Promise<void> {
  const path = `${FIRESTORE_COLLECTIONS.posts}/${params.postId}`;
  const safeCategory =
    params.isAuthority ||
    params.category === PostCategory.CommunityUpdate ||
    params.category === PostCategory.Discussion
      ? params.category
      : PostCategory.CommunityUpdate;

  const normalizedTags = (params.topicTags || [])
    .map((t) => t.replace(/^#/, '').trim().slice(0, 40))
    .filter(Boolean)
    .slice(0, 10);

  const payload: Record<string, unknown> = {
    content: params.content.trim().slice(0, 1000),
    category: safeCategory,
    topicTags: normalizedTags,
    updatedAt: serverTimestamp(),
  };

  if (params.locationTag !== undefined) {
    const cleanedLoc = cleanStr(params.locationTag, 120);
    payload.locationTag = cleanedLoc ?? deleteField();
  }

  if (params.imageUrl === null) {
    payload.imageUrl = deleteField();
    payload.imageAlt = deleteField();
  } else if (params.imageUrl !== undefined) {
    const safeUrl = sanitizeUrl(params.imageUrl);
    if (safeUrl) {
      payload.imageUrl = safeUrl;
      const alt = cleanStr(params.imageAlt || undefined, 200);
      payload.imageAlt = alt ?? deleteField();
    }
  }

  try {
    await updateDoc(doc(db, FIRESTORE_COLLECTIONS.posts, params.postId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function togglePostPinAdmin(postId: string, nextPinned: boolean): Promise<void> {
  const path = `${FIRESTORE_COLLECTIONS.posts}/${postId}`;
  try {
    await updateDoc(doc(db, FIRESTORE_COLLECTIONS.posts, postId), {
      pinned: nextPinned,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deletePostDoc(postId: string): Promise<void> {
  const path = `${FIRESTORE_COLLECTIONS.posts}/${postId}`;
  try {
    await deleteDoc(doc(db, FIRESTORE_COLLECTIONS.posts, postId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function togglePostLikeTransaction(params: {
  postId: string;
  uid: string;
}): Promise<{ liked: boolean; likesCount: number }> {
  const path = `${FIRESTORE_COLLECTIONS.posts}/${params.postId}`;
  try {
    return await runTransaction(db, async (tx) => {
      const postRef = doc(db, FIRESTORE_COLLECTIONS.posts, params.postId);
      const likeRef = doc(db, FIRESTORE_COLLECTIONS.posts, params.postId, 'likes', params.uid);
      const [postSnap, likeSnap] = await Promise.all([tx.get(postRef), tx.get(likeRef)]);

      if (!postSnap.exists()) {
        throw new Error('Post no longer exists.');
      }
      const currentLikes = Number(postSnap.data().likesCount || 0);

      if (likeSnap.exists()) {
        const nextCount = Math.max(0, currentLikes - 1);
        tx.delete(likeRef);
        tx.update(postRef, {
          likesCount: nextCount,
          updatedAt: serverTimestamp(),
        });
        return { liked: false, likesCount: nextCount };
      }

      const nextCount = currentLikes + 1;
      tx.set(likeRef, { userId: params.uid, createdAt: serverTimestamp() });
      tx.update(postRef, {
        likesCount: nextCount,
        updatedAt: serverTimestamp(),
      });
      return { liked: true, likesCount: nextCount };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function togglePostBookmarkTransaction(params: {
  postId: string;
  uid: string;
}): Promise<{ bookmarked: boolean; bookmarksCount: number }> {
  const path = `${FIRESTORE_COLLECTIONS.posts}/${params.postId}`;
  try {
    return await runTransaction(db, async (tx) => {
      const postRef = doc(db, FIRESTORE_COLLECTIONS.posts, params.postId);
      const bmRef = doc(db, FIRESTORE_COLLECTIONS.posts, params.postId, 'bookmarks', params.uid);
      const [postSnap, bmSnap] = await Promise.all([tx.get(postRef), tx.get(bmRef)]);

      if (!postSnap.exists()) {
        throw new Error('Post no longer exists.');
      }
      const currentBookmarks = Number(postSnap.data().bookmarksCount || 0);

      if (bmSnap.exists()) {
        const nextCount = Math.max(0, currentBookmarks - 1);
        tx.delete(bmRef);
        tx.update(postRef, {
          bookmarksCount: nextCount,
          updatedAt: serverTimestamp(),
        });
        return { bookmarked: false, bookmarksCount: nextCount };
      }

      const nextCount = currentBookmarks + 1;
      tx.set(bmRef, { userId: params.uid, createdAt: serverTimestamp() });
      tx.update(postRef, {
        bookmarksCount: nextCount,
        updatedAt: serverTimestamp(),
      });
      return { bookmarked: true, bookmarksCount: nextCount };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function incrementPostSharesDoc(postId: string): Promise<void> {
  const path = `${FIRESTORE_COLLECTIONS.posts}/${postId}`;
  try {
    await updateDoc(doc(db, FIRESTORE_COLLECTIONS.posts, postId), {
      sharesCount: increment(1),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function addCommentTransaction(params: {
  postId: string;
  localityId: string;
  user: UserProfile;
  content: string;
  replyTo?: { commentId: string; authorId: string; authorName: string };
}): Promise<{ commentId: string; commentsCount: number }> {
  const commentRef = doc(collection(db, FIRESTORE_COLLECTIONS.comments));
  const path = `${FIRESTORE_COLLECTIONS.comments}/${commentRef.id}`;
  const isAdminUser = params.user.accountRole === 'admin';
  const isAuthorityUser = isUserAuthorityForLocality(params.user, params.localityId);

  const commentPayload: Record<string, unknown> = {
    postId: params.postId,
    localityId: params.localityId,
    authorId: params.user.id,
    authorName: params.user.name.slice(0, 100),
    authorHandle: params.user.handle.slice(0, 60),
    authorVerified: isAuthorityUser,
    content: params.content.trim().slice(0, 500),
    createdAt: serverTimestamp(),
  };
  if (isAdminUser) {
    commentPayload.authorRole = 'Ward Administrator';
  } else if (isAuthorityUser) {
    commentPayload.authorRole = (params.user.officialTitle || 'Verified Representative').slice(0, 80);
  }
  const avatar = sanitizeUrl(params.user.avatarUrl);
  if (avatar) commentPayload.authorAvatarUrl = avatar;

  if (
    params.replyTo &&
    isValidFirestoreId(params.replyTo.commentId) &&
    isValidFirestoreId(params.replyTo.authorId)
  ) {
    commentPayload.replyToCommentId = params.replyTo.commentId;
    commentPayload.replyToAuthorId = params.replyTo.authorId;
    const replyName = cleanStr(params.replyTo.authorName, 100);
    if (replyName) commentPayload.replyToAuthorName = replyName;
  }

  try {
    return await runTransaction(db, async (tx) => {
      const postRef = doc(db, FIRESTORE_COLLECTIONS.posts, params.postId);
      const postSnap = await tx.get(postRef);
      if (!postSnap.exists()) {
        throw new Error('Post no longer exists.');
      }
      const nextCount = Number(postSnap.data().commentsCount || 0) + 1;
      tx.set(commentRef, commentPayload);
      tx.update(postRef, {
        commentsCount: nextCount,
        updatedAt: serverTimestamp(),
      });
      return { commentId: commentRef.id, commentsCount: nextCount };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCommentTransaction(params: {
  postId: string;
  commentId: string;
}): Promise<{ commentsCount: number }> {
  const path = `${FIRESTORE_COLLECTIONS.comments}/${params.commentId}`;
  try {
    return await runTransaction(db, async (tx) => {
      const postRef = doc(db, FIRESTORE_COLLECTIONS.posts, params.postId);
      const commentRef = doc(db, FIRESTORE_COLLECTIONS.comments, params.commentId);
      const [postSnap, commentSnap] = await Promise.all([tx.get(postRef), tx.get(commentRef)]);

      if (!commentSnap.exists()) {
        const count = postSnap.exists() ? Number(postSnap.data().commentsCount || 0) : 0;
        return { commentsCount: count };
      }

      tx.delete(commentRef);
      if (postSnap.exists()) {
        const currentCount = Number(postSnap.data().commentsCount || 0);
        const nextCount = Math.max(0, currentCount - 1);
        if (currentCount >= 1) {
          tx.update(postRef, {
            commentsCount: nextCount,
            updatedAt: serverTimestamp(),
          });
        }
        return { commentsCount: nextCount };
      }
      return { commentsCount: 0 };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeLocalityIssues(
  uid: string,
  localityId: string,
  onData: (issues: CivicIssue[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const path = FIRESTORE_COLLECTIONS.issues;
  const q = query(collection(db, path), where('localityId', '==', localityId), limit(60));
  let seq = 0;

  return onSnapshot(
    q,
    (snap) => {
      const currentSeq = ++seq;
      const docIds = snap.docs.map((d) => d.id);
      void checkMarkers(FIRESTORE_COLLECTIONS.issues, 'supporters', docIds, uid)
        .then((supportedSet) => {
          if (currentSeq !== seq) return;
          const items = snap.docs
            .map((iDoc) => mapIssueDoc(iDoc, localityId, supportedSet))
            .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
          onData(items);
        })
        .catch((error) => {
          const err = buildFirestoreError(error, OperationType.LIST, path);
          onError?.(err);
        });
    },
    (error) => {
      const err = buildFirestoreError(error, OperationType.LIST, path);
      onError?.(err);
    }
  );
}

export function subscribeLocalityIssueComments(
  localityId: string,
  onData: (commentsByIssue: Map<string, IssueComment[]>) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const path = FIRESTORE_COLLECTIONS.issueComments;
  const q = query(collection(db, path), where('localityId', '==', localityId), limit(200));

  return onSnapshot(
    q,
    (snap) => {
      const grouped = new Map<string, IssueComment[]>();
      for (const cDoc of snap.docs) {
        const comment = mapIssueCommentDoc(cDoc);
        const list = grouped.get(comment.issueId) || [];
        list.push(comment);
        grouped.set(comment.issueId, list);
      }
      grouped.forEach((list) => {
        list.sort((a, b) => a.createdAtMs - b.createdAtMs);
      });
      onData(grouped);
    },
    (error) => {
      const err = buildFirestoreError(error, OperationType.LIST, path);
      onError?.(err);
    }
  );
}

export async function createIssueBatch(params: {
  user: UserProfile;
  locality: Locality;
  referenceCode: string;
  title: string;
  description: string;
  category: IssueCategory;
  location: string;
  coordinates?: IssueCoordinates;
  imageUrl?: string;
}): Promise<string> {
  const issueRef = doc(collection(db, FIRESTORE_COLLECTIONS.issues));
  const path = `${FIRESTORE_COLLECTIONS.issues}/${issueRef.id}`;
  const step: IssueProgressStep = {
    id: `ph-${Date.now()}`,
    status: IssueStatus.Submitted,
    date: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
    actor: `${params.user.name.slice(0, 80)} (Resident)`,
    note: 'Initial civic issue report logged and routed for ward triage.',
  };

  const issuePayload: Record<string, unknown> = {
    localityId: params.locality.id,
    referenceCode: params.referenceCode.slice(0, 24),
    title: params.title.trim().slice(0, 160),
    description: params.description.trim().slice(0, 1000),
    category: params.category,
    status: IssueStatus.Submitted,
    location: params.location.trim().slice(0, 160),
    reporterId: params.user.id,
    reportedBy: params.user.name.slice(0, 100),
    assignedDepartment: 'Ward Civic Intake Desk',
    upvotes: 1,
    commentsCount: 0,
    progressHistory: [step],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (
    params.coordinates &&
    typeof params.coordinates.lat === 'number' &&
    typeof params.coordinates.lng === 'number' &&
    Number.isFinite(params.coordinates.lat) &&
    Number.isFinite(params.coordinates.lng) &&
    params.coordinates.lat >= -90 &&
    params.coordinates.lat <= 90 &&
    params.coordinates.lng >= -180 &&
    params.coordinates.lng <= 180
  ) {
    issuePayload.coordinates = {
      lat: Number(params.coordinates.lat.toFixed(6)),
      lng: Number(params.coordinates.lng.toFixed(6)),
    };
  }

  const img = sanitizeUrl(params.imageUrl);
  if (img) {
    issuePayload.imageUrl = img;
    issuePayload.imageAlt = params.title.trim().slice(0, 200);
  }

  try {
    const batch = writeBatch(db);
    batch.set(issueRef, issuePayload);
    batch.set(doc(db, FIRESTORE_COLLECTIONS.issues, issueRef.id, 'supporters', params.user.id), {
      userId: params.user.id,
      createdAt: serverTimestamp(),
    });
    batch.set(doc(collection(db, FIRESTORE_COLLECTIONS.notifications)), {
      userId: params.user.id,
      localityId: params.locality.id,
      type: NotificationType.CivicProgress,
      title: `Civic report #${params.referenceCode} submitted`,
      body: `${params.title.trim().slice(0, 160)} at ${params.location.trim().slice(0, 120)} has been routed to Ward Civic Intake Desk.`,
      targetSection: NavSection.CivicIssues,
      targetType: 'issue',
      targetId: issueRef.id,
      actorId: params.user.id,
      actorName: 'Ward Civic Intake Desk',
      read: false,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    return issueRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function toggleIssueSupportTransaction(params: {
  issueId: string;
  uid: string;
}): Promise<{ supported: boolean; upvotes: number }> {
  const path = `${FIRESTORE_COLLECTIONS.issues}/${params.issueId}`;
  try {
    return await runTransaction(db, async (tx) => {
      const issueRef = doc(db, FIRESTORE_COLLECTIONS.issues, params.issueId);
      const supRef = doc(db, FIRESTORE_COLLECTIONS.issues, params.issueId, 'supporters', params.uid);
      const [issueSnap, supSnap] = await Promise.all([tx.get(issueRef), tx.get(supRef)]);

      if (!issueSnap.exists()) {
        throw new Error('Civic issue no longer exists.');
      }
      const data = issueSnap.data();
      if (data.status === IssueStatus.Resolved) {
        throw new Error('Resolved issues cannot be modified.');
      }

      const currentUpvotes = Number(data.upvotes || 0);
      if (supSnap.exists()) {
        const nextCount = Math.max(0, currentUpvotes - 1);
        tx.delete(supRef);
        tx.update(issueRef, {
          upvotes: nextCount,
          updatedAt: serverTimestamp(),
        });
        return { supported: false, upvotes: nextCount };
      }

      const nextCount = currentUpvotes + 1;
      tx.set(supRef, { userId: params.uid, createdAt: serverTimestamp() });
      tx.update(issueRef, {
        upvotes: nextCount,
        updatedAt: serverTimestamp(),
      });
      return { supported: true, upvotes: nextCount };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function addIssueCommentTransaction(params: {
  issueId: string;
  localityId: string;
  user: UserProfile;
  content: string;
}): Promise<{ commentId: string; commentsCount: number }> {
  const commentRef = doc(collection(db, FIRESTORE_COLLECTIONS.issueComments));
  const path = `${FIRESTORE_COLLECTIONS.issueComments}/${commentRef.id}`;
  const isAdminUser = params.user.accountRole === 'admin';
  const isAuthorityUser = isUserAuthorityForLocality(params.user, params.localityId);

  const commentPayload: Record<string, unknown> = {
    issueId: params.issueId,
    localityId: params.localityId,
    authorId: params.user.id,
    authorName: params.user.name.slice(0, 100),
    authorHandle: params.user.handle.slice(0, 60),
    authorVerified: isAuthorityUser,
    content: params.content.trim().slice(0, 500),
    createdAt: serverTimestamp(),
  };
  if (isAdminUser) {
    commentPayload.authorRole = 'Ward Administrator';
  } else if (isAuthorityUser) {
    commentPayload.authorRole = (params.user.officialTitle || 'Verified Representative').slice(0, 80);
  }
  const avatar = sanitizeUrl(params.user.avatarUrl);
  if (avatar) commentPayload.authorAvatarUrl = avatar;

  try {
    return await runTransaction(db, async (tx) => {
      const issueRef = doc(db, FIRESTORE_COLLECTIONS.issues, params.issueId);
      const issueSnap = await tx.get(issueRef);
      if (!issueSnap.exists()) {
        throw new Error('Civic issue no longer exists.');
      }
      const nextCount = Number(issueSnap.data().commentsCount || 0) + 1;
      tx.set(commentRef, commentPayload);
      tx.update(issueRef, {
        commentsCount: nextCount,
        updatedAt: serverTimestamp(),
      });
      return { commentId: commentRef.id, commentsCount: nextCount };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteIssueCommentTransaction(params: {
  issueId: string;
  commentId: string;
}): Promise<{ commentsCount: number }> {
  const path = `${FIRESTORE_COLLECTIONS.issueComments}/${params.commentId}`;
  try {
    return await runTransaction(db, async (tx) => {
      const issueRef = doc(db, FIRESTORE_COLLECTIONS.issues, params.issueId);
      const commentRef = doc(db, FIRESTORE_COLLECTIONS.issueComments, params.commentId);
      const [issueSnap, commentSnap] = await Promise.all([tx.get(issueRef), tx.get(commentRef)]);

      if (!commentSnap.exists()) {
        const count = issueSnap.exists() ? Number(issueSnap.data().commentsCount || 0) : 0;
        return { commentsCount: count };
      }

      tx.delete(commentRef);
      if (issueSnap.exists()) {
        const currentCount = Number(issueSnap.data().commentsCount || 0);
        const nextCount = Math.max(0, currentCount - 1);
        if (currentCount >= 1) {
          tx.update(issueRef, {
            commentsCount: nextCount,
            updatedAt: serverTimestamp(),
          });
        }
        return { commentsCount: nextCount };
      }
      return { commentsCount: 0 };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchIssueSupporterIds(issueId: string): Promise<string[]> {
  if (!issueId) return [];
  try {
    const snap = await getDocs(
      query(collection(db, FIRESTORE_COLLECTIONS.issues, issueId, 'supporters'), limit(200))
    );
    return snap.docs.map((d) => String(d.data().userId || d.id)).filter(Boolean);
  } catch (error) {
    console.warn('Could not fetch issue supporters:', error);
    return [];
  }
}

export async function updateIssueStatusAuthority(params: {
  issue: CivicIssue;
  nextStatus: IssueStatus;
  officialNote: string;
  assignedDepartment?: string;
  actorUid: string;
  actorName: string;
  actorAvatarUrl?: string;
}): Promise<void> {
  const path = `${FIRESTORE_COLLECTIONS.issues}/${params.issue.id}`;
  const cleanedNote = params.officialNote.trim().slice(0, 500);
  const cleanedDept = cleanStr(params.assignedDepartment, 120);
  const step: IssueProgressStep = {
    id: `ph-${Date.now()}`,
    status: params.nextStatus,
    date: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
    actor: params.actorName.slice(0, 80),
    note: cleanedNote.slice(0, 300) || `Status moved to ${params.nextStatus}.`,
  };
  const nextHistory = [...(params.issue.progressHistory || []), step].slice(-20);

  const updatePayload: Record<string, unknown> = {
    status: params.nextStatus,
    officialNote: cleanedNote,
    progressHistory: nextHistory,
    updatedAt: serverTimestamp(),
  };
  if (cleanedDept) {
    updatePayload.assignedDepartment = cleanedDept;
  }

  try {
    await updateDoc(doc(db, FIRESTORE_COLLECTIONS.issues, params.issue.id), updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  const supporterIds = await fetchIssueSupporterIds(params.issue.id);
  const recipientIds = [params.issue.reporterId || '', ...supporterIds].filter(
    (uid) => Boolean(uid) && uid !== params.actorUid
  );

  await fanOutNotificationsSafe(recipientIds, (recipientId) => ({
    userId: recipientId,
    localityId: params.issue.localityId,
    type: NotificationType.CivicProgress,
    title: `Issue #${params.issue.referenceCode} updated to ${params.nextStatus}`,
    body: cleanedNote.slice(0, 380) || params.issue.title,
    targetSection: NavSection.CivicIssues,
    targetType: 'issue',
    targetId: params.issue.id,
    actorId: params.actorUid,
    actorName: params.actorName.slice(0, 100),
    actorAvatarUrl: params.actorAvatarUrl,
  }));
}

export function subscribeLocalityEvents(
  uid: string,
  localityId: string,
  onData: (events: LocalEvent[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const path = FIRESTORE_COLLECTIONS.events;
  const q = query(collection(db, path), where('localityId', '==', localityId), limit(60));
  let seq = 0;

  return onSnapshot(
    q,
    (snap) => {
      const currentSeq = ++seq;
      const docIds = snap.docs.map((d) => d.id);
      void checkMarkers(FIRESTORE_COLLECTIONS.events, 'attendees', docIds, uid)
        .then((attendingSet) => {
          if (currentSeq !== seq) return;
          const items = snap.docs
            .map((eDoc) => mapEventDoc(eDoc, localityId, attendingSet))
            .sort((a, b) => (a.eventDate || '9999-12-31').localeCompare(b.eventDate || '9999-12-31'));
          onData(items);
        })
        .catch((error) => {
          const err = buildFirestoreError(error, OperationType.LIST, path);
          onError?.(err);
        });
    },
    (error) => {
      const err = buildFirestoreError(error, OperationType.LIST, path);
      onError?.(err);
    }
  );
}

export function subscribeLocalityEventVolunteers(
  localityId: string,
  onData: (signups: EventVolunteerSignup[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const path = FIRESTORE_COLLECTIONS.eventVolunteers;
  const q = query(collection(db, path), where('localityId', '==', localityId), limit(200));

  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((vDoc) => mapEventVolunteerDoc(vDoc))
        .sort((a, b) => a.createdAtMs - b.createdAtMs);
      onData(items);
    },
    (error) => {
      const err = buildFirestoreError(error, OperationType.LIST, path);
      onError?.(err);
    }
  );
}

export function subscribeLocalityEventPledges(
  localityId: string,
  onData: (pledges: EventPledgeRecord[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const path = FIRESTORE_COLLECTIONS.eventPledges;
  const q = query(collection(db, path), where('localityId', '==', localityId), limit(200));

  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((pDoc) => mapEventPledgeDoc(pDoc))
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(items);
    },
    (error) => {
      const err = buildFirestoreError(error, OperationType.LIST, path);
      onError?.(err);
    }
  );
}

export interface CreateEventPayload {
  user: UserProfile;
  localityId: string;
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

export async function createEventBatch(params: CreateEventPayload): Promise<string> {
  const evtRef = doc(collection(db, FIRESTORE_COLLECTIONS.events));
  const path = `${FIRESTORE_COLLECTIONS.events}/${evtRef.id}`;
  const isAdmin = params.user.accountRole === 'admin';
  const dateLabel = formatDateLabelFromIso(params.eventDate).slice(0, 40);
  const timeRange = formatTimeRange(params.startTime, params.endTime).slice(0, 60);

  const payload: Record<string, unknown> = {
    localityId: params.localityId,
    title: params.title.trim().slice(0, 160),
    description: params.description.trim().slice(0, 1000),
    dateLabel,
    eventDate: params.eventDate.trim().slice(0, 20),
    startTime: params.startTime.trim().slice(0, 20),
    endTime: params.endTime.trim().slice(0, 20),
    timeRange,
    venue: params.venue.trim().slice(0, 160),
    location: params.location.trim().slice(0, 160),
    organizerId: params.user.id,
    organizerName: params.user.name.slice(0, 100),
    organizerVerified: isAdmin,
    category: params.category,
    attendeesCount: 1,
    capacity: Math.min(10000, Math.max(2, Math.round(params.capacity))),
    isPaid: Boolean(params.isPaid),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const contact = cleanStr(params.organizerContact, 160);
  if (contact) payload.organizerContact = contact;

  const deadline = cleanStr(params.registrationDeadline, 24);
  if (deadline) payload.registrationDeadline = deadline;

  if (params.isPaid) {
    const priceLabel = cleanStr(params.ticketPriceLabel, 60);
    if (priceLabel) payload.ticketPriceLabel = priceLabel;
  }

  const img = sanitizeUrl(params.imageUrl);
  if (img) {
    payload.imageUrl = img;
    payload.imageAlt = cleanStr(params.imageAlt, 200) || params.title.trim().slice(0, 200);
  }

  if (params.volunteerRoles && params.volunteerRoles.length > 0) {
    const cleanedRoles: VolunteerRole[] = params.volunteerRoles
      .filter((r) => r.title.trim().length > 0)
      .slice(0, 10)
      .map((r, idx) => {
        const roleObj: VolunteerRole = {
          id: sanitizeRoleId(r.title, idx),
          title: r.title.trim().slice(0, 100),
          spotsTotal: Math.min(500, Math.max(1, Math.round(r.spotsTotal || 1))),
        };
        const desc = cleanStr(r.description, 200);
        if (desc) roleObj.description = desc;
        return roleObj;
      });
    if (cleanedRoles.length > 0) {
      payload.volunteerRoles = cleanedRoles;
    }
  }

  if (params.fundraising && params.fundraising.purpose.trim().length >= 2 && params.fundraising.goalAmount > 0) {
    const fundraisingObj: Record<string, unknown> = {
      purpose: params.fundraising.purpose.trim().slice(0, 300),
      goalAmount: Math.min(10000000, Math.max(1, Math.round(params.fundraising.goalAmount))),
      currency: cleanStr(params.fundraising.currency, 10) || 'USD',
    };
    const instr = cleanStr(params.fundraising.instructions, 300);
    if (instr) fundraisingObj.instructions = instr;
    payload.fundraising = fundraisingObj;
  }

  try {
    const batch = writeBatch(db);
    batch.set(evtRef, payload);
    batch.set(doc(db, FIRESTORE_COLLECTIONS.events, evtRef.id, 'attendees', params.user.id), {
      userId: params.user.id,
      createdAt: serverTimestamp(),
    });
    batch.set(doc(collection(db, FIRESTORE_COLLECTIONS.notifications)), {
      userId: params.user.id,
      localityId: params.localityId,
      type: NotificationType.Event,
      title: `Published event: ${params.title.trim().slice(0, 110)}`,
      body: `Scheduled for ${dateLabel} (${timeRange}) at ${params.venue.trim().slice(0, 100)}.`,
      targetSection: NavSection.Events,
      targetType: 'event',
      targetId: evtRef.id,
      actorId: params.user.id,
      actorName: params.user.name.slice(0, 100),
      read: false,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    return evtRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export interface UpdateEventPayload {
  eventId: string;
  localityId: string;
  currentAttendeesCount: number;
  actor: UserProfile;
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
  imageUrl?: string | null;
  imageAlt?: string | null;
}

export async function fetchEventAttendeeIds(eventId: string): Promise<string[]> {
  if (!eventId) return [];
  try {
    const snap = await getDocs(
      query(collection(db, FIRESTORE_COLLECTIONS.events, eventId, 'attendees'), limit(200))
    );
    return snap.docs.map((d) => String(d.data().userId || d.id)).filter(Boolean);
  } catch (error) {
    console.warn('Could not fetch event attendees:', error);
    return [];
  }
}

export async function updateEventDoc(params: UpdateEventPayload): Promise<void> {
  const path = `${FIRESTORE_COLLECTIONS.events}/${params.eventId}`;
  const dateLabel = formatDateLabelFromIso(params.eventDate).slice(0, 40);
  const timeRange = formatTimeRange(params.startTime, params.endTime).slice(0, 60);
  const safeCapacity = Math.min(
    10000,
    Math.max(2, params.currentAttendeesCount, Math.round(params.capacity))
  );

  const payload: Record<string, unknown> = {
    title: params.title.trim().slice(0, 160),
    description: params.description.trim().slice(0, 1000),
    dateLabel,
    eventDate: params.eventDate.trim().slice(0, 20),
    startTime: params.startTime.trim().slice(0, 20),
    endTime: params.endTime.trim().slice(0, 20),
    timeRange,
    venue: params.venue.trim().slice(0, 160),
    location: params.location.trim().slice(0, 160),
    category: params.category,
    capacity: safeCapacity,
    isPaid: Boolean(params.isPaid),
    updatedAt: serverTimestamp(),
  };

  const contact = cleanStr(params.organizerContact, 160);
  payload.organizerContact = contact ?? deleteField();

  const deadline = cleanStr(params.registrationDeadline, 24);
  payload.registrationDeadline = deadline ?? deleteField();

  if (params.isPaid) {
    const priceLabel = cleanStr(params.ticketPriceLabel, 60);
    payload.ticketPriceLabel = priceLabel ?? deleteField();
  } else {
    payload.ticketPriceLabel = deleteField();
  }

  if (params.imageUrl === null) {
    payload.imageUrl = deleteField();
    payload.imageAlt = deleteField();
  } else if (params.imageUrl !== undefined) {
    const img = sanitizeUrl(params.imageUrl);
    if (img) {
      payload.imageUrl = img;
      payload.imageAlt =
        cleanStr(params.imageAlt || undefined, 200) || params.title.trim().slice(0, 200);
    }
  }

  try {
    await updateDoc(doc(db, FIRESTORE_COLLECTIONS.events, params.eventId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  const attendeeIds = await fetchEventAttendeeIds(params.eventId);
  const recipients = attendeeIds.filter((uid) => uid !== params.actor.id);
  await fanOutNotificationsSafe(recipients, (recipientId) => ({
    userId: recipientId,
    localityId: params.localityId,
    type: NotificationType.EventUpdate,
    title: `Event updated: ${params.title.trim().slice(0, 110)}`,
    body: `Updated schedule: ${dateLabel} · ${timeRange} at ${params.venue.trim().slice(0, 100)}.`,
    targetSection: NavSection.Events,
    targetType: 'event',
    targetId: params.eventId,
    actorId: params.actor.id,
    actorName: params.actor.name.slice(0, 100),
    actorAvatarUrl: params.actor.avatarUrl,
  }));
}

export async function toggleEventRsvpTransaction(params: {
  eventId: string;
  uid: string;
}): Promise<{ registered: boolean; attendeesCount: number }> {
  const path = `${FIRESTORE_COLLECTIONS.events}/${params.eventId}`;
  try {
    return await runTransaction(db, async (tx) => {
      const evtRef = doc(db, FIRESTORE_COLLECTIONS.events, params.eventId);
      const attRef = doc(db, FIRESTORE_COLLECTIONS.events, params.eventId, 'attendees', params.uid);
      const [evtSnap, attSnap] = await Promise.all([tx.get(evtRef), tx.get(attRef)]);

      if (!evtSnap.exists()) {
        throw new Error('This event no longer exists.');
      }

      const data = evtSnap.data();
      const currentAttendees = Number(data.attendeesCount || 0);
      const capacity = Number(data.capacity || 50);

      if (attSnap.exists()) {
        const nextCount = Math.max(0, currentAttendees - 1);
        tx.delete(attRef);
        tx.update(evtRef, {
          attendeesCount: nextCount,
          updatedAt: serverTimestamp(),
        });
        return { registered: false, attendeesCount: nextCount };
      }

      if (currentAttendees >= capacity) {
        throw new Error('This event has reached full registration capacity.');
      }

      const nextCount = currentAttendees + 1;
      tx.set(attRef, { userId: params.uid, createdAt: serverTimestamp() });
      tx.update(evtRef, {
        attendeesCount: nextCount,
        updatedAt: serverTimestamp(),
      });
      return { registered: true, attendeesCount: nextCount };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function signUpEventVolunteerDoc(params: {
  eventId: string;
  localityId: string;
  role: VolunteerRole;
  user: UserProfile;
  note?: string;
}): Promise<string> {
  const signupId = `${params.eventId}_${params.user.id}_${params.role.id}`;
  const path = `${FIRESTORE_COLLECTIONS.eventVolunteers}/${signupId}`;
  const payload: Record<string, unknown> = {
    eventId: params.eventId,
    localityId: params.localityId,
    roleId: params.role.id,
    roleTitle: params.role.title.trim().slice(0, 100),
    userId: params.user.id,
    userName: params.user.name.trim().slice(0, 100),
    createdAt: serverTimestamp(),
  };
  const cleanedNote = cleanStr(params.note, 250);
  if (cleanedNote) payload.note = cleanedNote;

  try {
    await setDoc(doc(db, FIRESTORE_COLLECTIONS.eventVolunteers, signupId), payload);
    return signupId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function withdrawEventVolunteerDoc(signupId: string): Promise<void> {
  const path = `${FIRESTORE_COLLECTIONS.eventVolunteers}/${signupId}`;
  try {
    await deleteDoc(doc(db, FIRESTORE_COLLECTIONS.eventVolunteers, signupId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createEventPledgeDoc(params: {
  eventId: string;
  localityId: string;
  user: UserProfile;
  amount: number;
  note?: string;
}): Promise<string> {
  const pledgeRef = doc(collection(db, FIRESTORE_COLLECTIONS.eventPledges));
  const path = `${FIRESTORE_COLLECTIONS.eventPledges}/${pledgeRef.id}`;
  const roundedAmount = Math.round(params.amount * 100) / 100;
  const payload: Record<string, unknown> = {
    eventId: params.eventId,
    localityId: params.localityId,
    userId: params.user.id,
    userName: params.user.name.trim().slice(0, 100),
    amount: Math.min(1000000, Math.max(1, roundedAmount)),
    createdAt: serverTimestamp(),
  };
  const cleanedNote = cleanStr(params.note, 250);
  if (cleanedNote) payload.note = cleanedNote;

  try {
    await setDoc(pledgeRef, payload);
    return pledgeRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteEventPledgeDoc(pledgeId: string): Promise<void> {
  const path = `${FIRESTORE_COLLECTIONS.eventPledges}/${pledgeId}`;
  try {
    await deleteDoc(doc(db, FIRESTORE_COLLECTIONS.eventPledges, pledgeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function toggleTopicJoinBatch(params: {
  topicId: string;
  uid: string;
  currentlyJoined: boolean;
  currentMembers: number;
}): Promise<void> {
  const path = `${FIRESTORE_COLLECTIONS.topics}/${params.topicId}`;
  try {
    const batch = writeBatch(db);
    const topicRef = doc(db, FIRESTORE_COLLECTIONS.topics, params.topicId);
    const memRef = doc(db, FIRESTORE_COLLECTIONS.topics, params.topicId, 'members', params.uid);

    if (params.currentlyJoined) {
      batch.delete(memRef);
      batch.update(topicRef, {
        membersCount: Math.max(0, params.currentMembers - 1),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(memRef, { userId: params.uid, createdAt: serverTimestamp() });
      batch.update(topicRef, {
        membersCount: params.currentMembers + 1,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function submitModerationReportDoc(params: {
  localityId: string;
  reporterId: string;
  targetType: 'post' | 'comment' | 'issue';
  targetId: string;
  reason: string;
  details?: string;
}): Promise<void> {
  const reportRef = doc(collection(db, FIRESTORE_COLLECTIONS.reports));
  const path = `${FIRESTORE_COLLECTIONS.reports}/${reportRef.id}`;
  const payload: Record<string, unknown> = {
    localityId: params.localityId,
    reporterId: params.reporterId,
    targetType: params.targetType,
    targetId: params.targetId,
    reason: params.reason.trim().slice(0, 120),
    status: 'open',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  const details = cleanStr(params.details, 500);
  if (details) payload.details = details;

  try {
    await setDoc(reportRef, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchOpenReportsForAdmin(): Promise<ReportRecord[]> {
  const path = FIRESTORE_COLLECTIONS.reports;
  try {
    const q = query(collection(db, path), where('status', '==', 'open'), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          localityId: String(data.localityId || ''),
          reporterId: String(data.reporterId || ''),
          targetType: (data.targetType as ReportRecord['targetType']) || 'post',
          targetId: String(data.targetId || ''),
          reason: String(data.reason || ''),
          details: typeof data.details === 'string' ? data.details : undefined,
          status: (data.status as ReportRecord['status']) || 'open',
          reviewedBy: typeof data.reviewedBy === 'string' ? data.reviewedBy : undefined,
          createdAtMs: toMillis(data.createdAt),
        };
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function reviewModerationReportAdmin(params: {
  reportId: string;
  adminUid: string;
  status: 'reviewed' | 'dismissed';
}): Promise<void> {
  const path = `${FIRESTORE_COLLECTIONS.reports}/${params.reportId}`;
  try {
    await updateDoc(doc(db, FIRESTORE_COLLECTIONS.reports, params.reportId), {
      status: params.status,
      reviewedBy: params.adminUid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchAllReportsForAdmin(): Promise<ReportRecord[]> {
  const path = FIRESTORE_COLLECTIONS.reports;
  try {
    const snap = await getDocs(query(collection(db, path), limit(100)));
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          localityId: String(data.localityId || ''),
          reporterId: String(data.reporterId || ''),
          targetType: (data.targetType as ReportRecord['targetType']) || 'post',
          targetId: String(data.targetId || ''),
          reason: String(data.reason || ''),
          details: typeof data.details === 'string' ? data.details : undefined,
          status: (data.status as ReportRecord['status']) || 'open',
          reviewedBy: typeof data.reviewedBy === 'string' ? data.reviewedBy : undefined,
          createdAtMs: toMillis(data.createdAt),
        };
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchReportedTargetPreview(
  targetType: ReportRecord['targetType'],
  targetId: string
): Promise<ReportedContentPreview> {
  try {
    if (targetType === 'post') {
      const snap = await getDoc(doc(db, FIRESTORE_COLLECTIONS.posts, targetId));
      if (!snap.exists()) {
        return { exists: false, title: 'Post removed', excerpt: 'This post has already been deleted.' };
      }
      const d = snap.data();
      return {
        exists: true,
        collectionKind: 'posts',
        title: `${String(d.category || 'Post')} by ${String(d.authorName || 'Resident')}`,
        excerpt: String(d.content || '').slice(0, 220),
        authorName: String(d.authorName || ''),
      };
    }

    if (targetType === 'issue') {
      const snap = await getDoc(doc(db, FIRESTORE_COLLECTIONS.issues, targetId));
      if (!snap.exists()) {
        return { exists: false, title: 'Issue removed', excerpt: 'This civic issue has already been deleted.' };
      }
      const d = snap.data();
      return {
        exists: true,
        collectionKind: 'issues',
        title: `#${String(d.referenceCode || '')} ${String(d.title || 'Civic Issue')}`,
        excerpt: String(d.description || '').slice(0, 220),
        authorName: String(d.reportedBy || ''),
      };
    }

    const postCommentSnap = await getDoc(doc(db, FIRESTORE_COLLECTIONS.comments, targetId));
    if (postCommentSnap.exists()) {
      const d = postCommentSnap.data();
      return {
        exists: true,
        collectionKind: 'comments',
        parentId: String(d.postId || ''),
        title: `Post reply by ${String(d.authorName || 'Resident')}`,
        excerpt: String(d.content || '').slice(0, 220),
        authorName: String(d.authorName || ''),
      };
    }

    const issueCommentSnap = await getDoc(doc(db, FIRESTORE_COLLECTIONS.issueComments, targetId));
    if (issueCommentSnap.exists()) {
      const d = issueCommentSnap.data();
      return {
        exists: true,
        collectionKind: 'issueComments',
        parentId: String(d.issueId || ''),
        title: `Issue comment by ${String(d.authorName || 'Resident')}`,
        excerpt: String(d.content || '').slice(0, 220),
        authorName: String(d.authorName || ''),
      };
    }

    return { exists: false, title: 'Comment removed', excerpt: 'This comment has already been deleted.' };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `${targetType}/${targetId}`);
  }
}

export async function moderateDeleteReportedContentAdmin(params: {
  report: ReportRecord;
  adminUid: string;
}): Promise<void> {
  const { report, adminUid } = params;
  const path = `${FIRESTORE_COLLECTIONS.reports}/${report.id}`;
  try {
    if (report.targetType === 'post') {
      const postRef = doc(db, FIRESTORE_COLLECTIONS.posts, report.targetId);
      const snap = await getDoc(postRef);
      if (snap.exists()) {
        await deleteDoc(postRef);
      }
    } else if (report.targetType === 'issue') {
      const issueRef = doc(db, FIRESTORE_COLLECTIONS.issues, report.targetId);
      const snap = await getDoc(issueRef);
      if (snap.exists()) {
        await deleteDoc(issueRef);
      }
    } else {
      const commentSnap = await getDoc(doc(db, FIRESTORE_COLLECTIONS.comments, report.targetId));
      if (commentSnap.exists()) {
        const postId = String(commentSnap.data().postId || '');
        await deleteCommentTransaction({ postId, commentId: report.targetId });
      } else {
        const issueCommentSnap = await getDoc(
          doc(db, FIRESTORE_COLLECTIONS.issueComments, report.targetId)
        );
        if (issueCommentSnap.exists()) {
          const issueId = String(issueCommentSnap.data().issueId || '');
          await deleteIssueCommentTransaction({ issueId, commentId: report.targetId });
        }
      }
    }

    await updateDoc(doc(db, FIRESTORE_COLLECTIONS.reports, report.id), {
      status: 'reviewed',
      reviewedBy: adminUid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchAllUsersForAdmin(): Promise<UserProfile[]> {
  const path = FIRESTORE_COLLECTIONS.users;
  try {
    const snap = await getDocs(query(collection(db, path), limit(100)));
    const roleRank: Record<AccountRole, number> = {
      admin: 0,
      representative: 1,
      resident: 2,
    };
    return snap.docs
      .map((d) => mapUserDoc(d.id, d.data()))
      .sort((a, b) => {
        const rankDiff = roleRank[a.accountRole] - roleRank[b.accountRole];
        if (rankDiff !== 0) return rankDiff;
        return a.name.localeCompare(b.name);
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function assignUserRoleAndLocalityAdmin(params: {
  adminUid: string;
  adminName: string;
  targetUser: UserProfile;
  nextRole: 'resident' | 'representative';
  localityId: string;
  localityName: string;
  officialTitle?: string;
  department?: string;
}): Promise<void> {
  const path = `${FIRESTORE_COLLECTIONS.users}/${params.targetUser.id}`;
  try {
    const repId = `rep_user_${params.targetUser.id}`;
    const repRef = doc(db, FIRESTORE_COLLECTIONS.representatives, repId);
    const existingRepSnap = await getDoc(repRef);

    // If locality changed or reverting to resident, delete existing rep directory doc first so rule immutable locality check is satisfied
    if (
      existingRepSnap.exists() &&
      (params.nextRole === 'resident' || existingRepSnap.data().localityId !== params.localityId)
    ) {
      await deleteDoc(repRef);
    }

    const membershipId = `${params.targetUser.id}_${params.localityId}`;
    const memRef = doc(db, FIRESTORE_COLLECTIONS.memberships, membershipId);
    const existingMemSnap = await getDoc(memRef);

    const batch = writeBatch(db);
    const userPatch: Record<string, unknown> = {
      accountRole: params.nextRole,
      localityId: params.localityId,
      membershipStatus: 'approved',
      updatedAt: serverTimestamp(),
    };

    const cleanedTitle = cleanStr(params.officialTitle, 100);
    if (params.nextRole === 'representative') {
      userPatch.officialTitle = cleanedTitle || 'Verified Ward Representative';
    } else {
      userPatch.officialTitle = deleteField();
    }
    batch.update(doc(db, FIRESTORE_COLLECTIONS.users, params.targetUser.id), userPatch);

    if (existingMemSnap.exists()) {
      batch.update(memRef, {
        status: 'approved',
        reviewedBy: params.adminUid,
        verificationNote:
          params.nextRole === 'representative'
            ? `Verified Representative assigned by ${params.adminName}`
            : `Locality approved by ${params.adminName}`,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(memRef, {
        userId: params.targetUser.id,
        userName: params.targetUser.name.slice(0, 100),
        userEmail: params.targetUser.email.slice(0, 160),
        localityId: params.localityId,
        streetBlock: params.targetUser.streetBlock || 'Verified via Administrator',
        verificationNote:
          params.nextRole === 'representative'
            ? `Verified Representative assigned by ${params.adminName}`
            : `Locality approved by ${params.adminName}`,
        status: 'approved',
        reviewedBy: params.adminUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (params.nextRole === 'representative') {
      const repPayload: Record<string, unknown> = {
        localityId: params.localityId,
        name: params.targetUser.name.slice(0, 100),
        handle: params.targetUser.handle.slice(0, 60),
        role: (cleanedTitle || 'Verified Ward Representative').slice(0, 80),
        department: (cleanStr(params.department, 100) || 'Ward Civic Liaison').slice(0, 100),
        verified: true,
        officeHours: 'Mon–Fri, 9:00 AM – 5:00 PM',
        email: params.targetUser.email.slice(0, 160),
      };
      const avatar = sanitizeUrl(params.targetUser.avatarUrl);
      if (avatar) repPayload.avatarUrl = avatar;
      batch.set(repRef, repPayload);
    }

    if (
      params.targetUser.localityId &&
      params.targetUser.localityId !== params.localityId
    ) {
      batch.delete(
        doc(
          db,
          FIRESTORE_COLLECTIONS.localityMembers,
          `${params.targetUser.id}_${params.targetUser.localityId}`
        )
      );
    }
    batch.set(doc(db, FIRESTORE_COLLECTIONS.localityMembers, membershipId), {
      userId: params.targetUser.id,
      localityId: params.localityId,
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(collection(db, FIRESTORE_COLLECTIONS.notifications)), {
      userId: params.targetUser.id,
      localityId: params.localityId,
      type: NotificationType.Membership,
      title:
        params.nextRole === 'representative'
          ? `Appointed Verified Representative in ${params.localityName}`
          : `Role updated in ${params.localityName}`,
      body:
        params.nextRole === 'representative'
          ? `You now have Verified Representative authority for ${params.localityName} (${cleanedTitle || 'Verified Ward Representative'}).`
          : `Your account role in ${params.localityName} has been updated to Resident.`,
      targetSection:
        params.nextRole === 'representative' ? NavSection.Authority : NavSection.Profile,
      targetType: 'membership',
      targetId: membershipId,
      actorId: params.adminUid,
      actorName: params.adminName.trim().slice(0, 100) || 'Ward Administrator',
      read: false,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function setUserSuspensionAdmin(params: {
  targetUserId: string;
  suspended: boolean;
  reason?: string;
}): Promise<void> {
  const path = `${FIRESTORE_COLLECTIONS.users}/${params.targetUserId}`;
  try {
    const payload: Record<string, unknown> = {
      suspended: params.suspended,
      updatedAt: serverTimestamp(),
    };
    if (params.suspended) {
      payload.suspensionReason =
        cleanStr(params.reason, 300) || 'Account suspended by platform administrator.';
    } else {
      payload.suspensionReason = deleteField();
    }
    await updateDoc(doc(db, FIRESTORE_COLLECTIONS.users, params.targetUserId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchAllLocalitiesForAdmin(): Promise<Locality[]> {
  const path = FIRESTORE_COLLECTIONS.localities;
  try {
    const snap = await getDocs(query(collection(db, path), limit(50)));
    return snap.docs
      .map((d) => mapLocalityDoc(d.id, d.data()))
      .sort((a, b) => a.name.localeCompare(b.name));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export interface LocalityMutationInput {
  localityId: string;
  name: string;
  wardCode: string;
  city: string;
  state: string;
  summary: string;
  active: boolean;
  residentsCount?: number;
  activeHouseholds?: number;
  municipalOffice?: string;
  officeHours?: string;
  nonEmergencyPhone?: string;
}

export async function createLocalityAdmin(input: LocalityMutationInput): Promise<void> {
  const safeId = input.localityId
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 64);
  if (!safeId) {
    throw new Error('Locality ID must contain letters or numbers.');
  }
  const path = `${FIRESTORE_COLLECTIONS.localities}/${safeId}`;
  try {
    const existing = await getDoc(doc(db, FIRESTORE_COLLECTIONS.localities, safeId));
    if (existing.exists()) {
      throw new Error(`Locality "${safeId}" already exists.`);
    }
    const payload: Record<string, unknown> = {
      localityId: safeId,
      name: input.name.trim().slice(0, 100),
      wardCode: input.wardCode.trim().slice(0, 40),
      city: input.city.trim().slice(0, 80),
      state: input.state.trim().slice(0, 80) || 'Oregon',
      description: input.summary.trim().slice(0, 500),
      active: Boolean(input.active),
      residentsCount: Math.max(0, Math.round(input.residentsCount || 0)),
      activeHouseholds: Math.max(0, Math.round(input.activeHouseholds || 0)),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    const office = cleanStr(input.municipalOffice, 160);
    if (office) payload.municipalOffice = office;
    const hours = cleanStr(input.officeHours, 100);
    if (hours) payload.officeHours = hours;
    const phone = cleanStr(input.nonEmergencyPhone, 40);
    if (phone) payload.nonEmergencyPhone = phone;

    await setDoc(doc(db, FIRESTORE_COLLECTIONS.localities, safeId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateLocalityAdmin(
  localityId: string,
  input: Omit<LocalityMutationInput, 'localityId'>
): Promise<void> {
  const path = `${FIRESTORE_COLLECTIONS.localities}/${localityId}`;
  try {
    const payload: Record<string, unknown> = {
      name: input.name.trim().slice(0, 100),
      wardCode: input.wardCode.trim().slice(0, 40),
      city: input.city.trim().slice(0, 80),
      state: input.state.trim().slice(0, 80) || 'Oregon',
      description: input.summary.trim().slice(0, 500),
      active: Boolean(input.active),
      residentsCount: Math.max(0, Math.round(input.residentsCount || 0)),
      activeHouseholds: Math.max(0, Math.round(input.activeHouseholds || 0)),
      updatedAt: serverTimestamp(),
    };
    const office = cleanStr(input.municipalOffice, 160);
    payload.municipalOffice = office ?? deleteField();
    const hours = cleanStr(input.officeHours, 100);
    payload.officeHours = hours ?? deleteField();
    const phone = cleanStr(input.nonEmergencyPhone, 40);
    payload.nonEmergencyPhone = phone ?? deleteField();

    await updateDoc(doc(db, FIRESTORE_COLLECTIONS.localities, localityId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchPlatformActivityAdmin(): Promise<{
  items: AdminActivityItem[];
  counts: { posts: number; issues: number; events: number };
}> {
  try {
    const [postsSnap, issuesSnap, eventsSnap, membershipsSnap, reportsSnap] = await Promise.all([
      getDocs(query(collection(db, FIRESTORE_COLLECTIONS.posts), limit(25))),
      getDocs(query(collection(db, FIRESTORE_COLLECTIONS.issues), limit(25))),
      getDocs(query(collection(db, FIRESTORE_COLLECTIONS.events), limit(25))),
      getDocs(query(collection(db, FIRESTORE_COLLECTIONS.memberships), limit(25))),
      getDocs(query(collection(db, FIRESTORE_COLLECTIONS.reports), limit(25))),
    ]);

    const items: AdminActivityItem[] = [];

    postsSnap.docs.forEach((d) => {
      const data = d.data();
      items.push({
        id: `post_${d.id}`,
        type: 'post',
        localityId: String(data.localityId || ''),
        title: String(data.content || '').slice(0, 90),
        actorName: String(data.authorName || 'Resident'),
        statusLabel: String(data.category || 'Post'),
        createdAtMs: toMillis(data.createdAt),
      });
    });

    issuesSnap.docs.forEach((d) => {
      const data = d.data();
      items.push({
        id: `issue_${d.id}`,
        type: 'issue',
        localityId: String(data.localityId || ''),
        title: `#${String(data.referenceCode || '')} ${String(data.title || '')}`,
        actorName: String(data.reportedBy || 'Resident'),
        statusLabel: String(data.status || 'Submitted'),
        createdAtMs: toMillis(data.createdAt),
      });
    });

    eventsSnap.docs.forEach((d) => {
      const data = d.data();
      items.push({
        id: `event_${d.id}`,
        type: 'event',
        localityId: String(data.localityId || ''),
        title: String(data.title || ''),
        actorName: String(data.organizerName || 'Organizer'),
        statusLabel: String(data.category || 'Event'),
        createdAtMs: toMillis(data.createdAt),
      });
    });

    membershipsSnap.docs.forEach((d) => {
      const data = d.data();
      items.push({
        id: `mem_${d.id}`,
        type: 'membership',
        localityId: String(data.localityId || ''),
        title: `Verification request (${String(data.streetBlock || '')})`,
        actorName: String(data.userName || 'Applicant'),
        statusLabel: String(data.status || 'pending'),
        createdAtMs: toMillis(data.updatedAt || data.createdAt),
      });
    });

    reportsSnap.docs.forEach((d) => {
      const data = d.data();
      items.push({
        id: `rep_${d.id}`,
        type: 'report',
        localityId: String(data.localityId || ''),
        title: `Reported ${String(data.targetType || 'content')}: ${String(data.reason || '')}`,
        actorName: String(data.reporterId || '').slice(0, 12),
        statusLabel: String(data.status || 'open'),
        createdAtMs: toMillis(data.createdAt),
      });
    });

    items.sort((a, b) => b.createdAtMs - a.createdAtMs);

    return {
      items: items.slice(0, 30),
      counts: {
        posts: postsSnap.size,
        issues: issuesSnap.size,
        events: eventsSnap.size,
      },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'platform_activity');
  }
}
