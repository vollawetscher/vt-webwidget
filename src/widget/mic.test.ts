import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { micDenied } from "./mic.ts";

describe("microphone failure detection", () => {
  it("matches Chrome's missing-device message", () => {
    assert.equal(micDenied("Requested device not found"), true);
  });

  it("matches Firefox's NotFoundError message", () => {
    assert.equal(micDenied("The object can not be found here."), true);
  });

  it("matches a NotFoundError even when only the error name is available", () => {
    assert.equal(micDenied("Session failed to start", { name: "NotFoundError" }), true);
  });

  it("matches a denied microphone permission", () => {
    assert.equal(micDenied("Permission denied"), true);
    assert.equal(micDenied("The request is not allowed", { name: "NotAllowedError" }), true);
  });

  it("does not treat a connection failure as a microphone problem", () => {
    assert.equal(micDenied("The connection was closed due to a socket error."), false);
    assert.equal(micDenied("Session failed to start"), false);
  });
});
