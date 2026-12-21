import { MultiplayerClient, RemotePlayerSnapshot } from './mpClient';

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

interface PeerAudio {
  pc: RTCPeerConnection;
  audioEl: HTMLAudioElement;
  volume: number;
  muted: boolean;
}

/**
 * Optional peer-to-peer WebRTC proximity voice chat manager.
 * Microphone is NEVER activated without explicit player consent via enable().
 */
export class VoiceManager {
  private mp: MultiplayerClient;
  private localStream: MediaStream | null = null;
  private peers = new Map<string, PeerAudio>();
  private peerVolumes = new Map<string, number>();
  private peerMutes = new Map<string, boolean>();

  public enabled = false;
  public micMuted = false;
  public pttMode = false;
  public pttPressed = false;
  public proximityEnabled = true;
  public maxDistance = 24;

  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private meterTimer: ReturnType<typeof setInterval> | null = null;
  private lastSpeaking = false;

  constructor(mp: MultiplayerClient) {
    this.mp = mp;
  }

  public async enable(): Promise<{ ok: boolean; error?: string }> {
    if (this.enabled && this.localStream) return { ok: true };
    if (!navigator.mediaDevices?.getUserMedia) {
      return { ok: false, error: 'Microphone access is not available on this device/browser.' };
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });
      this.localStream = stream;
      this.enabled = true;
      this.micMuted = false;
      this.applyMicEnabled();
      this.startSpeakingDetector(stream);
      this.mp.sendVoiceState(true, false);
      return { ok: true };
    } catch {
      return { ok: false, error: 'Microphone permission denied. Voice chat remains off.' };
    }
  }

  public disable(): void {
    this.enabled = false;
    this.lastSpeaking = false;
    if (this.meterTimer) {
      clearInterval(this.meterTimer);
      this.meterTimer = null;
    }
    if (this.audioCtx) {
      void this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
      this.analyser = null;
    }
    if (this.localStream) {
      for (const t of this.localStream.getTracks()) t.stop();
      this.localStream = null;
    }
    for (const [sid] of this.peers) {
      this.closePeer(sid);
    }
    this.mp.sendVoiceState(false, false);
  }

  public setMicMuted(muted: boolean) {
    this.micMuted = muted;
    this.applyMicEnabled();
  }

  public setPttMode(ptt: boolean) {
    this.pttMode = ptt;
    this.applyMicEnabled();
  }

  public setPttPressed(pressed: boolean) {
    this.pttPressed = pressed;
    this.applyMicEnabled();
  }

  public setPeerVolume(sessionId: string, volume: number) {
    const v = Math.max(0, Math.min(1, volume));
    this.peerVolumes.set(sessionId, v);
    const peer = this.peers.get(sessionId);
    if (peer) peer.volume = v;
  }

  public setPeerMuted(sessionId: string, muted: boolean) {
    this.peerMutes.set(sessionId, muted);
    const peer = this.peers.get(sessionId);
    if (peer) {
      peer.muted = muted;
      peer.audioEl.muted = muted;
    }
  }

  public getPeerVolume(sessionId: string): number {
    return this.peerVolumes.get(sessionId) ?? 1;
  }

  public getPeerMuted(sessionId: string): boolean {
    return this.peerMutes.get(sessionId) ?? false;
  }

  private applyMicEnabled() {
    if (!this.localStream) return;
    const active = this.enabled && !this.micMuted && (!this.pttMode || this.pttPressed);
    for (const t of this.localStream.getAudioTracks()) {
      t.enabled = active;
    }
  }

  private startSpeakingDetector(stream: MediaStream) {
    try {
      const ctx = new AudioContext();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      this.audioCtx = ctx;
      this.analyser = analyser;
      const data = new Uint8Array(analyser.frequencyBinCount);
      this.meterTimer = setInterval(() => {
        if (!this.enabled || !this.analyser) return;
        const canSpeak = !this.micMuted && (!this.pttMode || this.pttPressed);
        let speaking = false;
        if (canSpeak) {
          this.analyser.getByteFrequencyData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i++) sum += data[i];
          const avg = sum / data.length;
          speaking = avg > 16;
        }
        if (speaking !== this.lastSpeaking) {
          this.lastSpeaking = speaking;
          this.mp.sendVoiceState(true, speaking);
        }
      }, 150);
    } catch {
      // Speaking meter optional
    }
  }

  public syncPeers(
    players: RemotePlayerSnapshot[],
    mySessionId: string,
    myPos: { x: number; y: number; z: number },
    myDimension: string = 'overworld'
  ) {
    const activeIds = new Set<string>();
    for (const p of players) {
      if (p.sessionId === mySessionId) continue;
      if ((p.dimension || 'overworld') !== myDimension) continue;
      activeIds.add(p.sessionId);

      // Initiate offer deterministically (higher sessionId offers) when both have voice enabled
      if (
        this.enabled &&
        p.voiceEnabled &&
        !this.peers.has(p.sessionId) &&
        mySessionId > p.sessionId
      ) {
        void this.createOffer(p.sessionId);
      }

      // Apply proximity attenuation
      const peer = this.peers.get(p.sessionId);
      if (peer) {
        const baseVol = this.peerVolumes.get(p.sessionId) ?? 1;
        const isMuted = this.peerMutes.get(p.sessionId) ?? false;
        if (isMuted) {
          peer.audioEl.volume = 0;
        } else if (this.proximityEnabled) {
          const dist = Math.hypot(p.x - myPos.x, p.y - myPos.y, p.z - myPos.z);
          const factor = dist >= this.maxDistance ? 0 : Math.max(0, 1 - dist / this.maxDistance);
          peer.audioEl.volume = Math.max(0, Math.min(1, baseVol * factor * factor));
        } else {
          peer.audioEl.volume = baseVol;
        }
      }
    }

    for (const [sid] of this.peers) {
      if (!activeIds.has(sid)) {
        this.closePeer(sid);
      }
    }
  }

  private getOrCreatePeer(remoteSessionId: string): PeerAudio {
    const existing = this.peers.get(remoteSessionId);
    if (existing) return existing;

    const pc = new RTCPeerConnection(RTC_CONFIG);
    const audioEl = new Audio();
    audioEl.autoplay = true;
    const peer: PeerAudio = {
      pc,
      audioEl,
      volume: this.peerVolumes.get(remoteSessionId) ?? 1,
      muted: this.peerMutes.get(remoteSessionId) ?? false,
    };
    audioEl.muted = peer.muted;

    if (this.localStream) {
      for (const track of this.localStream.getTracks()) {
        pc.addTrack(track, this.localStream);
      }
    }

    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        this.mp.sendRtcSignal(remoteSessionId, { type: 'ice', candidate: ev.candidate });
      }
    };

    pc.ontrack = (ev) => {
      if (ev.streams[0]) {
        audioEl.srcObject = ev.streams[0];
        void audioEl.play().catch(() => {});
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        this.closePeer(remoteSessionId);
      }
    };

    this.peers.set(remoteSessionId, peer);
    return peer;
  }

  private async createOffer(remoteSessionId: string) {
    try {
      const peer = this.getOrCreatePeer(remoteSessionId);
      const offer = await peer.pc.createOffer();
      await peer.pc.setLocalDescription(offer);
      this.mp.sendRtcSignal(remoteSessionId, { type: 'offer', sdp: offer });
    } catch (err) {
      console.warn('[Voice] Offer error:', err);
    }
  }

  public async handleSignal(fromSessionId: string, signal: unknown) {
    if (!this.enabled || !signal || typeof signal !== 'object') return;
    const sig = signal as {
      type?: string;
      sdp?: RTCSessionDescriptionInit;
      candidate?: RTCIceCandidateInit;
    };
    try {
      const peer = this.getOrCreatePeer(fromSessionId);
      if (sig.type === 'offer' && sig.sdp) {
        await peer.pc.setRemoteDescription(new RTCSessionDescription(sig.sdp));
        const answer = await peer.pc.createAnswer();
        await peer.pc.setLocalDescription(answer);
        this.mp.sendRtcSignal(fromSessionId, { type: 'answer', sdp: answer });
      } else if (sig.type === 'answer' && sig.sdp) {
        await peer.pc.setRemoteDescription(new RTCSessionDescription(sig.sdp));
      } else if (sig.type === 'ice' && sig.candidate) {
        await peer.pc.addIceCandidate(new RTCIceCandidate(sig.candidate));
      }
    } catch (err) {
      console.warn('[Voice] Signal handling warning:', err);
    }
  }

  private closePeer(sessionId: string) {
    const peer = this.peers.get(sessionId);
    if (!peer) return;
    peer.pc.close();
    peer.audioEl.srcObject = null;
    this.peers.delete(sessionId);
  }
}
