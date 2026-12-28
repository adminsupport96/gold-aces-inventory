import { after } from "next/server";
import { hasCronSecret } from "@/lib/cron";
import { runOcrQueue } from "@/lib/docs/ocr/queue";
import { dispatch } from "@/lib/grokbot/client";
import { defaultGrokbotDeps } from "@/lib/grokbot/store";
import { runScheduled } from "@/lib/notify/schedule";
import { processDueJobs } from "@/lib/sync/process";
import { writeBibleSheet } from "@/lib/bible/sheet";
import { writeClientsSheet } from "@/lib/clients/sheet";

// Called by the scheduler with CRON_SECRET (vercel.json: every 15 minutes from 7:00 to 21:59 Manila).
export async function POST(request: Request) {
  if (!hasCronSecret(request)) return Response.json({ error: "Unauthorized" }, { status: 401 });

  try {
    // each part is tried on its own: one failing never stops the others
    const part = async <T>(name: string, run: () => Promise<T>): Promise<T | null> => run().catch((e) => { console.error(`[sync] ${name} failed: ${e instanceof Error ? e.message : "unknown"}`); return null; });
    const summary = await part("receipt jobs", () => processDueJobs());
    // the OR and CR photos waiting to be read (OCR), if an upload's own run did not get to them:
    // started after the answer, not waited for: it reads one photo at a time and must not hold up the messages below (after() keeps it alive on serverless hosts)
    after(() => runOcrQueue().catch((e) => console.error(`[sync] ocr queue failed: ${e instanceof Error ? e.message : "unknown"}`)));
    const ocr = "started";
    // the grokbot queue: send what has room, give up what the bot never answered (a job added while the server restarted is picked up here)
    const bots = await part("bot queue", () => dispatch(defaultGrokbotDeps()));
    // personal Telegram messages: the held ones, the morning digests, the problem alerts
    const notices = await part("notifications", () => runScheduled());
    // the clients sheet's Buyers and Sellers tabs, from the database (a seller's CR owner filled by the OCR, a change missed by a failed write)
    const clients = await part("clients sheet", () => writeClientsSheet());
    const bible = await part("bible sheet", () => writeBibleSheet());
    return Response.json({ ...(summary ?? { error: "receipt jobs failed" }), ocr, bots, notices, clients, bible });
  } catch (err) {
    console.error(`[sync] run failed: ${err instanceof Error ? err.message : "unknown error"}`);
    return Response.json({ error: "Sync run failed" }, { status: 500 });
  }
}
