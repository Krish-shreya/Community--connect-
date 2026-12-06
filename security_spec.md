# Neighbourhood Firestore Security Specification

## 1. Data Invariants
1. **Identity & Email Verification**: Every read/write requires an authenticated user with `request.auth.token.email_verified == true`.
2. **Role & Verification Lock**: Ordinary users cannot assign themselves `accountRole: 'admin'` or `accountRole: 'representative'`, nor set their own `membershipStatus` or `memberships/{id}.status` to `'approved'`. Only verified admins can approve/reject memberships or modify roles.
3. **Locality Isolation**: Locality-scoped collections (`posts`, `comments`, `issues`, `events`, `topics`, `representatives`) are strictly readable and writable only by users whose membership document `memberships/{uid}_{localityId}` has `status == 'approved'` (or verified administrators).
4. **PII Isolation**: User records in `users/{userId}` contain `email` and `streetBlock` and are readable only by `isOwner(userId)` or `isAdmin()`.
5. **Immutable Ownership & Timestamps**: `createdAt`, `userId`, `authorId`, `reporterId`, and `localityId` are immutable after document creation. Timestamps (`createdAt`, `updatedAt`) must equal `request.time`.
6. **Admin-Only Official Bulletins & Civic Triage**: Ordinary residents cannot create `Critical Alert` or `Official Announcement` posts, pin posts, create/delete localities, or change a civic issue's `status` after reporting.
7. **Report Moderation**: Residents can only file `reports` with `status == 'open'` for content in their approved locality, and can read only their own reports; only admins can list all reports or transition `status` to `'reviewed'` or `'dismissed'`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Self-Admin Registration**: `POST /users/{uid}` with `accountRole: "admin"`. Expected: `PERMISSION_DENIED`.
2. **Self-Approve Membership**: `POST /memberships/{uid}_oakwood-w4` with `status: "approved"`. Expected: `PERMISSION_DENIED`.
3. **Role Escalation Update**: `PATCH /users/{uid}` changing `accountRole` from `"resident"` to `"admin"`. Expected: `PERMISSION_DENIED`.
4. **Cross-Locality Snooping**: Pending or non-member user runs `LIST /posts` for `oakwood-w4`. Expected: `PERMISSION_DENIED`.
5. **Other User PII Read**: Authenticated resident reads `GET /users/{otherUid}`. Expected: `PERMISSION_DENIED`.
6. **Unverified Resident Official Alert**: Non-admin user creates `POST /posts` with `category: "Critical Alert"` or `pinned: true`. Expected: `PERMISSION_DENIED`.
7. **Shadow Field Injection**: User updates `POST /users/{uid}` adding `{ "isVerified": true }`. Expected: `PERMISSION_DENIED`.
8. **Author Spoofing**: User creates `POST /posts` with `authorId: "{otherUid}"`. Expected: `PERMISSION_DENIED`.
9. **Unauthorized Post Deletion**: Non-author resident deletes another resident's post. Expected: `PERMISSION_DENIED`.
10. **Civic Issue Status Tampering**: Ordinary resident updates `PATCH /issues/{id}` setting `status: "Resolved"`. Expected: `PERMISSION_DENIED`.
11. **Client Timestamp Forgery**: User creates `POST /posts` with `createdAt` set to a past date instead of `request.time`. Expected: `PERMISSION_DENIED`.
12. **Moderation Report Hijack**: Ordinary resident updates `PATCH /reports/{id}` setting `status: "dismissed"`. Expected: `PERMISSION_DENIED`.
