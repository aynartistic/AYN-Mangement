# AYN Studios Security Specification (Phase 0)

## 1. Data Invariants
1. **Admin-Only Access**: All business collections (`employees`, `leads`, `projects`, `payments`, `commissions`, `commissionPayouts`, `expenses`, `employeeStatements`, `settings`, `exchangeRates`) contain sensitive PII and financial records and MUST be readable and writable ONLY by verified administrators (`isAdmin()`).
2. **No Self-Escalation**: A signed-in user who is NOT in `/admins/{uid}` and whose verified email is NOT the bootstrapped admin email (`ayaanzakir12345@gmail.com`) MUST NOT be able to create or update `/admins/{adminId}` or read/write any business collection.
3. **Referential Integrity**:
   - A `Lead` cannot be created without an existing `assignedEmployeeId` in `/employees/{employeeId}`.
   - A `Project` cannot be created without an existing `assignedEmployeeId` in `/employees/{employeeId}`.
   - A `Payment` cannot be created without an existing `projectId` in `/projects/{projectId}` and existing `employeeId` in `/employees/{employeeId}`.
   - A `Commission` cannot be created without an existing `projectId` and `employeeId`.
   - A `CommissionPayout` cannot be created without an existing `employeeId`.
   - An `EmployeeStatement` cannot be created without an existing `employeeId`.
   - `EmployeeCommissionHistory` subcollection writes require the parent `/employees/{employeeId}` document to exist.
4. **Immutable Temporal & Historical Snapshot Fields**:
   - `createdAt` must equal `request.time` on creation and cannot be changed on update.
   - `updatedAt` must equal `request.time` on creation and update.
5. **Strict Schema Enforcement**: Shadow/ghost fields and oversized strings (> maxLength) must be rejected on every create and update via `isValid[Entity]()` and `hasOnly()` key checks.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated Read**: Anonymous request `get(/employees/emp1)` -> DENIED (`request.auth == null`).
2. **Non-Admin Signed-In Read**: Signed-in user with unverified or non-admin email `get(/leads/lead1)` -> DENIED (`isAdmin()` false).
3. **Unverified Admin Email Spoof**: Token with `email: 'ayaanzakir12345@gmail.com'` and `email_verified: false` -> DENIED (`email_verified == true` check fails).
4. **Privilege Self-Escalation**: Non-admin user tries `set(/admins/{uid}, { role: 'admin', ... })` -> DENIED.
5. **Shadow / Ghost Field Injection**: Admin creates employee with extra field `{ isSuperUser: true }` -> DENIED (`hasOnly` rejects ghost key).
6. **ID Poisoning**: Admin creates document at `/employees/<2000-char-invalid-id>` -> DENIED (`isValidId` rejects > 128 chars or invalid characters).
7. **Orphaned Payment**: Admin creates payment with non-existent `projectId: 'fake_proj'` -> DENIED (`exists(/projects/fake_proj)` fails).
8. **Orphaned Lead**: Admin creates lead with non-existent `assignedEmployeeId: 'fake_emp'` -> DENIED (`exists(/employees/fake_emp)` fails).
9. **Client Timestamp Forgery**: Admin creates project with backdated `createdAt: Timestamp(2020-01-01)` -> DENIED (`createdAt == request.time` fails).
10. **Immutable CreatedAt Tampering**: Admin updates project changing `createdAt` -> DENIED (`incoming().createdAt == existing().createdAt` fails).
11. **Value Type Poisoning**: Admin creates payment with `amount: "1000"` (string) or `amount: -500` -> DENIED (`amount is number && amount > 0` fails).
12. **Oversized String / DoW Attack**: Admin updates lead `notes` with a 50,000-char string -> DENIED (`notes.size() <= 2000` fails).
