import { AppState } from '../types/models';
import {
  decryptPayload,
  EncryptedEnvelope,
  encryptPayload,
} from '../utils/encryption';
import { buildJsonExport } from '../utils/exports';
import { parseAndValidateBackup } from '../utils/importBackup';
import { getSupabaseClient } from './supabaseClient';

export interface SyncSessionInfo {
  userId: string;
  email: string;
}

export async function getCurrentSyncSession(): Promise<SyncSessionInfo | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  const { data } = await client.auth.getSession();
  const user = data.session?.user;
  if (!user) return null;
  return {
    userId: user.id,
    email: user.email ?? 'Signed in',
  };
}

export async function sendEmailOtp(email: string): Promise<void> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Add EXPO_PUBLIC_SUPABASE_URL and ANON_KEY to enable sync.');
  }
  const { error } = await client.auth.signInWithOtp({
    email: email.trim(),
    options: { shouldCreateUser: true },
  });
  if (error) throw new Error(error.message);
}

export async function verifyEmailOtp(
  email: string,
  token: string,
): Promise<SyncSessionInfo> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Supabase is not configured.');
  }
  const { data, error } = await client.auth.verifyOtp({
    email: email.trim(),
    token: token.trim(),
    type: 'email',
  });
  if (error || !data.user) {
    throw new Error(error?.message ?? 'Invalid verification code.');
  }
  return {
    userId: data.user.id,
    email: data.user.email ?? email.trim(),
  };
}

export async function signOutSync(): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;
  await client.auth.signOut();
}

export async function pushEncryptedBackup(
  state: AppState,
  passphrase: string,
): Promise<{ updatedAt: string }> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase is not configured.');
  const session = await getCurrentSyncSession();
  if (!session) throw new Error('Sign in first to push an encrypted backup.');

  const plaintext = buildJsonExport(state);
  const envelope = await encryptPayload(plaintext, passphrase);
  const now = new Date().toISOString();

  const { error } = await client.from('linden_user_backups').upsert({
    user_id: session.userId,
    schema_version: state.schemaVersion,
    encrypted: true,
    payload_ciphertext: JSON.stringify(envelope),
    client_updated_at: now,
    updated_at: now,
  });

  if (error) throw new Error(error.message);
  return { updatedAt: now };
}

export async function pullEncryptedBackup(
  passphrase: string,
): Promise<{ state: AppState; updatedAt: string }> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase is not configured.');
  const session = await getCurrentSyncSession();
  if (!session) throw new Error('Sign in first to pull your cloud backup.');

  const { data, error } = await client
    .from('linden_user_backups')
    .select('payload_ciphertext, updated_at')
    .eq('user_id', session.userId)
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? 'No cloud backup found for this account.');
  }

  const envelope = JSON.parse(data.payload_ciphertext) as EncryptedEnvelope;
  const plaintext = await decryptPayload(envelope, passphrase);
  const preview = parseAndValidateBackup(plaintext);

  return {
    state: preview.state,
    updatedAt: data.updated_at ?? new Date().toISOString(),
  };
}
