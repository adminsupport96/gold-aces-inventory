/** Where a batch of photos is, for the floating bar and the question before leaving (28 Dec 2026). Pure. */
export type UploadStatus = "checking" | "needs_pick" | "queued" | "working" | "done" | "error";
export interface UploadProgress { total: number; done: number; /** going by themselves, on any page: `checking` of them may still turn out to need the person */ going: number; checking: number; /** stopped until the person does something: say what the paper is, retake, or try again */ stuck: number; /** of the stuck ones: tried, and not uploaded */ failed: number }

export function uploadProgress(statuses: UploadStatus[]): UploadProgress {
  const count = (...of: UploadStatus[]) => statuses.filter((s) => of.includes(s)).length;
  return { total: statuses.length, done: count("done"), going: count("checking", "queued", "working"), checking: count("checking"), stuck: count("needs_pick", "error"), failed: count("error") };
}

const photos = (n: number, one: string, many: string) => `${n} ${n === 1 ? `photo ${one}` : `photos ${many}`}`;

/** What the floating bar says. `car`: the plate, said when the person is on another page. */
export function progressText({ total, done, going, stuck, failed }: UploadProgress, car?: string): string {
  if (going) return `Uploading: ${done} of ${total} done`;
  if (stuck) return car ? `${car}: ${photos(failed || stuck, "was not uploaded", "were not uploaded")}` : photos(stuck, "needs you", "need you");
  return total === 1 ? "Photo uploaded" : `All ${total} photos uploaded`;
}

/** Why Add a car should not be left yet, or null when it may be: photos on their way go on by themselves. `draft`: what is not saved. */
export function whyStay({ checking, stuck }: UploadProgress, draft: string | null): { title: string; text: string } | null {
  if (stuck) return { title: "A photo needs you", text: `${photos(stuck, "is", "are")} not uploaded yet. Finish ${stuck === 1 ? "it" : "them"} before you leave.` };
  if (checking) return { title: "Still checking your photos", text: "Wait a few seconds. Then you can leave and they keep uploading." };
  return draft ? { title: "Not saved yet", text: draft } : null;
}

/** Why the app should not be closed or logged out of yet, or null: only the open app can send the photos. */
export function whyKeepOpen({ going, failed }: UploadProgress): { title: string; text: string } | null {
  if (going) return { title: "The upload is not done", text: `${photos(going, "is", "are")} still uploading. Keep the app open until all are uploaded.` };
  return failed ? { title: "The upload is not done", text: `${photos(failed, "was", "were")} not uploaded. Press Try again first.` } : null;
}
