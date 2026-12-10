// Checks every file in the catalog. Exit code 1 on any error. Run: npm run validate
// Set CATALOG_AUTHOR (the PR author's GitHub username) to also check that people only touch their own folders.
import fs from 'node:fs';
import path from 'node:path';
import Ajv from 'ajv/dist/2020.js';
import { ROOT, loadCatalog, parseRequires } from './load.mjs';

const errors = [];
const warnings = [];
const err = (file, msg) => errors.push(`${file}: ${msg}`);
const warn = (file, msg) => warnings.push(`${file}: ${msg}`);

const ajv = new Ajv({ allErrors: true, strict: false });
const schema = (n) => ajv.compile(JSON.parse(fs.readFileSync(path.join(ROOT, 'schema', `${n}.schema.json`), 'utf8')));
const check = (validate, { file, data }) => {
  if (!validate(data)) for (const e of validate.errors) err(file, `${e.instancePath || '(root)'} ${e.message}${e.params?.allowedValue !== undefined ? ` (${JSON.stringify(e.params.allowedValue)})` : ''}`);
};

const c = loadCatalog();
const vShelves = schema('shelves'), vProvider = schema('provider'), vApp = schema('app'), vProfile = schema('profile');
check(vShelves, c.shelves);
const shelfIds = new Set(c.shelves.data.shelves.map((s) => s.id));

// Providers
const providers = new Map();
for (const p of c.providers) {
  check(vProvider, p);
  if (path.basename(p.file, '.json') !== p.data.id) err(p.file, `file name must be ${p.data.id}.json`);
  if (providers.has(p.data.id)) err(p.file, `duplicate provider id ${p.data.id}`);
  providers.set(p.data.id, p.data);
}

// Apps
const apps = new Map();
const capabilityApps = new Map();
for (const a of c.apps) {
  check(vApp, a);
  const d = a.data;
  if (path.basename(a.file, '.json') !== d.id) err(a.file, `file name must be ${d.id}.json`);
  if (apps.has(d.id)) err(a.file, `duplicate app id ${d.id}`);
  apps.set(d.id, d);
  if (d.shelf && !shelfIds.has(d.shelf)) err(a.file, `unknown shelf "${d.shelf}"`);
  if (d.logo?.startsWith('logos/') && !fs.existsSync(path.join(ROOT, d.logo))) err(a.file, `logo file ${d.logo} is missing`);
  const seen = new Set();
  for (const [i, w] of (d.ways || []).entries()) {
    const p = providers.get(w.provider);
    const at = `ways[${i}]`;
    if (!p) { err(a.file, `${at}: unknown provider "${w.provider}"`); continue; }
    const key = `${w.provider}:${w.app || w.remote?.url || w.registryName || ''}`;
    if (seen.has(key)) err(a.file, `${at}: the same way is listed twice`);
    seen.add(key);
    if (p.kind === 'hub' && !w.app) err(a.file, `${at}: a ${p.name} way needs "app" (the app's id inside ${p.name})`);
    if (p.kind === 'official' && !w.remote && !w.registryName) err(a.file, `${at}: an official way needs "remote" or "registryName"`);
    if (p.kind !== 'official' && w.remote) err(a.file, `${at}: only official ways carry a server address`);
  }
  for (const cap of d.capabilities || []) {
    if (!capabilityApps.has(cap)) capabilityApps.set(cap, []);
    capabilityApps.get(cap).push(d.id);
  }
}

// Skills: Agent Skills spec (agentskills.io/specification) + Loop's metadata keys.
const NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const skills = new Map();
for (const s of c.skills) {
  if (s.error) { err(s.file, s.error); continue; }
  if (s.depth !== 4) { err(s.file, 'skills live at skills/<owner>/<name>/SKILL.md'); continue; }
  const f = s.front;
  if (typeof f.name !== 'string' || !NAME.test(f.name) || f.name.length > 64) err(s.file, 'name: 1-64 lowercase letters, numbers and single hyphens');
  if (f.name !== s.dir) err(s.file, `name "${f.name}" must match its folder "${s.dir}"`);
  if (typeof f.description !== 'string' || !f.description.trim() || f.description.length > 1024) err(s.file, 'description: required, at most 1024 characters');
  if (f.compatibility && String(f.compatibility).length > 500) err(s.file, 'compatibility: at most 500 characters');
  const meta = f.metadata || {};
  if (typeof meta !== 'object' || Array.isArray(meta)) err(s.file, 'metadata must be a map');
  for (const [k, v] of Object.entries(meta)) if (typeof v !== 'string') err(s.file, `metadata.${k} must be a string (quote it)`);
  const shelf = meta['sh.useloop.shelf'];
  if (!shelf) err(s.file, 'metadata."sh.useloop.shelf" is required for the catalog');
  else if (!shelfIds.has(shelf)) err(s.file, `unknown shelf "${shelf}"`);
  for (const r of parseRequires(meta['sh.useloop.requires'])) {
    if (r.kind === 'app' && !apps.has(r.id)) err(s.file, `requires unknown app "${r.id}"`);
    else if (r.kind === 'capability' && !capabilityApps.has(r.id)) (r.optional ? warn : err)(s.file, `no app in the catalog provides "${r.id}" yet`);
    else if (r.kind !== 'app' && r.kind !== 'capability') err(s.file, `requires "${r.raw}": use app:<id> or capability:<name>, add ? for optional`);
  }
  if (Buffer.byteLength(s.raw) > 64 * 1024) err(s.file, 'SKILL.md is over 64 KB; move detail into reference files');
  skills.set(`${s.owner}/${f.name}`, s);
}

// Profiles
for (const p of c.profiles) {
  check(vProfile, p);
  const d = p.data;
  const parts = p.file.split(path.sep);
  if (parts.length !== 3 || parts[1] !== d.owner) err(p.file, `profiles live at profiles/${d.owner}/${d.id}.json`);
  if (path.basename(p.file, '.json') !== d.id) err(p.file, `file name must be ${d.id}.json`);
  if (d.shelf && !shelfIds.has(d.shelf)) err(p.file, `unknown shelf "${d.shelf}"`);
  for (const id of d.apps || []) if (!apps.has(id)) err(p.file, `unknown app "${id}"`);
  for (const id of d.skills || []) if (!skills.has(id)) err(p.file, `unknown skill "${id}"`);
}

// Nothing private may be published. Patterns follow Loop's own profile-export leak scan.
const LEAKS = [
  [/\b(sk|rk|pk)_(live|test)_[A-Za-z0-9]{10,}/, 'a Stripe key'],
  [/\bsk-[A-Za-z0-9_-]{20,}/, 'an API key (sk-...)'],
  [/\bgh[pousr]_[A-Za-z0-9]{20,}/, 'a GitHub token'],
  [/\bxox[abprs]-[A-Za-z0-9-]{10,}/, 'a Slack token'],
  [/\bAKIA[0-9A-Z]{16}\b/, 'an AWS key'],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'a private key'],
  [/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/, 'a JWT'],
  [/\bvault:[a-z0-9_.-]+/i, 'a Vault reference'],
  [/(\/Users\/|\/home\/|C:\\Users\\)[A-Za-z0-9._-]+/, 'a local file path'],
];
for (const file of c.allFiles) {
  if (!/\.(json|md|ya?ml|txt)$/.test(file) || file.includes(`${path.sep}schema${path.sep}`) || file.endsWith(`${path.sep}validate.mjs`)) continue;
  const relFile = path.relative(ROOT, file);
  if (/^(README|SPEC|CONTRIBUTING)\.md$/.test(relFile)) continue;
  const text = fs.readFileSync(file, 'utf8');
  for (const [re, what] of LEAKS) if (re.test(text)) err(relFile, `looks like it contains ${what}. Remove it; the catalog is public.`);
}

// Ownership: a PR may only add or change its author's own folders.
const author = (process.env.CATALOG_AUTHOR || '').toLowerCase();
const changed = (process.env.CATALOG_CHANGED || '').split('\n').filter(Boolean);
const maintainers = (process.env.CATALOG_MAINTAINERS || '').toLowerCase().split(/[\s,]+/).filter(Boolean);
if (author && !maintainers.includes(author)) {
  for (const f of changed) {
    const m = f.match(/^(skills|profiles)\/([^/]+)\//);
    if (m && m[2] !== author) err(f, `@${author} can only change ${m[1]}/${author}/`);
    if (!m && !f.startsWith('skills/') && !f.startsWith('profiles/')) err(f, `only maintainers change ${f.split('/')[0]}/. Open an issue to suggest it.`);
  }
}

for (const w of warnings) console.log(`warn  ${w}`);
for (const e of errors) console.log(`error ${e}`);
console.log(`\n${providers.size} providers, ${apps.size} apps, ${skills.size} skills, ${c.profiles.length} profiles. ${errors.length} errors, ${warnings.length} warnings.`);
process.exit(errors.length ? 1 : 0);
