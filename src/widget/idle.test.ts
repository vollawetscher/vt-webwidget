import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  IDLE_TIMEOUT_MS,
  remainingIdleMs,
  shouldEndIdleSession,
} from "./idle.ts";

describe("idle session timeout", () => {
  it("uses ten minutes, matching the official text-mode widget", () => {
    assert.equal(IDLE_TIMEOUT_MS, 10 * 60 * 1000);
  });

  it("does not end before the idle period", () => {
    const lastActivityAt = 1_000;
    assert.equal(
      shouldEndIdleSession({
        lastActivityAt,
        now: lastActivityAt + IDLE_TIMEOUT_MS - 1,
        connected: true,
        replyArriving: false,
        voiceSpeaking: false,
      }),
      false,
    );
    assert.equal(remainingIdleMs(lastActivityAt, lastActivityAt + 1_000), IDLE_TIMEOUT_MS - 1_000);
  });

  it("ends after ten minutes of inactivity", () => {
    const lastActivityAt = 1_000;
    assert.equal(
      shouldEndIdleSession({
        lastActivityAt,
        now: lastActivityAt + IDLE_TIMEOUT_MS,
        connected: true,
        replyArriving: false,
        voiceSpeaking: false,
      }),
      true,
    );
  });

  it("does not end while a reply is arriving or voice is speaking", () => {
    const lastActivityAt = 1_000;
    const now = lastActivityAt + IDLE_TIMEOUT_MS + 5_000;
    assert.equal(
      shouldEndIdleSession({
        lastActivityAt,
        now,
        connected: true,
        replyArriving: true,
        voiceSpeaking: false,
      }),
      false,
    );
    assert.equal(
      shouldEndIdleSession({
        lastActivityAt,
        now,
        connected: true,
        replyArriving: false,
        voiceSpeaking: true,
      }),
      false,
    );
  });

  it("does not end a session that is already disconnected", () => {
    assert.equal(
      shouldEndIdleSession({
        lastActivityAt: 0,
        now: IDLE_TIMEOUT_MS,
        connected: false,
        replyArriving: false,
        voiceSpeaking: false,
      }),
      false,
    );
  });

  it("can use a shortened timeout for a local check", () => {
    assert.equal(
      shouldEndIdleSession({
        lastActivityAt: 0,
        now: 1_500,
        timeoutMs: 1_000,
        connected: true,
        replyArriving: false,
        voiceSpeaking: false,
      }),
      true,
    );
  });
});
