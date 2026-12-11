#!/usr/bin/env node
// Hanya menulis item setelah endpoint repositori GitHub mengonfirmasi HTTP 200.
import { readFile, writeFile } from 'node:fs/promises';
import matter from 'gray-matter';
import { slug, excerpt, platformsFor, tagsFor, collectionFor } from './lib/enrich.mjs';

const path = new URL('../data/', import.meta.url);
const getArray = async (name) => JSON.parse((await readFile(new URL(name, path), 'utf8').catch(() => '[]')).replace(/^\uFEFF/, ''));
const curated = await getArray('curated.json');
const previous = await getArray('discovered.json');
const known = new Set([...curated, ...previous].map((x) => x.repo));
const headers = { accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28', 'user-agent': 'skill-catalog-seed' };
if (process.env.GITHUB_TOKEN) headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
const topics = ['agent-skill','cursor-rules','claude-skill','ai-skills','windsurf-rules'];
const vocab = ['ui','mobile','web','react-native','expo','flutter','layout','a11y','forms','state','animation','charts','icons','testing','copy','docs','agent-skill'];
const ignored = new Set(['web','mobile','ui','layout','a11y','forms','state','animation','charts','icons','testing','copy','docs','agent-skill','react-native','expo','flutter']);
let rateLimited = false;
async function api(url) { try { const r = await fetch(url, { headers }); if (r.status === 403 || r.status === 429) rateLimited = true; if (!r.ok) return null; return await r.json(); } catch { return null; } }
async function raw(repo, file) { try { const r = await fetch(`https://raw.githubusercontent.com/${repo}/HEAD/${file}`, { headers }); return r.ok ? await r.text() : ''; } catch { return ''; } }
const found = new Map();
for (const topic of topics) {
  const result = await api(`https://api.github.com/search/repositories?q=topic:${topic}&sort=stars&order=desc&per_page=100`);
  for (const repo of result?.items ?? []) if (!known.has(repo.full_name)) found.set(repo.full_name, repo);
}
const rows = new Map(previous.filter(x => x.kind === 'skill' && x.status === 'auto').map(x => [x.repo, x]));
for (const repo of found.values()) {
  if (rows.size >= 100 - curated.filter(x => x.kind === 'skill').length) break;
  const verified = await api(`https://api.github.com/repos/${repo.full_name}`);
  if (!verified || verified.archived) continue;
  let skillText = await raw(repo.full_name, 'SKILL.md');
  let readme = await raw(repo.full_name, 'README.md');
  if (!skillText) {
    const tree = await api(`https://api.github.com/repos/${repo.full_name}/contents`);
    const skillFile = tree?.find?.(x => x.name?.toLowerCase() === 'skill.md');
    if (skillFile?.download_url) { try { skillText = await (await fetch(skillFile.download_url, { headers })).text(); } catch {} }
  }
  if (!readme) continue;
  const front = matter(skillText || readme).data;
  const summary = String(verified.description || excerpt(skillText || readme, 220) || 'Skill agen coding dari repositori GitHub terverifikasi.').slice(0, 280);
  const full = `${repo.name} ${summary} ${verified.topics?.join(' ') ?? ''} ${skillText}`.toLowerCase();
  const mobile = /react.native|expo|flutter|mobile|android|ios/.test(full);
  const platforms = mobile ? ['mobile'] : ['web'];
  let tags = tagsFor({ kind: 'skill', text: full, topics: verified.topics ?? [], platforms }).filter(t => vocab.includes(t));
  if (!tags.includes('agent-skill')) tags.unshift('agent-skill');
  tags = [...new Set(tags)].slice(0, 5);
  const collection = /copy|writing|content/.test(full) ? 'copy-produk' : mobile ? 'mobile-app' : /ui|design|frontend/.test(full) ? 'ui-anti-ai-slop' : 'devtools-ai';
  rows.set(repo.full_name, {
    id: slug(repo.full_name), repo: repo.full_name, name: repo.name, kind: 'skill', status: 'auto', collection,
    summary, trigger: `Saat mengerjakan ${summary.slice(0, 120)}.`, before: 'Kerjakan tugas tanpa panduan khusus.',
    after: `Gunakan instruksi repositori ${repo.full_name} sebagai panduan saat relevan.`,
    manual_fix: 'Baca README dan SKILL.md sumber untuk memastikan instruksi cocok dengan proyek.',
    install: String(front.install || 'Lihat README'), stars: verified.stargazers_count,
    updated_at: verified.updated_at, tags, platforms,
  });
}
const out = [...rows.values()].sort((a,b) => (b.stars ?? 0) - (a.stars ?? 0));
if (out.length) await writeFile(new URL('discovered.json', path), `${JSON.stringify(out, null, 2)}\n`);
console.log(`Verified skill auto: ${out.length}; total skill catalog: ${out.length + curated.filter(x => x.kind === 'skill').length}; curated preserved: ${curated.length}.${rateLimited ? ' GitHub rate limit: seed skipped safely; discovered.json preserved.' : ''}`);
