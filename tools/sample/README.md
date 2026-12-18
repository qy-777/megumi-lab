# Regenerate the workshop sample

With megumi-engine 2.0.0rc13 installed, copy freeze.py and pack.py to a fresh
scratch directory beside the exact dist/preview/create/world.py and
dist/preview/create/demos/night.json bytes. Run python freeze.py 0 1 then
python pack.py. Compare night.frames.json with preview/create/demos and the
SHA-256 in instant.js. Only publish public author samples. A whole branch
table is inspectable. Never cache a user's world, private estimates or API inputs.
