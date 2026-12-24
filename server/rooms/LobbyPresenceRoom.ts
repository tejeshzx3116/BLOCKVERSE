import { Room, Client } from 'colyseus';
import { verifyFirebaseIdToken } from '../authVerify.ts';
import { sanitizeText, validateUsername, RateLimiter } from '../moderation.ts';
import { LobbyPresenceState, PresenceEntry } from '../schemas.ts';

interface PresenceAuth {
  uid: string;
  username: string;
}

export class LobbyPresenceRoom extends Room<{ state: LobbyPresenceState }> {
  maxClients = 500;
  autoDispose = false;
  seatReservationTimeout = 60;
  private uidToSession = new Map<string, string>();
  private inviteLimiter = new RateLimiter(5, 0.5);

  onCreate() {
    this.setState(new LobbyPresenceState());

    this.onMessage('status', (client, payload: { status?: string; worldName?: string }) => {
      const uid = (client.userData as PresenceAuth | undefined)?.uid;
      if (!uid) return;
      const entry = this.state.online.get(uid);
      if (!entry) return;
      const st = payload?.status;
      entry.status = st === 'in_world' ? 'in_world' : st === 'offline' ? 'offline' : 'online';
      entry.worldName = sanitizeText(payload?.worldName || '', 48);
      entry.updatedAt = Date.now();
    });

    this.onMessage(
      'world_invite_ping',
      (client, payload: { toUid?: string; worldId?: string; worldName?: string; inviteCode?: string }) => {
        const auth = client.userData as PresenceAuth | undefined;
        if (!auth || !this.inviteLimiter.allow(auth.uid)) return;
        const toUid = typeof payload?.toUid === 'string' ? payload.toUid : '';
        const targetSessionId = this.uidToSession.get(toUid);
        if (!targetSessionId) return;
        const targetClient = this.clients.find((c) => c.sessionId === targetSessionId);
        if (!targetClient) return;
        targetClient.send('world_invite_received', {
          fromUid: auth.uid,
          fromUsername: auth.username,
          worldId: sanitizeText(payload?.worldId || '', 64),
          worldName: sanitizeText(payload?.worldName || '', 48),
          inviteCode: sanitizeText(payload?.inviteCode || '', 6).toUpperCase(),
        });
      }
    );

    this.onMessage('friend_ping', (client, payload: { toUid?: string; kind?: string }) => {
      const auth = client.userData as PresenceAuth | undefined;
      if (!auth || !this.inviteLimiter.allow(auth.uid)) return;
      const toUid = typeof payload?.toUid === 'string' ? payload.toUid : '';
      const targetSessionId = this.uidToSession.get(toUid);
      if (!targetSessionId) return;
      const targetClient = this.clients.find((c) => c.sessionId === targetSessionId);
      if (!targetClient) return;
      targetClient.send('friend_event', {
        fromUid: auth.uid,
        fromUsername: auth.username,
        kind: payload?.kind === 'request' ? 'request' : payload?.kind === 'dm' ? 'dm' : 'accepted',
      });
    });
  }

  async onAuth(_client: Client, options: { idToken?: string; username?: string }) {
    const user = await verifyFirebaseIdToken(options?.idToken);
    const v = validateUsername(options?.username || '');
    const username = v.valid && options?.username ? options.username.trim() : `Player_${user.uid.slice(0, 5)}`;
    return { uid: user.uid, username };
  }

  onJoin(client: Client, _options: unknown, auth: PresenceAuth) {
    client.userData = auth;
    this.uidToSession.set(auth.uid, client.sessionId);
    const entry = new PresenceEntry();
    entry.uid = auth.uid;
    entry.username = auth.username;
    entry.status = 'online';
    entry.worldName = '';
    entry.updatedAt = Date.now();
    this.state.online.set(auth.uid, entry);
  }

  onLeave(client: Client) {
    const auth = client.userData as PresenceAuth | undefined;
    if (!auth) return;
    if (this.uidToSession.get(auth.uid) === client.sessionId) {
      this.uidToSession.delete(auth.uid);
      this.state.online.delete(auth.uid);
    }
    this.inviteLimiter.delete(auth.uid);
  }
}
