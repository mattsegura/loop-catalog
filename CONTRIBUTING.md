# Contributing

Anyone can publish skills and profiles. A pull request that only touches `skills/<your-github-name>/` or `profiles/<your-github-name>/` and passes every check merges itself and is live in the catalog within minutes. No one has to review it. Maintainers add apps and providers.

## A skill

1. Make `skills/<your-github-username>/<skill-name>/SKILL.md`. The `name` in the frontmatter must match the folder.
2. Write the `description` so an agent knows when to use it: what it does, and the words someone would say when they need it.
3. Set `metadata` → `sh.useloop.shelf` (an id from `shelves.json`) and `sh.useloop.requires` (the apps or capabilities it uses).
4. Write steps an agent can follow. Say where it must ask the person first.
5. When you change a published skill, raise `sh.useloop.version`.

## A profile

Make `profiles/<your-github-username>/<id>.json` naming apps and skills by catalog id. See `profiles/loop/ship-code.json`.

## Before you open a pull request

```sh
npm install
npm test
```

CI runs the same checks. A pull request can only change your own folders under `skills/` and `profiles/`.

## Apps and providers

Open an issue with a link to the app's MCP server or registry entry. A maintainer checks that it works and adds it, with every way to reach it on one listing.
