import type { UploadStatus } from "./upload-progress";

/** The uploads that go on after their page is left (28 Dec 2026): each upload queue says here how it goes, outside React, because a page left behind
 *  no longer runs its effects. The floating bar in the app's shell reads it on every page. Lost when the app is closed or reloaded. */
export interface UploadBatch { id: number; plate: string; statuses: UploadStatus[]; /** sends the failed ones again */ retry: () => void }
export interface FollowedUploads { batches: UploadBatch[]; /** the batch whose own page is open now */ here: number | null }

export const NO_UPLOADS: FollowedUploads = { batches: [], here: null };
let state = NO_UPLOADS;
const listeners = new Set<() => void>();
const put = (next: Partial<FollowedUploads>) => { state = { ...state, ...next }; listeners.forEach((l) => l()); };

export const followedUploads = () => state;
export const onFollowedUploads = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export function followUploads(batch: UploadBatch) {
  const starts = !state.batches.some((b) => b.id === batch.id);
  // a new car's photos start their own count: the cars already done leave the bar
  const others = state.batches.filter((b) => b.id !== batch.id && !(starts && b.statuses.every((s) => s === "done")));
  put({ batches: batch.statuses.length ? [...others, batch] : others });
}
export const showUploadsOf = (here: number | null) => put({ here });
/** The bar was closed: what still goes stays. */
export const forgetSettled = () => put({ batches: state.batches.filter((b) => b.statuses.some((s) => s === "checking" || s === "queued" || s === "working")) });
