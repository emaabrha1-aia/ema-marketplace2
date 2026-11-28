# EMA (እማ) Marketplace — Hardened Security Specification (v3 — 3-Role RBAC Upgrade)

## 1. Data Invariants
1. **Strict 3-Role RBAC**: Users can never self-assign `SUPER_ADMIN` or `admin` roles on creation or update. Only the verified bootstrap Super Admin (`emaabrha1@gmail.com` with `email_verified == true`) or an existing `/admins/{uid}` member holds Super Admin privileges.
2. **Product Ownership Security**: Sellers can ONLY edit or delete listings where `existing().sellerId == request.auth.uid`. Buyers and other sellers can never modify another seller's listing.
3. **Admin Content Integrity**: Super Admins can approve, reject, hide, request corrections, feature, or remove listings (`affectedKeys().hasOnly(['status', 'isFeatured', 'isSpecialOffer', 'rejectionReason', 'reportCount', 'updatedAt'])`), and are strictly forbidden from silently altering a seller's `title`, `description`, `price`, or `images`.
4. **Mandatory Review Gate**: Every new seller listing starts with `status == 'PENDING_REVIEW'`. Whenever a seller edits an `'approved'` listing's content, `status` must transition back to `'PENDING_REVIEW'` until re-approved by a Super Admin.
5. **Identity Document Isolation**: `faydaVerifications` (selfie, front/back Fayda ID) and `sellerAgreements` (signed agreement + finger signature) are strictly readable only by the submitting seller and Super Admins. Agreements are immutable (`update: false`, `delete: false`).
6. **Telebirr Payment Integrity**: Buyers can only submit `pending` or `awaiting_confirmation` payment records with their transfer reference code. Buyers can NEVER mark a payment `confirmed`. Only the listing's `sellerId` or a Super Admin can confirm or reject a payment.
7. **Immutable Admin Audit Trail**: Every Super Admin action is logged to `adminLogs`, where `update` and `delete` are permanently denied.
8. **PII Isolation & Duplicate Prevention**: Email and personal phone remain isolated in `/users/{uid}/private/info` (owner/admin only). Duplicate buyer phone numbers are checked via SHA-256 hashes in `/phoneRegistry/{phoneHash}` without exposing plaintext phone numbers.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return `PERMISSION_DENIED`)
1. **Role Escalation on Create**: Buyer creates `/users/{uid}` with `role: "SUPER_ADMIN"` or `faydaStatus: "verified"`.
2. **Role Escalation on Update**: Buyer updates `/users/{uid}` adding `role: "SUPER_ADMIN"` or `faydaStatus: "verified"`.
3. **Bootstrap Admin Email Spoof**: Unverified account (`email_verified: false`) with email `emaabrha1@gmail.com` attempts to list `/faydaVerifications` or update `/appSettings/global`.
4. **Cross-Seller Listing Tampering**: Seller B attempts to update `price` or `description` on Seller A's listing `/listings/{id}`.
5. **Admin Silent Description Rewrite**: Super Admin attempts to update `description` or `images` on another seller's `/listings/{id}`.
6. **Bypassing PENDING_REVIEW on Create**: Verified Seller attempts to create `/listings/{id}` with `status: "approved"`.
7. **Bypassing Re-Review on Edit**: Verified Seller updates `title` on an `approved` listing while keeping `status: "approved"`.
8. **Buyer Self-Confirming Telebirr Payment**: Buyer creates or updates `/payments/{id}` with `status: "confirmed"`.
9. **Unauthorized Fayda Document Scraping**: Buyer B calls `get` or `list` on `/faydaVerifications/{id}` belonging to Seller A.
10. **Tampering with Signed Seller Agreement**: Seller A or Admin attempts `update` or `delete` on `/sellerAgreements/{id}`.
11. **Deleting Audit Logs**: Super Admin attempts `delete` or `update` on `/adminLogs/{id}`.
12. **Shadow Field & ID Poisoning**: Attacker creates `/orders/{1500_char_junk_id}` or injects ghost key `isPaid: true` into `/orders/{id}`.
