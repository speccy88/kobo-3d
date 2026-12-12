# Kobo 3D Deluxe

A 12-sector, third-person space shooter. The original models, campaign, interface and synthesized score were made for this version. The arcade combat, radar, and stage checkpoints draw on the mechanics in [Fred's Kobo JS repository](https://github.com/speccy88/kobo-js). No textures, code, level maps or sound files from the earlier games are bundled here.

## Running the game

Serve `dist/` from the root of an HTTPS static server or localhost. The checked-in runtime files work without a build or an external CDN. Browsers with WebGPU use Three.js's WebGPU renderer. Its WebGL 2 backend provides compatibility for other browsers. The menu displays the active graphics backend. The site stores settings, best score and the latest sector checkpoint in local browser storage.

Desktop controls use mouse aiming, left click or Space to fire, WASD or arrow keys to steer, Shift to boost, Q or right click to pulse and F to face a target. Esc or P pauses. Touch controls use a movable left stick and three buttons. Tap the pause icon for settings or a restart.

For a local test run, install the locked dependencies with `npm ci` and run `node --test`. The session tests use a mock renderer. They cover event handling and game state independently of GPU support.

## Implementation

- `sim.js` contains targeting, assisted flight, formation placement, level progression and combat.
- `game.js` manages camera projection, lighting, render resolution and the main loop.
- `fighter.js`, `fortress.js`, `rocks.js`, `effects.js` and `universe.js` construct the scene.
- `controls.js`, `hud.js`, `ui.js` and `audio.js` handle interaction, overlays, settings and synthesized sound.
- `lib/` includes the Three.js r181 WebGPU and core modules with the geometry utility, plus font files for Rajdhani, Orbitron and Space Grotesk and their licenses.
