import { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  ConversationProvider,
  useConversation,
  type UseConversationOptions,
} from "@elevenlabs/react";
import { AGENT_ID, HELP_CENTER_URL, REQUEST_URL, SERVER_LOCATION } from "../lib/agent";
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
  overrides: {
    conversation: {
      textOnly: true,
    },
  },
};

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
  const launcherRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const queuedRef = useRef<string | null>(null);
  const modeRef = useRef<SessionMode>("public");
  const sawFinalAgentRef = useRef(false);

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
    onError: () => {
      setAwaiting(false);
    },
  });

  const { status, message: statusMessage, isSpeaking, startSession, endSession, sendUserMessage, sendUserActivity } =
    conversation;

  const begin = useCallback(
    (preferSigned: boolean) => {
      if (status === "connected" || status === "connecting") return;

      const startPublic = () => {
        modeRef.current = "public";
        startSession({
          agentId: AGENT_ID,
          connectionType: "websocket",
          textOnly: true,
          serverLocation: SERVER_LOCATION,
          overrides: { conversation: { textOnly: true } },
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
            connectionType: "websocket",
            textOnly: true,
            serverLocation: SERVER_LOCATION,
            overrides: { conversation: { textOnly: true } },
          });
        })
        .catch(() => {
          startPublic();
        });
    },
    [startSession, status],
  );

  const beginRef = useRef(begin);
  beginRef.current = begin;

  useEffect(() => {
    if (!open) return;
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
        setOpen(false);
        launcherRef.current?.focus();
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

  const waitingForUser = !bubbles.some((bubble) => bubble.role === "user");

  const statusLabel =
    status === "connected"
      ? "Verbunden"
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
            <a href={HELP_CENTER_URL} target="_blank" rel="noopener noreferrer">
              <img className="vt-logo" src="/brand/logo.svg" alt="VIDEO.TAXI" />
            </a>
            <div className="vt-heading">
              <h2 id={titleId}>Video.Taxi Hilfe</h2>
              <p className="vt-status" data-state={status} role="status">
                {statusLabel}
              </p>
            </div>
            <button
              ref={closeRef}
              className="vt-icon-button"
              type="button"
              aria-label="Chat schließen"
              onClick={() => {
                setOpen(false);
                launcherRef.current?.focus();
              }}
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
                  <li className="vt-typing">Hilfe schreibt …</li>
                ) : null}
              </ol>
            ) : null}
            {status === "error" ? (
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
          <footer className="vt-footer">
            <button className="vt-text-link vt-ghost" type="button" onClick={restart}>
              Neues Gespräch
            </button>
            <a className="vt-text-link" href={REQUEST_URL} target="_blank" rel="noopener noreferrer">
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
