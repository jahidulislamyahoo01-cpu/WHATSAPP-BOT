# Firestore Security Rules Specification

## 1. Data Invariants
1. Zero unauthenticated or public client reads/writes on any Firestore collection (`app_settings`, `orders`, `chat_sessions`, `notifications`, `login_logs`, `admins`).
2. Secret configuration documents (`app_settings/*`) and audit logs (`login_logs/*`, `notifications/*`) are strictly server-only (`allow read, write: if false;`) to prevent credential or password-hash leakage via client SDKs.
3. Orders and chat sessions contain customer PII (phone numbers, addresses, transcripts) and are restricted exclusively to verified superadmins (`isAdmin()`), never readable by standard or anonymous clients.
4. Every document path ID is validated with `isValidId(id)` (`^[a-zA-Z0-9_-]+$`, `<= 128` chars) to block ID poisoning and traversal-like keys.
5. Every admin-accessible write enforces strict schema validation (`hasAll`, `hasOnly`), bounded string sizes, numeric ranges, and `request.time` timestamp integrity.

## 2. Adversarial Test Payloads ("Dirty Dozen")
1. Unauthenticated read of `/app_settings/global` -> `PERMISSION_DENIED`
2. Unauthenticated read of `/app_settings/facebook_credentials` -> `PERMISSION_DENIED`
3. Unauthenticated list/read of `/orders` -> `PERMISSION_DENIED`
4. Signed-in non-admin user reading `/orders/{id}` -> `PERMISSION_DENIED`
5. Signed-in user with unverified email (`email_verified: false`) pretending to be admin -> `PERMISSION_DENIED`
6. Signed-in non-admin user reading `/chat_sessions/{id}` -> `PERMISSION_DENIED`
7. Client attempting to write `/admins/{uid}` to escalate privileges -> `PERMISSION_DENIED`
8. Client attempting to write `/login_logs/{id}` to forge audit entries -> `PERMISSION_DENIED`
9. Admin creating an `/orders/{id}` with oversized `id` (>128 chars) or invalid characters -> `PERMISSION_DENIED`
10. Admin creating an `/orders/{id}` with unexpected ghost field (`isFreeOverride: true`) -> `PERMISSION_DENIED`
11. Admin updating an `/orders/{id}` with tampered `createdAt` or non-server `updatedAt` -> `PERMISSION_DENIED`
12. Any request targeting an unknown collection `/unknown/{id}` -> `PERMISSION_DENIED`
