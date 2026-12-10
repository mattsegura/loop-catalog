# Loop catalog

The public list of everything a Loop can add: apps, skills, and profiles, from every provider, in one place.

Browse it at [useloop.sh/catalog](https://useloop.sh/catalog). Add anything to your Loop in one click, and every agent you use (Claude Code, Codex, Cursor, Gemini, any MCP client) can use it.

## What's here

| Folder | What it holds |
| - | - |
| `apps/` | One file per app, with every way to reach it (the maker's own server, Composio, treg, ...) |
| `skills/` | [Agent Skills](https://agentskills.io): a folder with a `SKILL.md`, by owner |
| `profiles/` | Setups: apps and skills that work together |
| `providers/` | Where apps come from, and what each one asks of you |
| `shelves.json` | The shelves, sorted by what things do |

The format is in [SPEC.md](SPEC.md). It reuses Agent Skills for skills and the MCP Registry's `server.json` shape for servers, and adds only what they don't cover: one listing per app with many ways in, what a skill needs, and bundles.

## Providers don't come with credit

Composio, treg, and every other provider are listed so you can add them in one click. Loop never lends its own keys or pays for your usage. You sign in or bring your own key the first time; after that, every app from that provider is one click.

## Publish a skill or profile

From your Loop: open the skill, press **Publish**. Loop removes your keys, Vault references, and personal details, works out which apps it needs, and opens a pull request here for you.

By hand:

1. Fork this repo.
2. Add `skills/<your-github-username>/<skill-name>/SKILL.md` (see [SPEC.md](SPEC.md#skills)).
3. Run `npm install && npm test`.
4. Open a pull request.

Skills and profiles in your own folder merge themselves when every check passes, and go live in minutes. To list a new app or provider, open an issue. Maintainers add those.

## Use the catalog in your own tool

`npm run build` writes `dist/catalog.json`. CI publishes it on every merge to `main`. It's plain JSON with no Loop-only parts you have to understand: skills are standard Agent Skills, and servers use `server.json` fields.

## License

Code and catalog data: MIT. Each skill carries its own `license` field.
