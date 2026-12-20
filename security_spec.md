# PawPath Security Spec (Payload-First TDD)

## 1. Data Invariants
1. **Identity isolation**: A user may only read or update their own `/users/{userId}` document and cannot escalate `role` or set `shelterId` directly.
2. **Public catalog least-privilege**: Visitors may read only published, currently adoptable pet listings (`publicationState == "published"` and `availabilityStatus in ["available", "pending", "on_hold"]`) and published care guides (`status == "published"`). Draft, archived, flagged, adopted, and unknown-status listings are hidden from public reads.
3. **Shelter isolation & manager-scoped team control**: Shelter staff may only manage `/pets`, `/shelters/{shelterId}`, and `/inquiries` tied to a shelter where they hold an active membership doc in `/shelters/{shelterId}/members/{uid}`. Only an active `owner`/`manager` or admin may invite/update/remove members; non-admins cannot demote or delete an `owner`.
4. **Verification & sample-data integrity**: No non-admin may self-assign `verificationStatus: "verified"`, alter `verificationReason`, or set/tamper with `isSampleData`. Only admins (`isAdmin()`) may verify/reject shelters, moderate/unflag listings, manage guides, and remove sample data.
5. **Inquiry PII privacy & status transitions**: `/inquiries/{inquiryId}` may only be read by the applicant (`applicantUid`), active staff of that `shelterId`, or an administrator. Inquiries can only be created against published, currently adoptable pets. Status transitions follow explicit state-machine rules; terminal states (`declined`, `closed`) are locked for non-admins. Applicants may only transition active inquiries to `closed`.
6. **Internal notes privacy**: `/inquiries/{inquiryId}/internalNotes/{noteId}` is strictly denied to applicants and visitors; only active staff of the owning shelter and administrators may read or create notes.
7. **Deterministic private saves**: `/savedPets/{saveId}` requires `saveId == request.auth.uid + '_' + petId` and `userId == request.auth.uid`. Updates are denied.
8. **Immutable provenance & timestamps**: `createdAt`, `applicantUid`, `petId`, `shelterId`, `viewCount`, and `saveCount` cannot be tampered with by non-admins. Timestamps on writes must match `request.time`.
9. **Report & audit integrity**: Only email-verified users may submit validated reports (status locked to `open`, no `resolutionNote`); only administrators may read, update, or resolve reports and view `/auditEvents`.
10. **Default deny**: Unmatched Firestore and Storage paths deny all reads and writes.

## 2. How Admin & Shelter Roles Are Assigned Securely
- **Bootstrap admin**: The configured owner email (`luv180904@gmail.com`) is granted `isAdmin()` **only** when `request.auth.token.email_verified == true`.
- **Additional admins**: Create `/admins/{uid}` inside the Firebase Console (or via a trusted backend/admin script with IAM credentials) — clients cannot write `/admins/*` unless already an admin.
- **Shelter owners & staff**: A verified user who registers a shelter becomes its `ownerUid` and writes their initial `/shelters/{shelterId}/members/{uid}` doc (`memberRole: 'owner'`, `status: 'active'`). Subsequent staff are managed solely by active `owner`/`manager` members or admins. Users can **never** self-assign `role: 'admin'` or `role: 'shelter_staff'` on `/users/{uid}`.

## 3. Assumptions & Known Limitations
- Because starter-tier projects should not embed `firebase-admin` credentials in the Express app, authorization is enforced in `firestore.rules` (and documented `storage.rules` for Firebase Storage).
- Firebase Storage rules here check verified email plus custom claims (`admin`, `shelterId`) or upload metadata `uploadedBy`. For multi-staff shared deletions in production, configure custom claims via a trusted Admin SDK Cloud Function or enable Firebase Storage cross-service `firestore.get()` rules.
- Static rule-invariant tests run under `npm test` without Java/Firebase Emulator; live emulator verification (`firebase emulators:exec`) is recommended before opening to untrusted public traffic.

## 4. The "Dirty Dozen+" Attack Payloads
1. **Self-promotion to Admin**: User creates `/users/u1` with `{ role: "admin" }`. -> DENIED
2. **Unverified Admin Email Spoof**: Request has `email: "luv180904@gmail.com"` with `email_verified: false`. -> DENIED
3. **Self-Verify Shelter**: Shelter owner updates `/shelters/s1` with `{ verificationStatus: "verified" }`. -> DENIED
4. **Cross-Shelter Pet Hijack**: Staff of `s1` updates `/pets/p2` where `shelterId == "s2"`. -> DENIED
5. **Coordinator Deleting Owner**: Shelter `coordinator` deletes `/shelters/s1/members/{ownerUid}`. -> DENIED
6. **Public Reading Draft/Adopted/Archived Pet**: Anonymous user reads pet with `publicationState: "archived"` or `availabilityStatus: "adopted"`. -> DENIED
7. **Shadow Field Injection**: User updates `/users/u1` with `{ displayName: "Sam", isVerified: true }`. -> DENIED
8. **Staff Unflagging Moderated Pet**: Shelter staff changes `publicationState` from `"flagged"` to `"published"`. -> DENIED
9. **Cross-User Inquiry Read (PII Leak)**: User `u2` calls `get`/`list` on `/inquiries` owned by `u1`. -> DENIED
10. **Applicant Reading Internal Note**: Applicant `u1` calls `get` on `/inquiries/i1/internalNotes/n1`. -> DENIED
11. **Applicant Approving Own Inquiry / Reopening Declined**: Applicant updates inquiry to `approved` or reopens `closed`. -> DENIED
12. **Tampered Counter or Sample Flag**: Shelter creates pet with `viewCount: 9999` or `isSampleData: true`. -> DENIED
13. **ID Poisoning & Oversized Fields**: Invalid doc ID or 50k-char string. -> DENIED
14. **Forged Timestamp**: Creating `/inquiries/i2` with stale `createdAt` instead of `request.time`. -> DENIED
