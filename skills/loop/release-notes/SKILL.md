---
name: release-notes
description: Write release notes from the pull requests merged since the last release. Use when someone asks what shipped, or before tagging a release or posting a changelog.
license: MIT
metadata:
  sh.useloop.shelf: code-and-deploys
  sh.useloop.version: "1"
  sh.useloop.requires: "app:github"
---

# Release notes

1. Find the last release tag in the repository. If there is none, ask for a start date.
2. List the pull requests merged since then. Skip ones labeled chore or deps unless they change behavior.
3. Group them: New, Changed, Fixed. One line each, written for a user, not a developer. Link the PR.
4. Put breaking changes first, with what the reader must do.
5. Show the draft. Publish it as a GitHub release only after the person says yes.
