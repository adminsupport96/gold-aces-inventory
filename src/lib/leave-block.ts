/** What the page being looked at does with the back button, before the router acts on it (`LeaveGuard`); null: nothing. Heard in `src/instrumentation-client.ts`. */
export const backButton: { ask: ((e: PopStateEvent) => void) | null } = { ask: null };
