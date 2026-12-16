# UI Delivery Gate (V8)

**결론: ui/src 전 모듈 Delivery Gate 통과(PASS). 발견한 FAIL 9건은 모두 수정했다.**
검증은 mock 미리보기(밝음·어둠, 400px·데스크톱)와 코드 확인으로 했고, 실제 Atlassian 어두운 테마는 확인하지 못했다.

Design Read: Jira/Confluence 안의 업무 도구, 개발 리드·PM 대상, 종이와 잉크 톤에 발자국 모티프 하나, ENERGY 2 / RHYTHM 2 / MOTION 1.
Verified with the Browser preview (VITE_MOCK=1, port 5179). Narrow = 400px viewport (stands in for 200% zoom). Tests: 44 passed. Build: passed.

## Fixed in this pass

| # | Rule | Problem | Fix |
| --- | --- | --- | --- |
| 1 | R-39 | Global `:focus-visible { border-radius: 4px }` squared off cards, pill chips and the switch while focused | Removed the radius; outline now follows each control |
| 2 | C-4 | Selected Accepted card (register list, macro picker) used the same green as the Accepted chip, so the chip vanished | Selected tint is now the paper colour with the trail outline / 2px border |
| 3 | R-03 | Long unbroken words widened grid layouts (extract 862px, issue panel 752px, macro 829px at 400px) | `grid-template-columns: minmax(0, 1fr)` on module grids, `overflow-wrap` on text elements in base.css |
| 4 | R-26/C-2 | Issue panel: after "Change answer" there was no way back to the recorded answer | Added "Keep current answer" (test added) |
| 5 | C-4 | Inbox after the last candidate was handled showed only grey "Dismissed" rows | Added "Inbox is clear" status line with footprint (test added) |
| 6 | R-19 | Empty-state footprint reused the loading animation and flickered | Own static `.dt-state__mark` class |
| 7 | R-03 | Narrow screens: picking a decision gave no sign, the detail sits below the list | On narrow screens the detail scrolls into view and takes focus |
| 8 | R-39 | `cursor: pointer` missing on labels wrapping radios and checkboxes; disabled inputs lacked not-allowed | Added to the base layer |
| 9 | R-03 | Settings switch row wrapped the switch above its label at 400px | Three-column grid (switch, label, state) |
| 10 | R-32 | Macro picker list is a scroll container and clipped the focus ring | 3px padding and matching negative margin |

## Block 1: Hard Gate

- R-02 PASS: grep for the em dash character over ui/src (non-test) returns nothing.
- R-03 PASS: 6 routes x light/dark x 400px/1000px: no horizontal overflow (scrollWidth equals viewport). Re-checked with a 120-character unbroken title injected into register list and detail, macro card, issue finding and related list, extract done/alternatives/quote, picker rows: scrollWidth stays 400.
- R-17/R-18/R-36/R-38 PASS: no statistics, testimonials or claims. All data is synthetic mock data (project rule).
- R-23 PASS: footprint icon stays the temporary one already listed as unconfirmed in docs/DESIGN.md section 03; no new assets.
- R-24 PASS: no navigation to missing pages. The only navigation is the two tabs (Decisions, Inbox), both real.
- R-25 PASS: scripted contrast check of every text node (WCAG formula, effective background) on all 6 routes, light and dark, 400px and 1000px: 0 pairs below 4.5:1 (3:1 for large). Re-checked by reasoning after the selected-card colour change: ink on paper in both themes is far above 4.5:1.
- R-26 PASS: click-through list below. No dead controls.
- R-27 PASS: loading (`?slow`) and error (`?fail=<resolver>`) shown on all 6 routes; error state always has "Try again". Empty states: register (no decisions, no filter match), inbox, extract, issue panel (no decisions, checks off, all clear), macro (no config, not available), settings (non-admin), picker (no match).
- R-28 PASS: no FAQ.
- R-32 PASS: base `:focus-visible` is 2px ink / light-ink outline; the only `outline: none` is `.rg-detail:focus` (programmatic focus target) which has its own `:focus-visible` ring. Real Tab key checked in the browser: ring visible on the first filter. Replace dialog traps Tab and closes on Escape; propose textarea closes on Escape; tabs support Arrow/Home/End.
- R-33 PASS: all changes are in source CSS/TSX; no patch scripts left in the repo.
- R-34 PASS: every route rendered in light and dark; contrast and layout checked in both. Real Atlassian dark theme not verified here.
- R-35 PASS: app built, tests run, click-through recorded below. Console errors not seen during the runs.
- R-37 PASS: DESIGN.md loaded; dials declared above.
- R-39 PASS: scripted check over every tabbable element on all routes: all show `cursor: pointer`, all have an accessible name. Icon-only buttons have `aria-label` (Remove option N, Remove KEY). Actions are `<button>`, no clickable div/span. Hover and disabled states exist on `.dt-btn`, filters, tabs, picker rows; `:active` on `.dt-btn`. Motion: loading footprints, stamp, switch and button transitions all stop under `prefers-reduced-motion: reduce`; nothing moves longer than 5 seconds except the loading indicator, which is a status that ends when data arrives. Whole-document rules (lang, title) are owned by the Forge/Vite index.html shell, unchanged.
- R-40 PASS: no images, video or iframes in the UI; no third-party scripts.

## Block 2: Purpose-Gate (reason written)

- R-01: no gradients. Colour is paper, ink, one trail green; status chips carry their meaning with an icon and a word.
- R-04: footprint is the product motif (trail of decisions); status icons are drawn for their meaning (check, dashed circle, swap, cross). No sparkle or library glyphs.
- R-06: system rounded font (no external font load under CSP); mono only for decision ids and keys.
- R-07/R-13/R-10: no grid or dot background, no glow, no blur.
- R-09: chips are real statuses only.
- R-12: one shadow, on the replace dialog only.
- R-14: cards differ by content (register list item, detail, finding, candidate).
- R-19: movement only for the confirmation stamp and the loading footprints (MOTION 1).
- R-22: no illustrations.

## Block 3: Liveliness

- Dials ENERGY 2 / RHYTHM 2 / MOTION 1 declared and held.
- Focal point per screen: evidence pin (register detail, extract, inbox), conflict quote (issue panel).
- Accent: apricot only on the evidence pin. Motif: footprint in the trail, loading, empty and stamp.

## Block 4: Craftsmanship

- C-1 to C-5 PASS. R-05: screens are built around content (trail plus detail, stacked cards, form). R-11: radii vary (card 14, button 10, input 8, chip pill). R-15/R-16: CTAs are specific ("Save as accepted", "Propose a change", "Insert card"); no buzzwords. R-29: one core colour plus status tints. R-30: not a clone of another product.

## Click-through (mock preview, dark 400px unless noted)

Register `/`
- Tab Decisions / Inbox: switch panels; ArrowLeft/Right moves between tabs.
- Search input: filters the list. Sort select: reorders. Status filters (All, Accepted, Proposed, Superseded, Rejected): filter and show check mark when pressed. Topic chips: toggle filter.
- Decision list item: selects; at 400px detail scrolls into view and takes focus.
- Evidence pin source link: calls navigate (mock logs).
- Edit: opens form, focus returns to Edit after Save/Cancel. Save with changed statement, why, topics: history shows "Edited: statement, rationale, topics" (mock uses the backend field names; the backend label change to "why" is not in the mock yet because the mock imports `src/register/edit.ts`). Cancel closes the form.
- Accept / Reject / Reopen: status changes and chip updates. Replace opens dialog: search, radio pick, confirm text, Replace decision, Cancel, Escape.
- Add an alternative / Remove option N: add and remove rows.
- Clear filters (no-match state): resets.

Inbox tab
- Page title link: navigate. Edit before saving: reveals fields. Accept / Save as proposed: card turns into "Saved as DT-nnn". Dismiss x3: all cards become "Dismissed", status line "Inbox is clear" appears, tab label drops the count.

Extract `/#extract`
- Title, Decision, Why fields; Replace checkbox (disables Save as proposed, hint shown); Save as accepted; Save as proposed; Skip then Undo skip; Close; Try again on `?fail=extract.findCandidates`.

Issue panel `/#issue-panel`
- Propose a change opens note box (Escape closes, Send needs text); Acknowledge records the answer; Change answer shows both actions plus Keep current answer; Check again; Possibly related disclosure; evidence link.

Macro `/#macro`
- Why disclosure opens. Evidence link navigates.

Macro config `/#macro-config`
- Search narrows list; row selects (heavier border and tick, chip stays visible); Insert card disabled until a row is selected; Cancel closes; Try again on `?fail=macro.search`.

Settings `/#settings`
- Switch toggles On/Off; invalid space key shows error text; duplicate key shows error; Add adds a chip; Remove chip button; threshold slider updates percent; Save settings disabled until changed, then "Settings saved".

## Not verified

- Real Atlassian dark theme and host iframe sizing (mock only sets `data-color-mode`).
- Screen reader output, Windows high-contrast mode, real 200% browser zoom (400px viewport used instead).
- Real keyboard Tab order was spot-checked on the register page only; other routes were checked by DOM order and a scripted pass over tabbable elements.
