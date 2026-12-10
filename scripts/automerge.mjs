// Auto-merge sweeper. Runs from main with main's own checks; never checks out or runs a pull request's code.
// For each open pull request: read the changed files through the GitHub API (as data), lay them over this checkout,
// run scripts/validate.mjs, and merge when everything passes. Then publish once.
// Only pull requests that touch skills/<author>/ or profiles/<author>/ merge themselves. Anything else waits for a maintainer.
// Env: GITHUB_TOKEN, GITHUB_REPOSITORY, CATALOG_MAINTAINERS. DRY_RUN=1 decides without merging or commenting.
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './load.mjs';

const REPO = process.env.GITHUB_REPOSITORY;
const TOKEN = process.env.GITHUB_TOKEN;
const DRY = process.env.DRY_RUN === '1';
const MAX_FILES = 25;
const MAX_BYTES = 100 * 1024;
const CONTENT = /^(skills\/[a-z0-9-]+\/[a-z0-9-]+\/(?:[a-z0-9-]+\/)?[A-Za-z0-9._-]+|profiles\/[a-z0-9-]+\/[a-z0-9-]+\.json)$/;

async function gh(pathname, { method = 'GET', body, raw = false } = {}) {
  const res = await fetch(`https://api.github.com${pathname}`, {
    method,
    headers: { Authorization: `Bearer ${TOKEN}`, Accept: raw ? 'application/vnd.github.raw' : 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (raw) return res;
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) throw Object.assign(new Error(`${method} ${pathname}: ${res.status} ${data?.message || ''}`), { status: res.status });
  return data;
}
async function all(pathname) {
  const out = [];
  for (let page = 1; page < 20; page += 1) {
    const batch = await gh(`${pathname}${pathname.includes('?') ? '&' : '?'}per_page=100&page=${page}`);
    out.push(...batch);
    if (batch.length < 100) break;
  }
  return out;
}
const reset = () => {
  execFileSync('git', ['checkout', '--', 'skills', 'profiles'], { cwd: ROOT, stdio: 'ignore' });
  execFileSync('git', ['clean', '-fdq', '--', 'skills', 'profiles'], { cwd: ROOT, stdio: 'ignore' });
};
const marker = (sha) => `<!-- loop-catalog-automerge:${sha} -->`;
async function say(pr, text) {
  if (DRY) return console.log(`  would comment: ${text.split('\n')[0]}`);
  const comments = await all(`/repos/${REPO}/issues/${pr.number}/comments`);
  if (comments.some((c) => c.body?.includes(marker(pr.head.sha)))) return; // said it for this commit already
  await gh(`/repos/${REPO}/issues/${pr.number}/comments`, { method: 'POST', body: { body: `${text}\n\n${marker(pr.head.sha)}` } });
}

async function decide(pr) {
  const files = await all(`/repos/${REPO}/pulls/${pr.number}/files`);
  if (!files.length) return { wait: 'it changes nothing' };
  if (files.length > MAX_FILES) return { wait: `it changes more than ${MAX_FILES} files` };
  const changed = [];
  for (const f of files) {
    for (const n of [f.filename, f.previous_filename].filter(Boolean)) {
      if (!CONTENT.test(n) || n.includes('..')) return { wait: `${n} is outside skills/<you>/ and profiles/<you>/` };
      changed.push(n);
    }
  }
  reset();
  for (const f of files) {
    if (f.previous_filename) fs.rmSync(path.join(ROOT, f.previous_filename), { force: true });
    const dest = path.join(ROOT, f.filename);
    if (f.status === 'removed') { fs.rmSync(dest, { force: true }); continue; }
    const meta = await gh(`/repos/${pr.head.repo.full_name}/contents/${f.filename.split('/').map(encodeURIComponent).join('/')}?ref=${pr.head.sha}`);
    if (meta?.type !== 'file') return { wait: `${f.filename} is not a plain file` };
    if (meta.size > MAX_BYTES) return { fail: `${f.filename} is over ${MAX_BYTES / 1024} KB` };
    const res = await gh(`/repos/${pr.head.repo.full_name}/contents/${f.filename.split('/').map(encodeURIComponent).join('/')}?ref=${pr.head.sha}`, { raw: true });
    if (!res.ok) return { fail: `could not read ${f.filename}` };
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, Buffer.from(await res.arrayBuffer()));
  }
  const run = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'validate.mjs')], {
    cwd: ROOT, encoding: 'utf8',
    env: { ...process.env, CATALOG_AUTHOR: pr.user.login, CATALOG_CHANGED: changed.join('\n') },
  });
  reset();
  if (run.status !== 0) return { fail: (run.stdout + run.stderr).split('\n').filter((l) => /^error/.test(l)).slice(0, 30).join('\n') || 'the checks failed' };
  return { merge: true };
}

let merged = 0;
const prs = (await all(`/repos/${REPO}/pulls?state=open`)).filter((p) => !p.draft && p.base.ref === 'main');
console.log(`${prs.length} open pull request(s)`);
for (const pr of prs) {
  let d;
  try { d = await decide(pr); } catch (err) { reset(); console.log(`#${pr.number}: ${err.message}`); continue; }
  console.log(`#${pr.number} by @${pr.user.login}: ${d.merge ? 'merge' : d.wait ? `waits (${d.wait})` : `fails (${d.fail.split('\n')[0]})`}`);
  if (d.wait) { await say(pr, `This one waits for a maintainer: ${d.wait}.\n\nPull requests that only touch \`skills/<you>/\` or \`profiles/<you>/\` merge themselves when every check passes.`); continue; }
  if (d.fail) { await say(pr, `A check failed, so this did not merge. Fix these and push again:\n\n\`\`\`\n${d.fail}\n\`\`\``); continue; }
  if (DRY) continue;
  try {
    await gh(`/repos/${REPO}/pulls/${pr.number}/merge`, { method: 'PUT', body: { sha: pr.head.sha, merge_method: 'squash' } });
    merged += 1;
    await say(pr, 'Every check passed. Merged and publishing: it is in the catalog within a few minutes. https://useloop.sh/catalog');
  } catch (err) {
    console.log(`#${pr.number}: merge failed: ${err.message}`);
    await say(pr, 'Every check passed, but GitHub could not merge it (most likely a conflict with main). Update the branch and it merges on the next pass.');
  }
}
if (merged && !DRY) {
  await gh(`/repos/${REPO}/actions/workflows/publish.yml/dispatches`, { method: 'POST', body: { ref: 'main' } });
  console.log(`merged ${merged}, publishing`);
}
