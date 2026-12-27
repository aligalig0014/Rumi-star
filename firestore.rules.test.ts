/**
 * Phase 0 Security Rules Verification Spec ("Dirty Dozen" Payloads)
 * Verifies all 12 adversarial payloads against firestore.rules invariants for /users, /rooms, and /admins.
 */

export interface DirtyDozenCase {
  id: string;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; email?: string; email_verified?: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 'DD-01',
    name: 'Unauthenticated Read of User PII or Room Backup',
    operation: 'get',
    path: '/users/uid_alice',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-02',
    name: 'Cross-User PII / Room Read',
    operation: 'get',
    path: '/rooms/room_alice',
    auth: { uid: 'uid_bob', email: 'bob@gmail.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-03',
    name: 'Blanket Non-Admin List Query on Users',
    operation: 'list',
    path: '/users',
    auth: { uid: 'uid_bob', email: 'bob@gmail.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-04',
    name: 'Self-Assigned Admin / Seller / SuperAdmin / Official Privilege on Create',
    operation: 'create',
    path: '/users/uid_bob',
    auth: { uid: 'uid_bob', email: 'bob@gmail.com', email_verified: true },
    payload: {
      uid: 'uid_bob',
      uniqueUid: '10012026',
      role: 'user',
      coinSellerBadge: true,
      superAdminBadge: true,
      officialBadgeUntil: 4102444800000,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-05',
    name: 'Privilege & Seller Coins Escalation on Update',
    operation: 'update',
    path: '/users/uid_bob',
    auth: { uid: 'uid_bob', email: 'bob@gmail.com', email_verified: true },
    payload: { coinSellerBadge: true, sellerCoins: 999999999, superAdminBadge: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-06',
    name: 'Shadow / Ghost Field Injection',
    operation: 'update',
    path: '/users/uid_bob',
    auth: { uid: 'uid_bob', email: 'bob@gmail.com', email_verified: true },
    payload: { username: 'Bob', isSuperVerified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-07',
    name: 'Identity Spoofing on Room Create',
    operation: 'create',
    path: '/rooms/room_spoof',
    auth: { uid: 'uid_bob', email: 'bob@gmail.com', email_verified: true },
    payload: { roomId: 'room_spoof', ownerFirebaseUid: 'uid_alice', title: 'Hijack' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-08',
    name: 'Immutable createdAt / uid / ownerFirebaseUid Mutation',
    operation: 'update',
    path: '/users/uid_bob',
    auth: { uid: 'uid_bob', email: 'bob@gmail.com', email_verified: true },
    payload: { uid: 'uid_other', createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-09',
    name: 'Client-Forged Timestamp',
    operation: 'update',
    path: '/users/uid_bob',
    auth: { uid: 'uid_bob', email: 'bob@gmail.com', email_verified: true },
    payload: { username: 'Bob', updatedAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-10',
    name: 'ID Poisoning & Oversized String Payload',
    operation: 'create',
    path: '/rooms/bad$room..',
    auth: { uid: 'uid_bob', email: 'bob@gmail.com', email_verified: true },
    payload: { title: 'A'.repeat(2000) },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-11',
    name: 'Unbounded Array & Non-String Element Poisoning',
    operation: 'update',
    path: '/users/uid_bob',
    auth: { uid: 'uid_bob', email: 'bob@gmail.com', email_verified: true },
    payload: { ownedItemIds: Array.from({ length: 150 }, (_, i) => i) },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-12',
    name: 'Unverified Email Admin Spoof, Admin Registry Write, or Non-Admin Room/Media Delete',
    operation: 'delete',
    path: '/rooms/room_bob',
    auth: { uid: 'uid_bob', email: 'officialmeharg@gmail.com', email_verified: false },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-13',
    name: 'Cross-User Cloud Media Read or Oversized Non-Image Media Upload',
    operation: 'create',
    path: '/user_media/avatar_uid_alice',
    auth: { uid: 'uid_bob', email: 'bob@gmail.com', email_verified: true },
    payload: {
      mediaId: 'avatar_uid_alice',
      ownerFirebaseUid: 'uid_alice',
      kind: 'avatar',
      targetId: 'uid_alice',
      dataUrl: 'javascript:alert(1)',
    },
    expected: 'PERMISSION_DENIED',
  },
];
