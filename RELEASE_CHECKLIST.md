# Releasing LitPi

A push, a tag, a new version number and a publish each need the maintainer's yes. "By hand" marks what only the maintainer
can do.

## Every version

1. `CHANGELOG.md`: the `## Unreleased` part says what a user will notice.
2. Give the version its number, in `package.json` and as `## <version> - <date>` in the changelog. No `## Unreleased` is left.
3. `npm run check` and `bun test` pass.
4. The real programs, at their current versions: `scripts/qa-hosts.mjs`, `qa-guard.mjs`, `qa-routes.mjs`, `qa-compact.mjs`,
   `qa-lanes.mjs`, `qa-now.mjs`, `qa-undo.mjs`, and `qa-screen.mjs` with a look at the pictures. If the versions changed,
   both READMEs name the new ones.
5. English and Korean pages say the same, and every command in them works as written.
6. Commit and push to `main`. Wait until every job of CI is green, also Bun. (Windows has no job yet.)
7. Start the **Publish** workflow on `main` without `stage` and read the list of files.
8. Start it again with `stage`.
9. By hand: approve the staged version on npmjs.com with the second factor.
10. `npm view @litfamily/litpi version gitHead dist.attestations` shows the new version, the pushed commit and an attestation.
11. Tag that commit `v<version>` and push the tag.
12. In an empty home folder, install it from npm in pi and in oh-my-pi and type `lit doctor`. Look at the page on npmjs.com:
    the pictures come from the repository.

`npm publish` stops when something is not committed, when the commit is not the newest one on the public `main`, and when a
check fails. Do not go around it with `--ignore-scripts`.

## Once, before the first version

- [x] The repository `wjgoarxiv/litpi` is public and `main` is pushed. The pictures on npm need it.
- [x] By hand, in the repository settings: turn on private vulnerability reporting. [SECURITY.md](./SECURITY.md) sends people there.
- [x] By hand: upload `docs/assets/social-preview.png` as the social preview.
- [x] The first version cannot come from the workflow, because npm only trusts a workflow for a package that exists. By hand,
      from a fresh clone of `main`: `npx npm@11.21.1 stage publish`, then approve it. It has no provenance.
- [x] By hand, in the settings of the package on npmjs.com: add `publish.yml` of `wjgoarxiv/litpi` as trusted publisher, for
      staged versions only.
- [ ] The next version goes through the workflow. It is the first one with provenance.
