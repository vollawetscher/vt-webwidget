import { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  ConversationProvider,
  useConversation,
  type UseConversationOptions,
} from "@elevenlabs/react";
import {
  AGENT_ID,
  HELP_CENTER_URL,
  REQUEST_URL,
  SERVER_LOCATION,
  voiceByChoice,
  VOICES,
  type VoiceChoice,
} from "../lib/agent";
import { RichText } from "./markdown";
import "./widget.css";

const SUGGESTIONS = [
  "Was ist Video.Taxi?",
  "Wie starte ich einen Livestream?",
  "Untertitel und Übersetzungen",
  "Hilfe zum Konto",
] as const;

type Bubble = {
  id: string;
  role: "user" | "agent";
  text: string;
};

type SessionMode = "public" | "signed";

const sessionDefaults: UseConversationOptions = {
  textOnly: true,
  serverLocation: SERVER_LOCATION,
  stripAudioTags: true,
};

function micDenied(message: string) {
  return /notallowed|not allowed|permission|denied|microphone|mikrofon|not found|notfound/i.test(
    message,
  );
}

function MicMark({ muted }: { muted: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="currentColor"
        d="M12 14a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v5a3 3 0 0 0 3 3z"
      />
      <path
        d="M6.5 11a5.5 5.5 0 0 0 11 0"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path d="M12 17.5V21" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      {muted ? (
        <path d="M5 5l14 14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      ) : null}
    </svg>
  );
}

function PlayMark({ size = 16 }: { size?: number }) {
  return (
    <svg className="vt-play" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <path
        fill="currentColor"
        d="M4 5.6c0-1.9 2.1-3.1 3.7-2.1L27.2 14c1.6 1 1.6 3.3 0 4.2L7.7 28.5c-1.6 1-3.7-.2-3.7-2.1V5.6z"
      />
    </svg>
  );
}

function ChatApp({ embed }: { embed: boolean }) {
  const titleId = useId();
  const inputId = useId();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [bubbles, setBubbles] = useState<Bubble[]>([]);
  const [awaiting, setAwaiting] = useState(false);
  const [voice, setVoice] = useState<VoiceChoice>("mann");
  const [voiceOn, setVoiceOn] = useState(false);
  const [requestNotice, setRequestNotice] = useState(false);
  const [micNote, setMicNote] = useState("");
  const launcherRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const queuedRef = useRef<string | null>(null);
  const modeRef = useRef<SessionMode>("public");
  const sawFinalAgentRef = useRef(false);
  const voiceRef = useRef<VoiceChoice>("mann");
  const voiceOnRef = useRef(false);
  const openRef = useRef(false);
  const beginRef = useRef<(preferSigned: boolean) => void>(() => {});
  voiceRef.current = voice;
  openRef.current = open;

  const conversation = useConversation({
    onMessage: (payload) => {
      const role = payload.role === "user" ? "user" : "agent";
      const text = payload.message?.trim();
      if (!text) return;
      if (role === "agent") {
        sawFinalAgentRef.current = true;
        setAwaiting(false);
      }
      setBubbles((current) => {
        if (role === "user") {
          const already = current.some((item) => item.role === "user" && item.text === text);
          return already ? current : [...current, { id: `user-${payload.event_id}`, role, text }];
        }
        const streamId = payload.response_id ? `agent-${payload.response_id}` : "";
        const streamIndex = streamId ? current.findIndex((item) => item.id === streamId) : -1;
        if (streamIndex >= 0) {
          const next = current.slice();
          next[streamIndex] = { id: streamId, role: "agent", text };
          return next;
        }
        const last = current[current.length - 1];
        if (last?.role === "agent" && last.text === text) return current;
        return [...current, { id: `agent-${payload.event_id}`, role: "agent", text }];
      });
    },
    onAgentChatResponsePart: (part) => {
      const id = `agent-${part.response_id ?? part.event_id}`;
      if (part.type === "start") {
        sawFinalAgentRef.current = false;
        setAwaiting(true);
        if (!part.text) return;
        setBubbles((current) => {
          if (current.some((item) => item.id === id)) return current;
          return [...current, { id, role: "agent", text: part.text }];
        });
        return;
      }
      if (part.type === "delta") {
        setBubbles((current) => {
          const index = current.findIndex((item) => item.id === id);
          if (index < 0) {
            return [...current, { id, role: "agent", text: part.text }];
          }
          if (sawFinalAgentRef.current) return current;
          const next = current.slice();
          next[index] = { ...next[index], text: next[index].text + part.text };
          return next;
        });
        return;
      }
      setAwaiting(false);
    },
    onError: (message) => {
      setAwaiting(false);
      const text = typeof message === "string" ? message : "";
      if (voiceOnRef.current && micDenied(text)) {
        voiceOnRef.current = false;
        setVoiceOn(false);
        setMicNote("Mikrofon nicht verfügbar. Du kannst weiter schreiben.");
        if (openRef.current) {
          window.setTimeout(() => beginRef.current(modeRef.current === "signed"), 0);
        }
      }
    },
  });

  const {
    status,
    message: statusMessage,
    isSpeaking,
    isMuted,
    setMuted,
    startSession,
    endSession,
    sendUserMessage,
    sendUserActivity,
  } = conversation;

  const begin = useCallback(
    (preferSigned: boolean) => {
      const sessionConfig = () => {
        const textOnly = !voiceOnRef.current;
        const voiceId = voiceByChoice(voiceRef.current).voiceId;
        return {
          connectionType: "websocket" as const,
          textOnly,
          serverLocation: SERVER_LOCATION,
          overrides: textOnly
            ? { conversation: { textOnly: true as const } }
            : { conversation: { textOnly: false as const }, tts: { voiceId } },
        };
      };

      const startPublic = () => {
        modeRef.current = "public";
        startSession({
          agentId: AGENT_ID,
          ...sessionConfig(),
        });
      };

      if (!preferSigned) {
        startPublic();
        return;
      }

      void fetch("/api/signed-url")
        .then(async (response) => {
          if (!response.ok) return null;
          const body = (await response.json()) as { signedUrl?: unknown };
          return typeof body.signedUrl === "string" ? body.signedUrl : null;
        })
        .then((signedUrl) => {
          if (!signedUrl) {
            startPublic();
            return;
          }
          modeRef.current = "signed";
          startSession({
            signedUrl,
            ...sessionConfig(),
          });
        })
        .catch(() => {
          startPublic();
        });
    },
    [startSession],
  );

  beginRef.current = begin;

  useEffect(() => {
    if (!open) return;
    voiceOnRef.current = false;
    setVoiceOn(false);
    setMicNote("");
    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (!cancelled) beginRef.current(true);
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open]);

  useEffect(() => {
    if (status !== "connected" || !queuedRef.current) return;
    const text = queuedRef.current;
    queuedRef.current = null;
    sendUserMessage(text);
    setAwaiting(true);
  }, [status, sendUserMessage]);

  useEffect(() => {
    if (!embed || window.parent === window) return;
    window.parent.postMessage({ source: "vt-help-chat", type: "state", open }, "*");
  }, [embed, open]);

  useEffect(() => {
    const node = logRef.current;
    if (!node) return;
    node.scrollTop = node.scrollHeight;
  }, [bubbles, awaiting, open, statusMessage]);

  useEffect(() => {
    if (!open) return;
    const frame = window.requestAnimationFrame(() => closeRef.current?.focus());
    return () => window.cancelAnimationFrame(frame);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closePanel();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const submitText = (raw: string) => {
    const text = raw.trim();
    if (!text || status === "connecting") return;
    setBubbles((current) => [...current, { id: `local-${Date.now()}`, role: "user", text }]);
    setDraft("");
    if (status !== "connected") {
      queuedRef.current = text;
      begin(modeRef.current === "signed");
      return;
    }
    sendUserMessage(text);
    setAwaiting(true);
  };

  const restart = () => {
    queuedRef.current = null;
    setAwaiting(false);
    setBubbles([]);
    endSession();
    window.setTimeout(() => begin(true), 0);
  };

  const closePanel = () => {
    voiceOnRef.current = false;
    setVoiceOn(false);
    setMicNote("");
    setOpen(false);
    endSession();
    launcherRef.current?.focus();
  };

  const chooseVoice = (next: VoiceChoice) => {
    if (next === voiceRef.current) return;
    voiceRef.current = next;
    setVoice(next);
    if (!openRef.current || !voiceOnRef.current) return;
    endSession();
    window.setTimeout(() => beginRef.current(true), 0);
  };

  const startVoice = () => {
    if (voiceOnRef.current || status === "connecting") return;
    setMicNote("");
    voiceOnRef.current = true;
    setVoiceOn(true);
    endSession();
    window.setTimeout(() => beginRef.current(true), 0);
  };

  const stopVoice = () => {
    if (!voiceOnRef.current || status === "connecting") return;
    voiceOnRef.current = false;
    setVoiceOn(false);
    endSession();
    window.setTimeout(() => beginRef.current(true), 0);
  };

  const waitingForUser = !bubbles.some((bubble) => bubble.role === "user");

  const statusLabel =
    status === "connected"
      ? isSpeaking
        ? "Spricht"
        : voiceOn
          ? isMuted
            ? "Mikrofon aus"
            : "Hört zu"
          : "Verbunden"
      : status === "connecting"
        ? "Verbindung wird hergestellt …"
        : status === "error"
          ? "Nicht verbunden"
          : "Bereit";

  const placeholder =
    status === "connecting"
      ? "Verbindung wird hergestellt …"
      : status === "error"
        ? "Erneut versuchen oder Frage eintippen"
        : "Schreib deine Frage …";

  return (
    <div className={embed ? "vt-root vt-root--embed" : "vt-root"}>
      {open ? (
        <section
          className="vt-panel"
          id="vt-help-panel"
          role="dialog"
          aria-modal="false"
          aria-labelledby={titleId}
        >
          <header className="vt-header">
            <a className="vt-brand" href={HELP_CENTER_URL} target="_blank" rel="noopener noreferrer">
              <img className="vt-logo" src="/brand/logo.svg" alt="VIDEO.TAXI" />
            </a>
            <div className="vt-heading">
              <h2 id={titleId}>Video.Taxi Hilfe</h2>
              <p className="vt-status" data-state={status} role="status">
                {statusLabel}
              </p>
            </div>
            <div className="vt-toolbar">
              <div className="vt-voices" role="group" aria-label="Stimme">
                {VOICES.map((item) => (
                  <button
                    key={item.id}
                    className={voice === item.id ? "vt-voice vt-voice--on" : "vt-voice"}
                    type="button"
                    aria-pressed={voice === item.id}
                    onClick={() => chooseVoice(item.id)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <button
                className={voiceOn ? "vt-speak vt-speak--on" : "vt-speak"}
                type="button"
                aria-pressed={voiceOn}
                disabled={status === "connecting"}
                title={
                  voiceOn
                    ? "Sprachverbindung beenden und nur schreiben"
                    : "Mikrofon einschalten und Antworten vorlesen"
                }
                onClick={() => (voiceOn ? stopVoice() : startVoice())}
              >
                {voiceOn ? "Stimme beenden" : "Stimme starten"}
              </button>
            </div>
            {voiceOn ? (
              <button
                className={isMuted ? "vt-icon-button vt-mic vt-mic--off" : "vt-icon-button vt-mic"}
                type="button"
                aria-pressed={isMuted}
                aria-label={isMuted ? "Mikrofon einschalten" : "Mikrofon stummschalten"}
                disabled={status !== "connected"}
                onClick={() => {
                  try {
                    setMuted(!isMuted);
                  } catch {
                    setMicNote("Mikrofon nicht verfügbar. Du kannst weiter schreiben.");
                  }
                }}
              >
                <MicMark muted={isMuted} />
              </button>
            ) : null}
            <button
              ref={closeRef}
              className="vt-icon-button vt-close"
              type="button"
              aria-label="Chat schließen"
              onClick={closePanel}
            >
              <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
                <path
                  d="M4 4l10 10M14 4L4 14"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>
            </button>
          </header>

          <div className="vt-log" ref={logRef} aria-live="polite" aria-relevant="additions text">
            {waitingForUser ? (
              <div className="vt-empty">
                <img className="vt-empty-logo" src="/brand/logo.svg" alt="" />
                <h3>Wie können wir dir helfen?</h3>
                <p>
                  Live-Übersetzung, Untertitel, Transkripte und Voice-Agents – in Echtzeit,
                  barrierefrei, gehostet in Deutschland.
                </p>
                <ul className="vt-chips">
                  {SUGGESTIONS.map((label) => (
                    <li key={label}>
                      <button
                        className="vt-chip"
                        type="button"
                        disabled={status === "connecting"}
                        onClick={() => submitText(label)}
                      >
                        {label}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {bubbles.length > 0 ? (
              <ol className="vt-thread">
                {bubbles.map((bubble) => (
                  <li key={bubble.id} className={`vt-bubble vt-bubble--${bubble.role}`}>
                    <span className="vt-who">{bubble.role === "user" ? "Du" : "Hilfe"}</span>
                    <RichText text={bubble.text} />
                  </li>
                ))}
                {(awaiting || isSpeaking) && bubbles[bubbles.length - 1]?.role !== "agent" ? (
                  <li className="vt-typing">{isSpeaking ? "Hilfe spricht …" : "Hilfe schreibt …"}</li>
                ) : null}
              </ol>
            ) : null}
            {micNote ? (
              <p className="vt-note" role="status">
                {micNote}
              </p>
            ) : null}
            {status === "error" && !micNote ? (
              <div className="vt-error" role="alert">
                <p>
                  Der Chat ist gerade nicht erreichbar.
                  {statusMessage ? ` ${statusMessage}` : ""}
                </p>
                <button className="vt-chip" type="button" onClick={restart}>
                  Erneut versuchen
                </button>
              </div>
            ) : null}
          </div>

          <form
            className="vt-composer"
            onSubmit={(event) => {
              event.preventDefault();
              submitText(draft);
            }}
          >
            <label className="vt-sr" htmlFor={inputId}>
              Nachricht an die Video.Taxi Hilfe
            </label>
            <input
              ref={inputRef}
              id={inputId}
              value={draft}
              placeholder={placeholder}
              autoComplete="off"
              enterKeyHint="send"
              disabled={status === "connecting"}
              onChange={(event) => {
                setDraft(event.target.value);
                if (status === "connected") sendUserActivity();
              }}
            />
            <button className="vt-send" type="submit" disabled={!draft.trim() || status === "connecting"}>
              Senden
            </button>
          </form>
          {requestNotice ? (
            <p className="vt-pending" role="status">
              Anfrage einreichen muss noch gebaut werden. Ein Formular für Anfragen gibt es hier noch
              nicht.
              <button type="button" onClick={() => setRequestNotice(false)}>
                Hinweis schließen
              </button>
            </p>
          ) : null}
          <footer className="vt-footer">
            <button className="vt-text-link vt-ghost" type="button" onClick={restart}>
              Neues Gespräch
            </button>
            <a
              className="vt-text-link"
              href={REQUEST_URL}
              onClick={(event) => {
                event.preventDefault();
                setRequestNotice(true);
              }}
            >
              Anfrage einreichen
            </a>
          </footer>
        </section>
      ) : (
        <button
          ref={launcherRef}
          className="vt-launcher"
          type="button"
          aria-expanded={false}
          aria-controls="vt-help-panel"
          onClick={() => setOpen(true)}
        >
          <PlayMark />
          Hilfe
        </button>
      )}
    </div>
  );
}

export function HelpWidget({ embed = false }: { embed?: boolean }) {
  return (
    <ConversationProvider {...sessionDefaults}>
      <ChatApp embed={embed} />
    </ConversationProvider>
  );
}
