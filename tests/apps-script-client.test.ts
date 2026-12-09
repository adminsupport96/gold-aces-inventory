import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { appsScriptCall, appsScriptConfigured, pingAppsScript } from "@/lib/google/apps-script";

const URL_ = "https://script.google.com/macros/s/AKfycb-test/exec";

let fetchMock: ReturnType<typeof vi.fn>;
const reply = (body: unknown, init?: ResponseInit) =>
  new Response(typeof body === "string" ? body : JSON.stringify(body), init);

beforeEach(() => {
  process.env.APPS_SCRIPT_URL = URL_;
  process.env.APPS_SCRIPT_SECRET = "s3cret";
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  delete process.env.APPS_SCRIPT_URL;
  delete process.env.APPS_SCRIPT_SECRET;
  vi.unstubAllGlobals();
});

describe("apps script clients", () => {
  it("is configured only when both env vars are set", () => {
    expect(appsScriptConfigured()).toBe(true);
    delete process.env.APPS_SCRIPT_SECRET;
    expect(appsScriptConfigured()).toBe(false);
  });

  it("never sends the Apps Script's calls to a grokbot's address, even when BRIDGE_URL or a grokbot setting is present", async () => {
    process.env.BRIDGE_URL = "https://bot.example.test/hook";
    process.env.GROKBOT_WEBHOOK_URL = "https://bot.example.test/hook";
    try {
      fetchMock.mockResolvedValue(reply({ ok: true, data: "pong" }));
      await pingAppsScript();
      expect(fetchMock.mock.calls[0][0]).toBe(URL_);
    } finally { delete process.env.BRIDGE_URL; delete process.env.GROKBOT_WEBHOOK_URL; }
  });

  it("posts the secret and action as JSON, following redirects", async () => {
    fetchMock.mockResolvedValue(reply({ ok: true, data: [{ id: "f1" }] }));
    const found = await appsScriptCall("docs.findFolder", { plate: "NKF4771" });
    expect(found).toEqual([{ id: "f1" }]);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(URL_);
    expect(init).toMatchObject({ method: "POST", redirect: "follow" });
    expect(JSON.parse(init.body)).toEqual({
      secret: "s3cret",
      action: "docs.findFolder",
      plate: "NKF4771",
    });
  });

  it("turns script errors into errors with a code, never leaking the URL or secret", async () => {
    fetchMock.mockResolvedValue(reply({ ok: false, code: 403, message: "That file is not allowed." }));
    await expect(appsScriptCall("docs.findFolder", { plate: "NKF4771" })).rejects.toMatchObject({
      message: "That file is not allowed.",
      code: 403,
    });

    fetchMock.mockRejectedValue(new Error(`connect failed ${URL_} s3cret`));
    const err = await pingAppsScript().catch((e: Error) => e);
    expect((err as Error).message).toBe("Could not reach the Google Apps Script bridge. Try again in a moment.");
  });

  it("explains a login or error page instead of JSON", async () => {
    fetchMock.mockResolvedValue(reply("<html>Sign in to Google</html>", { status: 200 }));
    await expect(pingAppsScript()).rejects.toThrow(/access set to Anyone/);
  });
});
