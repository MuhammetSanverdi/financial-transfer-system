// A URL value narrowed to one of the allowed strings; anything else (hand-edited URL) gets the fallback.
export function oneOf<T extends string>(value: string | null, allowed: readonly T[], fallback: T): T {
  return allowed.find((a) => a === value) ?? fallback;
}
