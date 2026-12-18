# Rebuild the Lab preview caches

Install the pinned megumi-engine 2.0.0rc14 wheel from the [candidate release](https://github.com/qy-777/megumi/releases/tag/engine-v2.0.0rc14).
In a clean directory copy freeze.py, pack.py, openings.py, the exact preview/create/world.py and the night, court and signal JSON files from dist/preview/create/demos after the normal Lab build. When updating a pin, get the shared project bytes from the exact megumi-worlds revision in the demo index.

```sh
python openings.py court signal
python freeze.py 0 1
python pack.py
```

Compare the per-seed *.frames.json outputs with preview/create/demos and the digests in instant.js. Use LF line endings. The four-step cache stores only the selected seat projection. A branch without a cached child continues with the SDK and original seed. Night has a finite full sample. All published files are inspectable. Only build from public author samples. Never include user actions, personal data or credentials.
