/** Matches the official ElevenLabs widget text-mode disconnect. */
export const IDLE_TIMEOUT_MS = 10 * 60 * 1000;

export type IdleCheck = {
  lastActivityAt: number;
  now: number;
  timeoutMs?: number;
  connected: boolean;
  replyArriving: boolean;
  voiceSpeaking: boolean;
};

/** True only after the idle period, and never while a reply or voice turn is still active. */
export function shouldEndIdleSession(check: IdleCheck) {
  if (!check.connected) return false;
  if (check.replyArriving || check.voiceSpeaking) return false;
  const timeoutMs = check.timeoutMs ?? IDLE_TIMEOUT_MS;
  return check.now - check.lastActivityAt >= timeoutMs;
}

export function remainingIdleMs(
  lastActivityAt: number,
  now: number,
  timeoutMs = IDLE_TIMEOUT_MS,
) {
  return Math.max(0, timeoutMs - (now - lastActivityAt));
}
