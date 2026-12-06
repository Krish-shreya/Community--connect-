export enum NavSection {
  Home = 'home',
  Explore = 'explore',
  Announcements = 'announcements',
  CivicIssues = 'civic-issues',
  Events = 'events',
  Communities = 'communities',
  Notifications = 'notifications',
  Authority = 'authority',
  Admin = 'admin',
  Profile = 'profile',
  Settings = 'settings',
}

export enum PostCategory {
  CriticalAlert = 'Critical Alert',
  OfficialAnnouncement = 'Official Announcement',
  CommunityUpdate = 'Community Update',
  Discussion = 'Discussion',
}

export enum IssueStatus {
  Submitted = 'Submitted',
  Acknowledged = 'Acknowledged',
  InProgress = 'In Progress',
  Resolved = 'Resolved',
  Reopened = 'Reopened',
}

export enum IssueCategory {
  RoadDamageAndPotholes = 'Road damage and potholes',
  BrokenFootpaths = 'Broken footpaths',
  WaterSupply = 'Water supply',
  Electricity = 'Electricity',
  WasteManagement = 'Waste management',
  Drainage = 'Drainage',
  StreetLighting = 'Street lighting',
  PublicInfrastructure = 'Public infrastructure',
  Other = 'Other',
}

export enum CommunityTopic {
  Education = 'Education',
  Sports = 'Sports',
  Environment = 'Environment',
  Culture = 'Culture',
  Traffic = 'Traffic',
  LocalBusinesses = 'Local Businesses',
}

export enum EventCategory {
  CulturalCelebrations = 'Cultural celebrations',
  ReligiousCelebrations = 'Religious celebrations',
  Sports = 'Sports',
  EducationalActivities = 'Educational activities',
  BloodDonation = 'Blood donation',
  AwarenessCampaigns = 'Awareness campaigns',
  Volunteering = 'Volunteering',
  Fundraising = 'Fundraising',
  OtherCommunityActivities = 'Other community activities',
}

export enum NotificationType {
  Like = 'like',
  Comment = 'comment',
  CommentReply = 'comment-reply',
  Announcement = 'announcement',
  CriticalAlert = 'critical-alert',
  EventUpdate = 'event-update',
  Event = 'event',
  CivicSupport = 'civic-support',
  CivicProgress = 'civic-progress',
  Membership = 'membership',
}

export type NotificationTargetType = 'post' | 'comment' | 'event' | 'issue' | 'membership';

export interface FocusedEntityTarget {
  targetType: NotificationTargetType;
  targetId: string;
  targetCommentId?: string;
  nonce: number;
}

export type AccountRole = 'resident' | 'representative' | 'admin';
export type MembershipStatus = 'none' | 'pending' | 'approved' | 'rejected';

export interface Locality {
  id: string;
  name: string;
  wardCode: string;
  city: string;
  state: string;
  active: boolean;
  residentsCount: number;
  activeHouseholds: number;
  municipalOffice: string;
  officeHours: string;
  nonEmergencyPhone: string;
  summary: string;
}

export interface MembershipRecord {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  localityId: string;
  streetBlock: string;
  verificationNote?: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewedBy?: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface ReportRecord {
  id: string;
  localityId: string;
  reporterId: string;
  targetType: 'post' | 'comment' | 'issue';
  targetId: string;
  reason: string;
  details?: string;
  status: 'open' | 'reviewed' | 'dismissed';
  reviewedBy?: string;
  createdAtMs: number;
}

export interface ReportedContentPreview {
  exists: boolean;
  title: string;
  excerpt: string;
  authorName?: string;
  collectionKind?: 'posts' | 'comments' | 'issueComments' | 'issues';
  parentId?: string;
}

export interface AdminActivityItem {
  id: string;
  type: 'post' | 'issue' | 'event' | 'report' | 'membership';
  localityId: string;
  title: string;
  actorName: string;
  statusLabel?: string;
  createdAtMs: number;
}

export interface Representative {
  id: string;
  name: string;
  handle: string;
  role: string;
  department: string;
  localityId: string;
  verified: boolean;
  avatarUrl?: string;
  officeHours: string;
  email: string;
  following: boolean;
}

export interface PostComment {
  id: string;
  postId?: string;
  localityId?: string;
  authorId?: string;
  authorName: string;
  authorHandle: string;
  authorRole?: string;
  authorVerified?: boolean;
  authorAvatarUrl?: string;
  replyToCommentId?: string;
  replyToAuthorId?: string;
  replyToAuthorName?: string;
  content: string;
  timestamp: string;
  createdAtMs?: number;
}

export interface Post {
  id: string;
  localityId: string;
  authorId: string;
  authorName: string;
  authorHandle: string;
  authorRole?: string;
  authorVerified: boolean;
  authorAvatarUrl?: string;
  category: PostCategory;
  content: string;
  timestamp: string;
  createdAtMs: number;
  updatedAtMs?: number;
  imageUrl?: string;
  imageAlt?: string;
  locationTag?: string;
  pinned?: boolean;
  likes: number;
  likedByMe: boolean;
  bookmarks: number;
  bookmarkedByMe: boolean;
  shares: number;
  commentsCount?: number;
  comments: PostComment[];
  topicTags: string[];
}

export interface IssueCoordinates {
  lat: number;
  lng: number;
}

export interface IssueComment {
  id: string;
  issueId: string;
  localityId: string;
  authorId: string;
  authorName: string;
  authorHandle: string;
  authorRole?: string;
  authorVerified?: boolean;
  authorAvatarUrl?: string;
  content: string;
  timestamp: string;
  createdAtMs: number;
}

export interface IssueProgressStep {
  id: string;
  status: IssueStatus;
  date: string;
  actor: string;
  note: string;
}

export interface CivicIssue {
  id: string;
  referenceCode: string;
  localityId: string;
  title: string;
  description: string;
  category: IssueCategory;
  status: IssueStatus;
  location: string;
  coordinates?: IssueCoordinates;
  reporterId?: string;
  reportedBy: string;
  reportedAt: string;
  updatedAt: string;
  createdAtMs?: number;
  assignedDepartment: string;
  upvotes: number;
  upvotedByMe: boolean;
  commentsCount?: number;
  comments?: IssueComment[];
  imageUrl?: string;
  imageAlt?: string;
  officialNote?: string;
  progressHistory?: IssueProgressStep[];
}

export interface VolunteerRole {
  id: string;
  title: string;
  spotsTotal: number;
  description?: string;
}

export interface EventVolunteerSignup {
  id: string;
  eventId: string;
  localityId: string;
  roleId: string;
  roleTitle: string;
  userId: string;
  userName: string;
  note?: string;
  createdAtMs: number;
}

export interface EventFundraising {
  purpose: string;
  goalAmount: number;
  currency: string;
  instructions?: string;
}

export interface EventPledgeRecord {
  id: string;
  eventId: string;
  localityId: string;
  userId: string;
  userName: string;
  amount: number;
  note?: string;
  createdAtMs: number;
}

export interface LocalEvent {
  id: string;
  localityId: string;
  title: string;
  description: string;
  dateLabel: string;
  eventDate?: string;
  startTime?: string;
  endTime?: string;
  timeRange: string;
  venue?: string;
  location: string;
  organizerId?: string;
  organizerName: string;
  organizerContact?: string;
  organizerVerified: boolean;
  category: EventCategory;
  attendeesCount: number;
  capacity: number;
  registrationDeadline?: string;
  isPaid?: boolean;
  ticketPriceLabel?: string;
  registeredByMe: boolean;
  volunteerRoles?: VolunteerRole[];
  volunteerSignups?: EventVolunteerSignup[];
  fundraising?: EventFundraising;
  pledges?: EventPledgeRecord[];
  pledgedTotal?: number;
  imageUrl?: string;
  imageAlt?: string;
  createdAtMs?: number;
}

export interface CommunityGroup {
  id: string;
  localityId: string;
  name: string;
  topic: CommunityTopic;
  description: string;
  membersCount: number;
  postsThisWeek: number;
  leadName: string;
  joinedByMe: boolean;
  nextMeetup: string;
}

export interface NotificationItem {
  id: string;
  userId?: string;
  localityId?: string;
  type: NotificationType;
  title: string;
  body: string;
  timestamp: string;
  createdAtMs?: number;
  read: boolean;
  targetSection: NavSection;
  targetType?: NotificationTargetType;
  targetId?: string;
  targetCommentId?: string;
  actorId?: string;
  actorName: string;
  actorAvatarUrl?: string;
}

export interface UserProfile {
  id: string;
  name: string;
  handle: string;
  bio: string;
  localityId: string;
  streetBlock: string;
  joinedDate: string;
  verifiedResident: boolean;
  membershipStatus: MembershipStatus;
  accountRole: AccountRole;
  officialTitle?: string;
  suspended?: boolean;
  suspensionReason?: string;
  avatarUrl?: string;
  interests: string[];
  email: string;
}

export interface UserSettings {
  theme: 'light' | 'dark';
  criticalAlertsEmail: boolean;
  criticalAlertsPush: boolean;
  civicIssueUpdates: boolean;
  eventReminders: boolean;
  weeklyDigest: boolean;
  profileVisibility: 'locality' | 'city';
  compactFeed: boolean;
}
