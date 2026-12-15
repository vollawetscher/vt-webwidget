/**
 * Mints a WebSocket signed URL for the help-center agent.
 *
 * Host: https://api.eu.residency.elevenlabs.io
 *   (EU isolated environment, ElevenLabs data-residency docs)
 * Path: /v1/convai/conversation/get-signed-url
 *   (Get signed URL API reference)
 *
 * The API key stays on the server. The client only receives signed_url.
 */

export const AGENT_ID = "agent_9001m9xj8r9wf4qvt4mthjmtqd43";
export const EU_API_ORIGIN = "https://api.eu.residency.elevenlabs.io";

export async function createSignedUrl(apiKey) {
  const endpoint = new URL("/v1/convai/conversation/get-signed-url", EU_API_ORIGIN);
  endpoint.searchParams.set("agent_id", AGENT_ID);

  const response = await fetch(endpoint, {
    headers: { "xi-api-key": apiKey },
  });

  if (!response.ok) {
    const error = new Error(`get-signed-url responded ${response.status}`);
    error.status = response.status;
    throw error;
  }

  const body = await response.json();
  if (!body || typeof body.signed_url !== "string" || !body.signed_url.startsWith("wss://")) {
    const error = new Error("get-signed-url response did not include a wss signed_url");
    error.status = 502;
    throw error;
  }

  return body.signed_url;
}

export async function handleSignedUrl(_req, res) {
  const apiKey = process.env.ELEVENLABS_API_KEY;
  res.setHeader("content-type", "application/json; charset=utf-8");
  res.setHeader("cache-control", "no-store");

  if (!apiKey) {
    res.statusCode = 503;
    res.end(
      JSON.stringify({
        error:
          "ELEVENLABS_API_KEY ist nicht gesetzt. Das Widget nutzt die öffentliche Agent-ID.",
      }),
    );
    return;
  }

  try {
    const signedUrl = await createSignedUrl(apiKey);
    res.statusCode = 200;
    res.end(JSON.stringify({ signedUrl }));
  } catch (error) {
    const status = Number(error && error.status) || 502;
    console.error("signed-url failed", status);
    res.statusCode = status === 401 || status === 403 ? 401 : 502;
    res.end(
      JSON.stringify({
        error: "Die signierte URL konnte nicht erstellt werden.",
      }),
    );
  }
}
