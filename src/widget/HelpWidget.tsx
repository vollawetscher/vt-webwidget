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
import { IDLE_TIMEOUT_MS, remainingIdleMs, shouldEndIdleSession } from "./idle";
import { RichText } from "./markdown";
import "./widget.css";

const SUGGESTIONS = [
  "Was ist Video.Taxi?",
  "Wie starte ich einen Livestream?",
  "Untertitel und Übersetzungen",
  "Hilfe zum Konto",
] as const;

/** Official widget text-mode greeting uses event id 1. */
const FIRST_MESSAGE_EVENT_ID = 1;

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

function isOpeningGreeting(text: string) {
  return /hallo,\s*hier ist der video\.?\s*taxi support-assistent/i.test(text);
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
  const [idleEnded, setIdleEnded] = useState(false);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const queuedRef = useRef<string[]>([]);
  const modeRef = useRef<SessionMode>("public");
  const sawFinalAgentRef = useRef(false);
  const voiceRef = useRef<VoiceChoice>("mann");
  const voiceOnRef = useRef(false);
  const openRef = useRef(false);
  const beginRef = useRef<(preferSigned: boolean) => void>(() => {});
  const hideOpeningGreetingRef = useRef(false);
  const greetingStreamRef = useRef<string | null>(null);
  const firstAgentOfSessionRef = useRef(false);
  const muteGreetingAudioRef = useRef(false);
  const greetingSpeechStartedRef = useRef(false);
  const greetingMuteTimerRef = useRef<number | null>(null);
  const bubblesRef = useRef<Bubble[]>([]);
  const conversationRef = useRef<{ setVolume: (options: { volume: number }) => void } | null>(
    null,
  );
  const setVolumeRef = useRef<(options: { volume: number }) => void>(() => {});
  const sessionWantedRef = useRef(false);
  const startingRef = useRef(false);
  const beginIdRef = useRef(0);
  const lastActivityRef = useRef(Date.now());
  const idleTimerRef = useRef<number | null>(null);
  const awaitingRef = useRef(false);
  const speakingRef = useRef(false);
  const statusRef = useRef<string>("disconnected");
  const endIdleRef = useRef<() => void>(() => {});
  voiceRef.current = voice;
  openRef.current = open;
  awaitingRef.current = awaiting;
  bubblesRef.current = bubbles;

  const conversationHasUserTurn = () =>
    bubblesRef.current.some((bubble) => bubble.role === "user") || queuedRef.current.length > 0;

  const clearGreetingMuteTimer = () => {
    if (greetingMuteTimerRef.current != null) {
      window.clearTimeout(greetingMuteTimerRef.current);
      greetingMuteTimerRef.current = null;
    }
  };

  const applyGreetingMute = () => {
    if (!muteGreetingAudioRef.current) return;
    try {
      setVolumeRef.current({ volume: 0 });
    } catch {
      /* Die Sitzung ist beim Verbinden noch nicht bereit. */
    }
  };

  const restoreGreetingAudio = () => {
    if (!muteGreetingAudioRef.current) return;
    muteGreetingAudioRef.current = false;
    greetingSpeechStartedRef.current = false;
    clearGreetingMuteTimer();
    try {
      conversationRef.current?.setVolume({ volume: 1 });
    } catch {
      /* Die Sitzung kann schon beendet sein. */
    }
  };

  const releaseGreetingMuteWhenSilent = () => {
    if (!muteGreetingAudioRef.current) return;
    if (speakingRef.current) {
      greetingSpeechStartedRef.current = true;
      applyGreetingMute();
      return;
    }
    if (greetingSpeechStartedRef.current) restoreGreetingAudio();
  };

  const armGreetingPolicy = (allowFreshGreeting: boolean) => {
    const suppress = !allowFreshGreeting || conversationHasUserTurn();
    hideOpeningGreetingRef.current = suppress;
    greetingStreamRef.current = null;
    firstAgentOfSessionRef.current = true;
    if (suppress && voiceOnRef.current) {
      muteGreetingAudioRef.current = true;
      greetingSpeechStartedRef.current = false;
      applyGreetingMute();
      clearGreetingMuteTimer();
      greetingMuteTimerRef.current = window.setTimeout(() => {
        greetingMuteTimerRef.current = null;
        if (!speakingRef.current) restoreGreetingAudio();
      }, 8000);
      return;
    }
    restoreGreetingAudio();
  };

  const shouldDropOpeningGreeting = (text: string, eventId?: number) => {
    const userAsked = conversationHasUserTurn();
    if (!hideOpeningGreetingRef.current && !userAsked) return false;
    if (eventId === FIRST_MESSAGE_EVENT_ID) return true;
    return isOpeningGreeting(text);
  };

  const clearIdleTimer = () => {
    if (idleTimerRef.current != null) {
      window.clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }
  };

  const scheduleIdleCheck = () => {
    clearIdleTimer();
    if (!openRef.current || statusRef.current !== "connected") return;
    const wait = remainingIdleMs(lastActivityRef.current, Date.now(), IDLE_TIMEOUT_MS);
    idleTimerRef.current = window.setTimeout(() => {
      idleTimerRef.current = null;
      if (
        shouldEndIdleSession({
          lastActivityAt: lastActivityRef.current,
          now: Date.now(),
          timeoutMs: IDLE_TIMEOUT_MS,
          connected: statusRef.current === "connected",
          replyArriving: awaitingRef.current,
          voiceSpeaking: speakingRef.current,
        })
      ) {
        endIdleRef.current();
        return;
      }
      scheduleIdleCheck();
    }, wait > 0 ? wait : 250);
  };

  const bumpActivity = () => {
    lastActivityRef.current = Date.now();
    scheduleIdleCheck();
  };

  const conversation = useConversation({
    onConnect: () => {
      applyGreetingMute();
    },
    onMessage: (payload) => {
      const role = payload.role === "user" ? "user" : "agent";
      const text = payload.message?.trim();
      if (!text) return;
      if (role === "agent") {
        bumpActivity();
        if (shouldDropOpeningGreeting(text, payload.event_id)) {
          greetingStreamRef.current = null;
          firstAgentOfSessionRef.current = false;
          applyGreetingMute();
          return;
        }
        hideOpeningGreetingRef.current = false;
        firstAgentOfSessionRef.current = false;
        sawFinalAgentRef.current = true;
        setAwaiting(false);
      } else {
        bumpActivity();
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
      bumpActivity();
      const id = `agent-${part.response_id ?? part.event_id}`;
      if (hideOpeningGreetingRef.current || conversationHasUserTurn()) {
        const greetingId = greetingStreamRef.current;
        const isGreetingPart =
          part.event_id === FIRST_MESSAGE_EVENT_ID ||
          greetingId === id ||
          shouldDropOpeningGreeting(part.text ?? "", part.event_id);
        if (isGreetingPart) {
          greetingStreamRef.current = id;
          if (part.type === "stop") {
            greetingStreamRef.current = null;
            firstAgentOfSessionRef.current = false;
            applyGreetingMute();
          }
          return;
        }
        hideOpeningGreetingRef.current = false;
        greetingStreamRef.current = null;
        firstAgentOfSessionRef.current = false;
      }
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
      startingRef.current = false;
      const text = typeof message === "string" ? message : "";
      if (voiceOnRef.current && micDenied(text)) {
        voiceOnRef.current = false;
        setVoiceOn(false);
        setMicNote("Mikrofon nicht verfügbar. Du kannst weiter schreiben.");
        if (openRef.current && sessionWantedRef.current) {
          armGreetingPolicy(false);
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
    setVolume,
  } = conversation;

  conversationRef.current = { setVolume };
  setVolumeRef.current = setVolume;
  statusRef.current = status;
  speakingRef.current = isSpeaking;

  const begin = useCallback(
    (preferSigned: boolean) => {
      if (startingRef.current) return;
      startingRef.current = true;
      sessionWantedRef.current = true;
      const beginId = beginIdRef.current;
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
        if (muteGreetingAudioRef.current) {
          try {
            setVolume({ volume: 0 });
          } catch {
            /* onConnect setzt die Lautstärke erneut. */
          }
        }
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
          if (beginId !== beginIdRef.current || !sessionWantedRef.current) return;
          if (!signedUrl) {
            startPublic();
            return;
          }
          modeRef.current = "signed";
          startSession({
            signedUrl,
            ...sessionConfig(),
          });
          if (muteGreetingAudioRef.current) {
            try {
              setVolume({ volume: 0 });
            } catch {
              /* onConnect setzt die Lautstärke erneut. */
            }
          }
        })
        .catch(() => {
          if (beginId !== beginIdRef.current || !sessionWantedRef.current) return;
          startPublic();
        });
    },
    [startSession, setVolume],
  );

  beginRef.current = begin;

  const stopSession = useCallback(() => {
    sessionWantedRef.current = false;
    startingRef.current = false;
    beginIdRef.current += 1;
    hideOpeningGreetingRef.current = false;
    greetingStreamRef.current = null;
    firstAgentOfSessionRef.current = false;
    restoreGreetingAudio();
    clearGreetingMuteTimer();
    queuedRef.current = [];
    clearIdleTimer();
    endSession();
  }, [endSession]);

  const endIdleSession = useCallback(() => {
    if (statusRef.current !== "connected") return;
    voiceOnRef.current = false;
    setVoiceOn(false);
    setAwaiting(false);
    setIdleEnded(true);
    stopSession();
  }, [stopSession]);

  endIdleRef.current = endIdleSession;

  useEffect(() => {
    if (!open) {
      clearIdleTimer();
      return;
    }
    voiceOnRef.current = false;
    setVoiceOn(false);
    setMicNote("");
  }, [open]);

  useEffect(() => {
    if (status === "connected") {
      startingRef.current = false;
      bumpActivity();
      return;
    }
    if (status === "error" || status === "disconnected") {
      startingRef.current = false;
      clearIdleTimer();
    }
  }, [status]);

  useEffect(() => {
    if (isSpeaking) {
      bumpActivity();
      releaseGreetingMuteWhenSilent();
      return;
    }
    releaseGreetingMuteWhenSilent();
    if (status === "connected") scheduleIdleCheck();
  }, [isSpeaking, status]);

  useEffect(() => {
    if (awaiting) bumpActivity();
    else if (status === "connected") scheduleIdleCheck();
  }, [awaiting, status]);

  useEffect(() => {
    if (status !== "connected") return;
    applyGreetingMute();
    if (queuedRef.current.length === 0) return;
    const pending = queuedRef.current;
    queuedRef.current = [];
    for (const text of pending) sendUserMessage(text);
    setAwaiting(true);
    bumpActivity();
  }, [status, sendUserMessage]);

  useEffect(() => {
    if (!embed || window.parent === window) return;
    window.parent.postMessage({ source: "vt-help-chat", type: "state", open }, "*");
  }, [embed, open]);

  useEffect(() => {
    const node = logRef.current;
    if (!node) return;
    node.scrollTop = node.scrollHeight;
  }, [bubbles, awaiting, open, statusMessage, idleEnded]);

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

  useEffect(
    () => () => {
      clearIdleTimer();
      clearGreetingMuteTimer();
    },
    [],
  );

  const submitText = (raw: string) => {
    const text = raw.trim();
    if (!text) return;
    setIdleEnded(false);
    setBubbles((current) => [...current, { id: `local-${Date.now()}`, role: "user", text }]);
    setDraft("");
    bumpActivity();
    if (status !== "connected") {
      queuedRef.current = [...queuedRef.current, text];
      armGreetingPolicy(false);
      if (status !== "connecting" && !startingRef.current) begin(true);
      return;
    }
    if (firstAgentOfSessionRef.current) armGreetingPolicy(false);
    sendUserMessage(text);
    setAwaiting(true);
  };

  const restart = () => {
    queuedRef.current = [];
    setAwaiting(false);
    setBubbles([]);
    setIdleEnded(false);
    setMicNote("");
    voiceOnRef.current = false;
    setVoiceOn(false);
    stopSession();
  };

  const retry = () => {
    setIdleEnded(false);
    hideOpeningGreetingRef.current = queuedRef.current.length > 0;
    begin(true);
  };

  const closePanel = () => {
    voiceOnRef.current = false;
    setVoiceOn(false);
    setMicNote("");
    setIdleEnded(false);
    setOpen(false);
    stopSession();
    launcherRef.current?.focus();
  };

  const chooseVoice = (next: VoiceChoice) => {
    if (next === voiceRef.current) return;
    voiceRef.current = next;
    setVoice(next);
    if (!openRef.current || !voiceOnRef.current) return;
    if (status !== "connected" && status !== "connecting") return;
    stopSession();
    sessionWantedRef.current = true;
    armGreetingPolicy(false);
    window.setTimeout(() => beginRef.current(true), 0);
  };

  const startVoice = () => {
    if (voiceOnRef.current || status === "connecting" || startingRef.current) return;
    setMicNote("");
    setIdleEnded(false);
    voiceOnRef.current = true;
    setVoiceOn(true);
    if (status === "connected") {
      stopSession();
      sessionWantedRef.current = true;
      armGreetingPolicy(false);
      window.setTimeout(() => beginRef.current(true), 0);
      return;
    }
    armGreetingPolicy(!conversationHasUserTurn());
    begin(true);
  };

  const stopVoice = () => {
    if (!voiceOnRef.current || status === "connecting") return;
    voiceOnRef.current = false;
    setVoiceOn(false);
    if (status !== "connected") return;
    stopSession();
    sessionWantedRef.current = true;
    armGreetingPolicy(false);
    window.setTimeout(() => beginRef.current(true), 0);
  };

  const waitingForUser = !bubbles.some((bubble) => bubble.role === "user");

  const statusLabel = idleEnded
    ? "Inaktiv"
    : status === "connected"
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
              <p className="vt-status" data-state={idleEnded ? "idle" : status} role="status">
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
            {idleEnded ? (
              <p className="vt-note" role="status">
                Das Gespräch wurde wegen Inaktivität beendet. Schreib eine neue Nachricht oder
                starte die Stimme, um fortzufahren.
              </p>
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
                <button className="vt-chip" type="button" onClick={retry}>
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
                if (status === "connected") {
                  sendUserActivity();
                  bumpActivity();
                }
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
