import argon2 from 'argon2';

/**
 * OWASP Password Storage Cheat Sheet Configuration for Argon2id:
 * - `argon2id` combines Argon2i (side-channel timing resistance) and Argon2d (GPU cracking resistance).
 * - `memoryCost: 65536` (64 MiB per hash) makes massively parallel GPU/ASIC brute-force attacks prohibitively expensive.
 * - `timeCost: 3` iterations and `parallelism: 1`.
 */
const ARGON2_OPTIONS: argon2.Options = {
  type: argon2.argon2id,
  memoryCost: 65536, // 64 MiB
  timeCost: 3,
  parallelism: 1,
};

export async function hashPassword(plainPassword: string): Promise<string> {
  return argon2.hash(plainPassword, ARGON2_OPTIONS);
}

export async function verifyPassword(
  passwordHash: string,
  plainPassword: string
): Promise<boolean> {
  try {
    return await argon2.verify(passwordHash, plainPassword);
  } catch {
    return false;
  }
}

/**
 * Pre-computed dummy Argon2id hash used during login when an email does not exist.
 * Why? If we return immediately when an email isn't found (~2ms), an attacker can
 * enumerate valid customer emails by measuring response latency vs a real Argon2id
 * verify (~120ms). Running `verifyPassword(DUMMY_HASH, candidate)` equalizes timing.
 */
let cachedDummyHash: string | null = null;

export async function getDummyPasswordHash(): Promise<string> {
  if (!cachedDummyHash) {
    cachedDummyHash = await hashPassword('dummy_timing_equalizer_password_only');
  }
  return cachedDummyHash;
}
