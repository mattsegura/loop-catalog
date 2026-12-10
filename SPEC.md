# Loop catalog format, version 0.1

The catalog is a public list of things an agent can be given: apps, skills, and profiles (a set of apps and skills that work together). It is a folder of plain files in a public Git repository. A pull request adds to it, CI checks it, and a build turns it into one file, `dist/catalog.json`, that Loop and any other client can read.

This format adds as little as possible. Two open standards already cover the hard parts:

- **Skills** are [Agent Skills](https://agentskills.io/specification): a folder with a `SKILL.md`. Loop's extra fields go in the standard's `metadata` map, so a skill from this catalog works in any agent that reads Agent Skills, with or without Loop.
- **Servers** are described the way the [MCP Registry](https://modelcontextprotocol.io/registry) describes them. An official way to reach an app is a `remotes[]` entry from `server.json`, or the server's registry name.

What the standards don't cover, and this format does:

1. **One app, many ways in.** Gmail from Google's own server, Gmail through Composio, and Gmail through some other hub are one listing with three ways in, not three listings.
2. **What a skill needs.** A skill names the apps or capabilities it uses, so an installer can add what is missing in the same step.
3. **Bundles.** A profile names apps and skills by catalog id. The Agent Skills maintainers list packaging and discovery as open questions; a profile is Loop's answer for now and can follow the standard when it lands.

## Files

```
shelves.json                       the shelves (categories), by what things do
providers/<id>.json                where apps come from
apps/<id>.json                     one app and every way to reach it
skills/<owner>/<name>/SKILL.md     an Agent Skill (plus optional files beside it)
profiles/<owner>/<id>.json         a setup: apps + skills
logos/<id>.svg                     app logos
schema/*.schema.json               JSON Schemas for the files above
dist/catalog.json                  built output (not committed)
```

`<owner>` is `loop` for things Loop makes, and otherwise the publisher's GitHub username in lowercase.

## Providers

A provider is a place apps come from: the app maker's own server (`official`), a hub that reaches many apps with one account (`hub`, such as Composio or treg), or an address the person supplies (`custom`).

```json
{
  "id": "composio",
  "name": "Composio",
  "kind": "hub",
  "summary": "Work apps with hosted sign-in. Each person brings their own Composio key.",
  "access": { "auth": "user-key", "keyLabel": "Composio API key" },
  "billing": "provider-bills-user",
  "loopSuppliesCredentials": false
}
```

`loopSuppliesCredentials` must be `false`. The catalog lists providers so people can add them in one click; it never lends a key, pays for usage, or preloads an account. Each person signs in or pastes their own key. The schema enforces this, so a listing that says otherwise fails CI.

## Apps

```json
{
  "id": "instagram",
  "name": "Instagram",
  "summary": "Read profiles, posts and reels. Posting needs the Composio way.",
  "shelf": "social-and-content",
  "capabilities": ["social.read", "social.post"],
  "ways": [
    { "provider": "composio", "app": "instagram", "note": "Can post." },
    { "provider": "treg", "app": "instagram", "note": "Read only." }
  ]
}
```

- `ways` are in order of preference. An official way carries `remote` (`{ "type": "streamable-http", "url": "https://..." }`, the `server.json` shape) or `registryName`. A hub way carries `app`, the app's id inside that hub.
- An installer should offer the first way the person can already use (a hub they have connected), then the first way that needs the least from them. It must say which way it picked.
- `capabilities` are short job names (`email.send`, `social.post`, `image.generate`). Skills can ask for a capability when any app that does the job will do.

## Skills

A skill is a standard Agent Skill. Loop reads three keys from `metadata` (all values are strings):

| Key | Required | Meaning |
| - | - | - |
| `sh.useloop.shelf` | yes | The shelf id it sits on |
| `sh.useloop.version` | no | Raise it on every published change. Default `"1"` |
| `sh.useloop.requires` | no | Space-separated: `app:<id>` or `capability:<name>`. A trailing `?` means optional |

```yaml
---
name: carousel-post
description: Turn one idea into a 6-slide Instagram carousel...
license: MIT
metadata:
  sh.useloop.shelf: social-and-content
  sh.useloop.version: "3"
  sh.useloop.requires: "app:instagram capability:image.generate?"
---
```

A required `app:` or `capability:` must exist in the catalog. An optional capability that nothing provides yet is a warning, not an error. The skill must still say what to do without it.

## Profiles

```json
{
  "id": "content-studio",
  "owner": "mattsegura",
  "name": "Content studio",
  "summary": "Find trending posts, write hooks, make carousels, post them when you say so.",
  "shelf": "social-and-content",
  "apps": ["instagram", "tiktok", "youtube"],
  "skills": ["mattsegura/carousel-post", "loop/source-check"],
  "approvals": { "writes": "ask", "destructive": "ask" }
}
```

A profile names catalog ids only. It never carries accounts, keys, addresses of private servers, or local paths. Loop's private profile export (`loop.profile.v1`) can include more; publishing converts it to this form and drops the rest.

## Installing

One click is one sheet. Before anything changes, an installer shows:

1. The listing itself (a skill's version and owner, an app's chosen way in).
2. Everything it needs, each marked as already there, coming along, or needing one step (a sign-in or a key).
3. Which agents get it.

Nothing is added until the person confirms. Agents may search the catalog and propose an install; they still ask the person first.

## Checks

`npm run validate` runs on every pull request:

- Every file matches its schema; ids are unique and match file names.
- Every way names a known provider, with the fields that provider kind needs.
- Skills follow the Agent Skills naming rules and the name matches the folder.
- Every `requires`, profile app, and profile skill resolves.
- No file contains a key, token, private key, Vault reference, or local path.
- A pull request only touches `skills/<author>/` and `profiles/<author>/`, unless the author is a maintainer. Apps and providers change through maintainers.
- Such a pull request merges itself when the checks pass (`.github/workflows/automerge.yml`, after the checks and every 10 minutes). The checks are always main's own: the sweeper reads the pull request's files through the GitHub API, lays them over main as data (`scripts/automerge.mjs`) and never runs them. Anything outside those two folders, more than 25 files, a file over 100 KB, or a link instead of a plain file waits for a maintainer.

## Versioning

The format version is in `dist/catalog.json` as `"format": "loop-catalog/0.1"`. Clients should ignore fields they don't know. A breaking change raises the minor version until 1.0, then the major.
