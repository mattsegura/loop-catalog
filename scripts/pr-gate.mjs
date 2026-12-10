// Auto-merge gate. Runs from the base branch (never the pull request's own scripts) and lays the files a pull request
// changes over the base checkout, so the base validator checks exactly what main would look like after the merge.
// In:  PR_FILES (JSON from GET /pulls/:n/files), PR_DIR (checkout of the PR head, read as data only).
// Out: exit 0 and CATALOG_CHANGED in $GITHUB_ENV when the PR may merge itself; exit 3 with a reason when it must wait.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './load.mjs';

const MAX_FILES = 25;
const MAX_BYTES = 100 * 1024;
const CONTENT = /^(skills\/[a-z0-9-]+\/[a-z0-9-]+\/[A-Za-z0-9._-]+|skills\/[a-z0-9-]+\/[a-z0-9-]+\/[a-z0-9-]+\/[A-Za-z0-9._-]+|profiles\/[a-z0-9-]+\/[a-z0-9-]+\.json)$/;

const wait = (why) => { console.log(`waits for a maintainer: ${why}`); process.exit(3); };
const files = JSON.parse(process.env.PR_FILES || '[]');
const prDir = path.resolve(process.env.PR_DIR || 'pr');
if (!files.length) wait('the pull request changes nothing');
if (files.length > MAX_FILES) wait(`more than ${MAX_FILES} files in one pull request`);

const changed = [];
for (const f of files) {
  const names = [f.filename, f.previous_filename].filter(Boolean);
  for (const n of names) if (!CONTENT.test(n) || n.includes('..')) wait(`${n} is outside skills/<you>/ and profiles/<you>/`);
  changed.push(...names);
  if (f.previous_filename) fs.rmSync(path.join(ROOT, f.previous_filename), { force: true });
  const dest = path.join(ROOT, f.filename);
  if (f.status === 'removed') { fs.rmSync(dest, { force: true }); continue; }
  const src = path.join(prDir, f.filename);
  const st = fs.lstatSync(src, { throwIfNoEntry: false });
  if (!st || !st.isFile()) wait(`${f.filename} is not a plain file`);
  if (st.size > MAX_BYTES) wait(`${f.filename} is over ${MAX_BYTES / 1024} KB`);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
}
if (process.env.GITHUB_ENV) fs.appendFileSync(process.env.GITHUB_ENV, `CATALOG_CHANGED<<EOF_CHANGED\n${changed.join('\n')}\nEOF_CHANGED\n`);
console.log(`eligible: ${changed.length} content file(s)`);
