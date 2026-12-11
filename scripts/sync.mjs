#!/usr/bin/env node
// Tarik repo bertopik agent-skill dari GitHub, simpan yang belum dikurasi.
// Jalankan: node scripts/sync.mjs   (opsional: GITHUB_TOKEN=... untuk kuota lebih besar)

import { readFile, writeFile } from 'node:fs/promises';
import { excerpt, platformsFor, tagsFor } from './lib/enrich.mjs';

const SEARCH = 'https://api.github.com/search/repositories?q=topic:agent-skill&sort=updated&order=desc&per_page=20';
const curatedUrl = new URL('../data/curated.json', import.meta.url);
const discoveredUrl = new URL('../data/discovered.json', import.meta.url);
const seenUrl = new URL('../data/seen.json', import.meta.url);

const headers = {
  accept: 'application/vnd.github+json',
  'x-github-api-version': '2022-11-28',
  'user-agent': 'skill-catalog-sync',
};
if (process.env.GITHUB_TOKEN) headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`;

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

async function readArray(url) {
  const raw = await readFile(url, 'utf8').catch(() => '[]');
  const value = JSON.parse(raw);
  if (!Array.isArray(value)) throw new Error(`${url.pathname} bukan array JSON`);
  return value;
}

async function api(path) {
  const res = await fetch(path.startsWith('http') ? path : `https://api.github.com${path}`, { headers });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} ${path}`);
  return res.json();
}

const curated = await readArray(curatedUrl);
const curatedRepos = new Set(curated.map((item) => item.repo));
const seen = new Set(await readArray(seenUrl));
const discovered = await readArray(discoveredUrl);
const byRepo = new Map(discovered.filter((item) => item.repo).map((item) => [item.repo, item]));

const found = await api(SEARCH);
const fresh = [];
for (const repo of found.items ?? []) {
  seen.add(repo.full_name);
  if (curatedRepos.has(repo.full_name)) continue;

  const platforms = platformsFor({ text: `${repo.name} ${repo.description ?? ''} ${(repo.topics ?? []).join(' ')}` });
  const tags = tagsFor({ kind: 'skill', text: repo.description ?? '', topics: repo.topics ?? [], platforms });

  const entry = {
    id: slug(repo.full_name),
    repo: repo.full_name,
    name: repo.name,
    summary: repo.description ?? '',
    stars: repo.stargazers_count,
    updated_at: repo.updated_at,
    topics: repo.topics ?? [],
    language: repo.language ?? '',
    platforms,
    tags,
    has_skill_md: false,
    readme_excerpt: '',
  };

  const skill = await api(`/repos/${repo.full_name}/contents/SKILL.md`).catch(() => null);
  entry.has_skill_md = Boolean(skill?.download_url);

  const readme = await api(`/repos/${repo.full_name}/readme`).catch(() => null);
  if (readme?.content) entry.readme_excerpt = excerpt(Buffer.from(readme.content, 'base64').toString('utf8'));

  byRepo.set(entry.repo, entry);
  fresh.push(entry);
}

const out = [...byRepo.values()].sort((a, b) => (b.updated_at ?? '').localeCompare(a.updated_at ?? ''));
await writeFile(discoveredUrl, `${JSON.stringify(out, null, 2)}\n`);
await writeFile(seenUrl, `${JSON.stringify([...seen].sort(), null, 2)}\n`);
console.log(`discovered: ${fresh.length} baru, ${out.length} total. seen: ${seen.size}. kurasi tidak disentuh: ${curated.length}.`);
