import crypto from 'crypto';

// Shared server-side moderation, validation, anti-impersonation, and rate limiting.

const USERNAME_RE = /^[a-zA-Z0-9_]{3,18}$/;

const RESERVED_IMPERSONATION_TERMS = [
  'admin',
  'administrator',
  'moderator',
  'mod_',
  'blockverse',
  'staff',
  'developer',
  'devteam',
  'official',
  'support',
  'system',
  'server',
  'owner',
  'security',
  'gm_',
  'founder',
];

const PROFANITY_LIST = [
  'fuck',
  'shit',
  'bitch',
  'asshole',
  'bastard',
  'cunt',
  'nigger',
  'nigga',
  'faggot',
  'retard',
  'whore',
  'slut',
  'kys',
  'kill yourself',
  'nazi',
];

export interface UsernameValidationResult {
  valid: boolean;
  reason?: string;
  normalized?: string;
}

export function validateUsername(raw: unknown): UsernameValidationResult {
  if (typeof raw !== 'string') {
    return { valid: false, reason: 'Username must be text.' };
  }
  const trimmed = raw.trim();
  if (trimmed.length < 3 || trimmed.length > 18) {
    return { valid: false, reason: 'Username must be 3 to 18 characters.' };
  }
  if (!USERNAME_RE.test(trimmed)) {
    return { valid: false, reason: 'Use only letters, numbers, and underscores.' };
  }
  const lower = trimmed.toLowerCase();
  if (lower.startsWith('__') || lower.endsWith('__')) {
    return { valid: false, reason: 'Username cannot start or end with double underscores.' };
  }
  for (const term of RESERVED_IMPERSONATION_TERMS) {
    if (lower === term || lower.includes(term)) {
      return { valid: false, reason: 'That name is reserved to prevent impersonation.' };
    }
  }
  for (const word of PROFANITY_LIST) {
    const clean = word.replace(/\s+/g, '');
    if (lower.includes(clean)) {
      return { valid: false, reason: 'Username contains inappropriate language.' };
    }
  }
  return { valid: true, normalized: lower };
}

export function sanitizeText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  // Remove control chars, angle brackets, zero-width spoofing chars
  const stripped = raw
    .replace(/[\u0000-\u001F\u007F\u200B-\u200F\u202A-\u202E\uFEFF]/g, '')
    .replace(/[<>]/g, '')
    .trim();
  return stripped.slice(0, maxLen);
}

export interface ChatFilterResult {
  allowed: boolean;
  cleaned: string;
  flagged: boolean;
  reason?: string;
}

export function filterChatMessage(raw: unknown): ChatFilterResult {
  const base = sanitizeText(raw, 400);
  if (!base) {
    return { allowed: false, cleaned: '', flagged: false, reason: 'Message cannot be empty.' };
  }
  // Defang suspicious external URLs
  let cleaned = base.replace(/\bhttps?:\/\/\S+/gi, '[link removed]');
  // Mask excessive repeated characters (e.g., "aaaaaaaaaaaa" -> "aaa")
  cleaned = cleaned.replace(/(.)\1{6,}/g, '$1$1$1');

  let flagged = false;
  for (const word of PROFANITY_LIST) {
    const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`\\b${escaped}\\b`, 'gi');
    if (re.test(cleaned)) {
      flagged = true;
      cleaned = cleaned.replace(re, (m) => '*'.repeat(Math.min(m.length, 6)));
    }
  }
  return { allowed: true, cleaned, flagged };
}

export function generateInviteCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += alphabet[crypto.randomInt(0, alphabet.length)];
  }
  return out;
}

export class RateLimiter {
  private readonly maxTokens: number;
  private readonly refillPerSec: number;
  private buckets = new Map<string, { tokens: number; lastMs: number }>();

  constructor(maxTokens: number, refillPerSec: number) {
    this.maxTokens = maxTokens;
    this.refillPerSec = refillPerSec;
  }

  allow(key: string, cost = 1): boolean {
    const now = Date.now();
    let bucket = this.buckets.get(key);
    if (!bucket) {
      bucket = { tokens: this.maxTokens, lastMs: now };
      this.buckets.set(key, bucket);
    } else {
      const elapsedSec = Math.max(0, (now - bucket.lastMs) / 1000);
      bucket.tokens = Math.min(this.maxTokens, bucket.tokens + elapsedSec * this.refillPerSec);
      bucket.lastMs = now;
    }
    if (bucket.tokens >= cost) {
      bucket.tokens -= cost;
      return true;
    }
    return false;
  }

  delete(key: string): void {
    this.buckets.delete(key);
  }
}

export function sanitizeCosmeticId(raw: unknown, fallback = ''): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim().slice(0, 64);
  return /^[a-zA-Z0-9_-]*$/.test(trimmed) ? trimmed : fallback;
}

export function clampNumber(raw: unknown, min: number, max: number, fallback: number): number {
  const n = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export function sanitizeAvatarMode(raw: unknown): 'classic' | 'custom' {
  return raw === 'classic' ? 'classic' : 'custom';
}

export function sanitizeSkinTone(raw: unknown): string {
  if (typeof raw !== 'string') return '#f0c49b';
  return /^#[0-9a-fA-F]{6}$/.test(raw) ? raw : '#f0c49b';
}
