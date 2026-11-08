const attempts = new Map();
const WINDOW_MS = 5 * 60 * 1000;
const MAX_ATTEMPTS = 10;

function current(key) {
  const now = Date.now();
  const entry = attempts.get(key) || { count: 0, since: now };
  if (now - entry.since > WINDOW_MS) {
    entry.count = 0;
    entry.since = now;
  }
  return entry;
}

export function isThrottled(key) {
  return current(key).count >= MAX_ATTEMPTS;
}

export function recordFailure(key) {
  const entry = current(key);
  entry.count += 1;
  attempts.set(key, entry);
}

export function clearFailures(key) {
  attempts.delete(key);
}
