// Reads the catalog from disk. Pure: no network, no writes.
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';

export const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const rel = (p) => path.relative(ROOT, p);
const readJson = (p) => ({ file: rel(p), data: JSON.parse(fs.readFileSync(p, 'utf8')) });
const list = (dir, test) => (fs.existsSync(dir) ? fs.readdirSync(dir, { recursive: true }).map((f) => path.join(dir, f)).filter(test).sort() : []);

export function parseSkill(file) {
  const raw = fs.readFileSync(file, 'utf8');
  const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!m) return { file: rel(file), raw, error: 'SKILL.md must start with YAML frontmatter between --- lines.' };
  let front;
  try { front = YAML.parse(m[1]) || {}; } catch (e) { return { file: rel(file), raw, error: `Frontmatter is not valid YAML: ${e.message}` }; }
  const parts = rel(file).split(path.sep); // skills/<owner>/<name>/SKILL.md
  return { file: rel(file), raw, front, body: m[2], owner: parts[1], dir: parts[2], depth: parts.length };
}

// "app:github capability:image.generate?" -> [{ kind, id, optional }]
export function parseRequires(s) {
  return String(s || '').split(/[\s,]+/).filter(Boolean).map((tok) => {
    const optional = tok.endsWith('?');
    const [kind, id] = (optional ? tok.slice(0, -1) : tok).split(':');
    return { kind, id, optional, raw: tok };
  });
}

export function loadCatalog() {
  return {
    shelves: readJson(path.join(ROOT, 'shelves.json')),
    providers: list(path.join(ROOT, 'providers'), (f) => f.endsWith('.json')).map(readJson),
    apps: list(path.join(ROOT, 'apps'), (f) => f.endsWith('.json')).map(readJson),
    profiles: list(path.join(ROOT, 'profiles'), (f) => f.endsWith('.json')).map(readJson),
    skills: list(path.join(ROOT, 'skills'), (f) => path.basename(f) === 'SKILL.md').map(parseSkill),
    allFiles: list(ROOT, (f) => !/(^|\/)(node_modules|\.git|dist)(\/|$)/.test(rel(f)) && fs.statSync(f).isFile()),
  };
}
