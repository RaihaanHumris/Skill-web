#!/usr/bin/env node
// Isi katalog dengan repo GitHub yang benar-benar ada.
// Aturan: setiap item diverifikasi GET https://api.github.com/repos/{owner}/{repo}
// (HTTP 200 dan archived === false). Gagal atau 404 berarti dilewati, tanpa pengecualian.

import { readFile, writeFile } from 'node:fs/promises';
import matter from 'gray-matter';
import { catalogItemSchema } from '../src/lib/schemas.ts';
import {
  collectionFor,
  createClient,
  excerpt,
  installFromManifests,
  platformsFor,
  rawUrl,
  slug,
  tagsFor,
} from './lib/enrich.mjs';

const TARGET = { skill: 100, library: 100 };

const SKILL_QUERIES = [
  'topic:agent-skill',
  'topic:cursor-rules',
  'topic:claude-skill',
  'topic:ai-skills',
  'topic:cline-rules',
];

// Kandidat pustaka: nama repo nyata + petunjuk platform/tag.
// Semua tetap harus lolos verifikasi API; yang 404 otomatis dibuang.
const LIBRARIES = [
  ['tailwindlabs/tailwindcss', 'web', ['styling', 'ui']],
  ['tailwindlabs/headlessui', 'web', ['ui', 'a11y']],
  ['radix-ui/primitives', 'web', ['ui', 'a11y']],
  ['shadcn-ui/ui', 'web', ['ui']],
  ['chakra-ui/chakra-ui', 'web', ['ui']],
  ['mui/material-ui', 'web', ['ui']],
  ['ant-design/ant-design', 'web', ['ui']],
  ['mantinedev/mantine', 'web', ['ui']],
  ['grommet/grommet', 'web', ['ui', 'a11y']],
  ['primer/react', 'web', ['ui']],
  ['carbon-design-system/carbon', 'web', ['ui']],
  ['adobe/react-spectrum', 'web', ['ui', 'a11y']],
  ['nextui-org/nextui', 'web', ['ui']],
  ['saadeghi/daisyui', 'web', ['ui', 'styling']],
  ['themesberg/flowbite', 'web', ['ui']],
  ['tremorlabs/tremor', 'web', ['ui', 'charts']],
  ['argyleink/open-props', 'web', ['styling']],
  ['twbs/bootstrap', 'web', ['ui']],
  ['jgthms/bulma', 'web', ['ui']],
  ['picocss/pico', 'web', ['ui']],
  ['animate-css/animate.css', 'web', ['animation']],
  ['IanLunn/Hover', 'web', ['animation']],
  ['emotion-js/emotion', 'web', ['styling']],
  ['styled-components/styled-components', 'web', ['styling']],
  ['postcss/postcss', 'web', ['styling', 'build']],
  ['sass/dart-sass', 'web', ['styling']],
  ['ariakit/ariakit', 'web', ['ui', 'a11y']],
  ['downshift-js/downshift', 'web', ['ui', 'a11y']],
  ['focus-trap/focus-trap', 'web', ['a11y']],
  ['dequelabs/axe-core', 'web', ['a11y', 'testing']],
  ['jsx-eslint/eslint-plugin-jsx-a11y', 'web', ['a11y', 'testing']],
  ['pa11y/pa11y', 'web', ['a11y', 'testing']],
  ['alphagov/accessible-autocomplete', 'web', ['a11y', 'forms']],
  ['alphagov/govuk-frontend', 'web', ['ui', 'a11y']],
  ['uswds/uswds', 'web', ['ui', 'a11y']],
  ['lucide-icons/lucide', 'web', ['icons']],
  ['tabler/tabler-icons', 'web', ['icons']],
  ['feathericons/feather', 'web', ['icons']],
  ['FortAwesome/Font-Awesome', 'web', ['icons']],
  ['remixicon/remixicon', 'web', ['icons']],
  ['simple-icons/simple-icons', 'web', ['icons']],
  ['tailwindlabs/heroicons', 'web', ['icons']],
  ['ionic-team/ionicons', 'web', ['icons']],
  ['phosphor-icons/web', 'web', ['icons']],
  ['chartjs/Chart.js', 'web', ['charts']],
  ['recharts/recharts', 'web', ['charts']],
  ['d3/d3', 'web', ['charts']],
  ['apache/echarts', 'web', ['charts']],
  ['plotly/plotly.js', 'web', ['charts']],
  ['highcharts/highcharts', 'web', ['charts']],
  ['airbnb/visx', 'web', ['charts']],
  ['plouc/nivo', 'web', ['charts']],
  ['leeoniya/uPlot', 'web', ['charts']],
  ['observablehq/plot', 'web', ['charts']],
  ['apexcharts/apexcharts.js', 'web', ['charts']],
  ['motiondivision/motion', 'web', ['animation']],
  ['greensock/GSAP', 'web', ['animation']],
  ['juliangarnier/anime', 'web', ['animation']],
  ['airbnb/lottie-web', 'web', ['animation']],
  ['mojs/mojs', 'web', ['animation']],
  ['mrdoob/three.js', 'web', ['animation']],
  ['pmndrs/react-three-fiber', 'web', ['animation']],
  ['pmndrs/drei', 'web', ['animation']],
  ['pmndrs/zustand', 'web', ['state']],
  ['reduxjs/redux-toolkit', 'web', ['state']],
  ['mobxjs/mobx', 'web', ['state']],
  ['pmndrs/jotai', 'web', ['state']],
  ['statelyai/xstate', 'web', ['state']],
  ['TanStack/query', 'web', ['state']],
  ['TanStack/table', 'web', ['ui']],
  ['immerjs/immer', 'web', ['state']],
  ['nanostores/nanostores', 'web', ['state']],
  ['preactjs/signals', 'web', ['state']],
  ['effector/effector', 'web', ['state']],
  ['react-hook-form/react-hook-form', 'web', ['forms']],
  ['jaredpalmer/formik', 'web', ['forms']],
  ['colinhacks/zod', 'web', ['forms']],
  ['jquense/yup', 'web', ['forms']],
  ['fabian-hiller/valibot', 'web', ['forms']],
  ['facebook/react', 'web', ['ui']],
  ['vuejs/core', 'web', ['ui']],
  ['sveltejs/svelte', 'web', ['ui']],
  ['solidjs/solid', 'web', ['ui']],
  ['withastro/astro', 'web', ['build']],
  ['vercel/next.js', 'web', ['build']],
  ['nuxt/nuxt', 'web', ['build']],
  ['vitejs/vite', 'web', ['build']],
  ['storybookjs/storybook', 'web', ['ui', 'testing']],
  ['vitest-dev/vitest', 'web', ['testing']],
  ['jestjs/jest', 'web', ['testing']],
  ['microsoft/playwright', 'web', ['testing']],
  ['cypress-io/cypress', 'web', ['testing']],
  ['testing-library/react-testing-library', 'web', ['testing']],
  ['prettier/prettier', 'web', ['docs']],
  ['eslint/eslint', 'web', ['testing']],
  ['biomejs/biome', 'web', ['build']],
  ['stylelint/stylelint', 'web', ['styling']],
  ['mdx-js/mdx', 'web', ['docs']],
  ['remarkjs/remark', 'web', ['docs']],
  ['facebook/docusaurus', 'web', ['docs']],
  ['vuejs/vitepress', 'web', ['docs']],
  ['withastro/starlight', 'web', ['docs']],
  ['mkdocs/mkdocs', 'web', ['docs']],
  ['shuding/nextra', 'web', ['docs']],
  ['docsifyjs/docsify', 'web', ['docs']],
  ['lodash/lodash', 'web', ['build']],
  ['date-fns/date-fns', 'web', ['build']],
  ['iamkun/dayjs', 'web', ['build']],
  ['validatorjs/validator.js', 'web', ['forms']],
  ['ai/nanoid', 'web', ['build']],
  ['uuidjs/uuid', 'web', ['build']],
  ['axios/axios', 'web', ['build']],
  ['sindresorhus/ky', 'web', ['build']],
  ['unjs/ofetch', 'web', ['build']],
  ['socketio/socket.io', 'web', ['build']],
  ['vercel/ai', 'web', ['build']],
  ['langchain-ai/langchainjs', 'web', ['build']],
  ['openai/openai-node', 'web', ['build']],
  ['facebook/react-native', 'mobile', ['react-native']],
  ['expo/expo', 'mobile', ['expo']],
  ['software-mansion/react-native-reanimated', 'mobile', ['react-native', 'animation']],
  ['software-mansion/react-native-gesture-handler', 'mobile', ['react-native']],
  ['software-mansion/react-native-screens', 'mobile', ['react-native']],
  ['software-mansion/react-native-svg', 'mobile', ['react-native']],
  ['software-mansion/react-native-skia', 'mobile', ['react-native']],
  ['callstack/react-native-paper', 'mobile', ['react-native', 'ui']],
  ['react-native-elements/react-native-elements', 'mobile', ['react-native', 'ui']],
  ['react-navigation/react-navigation', 'mobile', ['react-native']],
  ['wix/react-native-navigation', 'mobile', ['react-native']],
  ['Shopify/flash-list', 'mobile', ['react-native']],
  ['oblador/react-native-vector-icons', 'mobile', ['react-native', 'icons']],
  ['th3rdwave/react-native-safe-area-context', 'mobile', ['react-native']],
  ['react-native-async-storage/async-storage', 'mobile', ['react-native', 'state']],
  ['react-native-maps/react-native-maps', 'mobile', ['react-native']],
  ['zoontek/react-native-bootsplash', 'mobile', ['react-native']],
  ['DylanVann/react-native-fast-image', 'mobile', ['react-native']],
  ['gorhom/react-native-bottom-sheet', 'mobile', ['react-native', 'ui']],
  ['invertase/react-native-firebase', 'mobile', ['react-native']],
  ['react-native-device-info/react-native-device-info', 'mobile', ['react-native']],
  ['necolas/react-native-web', 'mobile', ['react-native', 'web']],
  ['callstack/react-native-testing-library', 'mobile', ['react-native', 'testing']],
  ['kristerkari/react-native-svg-transformer', 'mobile', ['react-native']],
  ['react-native-community/cli', 'mobile', ['react-native', 'build']],
  ['react-native-community/netinfo', 'mobile', ['react-native']],
  ['satya164/react-native-tab-view', 'mobile', ['react-native', 'ui']],
  ['akveo/react-native-ui-kitten', 'mobile', ['react-native', 'ui']],
  ['flutter/flutter', 'mobile', ['flutter']],
  ['flutter/packages', 'mobile', ['flutter']],
  ['rrousselGit/riverpod', 'mobile', ['flutter', 'state']],
  ['rrousselGit/provider', 'mobile', ['flutter', 'state']],
  ['bloclibrary/bloc', 'mobile', ['flutter', 'state']],
  ['jonataslaw/getx', 'mobile', ['flutter', 'state']],
  ['flame-engine/flame', 'mobile', ['flutter', 'animation']],
  ['syncfusion/flutter-widgets', 'mobile', ['flutter', 'ui']],
  ['mitesh77/Best-Flutter-UI-Templates', 'mobile', ['flutter', 'ui']],
  ['ionic-team/ionic-framework', 'mobile', ['mobile', 'ui']],
  ['ionic-team/capacitor', 'mobile', ['mobile', 'build']],
  ['apache/cordova', 'mobile', ['mobile', 'build']],
];

const curatedUrl = new URL('../data/curated.json', import.meta.url);
const cacheUrl = new URL('../data/seed-cache.json', import.meta.url);
const reportUrl = new URL('../data/seed-report.json', import.meta.url);

const readJson = async (url, fallback) => {
  const raw = await readFile(url, 'utf8').catch(() => null);
  return raw === null ? fallback : JSON.parse(raw);
};

const client = createClient();
const curated = await readJson(curatedUrl, []);
const cache = await readJson(cacheUrl, { repos: {} });
cache.repos ??= {};

const existingRepos = new Set(curated.map((item) => item.repo.toLowerCase()));
const knownIds = new Set(curated.map((item) => item.id));
const skipped = [];

const pick = (repo) => ({
  name: repo.name,
  description: repo.description ?? '',
  topics: repo.topics ?? [],
  language: repo.language ?? '',
  stars: repo.stargazers_count ?? 0,
  updated_at: repo.updated_at ?? '',
  archived: Boolean(repo.archived),
});

async function verify(repo) {
  const cached = cache.repos[repo];
  if (cached?.ok && !cached.data?.archived) return cached;
  const res = await client.json(`https://api.github.com/repos/${repo}`);
  const full = res.ok ? { ...pick(res.body), full_name: res.body.full_name } : null;
  const entry = res.ok
    ? { ok: true, status: res.status, via: 'repos-api', data: full }
    : { ok: false, status: res.status, via: 'repos-api' };
  cache.repos[repo] = entry;
  return entry;
}

const rawText = async (repo, file) => {
  const res = await fetch(rawUrl(repo, file), { headers: { 'user-agent': 'skill-catalog-seed' } });
  return res.ok ? res.text() : '';
};

const jsonAt = async (repo, file) => {
  const text = await rawText(repo, file);
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

const yamlName = (text) => /^\s*name:\s*["']?([^"'\n]+)["']?\s*$/m.exec(text ?? '')?.[1]?.trim() ?? '';

function makeItem({ repo, kind, platforms, tags, name, summary, install, data }) {
  return {
    id: slug(repo),
    repo,
    name,
    kind,
    status: 'auto',
    collection: collectionFor({ kind, tags, platforms }),
    summary,
    trigger: `Dipakai saat proyek butuh ${tags.slice(0, 3).join(', ')} di ${platforms.join(' dan ')} dan repo ini jadi rujukan pasangnya.`,
    before: 'Memasang dari ingatan tanpa membuka repo-nya.',
    after: `Alamat dan perintah pasang diambil dari GitHub API (${repo}); kalau perintah tidak eksplisit, tulis "Lihat README".`,
    manual_fix: 'Belum diuji manual. Cocokkan versi di manifest proyek sebelum dipakai.',
    install,
    stars: data.stars,
    updated_at: data.updated_at,
    tags,
    platforms,
  };
}

let stop = false;

async function collectSkills(needed) {
  const added = [];
  const candidates = [];
  const seen = new Set();
  for (const query of SKILL_QUERIES) {
    const url = `https://api.github.com/search/repositories?q=${encodeURIComponent(query)}&sort=stars&order=desc&per_page=100`;
    const res = await client.json(url).catch((err) => {
      if (err.rateLimited) stop = true;
      return { ok: false, status: 0, body: null };
    });
    if (stop) break;
    for (const repo of res.body?.items ?? []) {
      if (repo.archived) continue;
      if (existingRepos.has(repo.full_name.toLowerCase()) || seen.has(repo.full_name)) continue;
      seen.add(repo.full_name);
      candidates.push({ ...pick(repo), full_name: repo.full_name });
    }
  }
  console.log(`skill: ${candidates.length} kandidat dari ${SKILL_QUERIES.length} query`);

  if (candidates.length > 0) stop = false;
  for (const data of candidates) {
    if (added.length >= needed || stop) break;
    let entry;
    try {
      entry = await verify(data.full_name);
    } catch (err) {
      if (err.rateLimited) {
        stop = true;
        break;
      }
      throw err;
    }
    if (!entry.ok || entry.data?.archived) {
      skipped.push({ repo: data.full_name, kind: 'skill', reason: `verifikasi ${entry.status}` });
      continue;
    }
    const repo = entry.data;
    const skillMd = await rawText(repo.full_name, 'SKILL.md');
    let frontmatter = {};
    let body = skillMd;
    if (skillMd) {
      try {
        const parsed = matter(skillMd);
        frontmatter = parsed.data ?? {};
        body = parsed.content;
      } catch {
        frontmatter = {};
      }
    } else {
      body = await rawText(repo.full_name, 'README.md');
    }

    const platforms = platformsFor({ text: `${repo.name} ${repo.description} ${repo.topics.join(' ')}` });
    const tags = tagsFor({
      kind: 'skill',
      text: `${repo.description} ${body.slice(0, 2000)}`,
      topics: repo.topics,
      platforms,
    });
    const summary =
      String(frontmatter.description ?? '').trim() ||
      repo.description ||
      excerpt(body) ||
      `${repo.full_name} di GitHub`;
    const item = makeItem({
      repo: repo.full_name,
      kind: 'skill',
      platforms,
      tags,
      name: String(frontmatter.name ?? repo.name),
      summary: summary.slice(0, 240),
      install: frontmatter.install ? String(frontmatter.install) : 'Lihat README',
      data: repo,
    });
    if (knownIds.has(item.id)) continue;
    const parsed = catalogItemSchema.safeParse(item);
    if (!parsed.success) {
      skipped.push({ repo: repo.full_name, kind: 'skill', reason: `skema: ${parsed.error.issues[0].message}` });
      continue;
    }
    knownIds.add(item.id);
    added.push(item);
    if (added.length % 10 === 0) {
      console.log(`  skill ${added.length}/${needed} (${repo.full_name})`);
      await writeFile(cacheUrl, `${JSON.stringify(cache, null, 2)}
`);
    }
  }
  return added;
}

async function collectLibraries(needed) {
  const added = [];
  for (const [repo, hint, tagHints] of LIBRARIES) {
    if (added.length >= needed || stop) break;
    if (existingRepos.has(repo.toLowerCase())) continue;
    let entry;
    try {
      entry = await verify(repo);
    } catch (err) {
      if (err.rateLimited) {
        stop = true;
        break;
      }
      throw err;
    }
    if (!entry.ok || entry.data?.archived) {
      skipped.push({ repo, kind: 'library', reason: `verifikasi ${entry.status}` });
      continue;
    }
    const data = entry.data;
    const [pkg, pubspecRaw, readme] = await Promise.all([
      jsonAt(data.full_name, 'package.json'),
      rawText(data.full_name, 'pubspec.yaml'),
      rawText(data.full_name, 'README.md'),
    ]);
    const pubspec = pubspecRaw ? { name: yamlName(pubspecRaw) } : null;
    const platforms = platformsFor({ text: `${data.name} ${data.description}`, hints: [hint] });
    const tags = tagsFor({
      kind: 'library',
      text: `${data.description} ${readme.slice(0, 1500)}`,
      topics: data.topics,
      hints: tagHints,
      platforms,
    });
    const item = makeItem({
      repo: data.full_name,
      kind: 'library',
      platforms,
      tags,
      name: data.name,
      summary: (data.description || excerpt(readme) || `${data.full_name} di GitHub`).slice(0, 240),
      install: installFromManifests({ pkg, pubspec }),
      data,
    });
    if (knownIds.has(item.id)) continue;
    const parsed = catalogItemSchema.safeParse(item);
    if (!parsed.success) {
      skipped.push({ repo: data.full_name, kind: 'library', reason: `skema: ${parsed.error.issues[0].message}` });
      continue;
    }
    knownIds.add(item.id);
    added.push(item);
    if (added.length % 10 === 0) await writeFile(cacheUrl, `${JSON.stringify(cache, null, 2)}\n`);
  }
  return added;
}

const countKind = (kind) => curated.filter((item) => item.kind === kind).length;

const addedLibraries = await collectLibraries(Math.max(0, TARGET.library - countKind('library')));
const addedSkills = await collectSkills(Math.max(0, TARGET.skill - countKind('skill')));

const merged = catalogItemSchema.array().parse([...curated, ...addedLibraries, ...addedSkills]);
await writeFile(curatedUrl, `${JSON.stringify(merged, null, 2)}\n`);
await writeFile(cacheUrl, `${JSON.stringify(cache, null, 2)}\n`);

const tally = (field) => {
  const out = {};
  for (const item of merged) {
    const values = field === 'tags' ? item.tags ?? [] : [item[field]];
    for (const value of values) out[value] = (out[value] ?? 0) + 1;
  }
  return Object.fromEntries(Object.entries(out).sort((a, b) => b[1] - a[1]));
};

await writeFile(
  reportUrl,
  `${JSON.stringify(
    {
      generated_at: new Date().toISOString(),
      total: merged.length,
      kind: tally('kind'),
      status: tally('status'),
      collections: tally('collection'),
      tags: tally('tags'),
      added: { library: addedLibraries.length, skill: addedSkills.length },
      skipped,
      api_calls: client.calls(),
      rate_limited_stop: stop,
    },
    null,
    2,
  )}\n`,
);

console.log(
  `katalog ${merged.length} item (${merged.filter((i)=>i.kind==='skill').length} skill, ${merged.filter((i)=>i.kind==='library').length} pustaka). ` +
    `baru: ${addedLibraries.length} pustaka, ${addedSkills.length} skill. ` +
    `dilewati: ${skipped.length}. panggilan API: ${client.calls()}${stop ? ' (berhenti karena kuota)' : ''}`,
);
