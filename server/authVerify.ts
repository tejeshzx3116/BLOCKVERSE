import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import fs from 'fs';
import path from 'path';

export interface VerifiedUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  name: string;
}

let initialized = false;
let projectId = '';

function ensureAdminInit() {
  if (initialized) return;
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8'));
      projectId = String(parsed.projectId || '');
    }
  } catch (err) {
    console.warn('[authVerify] Could not read firebase-applet-config.json:', err);
  }
  if (!projectId) {
    projectId = process.env.FIREBASE_PROJECT_ID || 'halogen-leaf-s6t0w';
  }
  if (getApps().length === 0) {
    initializeApp({ projectId });
  }
  initialized = true;
}

/**
 * Verifies a Firebase ID token using Google public keys (requires zero IAM permissions).
 * Never trusts client-supplied UIDs or usernames without a valid token.
 */
export async function verifyFirebaseIdToken(token: unknown): Promise<VerifiedUser> {
  if (typeof token !== 'string' || token.length < 32 || token.length > 8192) {
    throw new Error('Missing or invalid authentication token');
  }
  ensureAdminInit();
  const decoded = await getAuth().verifyIdToken(token, false);
  return {
    uid: decoded.uid,
    email: decoded.email || '',
    emailVerified: Boolean(decoded.email_verified),
    name: decoded.name || '',
  };
}
