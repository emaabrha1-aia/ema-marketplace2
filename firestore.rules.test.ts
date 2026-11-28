/**
 * Phase 0 Security Rules Verification Specification for EMA (እማ) Marketplace.
 * Designed for execution against the Firebase Emulator Suite (@firebase/rules-unit-testing).
 */
export interface DirtyDozenCase {
  id: number;
  name: string;
  collectionPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
  payload?: Record<string, unknown>;
}

export const DIRTY_DOZEN_TESTS: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Self-Admin Registration Blocked',
    collectionPath: 'users/user_bob',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { uid: 'user_bob', displayName: 'Bob', role: 'admin', isSuspended: false },
  },
  {
    id: 2,
    name: 'Shadow Ghost Field Blocked on Listing Create',
    collectionPath: 'listings/listing_shadow',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { id: 'listing_shadow', title: 'Phone', ghostAdminFlag: true },
  },
  {
    id: 3,
    name: 'Identity Spoofing Blocked on Listing Create',
    collectionPath: 'listings/listing_spoof',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { id: 'listing_spoof', sellerId: 'victim_uid', status: 'pending' },
  },
  {
    id: 4,
    name: 'Moderation Bypass Blocked for Regular Seller',
    collectionPath: 'listings/listing_bypass',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { id: 'listing_bypass', sellerId: 'user_bob', status: 'approved', isFeatured: true },
  },
  {
    id: 5,
    name: 'State Shortcutting Blocked on Pending Listing Update',
    collectionPath: 'listings/listing_pending_1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { status: 'approved' },
  },
  {
    id: 6,
    name: 'Terminal Removed Listing Locked from Seller Edits',
    collectionPath: 'listings/listing_removed_1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { title: 'Attempting resurrection' },
  },
  {
    id: 7,
    name: 'Cross-User PII Read Blocked',
    collectionPath: 'users/user_alice/private/info',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Unverified Email Admin Spoof Blocked',
    collectionPath: 'categories/fake-cat',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { id: 'fake-cat', nameEn: 'Fake', nameAm: 'ሐሰት' },
  },
  {
    id: 9,
    name: 'Path ID Poisoning Blocked',
    collectionPath: 'listings/invalid$id with spaces',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Orphaned Favorite Without Existing Listing Blocked',
    collectionPath: 'favorites/user_bob_nonexistent',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { userId: 'user_bob', listingId: 'nonexistent_listing' },
  },
  {
    id: 11,
    name: 'Non-Participant Chat Message Injection Blocked',
    collectionPath: 'chats/chat_1/messages/msg_hijack',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { id: 'msg_hijack', senderId: 'mallory', text: 'Hijacked' },
  },
  {
    id: 12,
    name: 'Client Timestamp Tampering Blocked on Report',
    collectionPath: 'reports/rep_backdated',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { id: 'rep_backdated', status: 'open', createdAt: '2020-01-01T00:00:00Z' },
  },
];
