export type Kind = 'skill' | 'library';
export type Status = 'tested' | 'auto';

export interface CatalogItem {
  id: string;
  repo: string;
  name: string;
  kind: Kind;
  status: Status;
  collection: string;
  summary: string;
  trigger: string;
  before: string;
  after: string;
  manual_fix: string;
  conflict_group?: string;
  install?: string;
  stars?: number;
  updated_at?: string;
}

export const MAX_RACIKAN = 3;

export const COLLECTIONS: Record<string, { title: string; note: string }> = {
  'ui-anti-ai-slop': {
    title: 'UI anti AI slop',
    note: 'Skill yang menolak pola desain dan komentar hasil generate generik. Dua skill di sini menutupi area yang beririsan, jadi baca pemicunya sebelum memilih.',
  },
  explainers: {
    title: 'Penjelas visual',
    note: 'Skill yang mengubah penjelasan menjadi gambar bertahap.',
  },
  'docs-and-writing': {
    title: 'Dokumen dan tulisan',
    note: 'Skill untuk menyunting naskah resmi dan merapikan format berkas.',
  },
  'code-and-robotics': {
    title: 'Kode dan robotika',
    note: 'Skill dan pustaka untuk pekerjaan kode: PHP, WordPress, dan ROS 2.',
  },
  'personal-ops': {
    title: 'Operasional harian',
    note: 'Skill yang menyentuh data pribadi. Kredensial dan isi berkas tetap urusan pemilik data.',
  },
};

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
): string {
  const builderIds = items.filter((item) => item.kind === 'skill').slice(0, MAX_RACIKAN).map((item) => item.id);
  const list = items.map((item) => `- ${item.name} (${item.kind}): ${item.summary}`);
  const builder = builderIds.length > 0 ? `\nRacikan siap dibuka: ${origin}/katalog?items=${builderIds.join(',')}` : '';
  return [`Koleksi ${collectionTitle(slug)}, ${items.length} item:`, ...list].join('\n') + builder + `\n\n${pageUrl}`;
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
