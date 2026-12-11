import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  MAX_RACIKAN,
  COLLECTIONS,
  buildCollectionShare,
  buildItemShare,
  buildPrompt,
  conflictGroups,
  parseItemsParam,
  repoUrl,
} from '../src/lib/catalog.ts';
import { catalogSchema } from '../src/lib/schemas.ts';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');
const readJson = async (path) => JSON.parse(await read(path));
const uniq = (list) => new Set(list).size === list.length;

const curated = await readJson('../data/curated.json');
const discovered = await readJson('../data/discovered.json');
const seen = await readJson('../data/seen.json');

assert.ok(Array.isArray(curated) && curated.length > 0, 'curated.json harus array berisi item');
assert.ok(Array.isArray(discovered), 'discovered.json harus array');
assert.ok(Array.isArray(seen), 'seen.json harus array');
assert.ok(uniq(curated.map((item) => item.id)), 'id item harus unik');

const required = ['id', 'repo', 'name', 'kind', 'status', 'collection', 'summary', 'trigger', 'before', 'after', 'manual_fix'];
for (const item of curated) {
  for (const field of required) assert.ok(item[field], `${item.id}: field ${field} kosong`);
  assert.match(item.id, /^[a-z0-9-]+$/, `${item.id}: id bukan slug`);
  assert.match(item.repo, /^[\w.-]+\/[\w.-]+$/, `${item.id}: repo tidak berbentuk owner/name`);
  assert.ok(['skill', 'library'].includes(item.kind), `${item.id}: kind tidak dikenal`);
  assert.ok(['tested', 'auto'].includes(item.status), `${item.id}: status tidak dikenal`);
  assert.ok(COLLECTIONS[item.collection], `${item.id}: koleksi ${item.collection} tidak punya judul`);
}

const sources = ['../src/pages/index.astro', '../src/pages/item/[id].astro', '../src/pages/koleksi/[slug].astro', '../src/lib/catalog.ts'];
for (const path of sources) {
  const text = await read(path);
  assert.ok(!text.includes('github.com{'), `${path}: ada link GitHub tanpa garis miring`);
}

const parsed = catalogSchema.safeParse(curated);
assert.ok(parsed.success, `curated.json gagal validasi zod: ${parsed.success ? '' : parsed.error.issues[0]?.message}`);
for (const item of curated) {
  for (const tag of item.tags ?? []) assert.match(tag, /^[a-z0-9-]+$/, `${item.id}: tag ${tag} tidak baku`);
  for (const platform of item.platforms ?? []) assert.ok(['web', 'mobile'].includes(platform), `${item.id}: platform ${platform}`);
}

assert.equal(repoUrl('owner/name'), 'https://github.com/owner/name');
assert.deepEqual(parseItemsParam('a, b,a, '), ['a', 'b']);
assert.deepEqual(parseItemsParam(null), []);

const pair = curated.filter((item) => item.conflict_group === 'slop-gate');
assert.ok(pair.length > 1);
assert.deepEqual(conflictGroups(pair), ['slop-gate']);
const prompt = buildPrompt(pair);
assert.ok(prompt.includes('slop-gate'), 'prompt harus menyebut grup bentrok');
assert.ok(buildPrompt([]) === '');

const share = buildCollectionShare('ui-anti-ai-slop', pair, 'https://contoh.test/koleksi/ui-anti-ai-slop/', 'https://contoh.test');
assert.ok(share.includes('https://contoh.test/katalog?items='), 'share koleksi harus membawa link racikan');
assert.ok(share.split('skill').length > 1);
assert.equal(MAX_RACIKAN, 3);
assert.ok(buildItemShare(curated[0], 'https://contoh.test/item/x/').includes(repoUrl(curated[0].repo)));

const sync = await read('../scripts/sync.mjs');
assert.ok(sync.includes('https://api.github.com/search/repositories?q=topic:agent-skill&sort=updated&order=desc&per_page=20'));
assert.ok(sync.includes('/contents/SKILL.md'), 'sync harus memanggil contents/SKILL.md');
assert.ok(sync.includes('/readme'), 'sync harus memanggil readme');
assert.ok(sync.includes('curatedRepos'), 'sync harus melewati repo yang sudah dikurasi');

console.log(`PASS ${required.length} field wajib per item, ${curated.length} item, ${discovered.length} hasil sync, ${seen.length} repo terlihat`);
