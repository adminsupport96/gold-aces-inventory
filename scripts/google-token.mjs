// Makes a new GOOGLE_REFRESH_TOKEN with full Drive access, and writes it into .env (never printed).
// The OAuth client in .env is a Desktop client: Google sends the sign-in back to this computer (127.0.0.1), so no redirect address is set up.
//   npm run google:token      then sign in, in the browser that opens, as the account that owns the Drive folders
import { createServer } from "node:http";
import { execFile } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { google } from "googleapis";

process.loadEnvFile(".env");
const SCOPES = ["https://www.googleapis.com/auth/drive"];
const { GOOGLE_CLIENT_ID: id, GOOGLE_CLIENT_SECRET: secret } = process.env;
if (!id || !secret) { console.error("GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET must be in .env"); process.exit(2); }

const server = createServer();
let handled = false;
server.listen(0, "127.0.0.1", () => {
  const redirect = `http://127.0.0.1:${server.address().port}`;
  const auth = new google.auth.OAuth2(id, secret, redirect);
  // offline + consent: Google gives a refresh token every time, with exactly these scopes
  const url = auth.generateAuthUrl({ access_type: "offline", prompt: "consent", scope: SCOPES });
  console.log(`Sign in with Google in the browser that opens. If none opens, paste this address into one:\n\n${url}\n`);
  execFile("open", [url], () => {});

  server.on("request", async (req, res) => {
    const q = new URL(req.url ?? "/", redirect).searchParams;
    if (!q.get("code") && !q.get("error")) { res.end(); return; }
    if (handled) { res.end("Done. You can close this tab and go back to the terminal."); return; } // a browser may send the answer twice: Google takes it once
    handled = true;
    try {
      if (q.get("error")) throw new Error(`Google said: ${q.get("error")}`);
      const { tokens } = await auth.getToken(q.get("code"));
      if (!tokens.refresh_token) throw new Error("Google gave no refresh token. Run this again.");
      const granted = tokens.scope ?? "";
      const missing = SCOPES.filter((s) => !granted.split(" ").includes(s));
      if (missing.length) throw new Error(`Not granted: ${missing.join(", ")}. Run this again and tick every box on Google's page.`);
      const env = readFileSync(".env", "utf8");
      const line = `GOOGLE_REFRESH_TOKEN=${tokens.refresh_token}`;
      writeFileSync(".env", /^GOOGLE_REFRESH_TOKEN=.*$/m.test(env) ? env.replace(/^GOOGLE_REFRESH_TOKEN=.*$/m, line) : `${env.trimEnd()}\n${line}\n`);
      const who = (await google.drive({ version: "v3", auth }).about.get({ fields: "user(emailAddress)" })).data.user?.emailAddress;
      res.end("Done. You can close this tab and go back to the terminal.");
      console.log(`Saved a new GOOGLE_REFRESH_TOKEN in .env for ${who}, with full Drive access.\nRestart the app (npm run up) so it uses it. The server's .env needs the same line for the live site.`);
    } catch (e) {
      res.end("It did not work: see the terminal.");
      console.error(e instanceof Error ? e.message : e);
      process.exitCode = 1;
    }
    server.close();
  });
});
