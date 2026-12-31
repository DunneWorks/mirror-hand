# Mirror Hand

A small browser game in the making. You hold the dental mirror and the tools: you check the gum with the probe, take the tartar off with the scaler, polish, rinse, and then give the patient one piece of advice. Six months later the same patient is back, and you see whether the advice helped.

Play it: https://dunneworks.github.io/mirror-hand/

It runs in a phone or laptop browser, with a thumb or a mouse. Nothing is installed and nothing leaves your device; your patients are kept in the browser's own storage.

It is a game, not dental advice. The mouths, the patients and all the numbers in it are made up for play.

## How it is put together

- `index.html`, `style.css`, `game.js`: the whole game, plain JavaScript on three.js, no build step.
- `model/build.py` and `model/tools.py`: make the teeth, gum, base, tray and tools in Blender, and measure the surface the tool tip slides on. Run from this folder with `blender -b --python model/build.py`. It writes `model/jaw.glb` and `model/surface.js`.
- `vendor/`: three.js r147 and its glTF loader (MIT licence, see the notes at the top of those files).
- Add `?plaster` to the address for an all-plaster look.
