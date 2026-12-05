import { LESSON_VERSION, type ReasoningRoute } from '../data/lesson';
import type { CheckpointNotes } from './lessonState';

export const STORAGE_KEY = 'kampung-tuition-progress-v1';
const CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; // 32 unambiguous chars

export interface SavedProgressRecord {
  lessonVersion: string;
  savedAt: string;
  route: ReasoningRoute | null;
  hintUsed: boolean;
  notes: CheckpointNotes;
  nextQuestionPrompt: string;
  nextQuestionAnswer: number;
}

interface EncryptedEnvelope {
  v: 1;
  salt: string;
  iv: string;
  ciphertext: string;
}

function getCrypto(): Crypto {
  if (typeof globalThis.crypto === 'undefined' || !globalThis.crypto.subtle) {
    throw new Error('Web Crypto API is unavailable in this environment.');
  }
  return globalThis.crypto;
}

export function isStorageAvailable(): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    const probe = '__kt_probe__';
    window.localStorage.setItem(probe, '1');
    window.localStorage.removeItem(probe);
    return true;
  } catch {
    return false;
  }
}

export function hasSavedProgress(): boolean {
  if (!isStorageAvailable()) return false;
  return window.localStorage.getItem(STORAGE_KEY) !== null;
}

export function deleteSavedProgress(): void {
  if (!isStorageAvailable()) return;
  window.localStorage.removeItem(STORAGE_KEY);
}

/**
 * Generate a 16-character (80-bit) high-entropy recovery code formatted as XXXX-XXXX-XXXX-XXXX.
 */
export function generateRecoveryCode(): string {
  const cryptoObj = getCrypto();
  const bytes = new Uint8Array(16);
  cryptoObj.getRandomValues(bytes);
  let chars = '';
  for (let i = 0; i < bytes.length; i++) {
    chars += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return `${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}-${chars.slice(12, 16)}`;
}

function normalizeCode(code: string): string {
  return code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function fromBase64(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function deriveAesKey(code: string, salt: Uint8Array): Promise<CryptoKey> {
  const cryptoObj = getCrypto();
  const enc = new TextEncoder();
  const keyMaterial = await cryptoObj.subtle.importKey(
    'raw',
    enc.encode(normalizeCode(code)),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return cryptoObj.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations: 100_000,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function encryptProgressPayload(
  record: SavedProgressRecord,
  code: string,
): Promise<string> {
  const cryptoObj = getCrypto();
  const salt = new Uint8Array(16);
  const iv = new Uint8Array(12);
  cryptoObj.getRandomValues(salt);
  cryptoObj.getRandomValues(iv);

  const key = await deriveAesKey(code, salt);
  const enc = new TextEncoder();
  const plaintext = enc.encode(
    JSON.stringify({ ...record, lessonVersion: LESSON_VERSION }),
  );
  const cipherBuffer = await cryptoObj.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    plaintext,
  );

  const envelope: EncryptedEnvelope = {
    v: 1,
    salt: toBase64(salt),
    iv: toBase64(iv),
    ciphertext: toBase64(new Uint8Array(cipherBuffer)),
  };
  return JSON.stringify(envelope);
}

export async function decryptProgressPayload(
  rawEnvelope: string,
  code: string,
): Promise<SavedProgressRecord> {
  const normalized = normalizeCode(code);
  if (!normalized) {
    throw new Error('Please enter your recovery code.');
  }

  let parsed: EncryptedEnvelope;
  try {
    parsed = JSON.parse(rawEnvelope) as EncryptedEnvelope;
  } catch {
    throw new Error('Saved record is corrupted.');
  }

  if (parsed.v !== 1 || !parsed.salt || !parsed.iv || !parsed.ciphertext) {
    throw new Error('Unsupported saved record format.');
  }

  const cryptoObj = getCrypto();
  const salt = fromBase64(parsed.salt);
  const iv = fromBase64(parsed.iv);
  const ciphertext = fromBase64(parsed.ciphertext);
  const key = await deriveAesKey(normalized, salt);

  try {
    const plainBuffer = await cryptoObj.subtle.decrypt(
      { name: 'AES-GCM', iv: iv as BufferSource },
      key,
      ciphertext as BufferSource,
    );
    const dec = new TextDecoder();
    return JSON.parse(dec.decode(plainBuffer)) as SavedProgressRecord;
  } catch {
    throw new Error('Incorrect recovery code. No lesson data was unlocked.');
  }
}

export async function saveProgressEncrypted(
  record: SavedProgressRecord,
  existingCode?: string,
): Promise<{ code: string }> {
  if (!isStorageAvailable()) {
    throw new Error('Local storage is unavailable on this browser.');
  }
  const code = existingCode && normalizeCode(existingCode).length >= 8
    ? existingCode
    : generateRecoveryCode();
  const payload = await encryptProgressPayload(record, code);
  window.localStorage.setItem(STORAGE_KEY, payload);
  return { code };
}

export async function loadProgressEncrypted(
  code: string,
): Promise<SavedProgressRecord> {
  if (!isStorageAvailable()) {
    throw new Error('Local storage is unavailable on this browser.');
  }
  const raw = window.localStorage.getItem(STORAGE_KEY);
  if (!raw) {
    throw new Error('No saved lesson was found on this device.');
  }
  return decryptProgressPayload(raw, code);
}
