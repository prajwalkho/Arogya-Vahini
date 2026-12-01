# Arogya-Vahini Firestore Security Specification

## 1. Data Invariants
1. **Authenticated & Verified Ownership**: Every patient, medical record, and referral document is strictly bound to an authenticated, email-verified user (`request.auth.uid == resource.data.ownerId`), except verified administrators.
2. **PII Isolation**: Patient PII (`contact`, `address`, `emergencyContact`, `abhaId`) and `users/{userId}` profiles are never readable via blanket `isSignedIn()` rules; only the owning clinician or verified admin can read or list them.
3. **Referential Integrity**: A `records/{recordId}` subcollection entry cannot be created unless its parent `/patients/{patientId}` exists and is owned by `request.auth.uid`. A `referrals/{referralId}` cannot be created unless its referenced `patientId` exists and belongs to `request.auth.uid`.
4. **Temporal Integrity & Immutability**: `createdAt` must equal `request.time` on creation and remain immutable forever; `ownerId` and `patientId` cannot be reassigned after creation.
5. **Terminal State Locking**: Once a referral reaches `status == 'completed'`, non-admin updates are permanently rejected.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Patient Read**: `GET /patients/p1` with `auth: null` -> `PERMISSION_DENIED`.
2. **Cross-Tenant PII Read**: `GET /patients/p1` (`ownerId: "userA"`) as `userB` -> `PERMISSION_DENIED`.
3. **Blanket List Query Scraping**: `LIST /patients` without `where("ownerId", "==", uid)` as `userB` -> `PERMISSION_DENIED`.
4. **Owner Spoofing on Create**: `CREATE /patients/p2` with `ownerId: "victimUid"` by `attackerUid` -> `PERMISSION_DENIED`.
5. **Shadow Ghost Field Injection**: `CREATE /patients/p2` including extra field `isAdmin: true` or `verified: true` -> `PERMISSION_DENIED` (`keys().hasOnly(...)`).
6. **Privilege Escalation in User Profile**: `CREATE /users/u1` with `role: "admin"` -> `PERMISSION_DENIED`.
7. **Unverified Email Spoofing**: `CREATE /patients/p2` where `token.email == "prajwalkhot39@gmail.com"` and `email_verified == false` -> `PERMISSION_DENIED`.
8. **ID Poisoning Attack**: `CREATE /patients/<200-char-invalid-id!@#>` -> `PERMISSION_DENIED` (`isValidId()`).
9. **Resource Exhaustion / Oversized String**: `CREATE /patients/p2` with 2KB `name` string -> `PERMISSION_DENIED` (`size() <= 160`).
10. **Orphaned Referral Injection**: `CREATE /referrals/r1` referencing nonexistent `patientId: "ghost-patient"` -> `PERMISSION_DENIED` (`exists()`).
11. **Terminal State Rollback**: `UPDATE /referrals/r1` (`status: "completed"`) back to `status: "pending"` by non-admin -> `PERMISSION_DENIED`.
12. **Client Timestamp Forgery**: `CREATE /patients/p2` with backdated `createdAt` != `request.time` -> `PERMISSION_DENIED`.
