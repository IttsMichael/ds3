# Design reference

The Weapons page (`#/`) is the reference. Every other page, the Build planner included,
should look like part of it. All tokens live in `:root` at the top of `src/style.css`;
use those variables and nothing else.

## Tokens

| Token | Value | Use |
|---|---|---|
| `--bg-top` → `--bg-bottom` | `#351b17` → `#110d0b` | page gradient ("dying ember"), fixed to the window |
| `--header-bg` | `= --bg-top` | sticky table header, anything sticky |
| `--bg-solid` | `#1f1310` | under scrolling content, option lists |
| `--text` | `#f4efe4` | values |
| `--text-dim` | white 72% | labels, counts, units, "none" dashes |
| `--accent` | `#d9c7a7` (pale bone) | weapon names, links, checked boxes, active sort, focus, buttons |
| `--unmet` | `#ff7a6e`, weight 600 | requirement not met |
| `--line` | white 23% | hairline dividers (table border, group lines) |
| `--control-line` | white 50% | input and select outlines |
| `--row-alt` / `--row-hover` | white 5% / 8% | zebra rows, hover |
| `--group-bg` | white 8% | category band ("Daggers 13") |
| `--accent-line` | accent 60% | outlined buttons |
| `--control-bg` | white 4% | filled select |
| `--gain` | `#8fd18b` | value went up (planner change markers only); the one colour added beyond the Weapons page |

Type: `--font-ui` Inter, weight 500 (`--weight`), 600 bold, 700 heavy (category rows only).
Sizes: 12 small (labels, counts) · 15 name (table cells, buttons) · 16 ui · 18 group · 20 heading.
Numbers use `tabular-nums` (set on `body`). Logo only: Cinzel.

Spacing: 4 · 8 · 12 · 16 · 24 · 32 (`--space-1`…`--space-6`). Nothing else.

Shapes: `--radius` 4px on every control, nothing rounder. `--row-h` 36px table rows,
`--control-h` 36px controls, `--focus-w` 2px. No shadows (the only `box-shadow` is the
1px accent ring on the focused search box), no gradients except the page background.

## Components (where they live)

- **Floating-label field** — `fieldset.field > legend + input|select` (`ControlBar.tsx`).
  Outline `--control-line`, legend 12px dim in the border; hover border `--text`;
  focus: border and legend turn accent, no ring. Width `--field-w` 88px.
- **Select** — `Select.tsx`: a button styled `.select` (28–36px, accent chevron, outline) and a
  `.select-list` listbox, not a native select, so the open list looks the same in every browser:
  at most 420px tall, 16px clear of the window edges, opens upward when there is no room below.
  Empty (`is-empty`): dim text. One choice only: plain text. The Weapons page filters use native
  `<select>` in a `.field`, themed via `appearance: base-select` where supported.
- **Checkbox** — native `input[type=checkbox]`, 18px square, 2px `--checkbox-line`,
  checked = accent fill with dark check.
- **Section header with muted count** — `.group-row th` in the table: 18px/700,
  `<span class="count">` 12px dim with 4px gap; shaded `--group-bg` band with a `--line`
  hairline on top. Sidebar variant: `summary` + `.count` (`FilterList` in `listParts.tsx`).
- **Table** — `.weapon-table`: fixed layout, 36px rows, cells padded 4px, zebra
  `--row-alt`, hover `--row-hover`, column groups split by a `--line` left border
  (`.gstart`), sticky two-row header on `--header-bg`. Name column: 15px/600 accent,
  12px dim suffix (`.type`). Empty value: dim en dash (`.none`).
- **Underlined number link** — `td.dps a`: the number itself, underlined, accent.
- **Unmet** — `td .unmet`: `--unmet`, 600.
- **Damage/status icons** — `Icon` from `src/icons` (8 approved game icons, 22–24px).
- **Outlined button** — `.bulk button, .build-btn, …`: 28px, accent text, `--accent-line`.
- **Info link** — `a.info-i`: 16px outlined square "i" (4px radius, `--accent-line`), links to an explanation page (`.info-page`). Text links to the same kind of page use `.info-link`.
- **Note under a section title** — `p.plan-note`: 12px dim, one line, optional info link.

## Rules for new UI

- One surface, hairline (`--line`) dividers; no cards, panels or boxed sections.
- Label 12px `--text-dim`, value 15px `--text`. Rows 36px.
- Section titles use the group-row style; a count only where there is one.
- Keep layout slots for data not extracted yet: empty select or dim dash. One dim line where a whole block depends on the user (e.g. "Equip a weapon…").
- Focus is always visible: accent outline or accent border.

## Build planner (built from the parts above)

- `.plan-summary` (pinned strip) + `.plan-layout` (three columns: 340px | 1fr | 400px)
  together form one hairline-bordered box like `.table-wrap`.
- `.plan-title` = the category row ("Weapons 2/6"); `.plan-row` = one 36px row with a dim label column.
- `.plan-table` = weapon table cells (36px, zebra, hover); selects inside are 28px like `.field` controls.
- Values without data yet show the dim dash; empty slots are empty selects (layout kept for later data).
- `.delta` up/down markers fade after 2 s; a total exactly on a soft cap of an equipped weapon gets a dotted accent underline.
- Below 1280px results drop under the other two columns; below 760px everything stacks.
