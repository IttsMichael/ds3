# DS3 Toolkit

A website for advanced Dark Souls 3 players: more practical, shorter and more capable than existing wikis and calculators.

## Current scope (phase 1)

1. Damage calculator
2. Short item wiki for **weapons and rings**

Out of scope for now: build creator, save file editing, other item types. Don't build these unless asked.

Long-term plan: create builds and immediately write them into the user's own uploaded save file.

## Technical rules

- Static website that runs entirely in the browser. No backend.
- Game data is extracted from my own PC game files and stored as JSON.
- Keep extraction scripts, data, calculation logic and UI separate.
- Calculation logic must be pure functions with tests.
- Never commit game files or put them on the site. They live outside this repo.
- I develop on Arch Linux.

## Copyright and licenses

- Copy no wiki text, images or official item descriptions.
- Use only images I have approved that are openly licensed (e.g. CC BY, CC0), stored locally in the repo, and credit each one (author, license, changes) on the site's Credits page. Never use images from game files, wikis or other calculators.
  - Exception I approved: the eight damage/status icons in `src/icons/game/` are original Dark Souls III interface icons I provided. They are not openly licensed; keep them credited to FromSoftware / Bandai Namco on the Credits page and don't add more game images without asking me.
- Check the license of any project before using its code or data, and tell me before adding it.
- Possible references: soulsmods/Paramdex, heyobi/ds3-frame-dps (MIT), Phil25/DS3InventoryBuilder (GPL-3.0).

## Damage calculator

Build in this order, verifying each step before the next:

1. Attack rating: stats, weapon, infusion, upgrade level, two-handing
2. Ring effects
3. Motion values
4. Enemy defense and absorption

Rules:

- Don't guess formulas or values. State the source of each one.
- Test against values I read in game. Ask me for them when needed.
- Never change an expected test value just to make a test pass.

## Item wiki

- One sentence per item, short and practical for experienced players.
- Base summaries only on extracted data and facts I've verified. Don't invent effects or locations.
- Show key numbers as structured fields, not in the sentence.
- Link each weapon and ring to the calculator.

## Workflow

- Plan before larger changes and wait for my approval.
- Work in small steps, run tests after each, and commit each working step.
- Tell me when something is uncertain or unverified.