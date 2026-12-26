/** Per instance on purpose: it protects this process from a client in a loop, it does not count usage. */
export function createLimiter(max: number, windowMs: number) {
  let hits = new Map<string, number>(),
    started = 0;
  return (key: string, now = Date.now()): boolean => {
    if (now - started >= windowMs) {
      hits = new Map();
      started = now;
    }
    const n = (hits.get(key) ?? 0) + 1;
    hits.set(key, n);
    return n <= max;
  };
}
