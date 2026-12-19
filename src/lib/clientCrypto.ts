/**
 * Browser-native Web Crypto utilities for client-side CSPRNG tokens and
 * optional AES-256-GCM local encryption without third-party dependencies.
 * Note: All account authentication & password hashing run strictly server-side.
 */

export function generateSecureId(byteLength = 16): string {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(byteLength);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  throw new Error('Secure random generator unavailable in this environment.');
}

async function deriveAesKeyFromPassphrase(passphrase: string, salt: Uint8Array): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations: 150_000,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim();
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

/**
 * Encrypts sensitive plaintext with AES-256-GCM using PBKDF2-SHA256 (150k iterations).
 */
export async function encryptLocalAesGcm(plaintext: string, passphrase: string): Promise<string> {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error('Web Crypto AES-GCM requires a secure HTTPS context.');
  }
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKeyFromPassphrase(passphrase, salt);
  const cipherBuf = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    new TextEncoder().encode(plaintext)
  );
  return `e2ee-v1:${bytesToHex(salt)}:${bytesToHex(iv)}:${bytesToHex(new Uint8Array(cipherBuf))}`;
}

/**
 * Decrypts a payload produced by `encryptLocalAesGcm`. Throws if tampered or wrong passphrase.
 */
export async function decryptLocalAesGcm(envelope: string, passphrase: string): Promise<string> {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error('Web Crypto AES-GCM requires a secure HTTPS context.');
  }
  const parts = String(envelope || '').split(':');
  if (parts.length !== 4 || parts[0] !== 'e2ee-v1') {
    throw new Error('Invalid encrypted payload format.');
  }
  const salt = hexToBytes(parts[1]);
  const iv = hexToBytes(parts[2]);
  const ciphertext = hexToBytes(parts[3]);
  const key = await deriveAesKeyFromPassphrase(passphrase, salt);
  const plainBuf = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    ciphertext as BufferSource
  );
  return new TextDecoder().decode(plainBuf);
}
