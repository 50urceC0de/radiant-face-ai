/**
 * faceEncryption.ts
 * AES-GCM 256-bit encryption for face descriptor vectors.
 * The encryption key is derived from the user's Supabase UID + a secret pepper
 * using PBKDF2 — so even if the DB row is leaked, it's useless without the key.
 *
 * All crypto runs in the browser via the Web Crypto API (no third-party libs).
 */

const PBKDF2_ITERATIONS = 200_000;
const KEY_LENGTH = 256;
const PEPPER = import.meta.env.VITE_FACE_ENCRYPTION_PEPPER ?? 'aria-face-pepper-v1';

// ── Key derivation ───────────────────────────────────────────────────────────

async function deriveKey(userId: string, salt: Uint8Array): Promise<CryptoKey> {
  const enc = new TextEncoder();

  // .slice() returns a Uint8Array backed by a plain ArrayBuffer (not SharedArrayBuffer),
  // which satisfies the Web Crypto API's BufferSource constraint.
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(userId + PEPPER).slice() as unknown as ArrayBuffer,
    { name: 'PBKDF2' },
    false,
    ['deriveKey'],
  );

  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt.slice() as unknown as ArrayBuffer,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: KEY_LENGTH },
    false,
    ['encrypt', 'decrypt'],
  );
}

// ── Encrypt ──────────────────────────────────────────────────────────────────

/**
 * Encrypts a Float32Array descriptor and returns a base64 string:
 *   base64( salt[16] + iv[12] + ciphertext )
 */
export async function encryptDescriptor(
  descriptor: Float32Array,
  userId: string,
): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv   = crypto.getRandomValues(new Uint8Array(12));
  const key  = await deriveKey(userId, salt);

  const plaintext  = new Uint8Array(descriptor.buffer).slice();
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv.slice() as unknown as ArrayBuffer },
    key,
    plaintext,
  );

  // Pack: salt(16) + iv(12) + ciphertext
  const packed = new Uint8Array(16 + 12 + ciphertext.byteLength);
  packed.set(salt, 0);
  packed.set(iv, 16);
  packed.set(new Uint8Array(ciphertext), 28);

  return btoa(String.fromCharCode(...packed));
}

// ── Decrypt ──────────────────────────────────────────────────────────────────

/**
 * Decrypts a base64 blob back into a Float32Array descriptor.
 */
export async function decryptDescriptor(
  blob: string,
  userId: string,
): Promise<Float32Array> {
  const packed = Uint8Array.from(atob(blob), (c) => c.charCodeAt(0));

  const salt       = packed.slice(0, 16);
  const iv         = packed.slice(16, 28);
  const ciphertext = packed.slice(28);

  const key       = await deriveKey(userId, salt);
  const plaintext = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: iv.slice() as unknown as ArrayBuffer },
    key,
    ciphertext.slice(),
  );

  return new Float32Array(plaintext);
}