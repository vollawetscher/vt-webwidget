const MIC_ERROR_NAMES =
  /^(NotFoundError|NotAllowedError|NotReadableError|OverconstrainedError|AbortError|DevicesNotFoundError|PermissionDeniedError|TrackStartError)$/i;

/**
 * Chrome reports a missing microphone as "Requested device not found".
 * Firefox reports the same NotFoundError as "The object can not be found here."
 */
const MIC_ERROR_MESSAGE =
  /notallowed|not allowed|permission|denied|microphone|mikrofon|not found|notfound|can not be found|cannot be found|devices not found|could not start audio/i;

function errorName(context: unknown) {
  if (!context || typeof context !== "object" || !("name" in context)) return "";
  return typeof context.name === "string" ? context.name : "";
}

/** True when the conversation client failed because the microphone is missing or blocked. */
export function micDenied(message: string, context?: unknown) {
  const name = errorName(context);
  if (name && MIC_ERROR_NAMES.test(name)) return true;
  return MIC_ERROR_MESSAGE.test(`${name} ${message}`.trim());
}
