// Builds dist/catalog.json: one file any client can read. Run after validate.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, loadCatalog, parseRequires } from './load.mjs';

const c = loadCatalog();
const providers = Object.fromEntries(c.providers.map(({ data: { $schema, ...p } }) => [p.id, p]));
const apps = c.apps.map(({ data: { $schema, ...a } }) => ({
  ...a,
  kind: 'app',
  // Each way says what the person needs, so a client can pick the one that asks the least of them.
  ways: a.ways.map((w) => ({ ...w, needs: providers[w.provider].access.auth, billing: providers[w.provider].billing })),
}));
const providersOf = (cap) => apps.filter((a) => a.capabilities.includes(cap)).map((a) => a.id);
const skills = c.skills.map((s) => {
  const m = s.front.metadata || {};
  return {
    kind: 'skill',
    id: `${s.owner}/${s.front.name}`,
    owner: s.owner,
    name: s.front.name,
    description: s.front.description,
    license: s.front.license || null,
    shelf: m['sh.useloop.shelf'],
    version: m['sh.useloop.version'] || '1',
    requires: parseRequires(m['sh.useloop.requires']).map((r) => ({ ...r, ...(r.kind === 'capability' ? { satisfiedBy: providersOf(r.id) } : {}) })),
    path: s.file,
  };
});
const profiles = c.profiles.map(({ data: { $schema, ...p } }) => ({ kind: 'profile', ...p, id: `${p.owner}/${p.id}` }));

const out = {
  format: 'loop-catalog/0.1',
  generatedAt: new Date().toISOString(),
  shelves: c.shelves.data.shelves,
  providers: Object.values(providers),
  apps,
  skills,
  profiles,
};
fs.mkdirSync(path.join(ROOT, 'dist'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'dist', 'catalog.json'), JSON.stringify(out, null, 2) + '\n');
console.log(`dist/catalog.json: ${apps.length} apps, ${skills.length} skills, ${profiles.length} profiles, ${out.providers.length} providers.`);
