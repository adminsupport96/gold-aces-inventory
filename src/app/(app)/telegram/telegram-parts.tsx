"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { confirmCodeAction, disconnectAction, sendCodeAction, sendTestAction, setCategoryAction, type Result } from "./actions";

const say = (r: Result): void => { if (r.ok) toast.success(r.message); else toast.error(r.error); };

export function Connect({ connected, username, problem, bot }: { connected: boolean; username: string | null; problem: string | null; bot: string | null }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [open, setOpen] = useState(!connected);
  const [id, setId] = useState(""), [code, setCode] = useState(""), [sent, setSent] = useState(false);
  return (
    <div className="space-y-3">
      {connected && <p>{problem ? <span className="text-destructive">{problem}</span> : `Connected${username ? ` as @${username}` : ""}.`}</p>}
      <div className="flex flex-wrap gap-2">
        {connected && !open && <Button variant="outline" disabled={pending} onClick={() => setOpen(true)}><Send /> Connect another Telegram</Button>}
        {connected && <Button variant="outline" disabled={pending} onClick={() => start(async () => say(await sendTestAction()))}>Send me a test</Button>}
        {connected && <Button variant="outline" disabled={pending} onClick={() => start(async () => { say(await disconnectAction()); router.refresh(); })}>Disconnect</Button>}
      </div>
      {open && (
        <div className="space-y-3 rounded-lg bg-muted/50 p-3">
          <p><b>1.</b> In Telegram, open {bot ? <a className="font-medium underline" href={`https://t.me/${bot}`} target="_blank" rel="noopener noreferrer">@{bot}</a> : "the Gold Aces bot"} and press <b>Start</b> (once).</p>
          <p><b>2.</b> Your Telegram ID: in Telegram, open <a className="font-medium underline" href="https://t.me/userinfobot" target="_blank" rel="noopener noreferrer">@userinfobot</a> and press Start; it answers with your ID (a number). Type it here:</p>
          <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); start(async () => { const r = await sendCodeAction(id); say(r); if (r.ok) setSent(true); }); }}>
            <Input aria-label="Telegram ID" inputMode="numeric" placeholder="e.g. 123456789" className="w-48" value={id} onChange={(e) => { setId(e.target.value); setSent(false); }} />
            <Button type="submit" disabled={pending || !id.trim()}>{pending && !sent ? <Loader2 className="animate-spin" /> : <Send />} Send me a code</Button>
          </form>
          {sent && (
            <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); start(async () => { const r = await confirmCodeAction(id, code); say(r); if (r.ok) { setOpen(false); setCode(""); router.refresh(); } }); }}>
              <span><b>3.</b> The code the bot sent you:</span>
              <Input aria-label="Code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="6 digits" className="w-32" value={code} onChange={(e) => setCode(e.target.value)} />
              <Button type="submit" disabled={pending || code.trim().length !== 6}>{pending && <Loader2 className="animate-spin" />} Connect</Button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}

export function Toggle({ category, label, on }: { category: string; label: string; on: boolean }) {
  const [value, setValue] = useState(on);
  const [pending, start] = useTransition();
  return (
    <label className="flex shrink-0 items-center gap-2 text-sm">
      <input type="checkbox" className="size-4" checked={value} disabled={pending} aria-label={label} onChange={(e) => {
        const next = e.target.checked; setValue(next);
        start(async () => { const r = await setCategoryAction(category, next); if (!r.ok) { setValue(!next); say(r); } });
      }} />
      {value ? "On" : "Off"}
    </label>
  );
}
