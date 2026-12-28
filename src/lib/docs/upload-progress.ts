/** Where a batch of photos is, for Add a car's floating bar and its warning before leaving (28 Dec 2026). Pure. */
export type UploadStatus = "checking" | "needs_pick" | "queued" | "working" | "done" | "error";
export interface UploadProgress { total: number; done: number; /** going by themselves: only waiting is needed */ going: number; /** stopped until the person does something: say what the paper is, retake, or try again */ stuck: number }

export function uploadProgress(statuses: UploadStatus[]): UploadProgress {
  const done = statuses.filter((s) => s === "done").length, stuck = statuses.filter((s) => s === "needs_pick" || s === "error").length;
  return { total: statuses.length, done, stuck, going: statuses.length - done - stuck };
}

const photos = (n: number, one: string, many: string) => `${n} ${n === 1 ? `photo ${one}` : `photos ${many}`}`;

/** What the floating bar says. */
export function progressText({ total, done, going, stuck }: UploadProgress): string {
  if (going) return `Uploading: ${done} of ${total} done`;
  return stuck ? photos(stuck, "needs you", "need you") : total === 1 ? "Photo uploaded" : `All ${total} photos uploaded`;
}

/** Why the page should not be left yet, or null when it may be. `draft`: what is not saved, said when no photo is on its way. */
export function whyStay({ going, stuck }: UploadProgress, draft: string | null): { title: string; text: string } | null {
  if (going) return { title: "The upload is not done", text: `${photos(going, "is", "are")} still uploading. Stay here until all are uploaded.` };
  if (stuck) return { title: "The upload is not done", text: `${photos(stuck, "is", "are")} not uploaded yet. Finish ${stuck === 1 ? "it" : "them"} before you leave.` };
  return draft ? { title: "Not saved yet", text: draft } : null;
}
