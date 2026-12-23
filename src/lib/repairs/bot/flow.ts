import { RULE, type Keyboard, confirmDoneKeyboard, draftKeyboard, renderOpen, renderUpdate, updateKeyboard, esc, failedKeyboard, missText, renderDraft, renderStatus, carName } from "./cards";
import { missingRequired, type Draft } from "./draft";
import type { Ports, Person } from "./ports";
import { isLang, LANG_NAMES, LANGS, tr, type Lang } from "./texts";
import { ground, understand } from "./understand";
import { normalizePlate } from "@/lib/rules/plate";

// The bot's behaviour, the same the repairmen know: a voice note or text in the group becomes a draft card (Submit, Edit, Read again, Cancel);
// a submitted report starts the repair right away (23 Dec 2026: no approval), and the group is told.

export interface TgUser { id: number; first_name?: string; last_name?: string; username?: string }
export interface TgMessage { message_id: number; chat: { id: number; type: string }; from?: TgUser; text?: string; voice?: { file_id: string; duration?: number }; reply_to_message?: unknown }
export interface TgCallback { id: string; from: TgUser; data?: string; message?: TgMessage }
export interface TgUpdate { update_id: number; message?: TgMessage; callback_query?: TgCallback }

const fullName = (u: TgUser) => [u.first_name, u.last_name].filter(Boolean).join(" ") || u.username || "Someone";
const label = (d: Draft) => `${d.data?.plate ?? ""} ${d.data ? carName(d.data) : ""}`.trim() || "this report";
const mention = (p: Pick<Person, "tgId" | "name">) => `<a href="tg://user?id=${p.tgId}">${esc(p.name)}</a>`;

export function createFlow(ports: Ports) {
  const { tg, store } = ports;
  const langOf = async (tgId: number): Promise<Lang> => (await store.person(tgId))?.lang ?? ports.defaultLang;
  const groupLang = async (): Promise<Lang> => (await store.groupLang()) ?? ports.defaultLang;
  const inScope = (m: TgMessage) => m.chat.id === ports.groupChatId || m.chat.type === "private";
  const safeEdit = async (chatId: number, messageId: number | null, text: string, kb?: Parameters<typeof tg.edit>[3]) => {
    if (messageId === null) return;
    try { await tg.edit(chatId, messageId, text, kb ?? null); } catch { /* the card may be gone or unchanged: nothing to do */ }
  };
  const tell = (chatId: number, text: string, replyTo?: number | null, keyboard?: Keyboard | null) => tg.send(chatId, text, { replyTo, keyboard }).catch(() => 0);

  // ---------------------------------------------------------------- reading a report
  async function runParse(draft: Draft, instruction = ""): Promise<void> {
    const L = await langOf(draft.ownerId);
    if (!(await store.takeCap("jobs", ports.caps.jobs))) { await safeEdit(draft.chatId, draft.cardId, `⚠️ ${tr(L, "msg.daily_cap")}`); return; }
    draft.state = "parsing";
    await store.saveDraft(draft);
    await safeEdit(draft.chatId, draft.cardId, tr(L, "msg.reading"));
    try {
      const [cars, vocab, open] = await Promise.all([ports.cars(), ports.vocabulary(), instruction ? Promise.resolve([]) : ports.openJobs()]);
      const openJobs = open.map((j, i) => ({ ref: `J${i + 1}`, jobId: j.jobId, plate: j.plate, problem: j.problem }));
      const got = await understand(ports.read, { transcript: draft.transcript, today: ports.today(), currentDraft: instruction ? draft.data : null, instruction, openJobs }, vocab);
      if (got.kind === "update") {
        // the car comes from the jobs the updates matched (not from the words): one car is named, several cars are warned about
        const matched = got.update.updates.map((u) => open.find((j) => j.jobId === u.jobId)).filter((j): j is NonNullable<typeof j> => !!j);
        const plates = [...new Set(matched.map((j) => j.plate))];
        if (plates.length === 1) { got.update.plate = plates[0]; got.update.year_model = ""; got.update.vehicle = matched[0].car; }
        else if (plates.length > 1) got.update.warnings.push(`These updates are for more than one car (${plates.join(", ")}). Check each one.`);
        draft.kind = "update"; draft.update = got.update; draft.data = null; draft.state = "ready";
        await store.saveDraft(draft);
        await safeEdit(draft.chatId, draft.cardId, renderUpdate(draft, L), updateKeyboard(draft, L));
        return;
      }
      const raw = got.report;
      draft.kind = "report";
      if (raw.not_a_report) { draft.state = "cancelled"; await store.saveDraft(draft); await safeEdit(draft.chatId, draft.cardId, tr(L, "msg.not_report")); return; }
      draft.data = ground(raw, cars);
      draft.state = "ready";
      await store.saveDraft(draft);
      await safeEdit(draft.chatId, draft.cardId, renderDraft(draft, L), draftKeyboard(draft, L));
    } catch (e) {
      draft.state = "failed";
      await store.saveDraft(draft);
      await safeEdit(draft.chatId, draft.cardId, `❌ ${tr(L, "msg.read_failed", { why: esc((e instanceof Error ? e.message : "unknown").slice(0, 100)), heard: esc(draft.transcript.slice(0, 600)) })}`, failedKeyboard(draft, L));
    }
  }

  async function startDraft(m: TgMessage, p: Person, text: string): Promise<void> {
    const L = p.lang ?? ports.defaultLang;
    const draft: Draft = { id: ports.newId(), ownerId: p.tgId, ownerName: p.name, chatId: m.chat.id, transcript: text, data: null, cardId: null, state: "parsing", kind: "report", createdAt: Date.now() };
    draft.cardId = await tg.send(m.chat.id, tr(L, "msg.reading"), { replyTo: m.message_id });
    await store.saveDraft(draft);
    await runParse(draft);
  }

  /** A person's words arrived (typed or heard): a correction, or a new report. */
  async function handleInput(m: TgMessage, p: Person, text: string): Promise<void> {
    const L = p.lang ?? ports.defaultLang;
    const editRef = await store.takeAwaiting("edit", m.chat.id, p.tgId);
    const draft = editRef ? await store.getDraft(editRef) : null;
    if (draft && draft.state === "ready") {
      await safeEdit(draft.chatId, draft.cardId, tr(L, "msg.updating"));
      await runParse(draft, text);
      return;
    }
    await startDraft(m, p, text);
  }

  // ---------------------------------------------------------------- submitting
  /** The report's problems become open jobs and the group is told. Two taps on Submit can never both go through (the draft moves on once). */
  async function submit(d: Draft): Promise<boolean> {
    const won = await store.claim(d.id, ["ready"], "applied");
    if (!won) return false;
    const saved = await ports.saveReport(won);
    if (!saved.ok) { await store.claim(d.id, ["applied"], "ready"); await tell(d.chatId, `❌ ${esc(saved.error)}`, d.cardId); return false; }
    await safeEdit(won.chatId, won.cardId, renderStatus(won, await langOf(won.ownerId)));
    const GL = await groupLang(), owner = await store.person(won.ownerId);
    // everyone sees what the repairman said: the car stays on display (marketing posts it), it is off display until done, or he did not say (off display)
    const shown = won.data?.display === "yes" ? "notify.display_yes" : won.data?.display === "no" ? "notify.display_no" : "notify.display_unstated";
    await tell(ports.groupChatId, `✅ ${tr(GL, "notify.started", { owner: owner ? mention(owner) : esc(won.ownerName), label: esc(label(won)) })}\n${tr(GL, shown)}`, won.cardId);
    return true;
  }

  // ---------------------------------------------------------------- open jobs
  async function showOpen(chatId: number, p: Person, plateText: string, replyTo?: number | null): Promise<void> {
    const L = p.lang ?? ports.defaultLang;
    const plate = normalizePlate(plateText);
    let jobs;
    try { jobs = await ports.openJobs(plate || undefined); } catch (e) { await tg.send(chatId, `❌ ${tr(L, "open.failed", { why: esc(e instanceof Error ? e.message.slice(0, 80) : "error") })}`, { replyTo }); return; }
    const out = renderOpen(jobs, L, plateText.trim().toUpperCase());
    await tg.send(chatId, out.text, { replyTo });
    for (const card of out.keyboards) await tg.send(chatId, card.text, { keyboard: card.keyboard });
  }

  // ---------------------------------------------------------------- messages
  async function menu(m: TgMessage, p: Person): Promise<void> {
    const L = p.lang ?? ports.defaultLang;
    await tg.send(m.chat.id, `<b>${tr(L, "menu.title")}</b>`, { replyTo: m.message_id, keyboard: { inline_keyboard: [[{ text: tr(L, "menu.report"), callback_data: "m:report" }], [{ text: tr(L, "menu.help"), callback_data: "m:help" }, { text: tr(L, "menu.whoami"), callback_data: "m:whoami" }], [{ text: tr(L, "menu.language"), callback_data: "m:language" }]] } });
  }
  const helpText = (L: Lang, p: Person) => [`<b>${tr(L, "help.title")}</b>`, tr(L, "help.report"), tr(L, "help.update"), "", tr(L, "help.help"), tr(L, "help.menu"), tr(L, "help.whoami"), tr(L, "help.language")].join("\n") + (p.role === "admin" ? "" : "");
  const languageKeyboard = (L: Lang, group: boolean) => ({ inline_keyboard: [LANGS.map((c) => ({ text: LANG_NAMES[c], callback_data: `l:u:${c}` })), ...(group ? [LANGS.map((c) => ({ text: tr(L, "lang.group_btn", { name: LANG_NAMES[c] }), callback_data: `l:g:${c}` }))] : [])] });

  async function onMessage(m: TgMessage): Promise<void> {
    if (!m.from || !inScope(m)) return;
    const person = await store.person(m.from.id);
    const text = (m.text ?? "").trim();
    const L = person?.lang ?? ports.defaultLang;
    if (text.startsWith("/")) {
      const cmd = text.split(/\s+/)[0].toLowerCase().replace(/@.*$/, "");
      if (cmd === "/whoami") { await tg.send(m.chat.id, `Telegram ID: <code>${m.from.id}</code>\n${tr(L, `role.${person?.role ?? "none"}`)}`, { replyTo: m.message_id }); return; }
      if (!person) { await tg.send(m.chat.id, tr(L, "not_registered"), { replyTo: m.message_id }); return; }
      if (cmd === "/start") { await tg.send(m.chat.id, `${tr(L, "welcome.hi", { name: esc(person.name), roles: tr(L, `role.${person.role}`) })}\n${tr(L, "welcome.report")}`, { replyTo: m.message_id }); await menu(m, person); }
      else if (cmd === "/help") await tg.send(m.chat.id, helpText(L, person), { replyTo: m.message_id });
      else if (cmd === "/menu") await menu(m, person);
      else if (cmd === "/language") await tg.send(m.chat.id, tr(L, "lang.choose", { cur: LANG_NAMES[L] }), { replyTo: m.message_id, keyboard: languageKeyboard(L, person.role === "admin" && m.chat.type !== "private") });
      else if (cmd === "/open") await showOpen(m.chat.id, person, text.split(/\s+/).slice(1).join(" "), m.message_id);
      else if (cmd === "/report") { await store.setAwaiting("text", m.chat.id, person.tgId, null); await tg.send(m.chat.id, tr(L, "report_prompt"), { replyTo: m.message_id }); }
      return;
    }
    if (!person) { if (m.voice) await tg.send(m.chat.id, tr(L, "not_registered"), { replyTo: m.message_id }); return; }
    if (m.voice) {
      if (!ports.transcribe) { await tg.send(m.chat.id, `❌ ${tr(L, "msg.not_set_up")}`, { replyTo: m.message_id }); return; }
      if (m.voice.duration && m.voice.duration > 180) { await tg.send(m.chat.id, `⚠️ ${tr(L, "msg.too_long")}`, { replyTo: m.message_id }); return; }
      if (!(await store.takeCap("voice", ports.caps.voice))) { await tg.send(m.chat.id, `⚠️ ${tr(L, "msg.daily_cap")}`, { replyTo: m.message_id }); return; }
      const note = await tg.send(m.chat.id, tr(L, "msg.listening"), { replyTo: m.message_id });
      let heard = "";
      try { heard = await ports.transcribe(m.voice.file_id, m.voice.duration); } catch { await safeEdit(m.chat.id, note, `❌ ${tr(L, "msg.no_hear")}`); return; }
      if (heard.trim().length < 4) { await safeEdit(m.chat.id, note, `⚠️ ${tr(L, "msg.no_catch")}`); return; }
      await tg.remove(m.chat.id, note).catch(() => undefined);
      await handleInput(m, person, heard.trim().slice(0, 4000));
      return;
    }
    if (!text) return;
    if (await store.hasAwaiting("edit", m.chat.id, person.tgId) || await store.hasAwaiting("text", m.chat.id, person.tgId)) {
      await store.takeAwaiting("text", m.chat.id, person.tgId);
      await handleInput(m, person, text.slice(0, 4000));
    }
  }

  // ---------------------------------------------------------------- buttons
  async function onCallback(c: TgCallback): Promise<void> {
    const m = c.message;
    const ack = (text?: string, alert = false) => tg.answer(c.id, text, alert).catch(() => undefined);
    if (!m || !c.data || !(m.chat.id === ports.groupChatId || m.chat.type === "private")) return ack();
    const person = await store.person(c.from.id);
    if (!person) return ack(tr(ports.defaultLang, "not_registered"), true);
    const L = person.lang ?? ports.defaultLang;
    const [kind, a, b] = c.data.split(":");

    if (kind === "l") {
      if (!isLang(b)) return ack();
      if (a === "g") { if (person.role !== "admin") return ack(tr(L, "admin_only"), true); await store.setGroupLang(b); await ack(); await tg.send(m.chat.id, tr(b, "lang.group_saved", { name: LANG_NAMES[b] })); return; }
      await store.setLang(person.tgId, b); await ack(); await tg.send(m.chat.id, tr(b, "lang.saved", { name: LANG_NAMES[b] })); return;
    }
    if (kind === "m") {
      await ack();
      if (a === "report") { await store.setAwaiting("text", m.chat.id, person.tgId, null); await tg.send(m.chat.id, tr(L, "report_prompt")); }
      else if (a === "help") await tg.send(m.chat.id, helpText(L, person));
      else if (a === "open") await showOpen(m.chat.id, person, "");
      else if (a === "whoami") await tg.send(m.chat.id, `Telegram ID: <code>${person.tgId}</code>\n${tr(L, `role.${person.role}`)}`);
      else if (a === "language") await tg.send(m.chat.id, tr(L, "lang.choose", { cur: LANG_NAMES[L] }), { keyboard: languageKeyboard(L, person.role === "admin" && m.chat.type !== "private") });
      return;
    }
    if (kind === "j") {
      const job = (await ports.openJobs()).find((j) => j.jobId === a);
      if (b === "mute") { await store.mute(a, ports.today()); await ack(); await tg.send(m.chat.id, tr(L, "job.muted")); return; }
      if (b === "no") { await ack(); await tg.send(m.chat.id, tr(L, "job.left_open")); return; }
      if (!job) return ack(tr(L, "open.none"), true);
      if (b === "ask") { await ack(); await tg.send(m.chat.id, tr(L, "job.ask", { what: `${esc(job.problem)} (<code>${esc(job.plate)}</code>)` }), { keyboard: confirmDoneKeyboard(job.jobId, L) }); return; }
      if (b === "yes") {
        await ack();
        const r = await ports.markDone(job.jobId, { name: person.name });
        await tg.send(m.chat.id, r.ok ? `✅ <b>${tr(L, "job.marked_done")}</b>\n${RULE}\n<b>${tr(L, "job.job")}:</b>  ${esc(job.problem)}\n<b>${tr(L, "card.plate")}:</b>  <code>${esc(job.plate)}</code>` : `❌ ${tr(L, "job.failed", { why: esc(r.error.slice(0, 100)) })}`);
        return;
      }
      return ack();
    }
    if (kind === "a") return ack(tr(L, "approval.none"), true); // an old card's Approve or Reject
    const draft = a ? await store.getDraft(a) : null;
    if (!draft) return ack(tr(L, "msg.draft_expired"), true);

    // draft buttons: only the person who sent the report (or an admin)
    if (person.tgId !== draft.ownerId && person.role !== "admin") return ack(tr(L, "msg.only_owner"), true);
    const OL = await langOf(draft.ownerId);
    if (draft.state === "parsing" && b !== "cancel") return ack(tr(L, "msg.busy"));
    if (b === "cancel") { if (!(await store.claim(draft.id, ["ready", "failed", "parsing"], "cancelled"))) return ack(tr(L, "msg.not_possible")); await store.takeAwaiting("edit", draft.chatId, draft.ownerId); await safeEdit(draft.chatId, draft.cardId, tr(OL, "msg.cancelled")); return ack(); }
    if (b === "redo") { await ack(); if (draft.state !== "ready" && draft.state !== "failed") return; await runParse(draft); return; }
    if (b === "apply") {
      if (draft.kind !== "update" || !draft.update?.updates.length) return ack(tr(L, "msg.nothing_apply"));
      const won = await store.claim(draft.id, ["ready"], "applied");
      if (!won) return ack(tr(L, "msg.not_possible"));
      await ack();
      const failed = await ports.applyUpdates(won, { name: draft.ownerName });
      await safeEdit(won.chatId, won.cardId, renderUpdate(won, OL, false, failed));
      return;
    }
    if (b === "edit" && draft.kind === "update") return ack(tr(L, "msg.edit_update_hint"), true);
    if (b === "edit") { if (draft.state !== "ready") return ack(tr(L, "msg.nothing_edit")); await store.setAwaiting("edit", draft.chatId, draft.ownerId, draft.id); await ack(); await tg.send(draft.chatId, tr(OL, "edit_prompt"), { replyTo: draft.cardId }); return; }
    if (b === "dy" || b === "dn") { // the repairman says whether the car can be displayed while it is repaired
      if (draft.state !== "ready" || !draft.data) return ack(tr(L, "msg.not_possible"));
      draft.data.display = b === "dy" ? "yes" : "no";
      await store.saveDraft(draft);
      await safeEdit(draft.chatId, draft.cardId, renderDraft(draft, OL), draftKeyboard(draft, OL));
      return ack(tr(L, b === "dy" ? "card.display_yes" : "card.display_no"));
    }
    if (b === "back") { if (draft.state === "ready" && draft.data) await safeEdit(draft.chatId, draft.cardId, renderDraft(draft, OL), draftKeyboard(draft, OL)); return ack(); }
    if (b === "submit") {
      if (draft.state !== "ready" || !draft.data) return ack(tr(L, "msg.not_ready"));
      const gaps = missingRequired(draft.data);
      if (gaps.length) return ack(tr(L, "msg.fill_first", { items: missText(L, gaps).join("; ").slice(0, 170) }), true);
      await ack();
      if (!(await submit(draft))) await tg.answer(c.id, tr(L, "msg.not_possible")).catch(() => undefined);
      return;
    }
    return ack();
  }

  async function handle(u: TgUpdate): Promise<void> {
    if (!(await store.firstTime(u.update_id))) return;
    if (u.callback_query) await onCallback(u.callback_query);
    else if (u.message) await onMessage(u.message);
  }

  return { handle, runParse };
}

export { fullName };
