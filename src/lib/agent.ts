/** Public agent id for the Video.Taxi help-center agent. Not a secret. */
export const AGENT_ID = "agent_9001m9xj8r9wf4qvt4mthjmtqd43";

/**
 * Isolated EU environment. The React SDK maps this to
 * wss://api.eu.residency.elevenlabs.io (see ElevenLabs data-residency docs).
 */
export const SERVER_LOCATION = "eu-residency" as const;

export const HELP_CENTER_URL = "/";
export const REQUEST_URL = "https://support.video.taxi/hc/de/requests/new";
export const SIGN_IN_URL =
  "https://support.video.taxi/hc/de/signin?return_to=https%3A%2F%2Fsupport.video.taxi%2Fhc%2Fde";

/**
 * Premade voices in the EU residency workspace. The help agent accepts these
 * as a conversation voice override. Rachel is female, Eric is the agent's
 * current male voice.
 */
export const VOICES = [
  { id: "frau", label: "Frau", voiceId: "21m00Tcm4TlvDq8ikWAM" },
  { id: "mann", label: "Mann", voiceId: "cjVigY5qzO86Huf0OWal" },
] as const;

export type VoiceChoice = (typeof VOICES)[number]["id"];

export function voiceByChoice(choice: VoiceChoice) {
  return VOICES.find((voice) => voice.id === choice) ?? VOICES[1];
}
