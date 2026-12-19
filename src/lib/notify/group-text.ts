/** The group chat's message when Buying adds a unit with repairs ticked. Without a Repairs page (switched off) the team is only informed. */
export const repairsAddedText = (u: { plate: string; car: string; lines: readonly string[]; by: string }, repairsUrl: string | null): string =>
  [`🔧 New unit for repairs: ${u.plate}`, u.car, ...u.lines.map((l) => `• ${l}`), repairsUrl ? `Added by ${u.by}. Waiting for approval: ${repairsUrl}` : `Added by ${u.by}.`].filter(Boolean).join("\n");
