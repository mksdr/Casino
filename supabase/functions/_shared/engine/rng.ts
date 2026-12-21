// Cryptographically strong random number utilities (browser & Node compatible)

function getCrypto(): Crypto {
  if (
    typeof globalThis !== 'undefined' &&
    typeof globalThis.crypto?.getRandomValues === 'function'
  ) {
    return globalThis.crypto;
  }
  throw new Error('Web Crypto API is unavailable in this environment.');
}

/** Returns a uniform floating point number in [0, 1) using CSPRNG */
export function randomFloat(): number {
  const arr = new Uint32Array(1);
  getCrypto().getRandomValues(arr);
  return arr[0] / 0x100000000;
}

/** Returns a uniform integer in [min, max] inclusive using rejection sampling to avoid modulo bias */
export function randomInt(min: number, max: number): number {
  if (!Number.isInteger(min) || !Number.isInteger(max) || max < min) {
    throw new Error(`Invalid randomInt bounds: [${min}, ${max}]`);
  }
  const range = max - min + 1;
  if (range === 1) return min;
  const maxUnbiased = Math.floor(0x100000000 / range) * range;
  const arr = new Uint32Array(1);
  let value = 0;
  do {
    getCrypto().getRandomValues(arr);
    value = arr[0];
  } while (value >= maxUnbiased);
  return min + (value % range);
}

/** Fisher-Yates shuffle returning a new array */
export function shuffle<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = randomInt(0, i);
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

/** Generates a UUID v4 string */
export function generateId(): string {
  const c = getCrypto();
  if (typeof c.randomUUID === 'function') {
    return c.randomUUID();
  }
  const bytes = new Uint8Array(16);
  c.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0'));
  return `${hex.slice(0, 4).join('')}-${hex.slice(4, 6).join('')}-${hex.slice(6, 8).join('')}-${hex.slice(8, 10).join('')}-${hex.slice(10, 16).join('')}`;
}
