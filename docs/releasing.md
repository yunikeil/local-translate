# Publishing @localruntime/translate

The [test workflow](../.github/workflows/test.yml) runs on pushes and pull requests. The [publish workflow](../.github/workflows/publish.yml) also calls it before preparing a release. Tests use Node.js 24 and Chrome with a simulated microphone. The job verifies the translation and speech models, runs the browser tests, and packs the same build that passed them. Model weights stay out of the npm tarball.

## One-time setup

In the [npm package settings](https://www.npmjs.com/package/@localruntime/translate/access), verify the [trusted publisher](https://docs.npmjs.com/trusted-publishers/) for GitHub Actions. Use owner `yunikeil`, repository `local-translate`, workflow filename `publish.yml`, and no environment. Allow direct publishing. The publish job uses OIDC and requires no stored npm token.

## Preview

Choose **Actions → Publish to npm → Run workflow** on GitHub. This builds and tests the package, checks its name and stable version, and runs `npm publish --dry-run --offline` against the tarball. This works even for a version already published on npm. A preview never publishes and does not verify version availability or the npm trust relationship.

## Release

1. Set a new stable version in `package.json` and `package-lock.json` and merge the change into the release commit.
2. Publish a GitHub Release from that commit with the exact tag `v<version>`. For example, version `0.1.1` requires `v0.1.1`. A tag push alone does not publish to npm. Prereleases are skipped.
3. Check **Publish to npm** in Actions. The publish job verifies the tag, runs a dry run with registry access, and publishes it with public access. Verify the result with `npm view @localruntime/translate version`.
