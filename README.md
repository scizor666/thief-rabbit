# Thief Rabbit / Заяц-вор

**Play:** https://scizor666.github.io/thief-rabbit/

Works on computers, tablets and phones. It can be installed from the browser and then plays offline.

A cartoon 3D browser game built from hand-drawn sketches (`assets/reference/`). Rules and decisions are in `SPEC.md`.

    npm install
    npm run dev       # play at http://localhost:5173, or from a tablet at the Network address it prints
    npm run build     # finished game in dist/ (needs any static web server)
    npm test          # rules, 500 random gardens, and bot-played rounds

Pushing to `main` tests, builds and publishes the game (`.github/workflows/deploy.yml`).

Tune speeds, fox health and difficulty in `src/config.ts`. Add `?seed=5` to the address to replay one garden.

| File | What it does |
|---|---|
| `src/world.ts`, `src/level.ts` | Rules, fox behaviour and random gardens, with no graphics |
| `src/models.ts`, `src/view.ts` | 3D characters, animation, garden, camera |
| `src/main.ts`, `src/i18n.ts`, `src/audio.ts`, `src/records.ts` | Input and menus, texts, sound, top 10 |
