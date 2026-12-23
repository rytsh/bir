/** Cryptographically secure random number in [0, 1). */
export const random = (): number =>
  crypto.getRandomValues(new Uint32Array(1))[0] / 0x100000000;

/** Unbiased random integer in [0, max) from crypto.getRandomValues. */
export function randomIndex(max: number): number {
  const limit = Math.floor(0x100000000 / max) * max;
  const buffer = new Uint32Array(1);
  do crypto.getRandomValues(buffer);
  while (buffer[0]! >= limit);
  return buffer[0]! % max;
}
