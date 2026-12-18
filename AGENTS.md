# MEGUMI Lab

Edit Lab code, stories, examples and browser checks in this repository only. Consume SDK releases under vendor/s1 as immutable artifacts. Never patch the runtime ZIP or use a sibling checkout, source-path injection, desktop API or shared credentials. Check the four wire schemas, eight physical fingerprints and browser interactions before release. Keep model requests mocked in automated checks. The Pages job publishes dist/ only.

Run python -I bootstrap.py once before installation. All vendor files except an explicit lock manifest are ignored. Never commit generated SDK files or import another checkout. Recheck with python -I bootstrap.py --offline. Use a dedicated worktree and environment per agent.

Use only public SDK imports. Upgrade the SDK pin independently of the frozen reference inputs. Verify the published wheel, browser archive and manifest as one release.
