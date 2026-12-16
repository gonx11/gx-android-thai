import { resolveRemotePairingTarget } from "@t3tools/shared/remote";
import { describe, expect, it } from "vite-plus/test";

import {
  savedEnvironmentUrl,
  buildPairingUrl,
  extractPairingUrlFromQrPayload,
  parsePairingUrl,
} from "./pairing";

describe("buildPairingUrl", () => {
  it("uses HTTP for a schemeless IP address", () => {
    expect(buildPairingUrl("192.168.1.100:3773", "pairing-token")).toBe(
      "http://192.168.1.100:3773/#token=pairing-token",
    );
  });

  it("keeps HTTPS as the default for a schemeless hostname", () => {
    expect(buildPairingUrl("remote.example.com", "pairing-token")).toBe(
      "https://remote.example.com/#token=pairing-token",
    );
  });

  it("pairs with the address's own origin when the address carries a query", () => {
    const pairingUrl = buildPairingUrl(
      "https://remote.example.com/?host=https%3A%2F%2Fother.example.com",
      "pairing-token",
    );

    expect(pairingUrl).toBe("https://remote.example.com/#token=pairing-token");
    expect(resolveRemotePairingTarget({ pairingUrl })).toEqual({
      credential: "pairing-token",
      httpBaseUrl: "https://remote.example.com/",
      wsBaseUrl: "wss://remote.example.com/",
    });
  });
});

describe("extractPairingUrlFromQrPayload", () => {
  it("unwraps mobile deep links that carry an encoded pairing url", () => {
    expect(
      extractPairingUrlFromQrPayload(
        "t3code://pair?pairingUrl=https%3A%2F%2Fremote.example.com%2Fpair%23token%3Dpairing-token",
      ),
    ).toBe("https://remote.example.com/pair#token=pairing-token");
  });
});

describe("parsePairingUrl", () => {
  it("reads hosted pairing links into backend host fields", () => {
    expect(
      parsePairingUrl(
        "https://app.t3.codes/pair?host=https%3A%2F%2Fdesktop.tailnet.ts.net%2F#token=pairing-token",
      ),
    ).toEqual({
      host: "https://desktop.tailnet.ts.net",
      code: "pairing-token",
    });
  });

  it("preserves mounted /ai/t3 reverse-proxy subpaths in pairing links", () => {
    const built = buildPairingUrl("https://gnal-connect.gonamol43.workers.dev/ai/t3", "AGY-12345");
    expect(built).toBe("https://gnal-connect.gonamol43.workers.dev/ai/t3#token=AGY-12345");
    expect(parsePairingUrl(built)).toEqual({
      host: "https://gnal-connect.gonamol43.workers.dev/ai/t3",
      code: "AGY-12345",
    });
    expect(resolveRemotePairingTarget({ pairingUrl: built })).toEqual({
      credential: "AGY-12345",
      httpBaseUrl: "https://gnal-connect.gonamol43.workers.dev/ai/t3",
      wsBaseUrl: "wss://gnal-connect.gonamol43.workers.dev/ai/t3",
    });
  });
});

describe("savedEnvironmentUrl", () => {
  it("accepts the LAN IP and port shown by the editor", () => {
    expect(savedEnvironmentUrl(" 10.195.230.120:3773 ", "http://10.151.102.120:3773/")).toBe(
      "http://10.195.230.120:3773",
    );
  });
  it("keeps a secure route secure when editing an IP", () => {
    expect(savedEnvironmentUrl("192.168.1.100:8080", "https://192.168.1.101:8080/")).toBe(
      "https://192.168.1.100:8080",
    );
  });
  it("leaves explicit addresses and unsupported input for runtime validation", () => {
    for (const input of [
      "https://example.com/ai",
      "ws://localhost:3773",
      "bad address",
      "ftp://example.com",
      "10.1.2.3@other.example:80",
    ]) {
      expect(savedEnvironmentUrl(input, "http://10.1.2.3/")).toBe(input);
    }
  });
});
