import curatedJson from '../../data/curated.json';
import discoveredJson from '../../data/discovered.json';

export type Kind = 'skill' | 'library';
export type Status = 'tested' | 'auto';

export interface CatalogItem {
  id: string;
  repo: string;
  name: string;
  kind: Kind;
  status: Status;
  collection: string;
  collections?: string[];
  summary: string;
  trigger: string;
  before: string;
  after: string;
  manual_fix: string;
  conflict_group?: string;
  install?: string;
  stars?: number;
  updated_at?: string;
  tags?: string[];
  platforms?: ('web' | 'mobile')[];
  prompt_rules?: string[];
  avoid_rules?: string[];
  library_hint?: string;
}

export const MAX_RACIKAN = 3;

/**
 * Semua item katalog (kurasi + temuan) dengan bentuk yang seragam.
 * Sebagian item temuan tidak menuliskan `kind`; item seperti itu dianggap skill
 * supaya resep tetap menemukan nama aslinya dan tidak tampil sebagai id mentah.
 */
export function getAllItems(): CatalogItem[] {
  const curated = curatedJson as unknown as CatalogItem[];
  const discovered = discoveredJson as unknown as (Omit<CatalogItem, 'kind'> & { kind?: Kind })[];
  return [
    ...curated,
    ...discovered.map((item) => ({ ...item, kind: item.kind === 'library' ? 'library' : 'skill' }) as CatalogItem),
  ];
}


export const COLLECTIONS: Record<string, { title: string; note: string }> = {
  'ui-anti-ai-slop': {
    title: 'UI anti AI slop',
    note: 'Skill yang menolak pola desain dan komentar hasil generate generik. Dua skill di sini menutupi area yang beririsan, jadi baca pemicunya sebelum memilih.',
  },
  'mobile-app': {
    title: 'Aplikasi mobile',
    note: 'Pustaka dan skill untuk React Native, Expo, dan Flutter.',
  },
  'komponen-aksesibel': {
    title: 'Komponen aksesibel',
    note: 'Komponen UI yang sudah memikirkan fokus, keyboard, dan pembaca layar.',
  },
  'copy-produk': {
    title: 'Copy produk',
    note: 'Skill untuk menulis dan menyunting teks produk.',
  },
  'web-frontend': {
    title: 'Web frontend',
    note: 'Pustaka web: styling, state, form, grafik, dan animasi.',
  },
  'devtools-ai': {
    title: 'Devtools dan agen AI',
    note: 'Alat build, uji, dan skill agen coding.',
  },
  'perlu-dicek': {
    title: 'Perlu dicek',
    note: 'Lolos verifikasi GitHub, tetapi alur pakainya belum diuji manual.',
  },
};

export const TAG_VOCAB = [
  'ui', 'mobile', 'web', 'react-native', 'expo', 'flutter', 'layout', 'a11y',
  'forms', 'state', 'animation', 'charts', 'icons', 'testing', 'copy', 'docs',
  'agent-skill', 'styling', 'build',
] as const;

export const repoUrl = (repo: string) => `https://github.com/${repo}`;

export const itemPath = (id: string) => `/item/${id}/`;

export const collectionPath = (slug: string) => `/koleksi/${slug}/`;

export const collectionTitle = (slug: string) => COLLECTIONS[slug]?.title ?? slug;

export function parseItemsParam(value: string | null | undefined): string[] {
  if (!value) return [];
  return [...new Set(value.split(',').map((id) => id.trim()).filter(Boolean))];
}

export function byId(items: CatalogItem[], ids: string[]): CatalogItem[] {
  return ids.map((id) => items.find((item) => item.id === id)).filter((item): item is CatalogItem => Boolean(item));
}

export type PromptItem = Pick<CatalogItem, 'name' | 'repo' | 'kind' | 'trigger' | 'conflict_group'>;

export function conflictGroups(items: Pick<CatalogItem, 'conflict_group'>[]): string[] {
  const counts = new Map<string, number>();
  for (const item of items) {
    if (!item.conflict_group) continue;
    counts.set(item.conflict_group, (counts.get(item.conflict_group) ?? 0) + 1);
  }
  return [...counts].filter(([, count]) => count > 1).map(([group]) => group);
}

export function buildPrompt(items: PromptItem[]): string {
  if (items.length === 0) return '';
  const lines = items.map((item, index) => {
    const head = `${index + 1}. ${item.name} (${item.kind}, ${item.repo})`;
    return `${head}\n   Picu kalau: ${item.trigger}`;
  });
  const groups = conflictGroups(items);
  const conflict =
    groups.length > 0
      ? `\n\nCatatan: ${groups.join(', ')} dipakai lebih dari satu skill di racikan ini. Jalankan satu per satu, jangan bersamaan.`
      : '';
  return [`Pakai skill agen berikut untuk tugas ini, satu sebagai pemandu utama:`, ...lines].join('\n') + conflict;
}

export function buildItemShare(item: CatalogItem, pageUrl: string): string {
  return [
    `${item.name}: ${item.summary}`,
    `Repo: ${repoUrl(item.repo)}`,
    `Katalog: ${pageUrl}`,
  ].join('\n');
}

export function buildCollectionShare(
  slug: string,
  items: CatalogItem[],
  pageUrl: string,
  origin = '',
  title = collectionTitle(slug),
): string {
  const builderIds = items.filter((item) => item.kind === 'skill').slice(0, MAX_RACIKAN).map((item) => item.id);
  const list = items.map((item) => `- ${item.name} (${item.kind}): ${item.summary}`);
  const builder = builderIds.length > 0 ? `\nRacikan siap dibuka: ${origin}/katalog?items=${builderIds.join(',')}` : '';
  return [`Koleksi ${title}, ${items.length} item:`, ...list].join('\n') + builder + `\n\n${pageUrl}`;
}

export interface PromptOptions {
  goal?: string;
  target?: string;
  stack?: string;
}

export function buildSkillBlock(items: PromptItem[]): string {
  if (items.length === 0) return '';
  const lines = items.map((item, index) => {
    return `${index + 1}. ${item.name} (${item.kind}, ${item.repo})\n   Picu kalau: ${item.trigger}`;
  });
  const groups = conflictGroups(items);
  const conflict =
    groups.length > 0
      ? `\n\nCatatan: ${groups.join(', ')} dipakai lebih dari satu skill di racikan ini. Jalankan satu per satu, jangan bersamaan.`
      : '';
  return ['Pakai skill agen berikut, satu sebagai pemandu utama:', ...lines].join('\n') + conflict;
}

export function buildCombinedPrompt(items: PromptItem[], opts: PromptOptions = {}): string {
  const block = buildSkillBlock(items);
  if (!block) return '';
  const meta: string[] = [];
  if (opts.goal?.trim()) meta.push(`Tujuan: ${opts.goal.trim()}`);
  if (opts.target?.trim()) meta.push(`Target: ${opts.target.trim()}`);
  if (opts.stack?.trim()) meta.push(`Stack: ${opts.stack.trim()}`);
  return meta.length > 0 ? `${meta.join('\n')}\n\n${block}` : block;
}

/* ---------- Ekspor ke editor / agen ---------- */

export type AgentTarget = 'hermes' | 'claude' | 'cursor';

export const AGENT_TARGETS: { id: AgentTarget; label: string }[] = [
  { id: 'hermes', label: 'Hermes Agent' },
  { id: 'claude', label: 'Claude Code' },
  { id: 'cursor', label: 'Cursor' },
];

export interface ExportContext {
  goal?: string;
  audience?: string;
  stack?: string;
}

export type ExportItem = CatalogItem;

const autoWarning = (items: ExportItem[]): string => {
  const names = items.filter((item) => item.status === 'auto').map((item) => item.name);
  return names.length > 0
    ? `PERINGATAN: item berstatus SYNC (belum diaudit manual): ${names.join(', ')}. Tinjau isinya sebelum dipakai.`
    : '';
};

const contextLines = (ctx: ExportContext): string[] => {
  const lines: string[] = [];
  if (ctx.goal?.trim()) lines.push(`Tujuan: ${ctx.goal.trim()}`);
  if (ctx.audience?.trim()) lines.push(`Target: ${ctx.audience.trim()}`);
  if (ctx.stack?.trim()) lines.push(`Stack: ${ctx.stack.trim()}`);
  return lines;
};

const rulesOf = (item: ExportItem): string[] =>
  item.prompt_rules?.length ? item.prompt_rules : [`Pakai saat: ${item.trigger}`];

const avoidOf = (item: ExportItem): string[] => item.avoid_rules ?? [];

const hintOf = (item: ExportItem): string => item.library_hint?.trim() || item.summary;

const slugify = (value: string): string =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);

/** Teks siap simpan untuk file `.cursorrules`. */
export function buildCursorRules(items: ExportItem[], ctx: ExportContext = {}): string {
  if (items.length === 0) return '';
  const warning = autoWarning(items);
  const out: string[] = ['# Aturan project, dibuat dari Skill Catalog', '# https://github.com/RaihaanHumris'];
  if (warning) out.push(`# ${warning}`);

  out.push('', '## Konteks project');
  const context = contextLines(ctx);
  out.push(...(context.length > 0 ? context : ['Tujuan: (belum diisi)', 'Target: (belum diisi)', 'Stack: (belum diisi)']));

  out.push('', '## Aturan aktif');
  for (const item of items) {
    out.push('', `### ${item.name} (${item.repo})`);
    out.push(...rulesOf(item).map((rule) => `- ${rule}`));
  }

  out.push('', '## Hindari');
  const avoids = items.flatMap((item) => avoidOf(item).map((rule) => `- ${rule} (${item.name})`));
  out.push(...(avoids.length > 0 ? avoids : ['- (belum ada larangan eksplisit di item terpilih)']));

  out.push('', '## Panduan library');
  const libraries = items.filter((item) => item.kind === 'library');
  if (libraries.length > 0) {
    for (const item of libraries) {
      const install = item.install?.trim() && item.install.trim() !== 'Lihat README' ? ` Pasang: ${item.install.trim()}` : '';
      out.push(`- ${item.name} (${item.repo}): ${hintOf(item)}${install}`);
    }
  } else {
    out.push('- (tidak ada pustaka di racikan ini)');
  }

  out.push('', '## Referensi repo sumber');
  out.push(...items.map((item) => `- ${item.name}: ${repoUrl(item.repo)}`));
  return out.join('\n');
}

/** File `SKILL.md` lengkap dengan YAML frontmatter. */
export function buildSkillMarkdown(items: ExportItem[], ctx: ExportContext = {}): string {
  if (items.length === 0) return '';
  const warning = autoWarning(items);
  const goal = ctx.goal?.trim();
  const slug = slugify(goal || 'racikan-skill-catalog') || 'racikan-skill-catalog';
  const description = `${items.length} skill racikan Skill Catalog${goal ? `: ${goal}` : ''}`.replace(/\s+/g, ' ').slice(0, 160);

  const out: string[] = [
    '---',
    `name: ${slug}`,
    `description: ${JSON.stringify(description)}`,
    '---',
    '',
  ];
  if (warning) out.push(`> ${warning}`, '');

  out.push('# Tujuan');
  const context = contextLines(ctx);
  out.push(...(context.length > 0 ? context : ['Belum ada konteks project yang diisi.']));

  out.push('', '# Aturan Kerja');
  for (const item of items) {
    out.push('', `## ${item.name} (${item.kind}, ${item.repo})`);
    out.push(...rulesOf(item).map((rule) => `- ${rule}`));
  }

  out.push('', '# Hindari');
  const avoids = items.flatMap((item) => avoidOf(item).map((rule) => `- ${rule} (${item.name})`));
  out.push(...(avoids.length > 0 ? avoids : ['- (belum ada larangan eksplisit di item terpilih)']));

  out.push('', '# Referensi Repo');
  out.push(...items.map((item) => `- ${item.name}: ${repoUrl(item.repo)}`));
  return out.join('\n');
}

const agentPath = (id: string, target: AgentTarget): string => {
  if (target === 'cursor') return `.cursor/rules/${id}.mdc`;
  if (target === 'claude') return `.claude/skills/${id}/SKILL.md`;
  return `~/.hermes/skills/${id}/SKILL.md`;
};

const agentDir = (target: AgentTarget): string => {
  if (target === 'cursor') return '.cursor/rules';
  if (target === 'claude') return '.claude/skills';
  return '~/.hermes/skills';
};

/**
 * Perintah terminal untuk mengunduh SKILL.md tiap item `skill` ke folder agen.
 * Path file di repo diasumsikan di akar repo (`SKILL.md`); tidak ada subfolder
 * yang dikarang karena data katalog tidak menyimpannya.
 */
export function buildAgentCliCommand(items: ExportItem[], target: AgentTarget = 'hermes'): string {
  const skills = items.filter((item) => item.kind === 'skill');
  if (skills.length === 0) {
    return 'Belum ada item bertipe skill di racikan ini. Tambahkan satu skill untuk mengunduh SKILL.md.';
  }
  const out: string[] = [
    `# Target: ${AGENT_TARGETS.find((entry) => entry.id === target)?.label ?? target}`,
    '# Cabang repo diasumsikan "main". Kalau repo memakai "master", ganti main dengan master atau lihat repo aslinya.',
  ];
  const warning = autoWarning(skills);
  if (warning) out.push(`# ${warning}`);
  out.push(`mkdir -p ${agentDir(target)}`);
  for (const item of skills) {
    const dest = agentPath(item.id, target);
    const dir = dest.replace(/\/[^/]+$/, '');
    if (dir !== agentDir(target)) out.push(`mkdir -p ${dir}`);
    out.push(`curl -fsSL ${repoUrl(item.repo).replace('github.com', 'raw.githubusercontent.com')}/main/SKILL.md -o ${dest}`);
  }
  return out.join('\n');
}
