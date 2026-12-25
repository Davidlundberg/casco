# Casco

A small strategy game for iPhone: raise a village on Casco Bay, Maine, from 1754, then hold it against one raid.
The village, its people and its raid are fictional, built on real events. Sources are in `docs/HISTORY.md`.

Version 0.1 has the first age (1754 to 1758) and one battle. It runs in the browser, works offline once loaded, and keeps its save on the phone. It collects nothing.

    npm install
    npm run dev        # http://localhost:8795
    npm test           # rules
    npm run e2e        # full playthrough by taps
    npm run build

`src/sim` holds the rules, `src/world2` the 3D view, `src/ui` the interface. `src/types.ts` and `src/layout.ts` join them.
The village and soldiers are drawn in code. The event paintings in `public/art` were made with an AI image model.
