# BLOCKVERSE Security Specification (Firestore Rules)

## 1. Access Control Model
- **Database**: `ai-studio-blockverse-c35b674a-61ca-4301-93f2-852c481c76e1`
- **Default Posture**: Deny all (`match /{document=**} { allow read, write: if false; }`).
- **Authentication**: Firebase Auth (`request.auth != null`), with `email_verified == true` required for all mutations.
- **PII Isolation**: Email addresses and Google account display names live exclusively at `/users/{uid}/private/info`, accessible only to `uid == request.auth.uid` or admins.
- **Public Profile**: `/users/{uid}` stores only non-PII multiplayer metadata (`username`, avatar mode, skin ID, presence status, privacy flags).
- **Username Uniqueness**: `/usernames/{usernameLower}` enforces atomic claim (create-only if document does not exist, owner-only delete for release, no impersonation strings handled in rules + server).
- **Wardrobe Integrity**: `/wardrobe/{uid}` readable by authenticated users (so multiplayer peers can load each other's purely cosmetic clothing) and writable strictly by the owning `uid`. Bounded outfits array (`<= 12`).
- **Friends & Privacy**:
  - `friendRequests`: sender creates with `status == 'pending'`; only sender/recipient can read; only recipient can transition `pending -> accepted|rejected`; either party can delete.
  - `friendships`: keyed by sorted pair; only listed members (`uidA` or `uidB`) can read or delete; create requires authenticated participant.
  - `blocks/{ownerUid}/blocked/{blockedUid}`: strictly owner-only read/write.
- **Moderation & Reporting**:
  - `reports`: authenticated user creates with `reporterUid == request.auth.uid` and `status == 'open'`. Readable only by reporter or admin. Updatable/deletable only by admin.
  - `admins/{uid}`: read-only for the owning user; client writes permanently denied.
- **Private Worlds & ACLs**:
  - `privateWorlds/{worldId}`: readable only by members (`request.auth.uid in resource.data.memberUids`), owner, or admin — and denied to banned users.
  - Create requires `ownerUid == request.auth.uid` and `request.auth.uid in request.resource.data.memberUids`.
  - Update splits strictly into:
    - Owner settings/ACL update (name, description, pvpEnabled, difficulty, maxPlayers, inviteCode, memberUids, moderatorUids, bannedUids, worldTime, dayCount).
    - Moderator kick/ban/time update (cannot transfer ownership or alter moderator list).
    - Self-join via valid invite code: authenticated non-banned user adds ONLY their own `uid` to `memberUids` when `memberUids.size() < maxPlayers`.
  - `chunks/{chunkKey}`: read/write strictly for non-banned members of the parent world, bounded map size (`<= 4096`).
  - `players/{uid}`: readable by world members, writable strictly by owning `uid` (non-banned member) or world owner on cleanup.
  - `messages/{messageId}`: readable by world members, create-only by non-banned member with `senderUid == request.auth.uid` and text length `1..400`.
- **Direct Messages**:
  - `directMessages/{pairId}/messages/{messageId}`: `pairId` is `uidA_uidB` sorted; only participants whose UID matches a side of `pairId` may read or create messages (`senderUid == request.auth.uid`).
- **World Invites**:
  - `worldInvites/{inviteId}`: readable by `fromUid` or `toUid`; created by `fromUid` with `status == 'pending'`; updated only by `toUid` (`pending -> accepted|dismissed`).
- **Server-Side Note (Starter Tier)**: Express + Colyseus server verifies every client's Firebase ID token with `firebase-admin` `verifyIdToken()` (zero IAM required) and enforces authoritative simulation, reach/mining checks, anti-duplication transaction ledger, chat moderation, rate limiting, and WebRTC signaling ACLs.

## 2. Dirty Dozen Payload Checks
1. **Unauthenticated read/write**: Denied on all collections.
2. **Reading another user's private PII (`/users/other/private/info`)**: Denied.
3. **Spoofing another user's `uid`/`senderUid`/`reporterUid`**: Denied by equality checks with `request.auth.uid`.
4. **Hijacking an existing username (`/usernames/steve`)**: Denied because `update` is forbidden and `create` fails if doc exists.
5. **Privilege escalation (self-granting `/admins/{uid}` or `moderatorUids`)**: Denied.
6. **Bans bypass (banned user reading/writing private world or chunks)**: Denied by `!(uid in bannedUids)`.
7. **Schema pollution / extra hidden fields**: Denied by `hasAll` and `hasOnly` on every entity validator.
8. **Forged timestamps**: Denied by `== request.time` enforcement on `createdAt`/`updatedAt`.
9. **Oversized text/array DoS**: Denied by strict `.size()` caps on usernames (`3..18`), chat (`1..400`), outfits (`<= 12`), inventory (`<= 64`), chunk edits (`<= 4096`).
10. **Non-member reading private world chunks or messages**: Denied by parent world `memberUids` check.
11. **Changing immutable ownership (`ownerUid`, `worldId`, `seed`)**: Denied on `update`.
12. **Client mutating moderation report status to `resolved`**: Denied unless `isAdmin()`.
