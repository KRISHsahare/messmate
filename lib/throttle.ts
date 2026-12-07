/**
 * Sign-in throttling rules
 * ------------------------------------------------------------------
 * Shared by the sign-in action, the admin access screen and the owner script,
 * so "locked" means exactly the same thing everywhere. Keeping the numbers here
 * also stops the UI copy from drifting away from the real limit.
 */
export const MAX_LOGIN_FAILURES = 8;
export const LOGIN_FAILURE_WINDOW_MS = 15 * 60 * 1000;

/** How long this email must still wait before another attempt, in ms. */
export function lockRemainingMs(
  failures: number,
  lastFailureAt: string,
  now = Date.now(),
): number {
  if (failures < MAX_LOGIN_FAILURES) return 0;

  const elapsed = now - new Date(lastFailureAt).getTime();
  if (!Number.isFinite(elapsed) || elapsed >= LOGIN_FAILURE_WINDOW_MS) return 0;

  return LOGIN_FAILURE_WINDOW_MS - Math.max(0, elapsed);
}
