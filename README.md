# DS3 Toolkit

A short, practical Dark Souls III toolkit for experienced players: a damage calculator and a compact weapon and ring wiki.

**Live site:** https://ittsmichael.github.io/ds3-toolkit/

## Features

- Attack rating for every weapon, infusion and upgrade level, one- or two-handed
- Ring effects, motion values and DPS from in-game attack timings
- Enemy defense and absorption, plus a stat optimizer per weapon
- Short weapon and ring pages linked to the calculator

Everything runs in the browser. There is no backend.

## Development

Requires Node.js 22.

```sh
npm install
npm run dev     # local dev server
npm test        # unit tests (calculation logic)
npm run build   # type check and production build into dist/
```

Pushing to `master` runs the tests, builds and deploys to GitHub Pages (`.github/workflows/pages.yml`).

## Game data

The JSON in `data/` is extracted from a legally owned PC copy of the game. Game files are never committed. To regenerate it you need Python 3, the `cryptography` package and a clone of [soulsmods/Paramdex](https://github.com/soulsmods/Paramdex):

```sh
python extract/extract_params.py "<game_dir>" <paramdex_dir>
python extract/extract_frames.py "<game_dir>"
python extract/build_data.py <paramdex_dir>
```

`<game_dir>` is the `DARK SOULS III/Game` folder. The scripts only read from it.

## Project layout

- `extract/` – Python extraction scripts
- `data/` – extracted game data (JSON)
- `src/calc/` – pure calculation functions with tests
- `src/ui/` – Preact UI

## Credits

Parts of the extraction and DPS method are ported from [heyobi/ds3-frame-dps](https://github.com/heyobi/ds3-frame-dps) (MIT). Full credits are on the site's Credits page.

Dark Souls is a trademark of FromSoftware / Bandai Namco. This project is not affiliated with them.
