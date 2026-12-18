# Security Specification — Kota: Maut Ka Khel (Firestore Rules)

## 1. Data Invariants
1. No PII (`email`, `phone`, `address`) is ever persisted inside `/player_profiles` or `/match_results`.
2. Every `/player_profiles/{uid}` document ID MUST equal `request.auth.uid`, and `data.uid` MUST equal `request.auth.uid`.
3. `createdAt` and `uid` on `/player_profiles/{uid}` are immutable after creation; `updatedAt` MUST equal `request.time`.
4. `/match_results/{resultId}` records are immutable once created (`allow update, delete: if false;`), strictly owned by `request.auth.uid`, and `recordedAt` MUST equal `request.time`.
5. `allow list` on `/match_results` enforces `resource.data.uid == request.auth.uid` so no user can scrape another player's match history.

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated profile read**: `GET /player_profiles/userA` with `auth == null`.
2. **Cross-user profile read**: `GET /player_profiles/userB` signed in as `userA`.
3. **UID spoofing on create**: `CREATE /player_profiles/userA` with `data.uid = "userB"`.
4. **Shadow field injection on profile**: `CREATE /player_profiles/userA` with extra field `isAdmin: true`.
5. **Email/PII injection on profile**: `CREATE /player_profiles/userA` with extra field `email: "a@b.com"`.
6. **Oversized displayName**: `CREATE /player_profiles/userA` with `displayName` length > 24.
7. **Fake client timestamp on profile**: `CREATE /player_profiles/userA` with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`.
8. **Mutating immutable `uid` or `createdAt` on update**: `UPDATE /player_profiles/userA` altering `createdAt`.
9. **Unverified email write**: `CREATE /player_profiles/userA` with `email_verified: false`.
10. **Cross-user match result creation**: `CREATE /match_results/res1` signed in as `userA` with `data.uid = "userB"`.
11. **Mutating or deleting historical match result**: `UPDATE` or `DELETE /match_results/res1` by owner.
12. **Blanket list query on match_results**: `LIST /match_results` without `where("uid", "==", request.auth.uid)`.
