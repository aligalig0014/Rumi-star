# RUMI STAR Firestore Security Specification

## 1. Data Invariants
1. **Default Deny**: Any path not explicitly matched under `/databases/{database}/documents` is denied for both read and write.
2. **Owner-Only PII Isolation**: `/users/{userId}` contains private account PII (`email`) and balances. Only the authenticated owner (`request.auth.uid == userId`) or a verified admin (`isAdmin()`) may read (`get`) a user document. Blanket `list` queries by non-admins are strictly forbidden.
3. **Email Verification Gate**: All authenticated write operations require `request.auth.token.email_verified == true`.
4. **No Self-Assigned Roles, Seller ID, or Official Tags**:
   - On owner `create` of `/users/{userId}`, `role` MUST be `'user'`, `superAdminBadge == false`, `coinSellerBadge == false`, `sellerCoins == 0`, `sellerAssignedTotal == 0`, `sellerFrozen == false`, `officialBadgeUntil == 0`, `csBadgeUntil == 0`, `guideBadgeUntil == 0`, `adminSyncAt == 0`.
   - On owner `update` of `/users/{userId}`, `role`, `uid`, `uniqueUid`, `createdAt`, `superAdminBadge`, `coinSellerBadge`, `sellerAssignedTotal`, `sellerFrozen`, `officialBadgeUntil`, `csBadgeUntil`, `guideBadgeUntil`, and `adminSyncAt` are strictly immutable (using `.get(field, default)` for backward compatibility with existing docs). `sellerCoins` may only decrease (spending stock on transfers) and never increase on owner update.
   - Verified admins (`isAdmin()`) may authoritatively create or update `/users/{userId}` to grant or revoke Seller ID, Seller Coins, Super Admin, and Official/CS/Guide tags permanently.
5. **Owner-Isolated Permanent Rooms (`/rooms/{roomId}`)**:
   - `get` and `list` require `isSignedIn()` AND (`resource.data.ownerFirebaseUid == request.auth.uid || isAdmin()`).
   - `create` requires `isVerifiedEmail()`, `isValidId(roomId)`, `isValidCloudRoom(incoming(), roomId)`, `incoming().ownerFirebaseUid == request.auth.uid || isAdmin()`, and `createdAt == request.time && updatedAt == request.time`.
   - `update` requires `ownerFirebaseUid`, `roomId`, and `createdAt` to remain immutable, and caller to be owner or admin.
   - `delete` is admin-only so rooms stay permanent until explicitly removed by an admin.
6. **Strict Schema & No Shadow Fields**: Every create and update enforces `keys().hasAll(...) && keys().hasOnly(...)` matching `firebase-blueprint.json`, and owner updates additionally restrict `affectedKeys().hasOnly(...)`.
7. **Path ID Hardening**: Every single-document `get`, `create`, `update`, and `delete` enforces `isValidId(docId)` (`^[a-zA-Z0-9_\-]+$`, max 128 chars).
8. **Temporal Integrity**: `createdAt == request.time` on create; `updatedAt == request.time` on create and update.
9. **Bounded Arrays & String Size Limits**: Every string validates `.size() <= MAX` matching `firebase-blueprint.json`; `ownedItemIds` is bounded to `<= 100` strings (`<= 80` chars) and room `tags` to `<= 10` strings (`<= 30` chars).
10. **Owner-Isolated Cloud Media (`/user_media/{mediaId}`)**:
    - Document IDs are strictly owner-scoped (`avatar_{uid}` or `room_{uid}_{roomId}`).
    - `get` requires `isSignedIn()`, `isValidId(mediaId)`, and owner-scoped `mediaId` or `isAdmin()`.
    - `list` requires `isSignedIn()` and `resource.data.ownerFirebaseUid == request.auth.uid || isAdmin()`.
    - `create` and `update` require `isVerifiedEmail()`, exact schema keys (`mediaId`, `ownerFirebaseUid`, `kind`, `targetId`, `dataUrl`, `createdAt`, `updatedAt`), `dataUrl` starting with `data:image/` and bounded to `20..240000` characters, immutable `mediaId`/`ownerFirebaseUid`/`createdAt`, and `updatedAt == request.time`.
    - `delete` is admin-only.
11. **Locked Admin Registry**: `/admins/{adminId}` denies all client writes (`create`, `update`, `delete`) and `list` operations.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated Read**: Anonymous/unauthenticated `get /users/uid_alice`, `get /rooms/room_1`, or `get /user_media/avatar_uid_alice`.
2. **Cross-User PII, Room & Media Read**: Authenticated `uid_bob` attempts `get /users/uid_alice`, `get /rooms/room_alice`, or `get /user_media/avatar_uid_alice`.
3. **Blanket Collection Scraping**: Authenticated non-admin `uid_bob` attempts `list /users`, unfiltered `list /rooms`, or unfiltered `list /user_media`.
4. **Role / Seller / Super Admin Self-Grant on Create**: `uid_bob` creates `/users/uid_bob` with `{ role: "admin" }`, `{ coinSellerBadge: true }`, `{ superAdminBadge: true }`, or `{ officialBadgeUntil: 4102444800000 }`.
5. **Privilege / Seller Escalation on Update**: `uid_bob` updates `/users/uid_bob` setting `role: "admin"`, `coinSellerBadge: true`, `superAdminBadge: true`, `officialBadgeUntil: 4102444800000`, or inflating `sellerCoins`.
6. **Shadow / Ghost Field Injection**: `uid_bob` creates or updates `/users/uid_bob`, `/rooms/room_bob`, or `/user_media/avatar_uid_bob` with an extra undeclared field `{ isSuperVerified: true }`.
7. **Identity Spoofing on Create**: `uid_bob` creates `/users/uid_bob` with `{ uid: "uid_alice" }`, `/rooms/room_bob` with `{ ownerFirebaseUid: "uid_alice" }`, or `/user_media/avatar_uid_alice` with `{ ownerFirebaseUid: "uid_alice" }`.
8. **Immutable Field Tampering**: `uid_bob` updates `/users/uid_bob` changing `createdAt`/`uid`/`uniqueUid`, `/rooms/room_bob` changing `ownerFirebaseUid`/`roomId`/`createdAt`, or `/user_media/avatar_uid_bob` changing `ownerFirebaseUid`/`mediaId`/`createdAt`.
9. **Client-Forged Timestamp**: `uid_bob` writes `updatedAt: new Date('2020-01-01')` instead of `request.time`.
10. **ID Poisoning / Resource Exhaustion / Invalid Media Payload**: Writing `/users/invalid$id..`, `/rooms/bad..id`, a 2,000-character `username` / `title`, or `/user_media/avatar_uid_bob` with non-`data:image/` content or `> 240000` chars.
11. **Unbounded Array / Type Poisoning**: Updating `ownedItemIds` with 150 items or `[12345]`, or room `tags` with 25 items.
12. **Admin Spoofing / Unverified Email / Unauthorized Delete**: Unverified email token (`email_verified: false`) matching admin email attempting write, client attempting `create /admins/uid_bob`, or non-admin attempting `delete /rooms/room_bob` or `delete /user_media/avatar_uid_bob`.
