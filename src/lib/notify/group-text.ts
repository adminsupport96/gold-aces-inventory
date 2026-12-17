/** The group chat's message when Buying adds a unit with repairs ticked. */
export const repairsAddedText = (u: { plate: string; car: string; lines: readonly string[]; by: string }, repairsUrl: string): string =>
  [`🔧 New unit for repairs: ${u.plate}`, u.car, ...u.lines.map((l) => `• ${l}`), `Added by ${u.by}. Waiting for approval: ${repairsUrl}`].filter(Boolean).join("\n");
