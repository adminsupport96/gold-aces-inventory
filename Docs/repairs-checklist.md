# Repairs (damage) checklist

How a unit's repairs ("issues", called *damages* in the code) are entered, validated, stored and shown, and which values to expect at each step.

Source of truth: [`src/modules/inventory/constants/damage-checklist.ts`](../src/modules/inventory/constants/damage-checklist.ts). If this doc and that file disagree, the file wins.

---

## 1. The two fields

Every unit stores its repairs in two columns on `Unit` ([`prisma/schema.prisma`](../prisma/schema.prisma)):

| Field | Type | What it holds |
|---|---|---|
| `damageKeys` | `String[]` | Keys of ticked checklist items, e.g. `["front-bumper", "hood", "brakes"]`. Empty array when nothing is ticked. |
| `otherDamages` | `String?` | Free text from the "Other" boxes, one line per group (see [§4](#4-otherdamages-format)). `null` when empty. |

Labels are never stored. Only keys are, so labels can be renamed freely.

---

## 2. Input values

### Where values come from

| Entry path | File | Sends |
|---|---|---|
| Unit form (create / edit) | [`views/damage-checklist-field.tsx`](../src/modules/inventory/views/damage-checklist-field.tsx) | One `damageKeys` form field per ticked key, plus a single hidden `otherDamages` field |
| GC paste ("paste from group chat") | [`utils/parse-gc-entry.ts`](../src/modules/inventory/utils/parse-gc-entry.ts) | Fills the form; the user still reviews and submits |
| REST API | [`app/api/units/route.ts`](../src/app/api/units/route.ts) | JSON body with the same field names |

All three end up in `createUnit` / `updateUnit` in [`controllers/unit.controller.ts`](../src/modules/inventory/controllers/unit.controller.ts), which validate with the same schema.

### Validation rules ([`models/unit.validation.ts`](../src/modules/inventory/models/unit.validation.ts))

```ts
damageKeys:   z.array(z.enum(DAMAGE_ITEM_KEYS)).default([])
otherDamages: optionalText(500)   // trimmed; "" becomes undefined
```

| Input | Result |
|---|---|
| `damageKeys` missing | `[]` |
| `damageKeys: []` | `[]` (valid, means no ticked repairs) |
| A key that is not in the checklist (typo, old key, label instead of key) | **Rejected**. The save fails with `fieldErrors.damageKeys` |
| Duplicate keys, e.g. `["hood","hood"]` | Accepted as-is; the form never sends duplicates, but the API does not remove them |
| `otherDamages` empty or whitespace | Stored as `null` |
| `otherDamages` over 500 characters | Rejected with `fieldErrors.otherDamages` |

On a failed save the API returns HTTP **422**:

```json
{
  "error": "Check the highlighted fields.",
  "fieldErrors": { "damageKeys": ["<Zod's invalid-option message>"] }
}
```

### Example API payload (create)

`POST /api/units` needs a logged-in session cookie.

```json
{
  "yearModel": 2012,
  "brand": "Toyota",
  "unitModel": "Avanza",
  "variant": "E",
  "transmission": "AT",
  "mileageKm": 132000,
  "plateNumber": "YLB808",
  "acquiredAt": "2026-09-28",
  "status": "FOR_REPAIR",
  "damageKeys": ["front-bumper", "hood", "stabilizer-link"],
  "otherDamages": "Paint: toolbox pintalan itom\nMechanical and interior: driver seat gisi",
  "photoPaths": ["units/abc123-orcr-f.jpg"],
  "orCrChecked": "true",
  "needsValidation": "false"
}
```

Creating a unit also needs:
- `orCrChecked: "true"` (the string, not a boolean).
- At least one photo path ending in `-orcr-f.<ext>`.
- A plate number that is not already in the inventory.

Repairs alone never block a save.

---

## 3. Every valid key

Groups appear on the form in this order. Items marked **search** are hidden until someone searches for them in the Mechanical group's search box, or until they are ticked.

### Paint (`paint`) — summary prefix `PAINT`

| Key | Label |
|---|---|
| `front-bumper` | Front bumper |
| `rear-bumper` | Rear bumper |
| `hood` | Hood |
| `trunk` | Trunk / tailgate |
| `roof` | Roof |
| `side-mirrors` | Side mirrors |
| `left-fender` / `right-fender` | Left / Right fender |
| `left-front-door` / `right-front-door` | Left / Right front door |
| `left-rear-door` / `right-rear-door` | Left / Right rear door |
| `left-quarter-panel` / `right-quarter-panel` | Left / Right quarter panel |

`left-*` and `right-*` keys with the same suffix are drawn as one row with Left and Right boxes. "Left" is the driver's side.

### Whole body (`whole-body`)

`washover`, `buffing-whole-body`, `headlight-buffing`, `remove-stickers`

### Glass and lights (`glass-lights`)

`windshield`, `rear-glass`, `headlights`, `taillights`

### Mechanical and interior (`mechanical`) — searchable

Always shown:

| Key | Label | Search also matches |
|---|---|---|
| `aircon` | Aircon / compressor | ac, a/c, compressor |
| `shock-absorber` | Shock absorber | shocks, strut |
| `stabilizer-link` | Stabilizer link | stab link |
| `wheel-bearing` | Wheel bearing | hub bearing, ugong |
| `brakes` | Brakes | preno |
| `tires` | Tires / mags | tyres, rims, ligid, gulong |
| `engine` | Engine | makina |
| `transmission` | Transmission | gearbox, kambyo |
| `power-window-switch` | Power window switch | |
| `hood-trunk-lifter` | Hood / trunk lifter | hydraulic, gas strut |
| `stereo` | Stereo | radio, head unit |
| `interior` | Seats / upholstery | lingkoranan, upuan |
| `electrical` | Electrical | wiring, kuryente |
| `underchassis` | Underchassis / rust | taya, kalawang |

Search only, by section:

| Section | Keys |
|---|---|
| Engine | `pms`, `timing-belt`, `drive-belt`, `spark-plugs`, `ignition-coil`, `engine-mount`, `oil-leak`, `radiator`, `radiator-fan`, `water-pump`, `overheating`, `fuel-pump`, `injectors`, `throttle-body`, `air-filter`, `check-engine`, `turbo`, `exhaust`, `engine-overhaul` |
| Transmission | `clutch`, `clutch-hydraulics`, `gear-oil`, `cv-joint`, `transmission-mount`, `gear-shifter` |
| Suspension | `tie-rod-end`, `rack-end`, `ball-joint`, `lower-arm`, `coil-spring`, `leaf-spring`, `alignment` |
| Steering | `steering-rack`, `power-steering` |
| Brakes | `brake-pads`, `brake-shoes`, `brake-disc`, `brake-caliper`, `brake-fluid`, `brake-master`, `handbrake` |
| Wheels | `spare-tire`, `wheel-covers` |
| Aircon | `aircon-cleaning`, `freon`, `evaporator`, `condenser`, `blower-motor`, `cabin-filter` |
| Electrical | `battery`, `alternator`, `starter`, `horn`, `wipers`, `gauge-cluster`, `central-lock`, `mirror-motor`, `window-motor`, `reverse-camera`, `fuses-relays` |
| Interior | `dashboard`, `headliner`, `carpet`, `door-trim`, `door-handle`, `seatbelt`, `steering-wheel`, `odor` |
| Underchassis | `underchassis-coating`, `fuel-tank` |

To get the full list in code, import `DAMAGE_ITEM_KEYS`. To get a label, call `getDamageLabel(key)`.

---

## 4. `otherDamages` format

Each group has its own "Other" box. When saved, all of them are combined into one string, **one line per group**, prefixed with the group **label** (not the key):

```
Paint: toolbox pintalan itom
Glass and lights: fog lamp buak
Mechanical and interior: driver seat gisi, compressor guba
```

- Write it with `formatOtherDamages({ paint: "...", mechanical: "..." })`, which takes group keys.
- Read it with `parseOtherDamages(text)`, which returns `{ paint: "...", mechanical: "..." }`.
- Lines are in checklist order. Empty groups are left out.
- **A line without a known `<Group label>: ` prefix goes to the last group (Mechanical and interior).** Older units and API callers that send plain text end up there.
- If two lines have the same prefix, they are joined with `; `.
- On the form each Other box allows 150 characters. The server allows 500 for the whole string.
- Unticking a group's "Other" box drops its text from what is saved, even if text was typed.

---

## 5. Form behaviour

[`DamageChecklistField`](../src/modules/inventory/views/damage-checklist-field.tsx) keeps track of:

| State | Meaning |
|---|---|
| `checkedKeys` | Ticked items. Each is sent as a hidden `damageKeys` input, so items hidden by a search still submit. |
| `openOtherGroups` | Groups whose "Other" box is ticked. |
| `otherTextByGroup` | Text typed in each Other box. |
| `revealedKeys` | Search-only items that were found or ticked. They stay visible after being unticked. |

Search (Mechanical group):
- Matches a label, section or alias that contains every typed word. Case and punctuation are ignored.
- Results are ranked: label starts with the query → label contains it → every word is in the label → alias or section hit.
- At most 8 results are shown.
- **Enter** ticks the top match. With no match, the typed text is added to that group's Other box, joined with `, ` to any text already there.

Repair count:
- `onCheckedCountChange` reports `ticked items + open Other boxes`.
- An open but empty Other box still counts as 1, even though nothing is saved for it.

Status hint (create only): when the count is above 0, **For repair** is the highlighted save button; otherwise **Ready to sell** is. This is only a suggestion. The server does not tie the status to repairs, so a unit can be saved `READY_TO_SELL` with repairs, or `FOR_REPAIR` with none.

---

## 6. GC paste mapping

`parseGcEntry(line)` reads one group-chat line such as:

```
1.) 12 Toyota Avanza E AT - 132TKMS - YLB808 - 9/28/26 - PAINT Front Bumper, Hood | Stabilizer Link
```

Everything **after the date** is treated as repairs and handled by `readRepairs`:

1. Brackets are flattened: `(left and right)` becomes ` left & right`.
2. The text is split into blocks on `|`.
3. Each block is split into pieces on `,` `;` newline, ` - `, ` and `, ` also `.
4. A block whose piece starts with `paint` / `repaint` is a paint block. The word is removed, and unmatched pieces in that block go to Paint › Other.
5. Each piece is tested against `REPAIR_RULES` **in order; the first match wins**. Specific rules come first, so "brake pads" maps to `brake-pads`, not `brakes`.
6. Pieces that match no rule:
   - Location notes (start with `at`, `naa sa`, `nasa`, or contain `as of the moment`) go to **Remarks**.
   - Pieces mentioning paint or `pintal` go to Paint › Other.
   - Everything else goes to Mechanical and interior › Other.
7. Matched pieces that also contain a condition word (`guba`, `gisi`, `buak`, `yupi`, `gasgas`, `tulo`, `kulang`, `wala`, `ilis…`, `crack…`, `dent…`, `scratch…`, `broken`, `missing`, `leak…`, `replace…`, `torn`) are copied word for word into Remarks as `From GC: ...`.

Left/right handling:

| Text | Keys |
|---|---|
| `left fender`, `lh fender` | `left-fender` |
| `right quarter`, `rh quarter` | `right-quarter-panel` |
| `fender both`, `fender (left and right)` | `left-fender`, `right-fender` |
| `fender` (no side given) | **no key**; goes to Other |
| `driver door` | `left-front-door` |
| `driver rear door` | `left-rear-door` |
| `left passenger door` | `left-rear-door` |
| `passenger door` | `right-front-door` |
| `right rear door` | `right-rear-door` |

The parser returns `unmatchedRepairs` (text sent to Other) so the form can show what it couldn't place. Always review those before saving.

---

## 7. Output values

All display goes through `groupRepairs(damageKeys, otherDamages)`, which returns:

```ts
type RepairGroup = { key: string; label: string; summaryPrefix?: string; labels: string[] };
```

- Groups are in checklist order, and only groups with something in them are included.
- In each group: ticked item labels in checklist order, then that group's Other text.
- **Keys no longer in the checklist** are not dropped. They appear in an extra group `{ key: "unlisted", label: "Other" }` and are shown as the raw key.

| Where | Helper | Example |
|---|---|---|
| Unit detail page "Repairs needed (n)" | `groupRepairs` | **Paint:** Front bumper, Hood |
| Flat list / count | `formatDamageList(unit)` | `["Front bumper", "Hood", "Stabilizer link"]` |
| Google Sheet "Damages / Repairs" column | `formatRepairSummary(unit)` | `PAINT FRONT BUMPER, HOOD \| STABILIZER LINK` |
| Sheet "Summary" column | `formatUnitSummaryLine(unit)` | `2012 TOYOTA AVANZA E AT ; YLB808; 132tkms - 9/28/26 - PAINT FRONT BUMPER, HOOD \| STABILIZER LINK` |
| Telegram repair alert | `notifyRepairTeam` | `Repairs needed (3):` then one line per group, or `none checked. See remarks.` |

Each Other box's text counts as **one** entry in `n`, however many items it lists.

---

## 8. Side effects of saving

`createUnit` runs these after the response is sent (`after()`):

| Integration | When | Uses |
|---|---|---|
| Google Sheet row | Every create, update, status change and validation | `formatRepairSummary` |
| Telegram repair alert | Create with status `FOR_REPAIR`, or a status change **into** `FOR_REPAIR` / `POSTED_FOR_REPAIR` from a non-repair status | `groupRepairs` |

Editing a unit's repairs does **not** send a new Telegram alert. The unit page has a resend action (`resendRepairNotificationAction`) for that.

---

## 9. Changing the checklist

| Change | Safe? | Notes |
|---|---|---|
| Rename a `label` | Yes | Takes effect everywhere at once. If the item is a GC-paste target, check its `REPAIR_RULES` entry still fits. |
| Add an item | Yes | Add it to a group. If GC paste should find it, add a rule in `REPAIR_RULES`, **above** any broader rule that would match first. |
| Add `aliases` / `section` | Yes | Only affects search. |
| Rename a `key` | **No** | Old units show the raw key under "Other", and editing them fails validation until the old key is unticked. If you must rename one, migrate the stored data in the same change. |
| Remove an item | **Careful** | Same effect as renaming a key for units that already have it. |
| Rename a group `label` | **Careful** | Stored `otherDamages` lines are prefixed with the old label, so they move to Mechanical and interior. Migrate the stored text, or keep the label. |
| Rename a group `key` | Yes for stored data; check code | Not stored, but `readRepairs` uses `paint` and `mechanical` directly. |
| Reorder groups | Yes | Changes display order only. Lines without a prefix always go to whichever group is **last**. |

Search-only items (`searchOnly(...)`) are only reachable in a group with `searchable: true`. Today that is Mechanical and interior.
