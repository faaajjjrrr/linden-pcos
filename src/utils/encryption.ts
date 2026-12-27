import { gcm } from '@noble/ciphers/aes.js';
import {
  bytesToHex,
  bytesToUtf8,
  hexToBytes,
  utf8ToBytes,
} from '@noble/ciphers/utils.js';
import { pbkdf2Async } from '@noble/hashes/pbkdf2.js';
import { sha256 } from '@noble/hashes/sha2.js';
import * as Crypto from 'expo-crypto';

export interface EncryptedEnvelope {
  format: 'linden-encrypted-v1';
  alg: 'AES-256-GCM';
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  saltHex: string;
  nonceHex: string;
  ciphertextHex: string;
  createdAt: string;
}

const DEFAULT_ITERATIONS = 120_000;

async function deriveKey(
  passphrase: string,
  salt: Uint8Array,
  iterations: number,
): Promise<Uint8Array> {
  return pbkdf2Async(sha256, utf8ToBytes(passphrase), salt, {
    dkLen: 32,
    c: iterations,
    asyncTick: 8,
  });
}

export async function encryptPayload(
  plaintextJson: string,
  passphrase: string,
): Promise<EncryptedEnvelope> {
  if (passphrase.trim().length < 6) {
    throw new Error('Use a passphrase of at least 6 characters.');
  }
  const salt = Crypto.getRandomBytes(16);
  const nonce = Crypto.getRandomBytes(12);
  const key = await deriveKey(passphrase, salt, DEFAULT_ITERATIONS);
  const ciphertext = gcm(key, nonce).encrypt(utf8ToBytes(plaintextJson));

  return {
    format: 'linden-encrypted-v1',
    alg: 'AES-256-GCM',
    kdf: 'PBKDF2-SHA256',
    iterations: DEFAULT_ITERATIONS,
    saltHex: bytesToHex(salt),
    nonceHex: bytesToHex(nonce),
    ciphertextHex: bytesToHex(ciphertext),
    createdAt: new Date().toISOString(),
  };
}

export async function decryptPayload(
  envelope: EncryptedEnvelope,
  passphrase: string,
): Promise<string> {
  if (
    !envelope ||
    envelope.format !== 'linden-encrypted-v1' ||
    !envelope.saltHex ||
    !envelope.nonceHex ||
    !envelope.ciphertextHex
  ) {
    throw new Error('Not a valid Linden encrypted backup.');
  }
  const salt = hexToBytes(envelope.saltHex);
  const nonce = hexToBytes(envelope.nonceHex);
  const ciphertext = hexToBytes(envelope.ciphertextHex);
  const iterations = Number(envelope.iterations) || DEFAULT_ITERATIONS;
  const key = await deriveKey(passphrase, salt, iterations);

  try {
    const plain = gcm(key, nonce).decrypt(ciphertext);
    return bytesToUtf8(plain);
  } catch {
    throw new Error('Incorrect passphrase or corrupted backup file.');
  }
}

export function isEncryptedEnvelope(raw: string): EncryptedEnvelope | null {
  try {
    const parsed = JSON.parse(raw) as Partial<EncryptedEnvelope>;
    if (
      parsed &&
      parsed.format === 'linden-encrypted-v1' &&
      typeof parsed.ciphertextHex === 'string' &&
      typeof parsed.saltHex === 'string' &&
      typeof parsed.nonceHex === 'string'
    ) {
      return parsed as EncryptedEnvelope;
    }
    return null;
  } catch {
    return null;
  }
}
