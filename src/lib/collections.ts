import collectionsJson from '../../data/collections.json';
import curatedJson from '../../data/curated.json';
import { catalogSchema, collectionSchema, type CollectionMeta } from './schemas';
import { COLLECTIONS, getAllItems, type CatalogItem } from './catalog';

// Validasi data saat build: koleksi dan item kurasi harus lolos skema zod.
catalogSchema.parse(curatedJson);

export const CURATED_COLLECTIONS: CollectionMeta[] = (collectionsJson as unknown as CollectionMeta[]).map((entry) =>
  collectionSchema.parse(entry),
);

export const getCollection = (slug: string): CollectionMeta | undefined =>
  CURATED_COLLECTIONS.find((entry) => entry.slug === slug);

export const PLATFORM_LABEL: Record<CollectionMeta['platform'], string> = {
  web: 'Web',
  mobile: 'Mobile',
  all: 'Web & Mobile',
};

/** Item anggota koleksi; id yang muncul di kurasi dan temuan hanya dihitung sekali. */
export function collectionItems(slug: string): CatalogItem[] {
  const seen = new Set<string>();
  const out: CatalogItem[] = [];
  for (const item of getAllItems()) {
    if (!(item.collections ?? []).includes(slug)) continue;
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    out.push(item);
  }
  return out.sort((a, b) => a.name.localeCompare(b.name, 'id'));
}

export function collectionCounts(items: CatalogItem[]) {
  const skills = items.filter((item) => item.kind === 'skill').length;
  return { total: items.length, skills, libraries: items.length - skills };
}

/** Racikan katalog dibatasi MAX_RACIKAN, jadi tautan hanya membawa item skill lebih dulu. */
export function collectionCatalogHref(items: CatalogItem[], limit: number): string {
  const chosen = [...items].sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'skill' ? -1 : 1)).slice(0, limit);
  return `/katalog?items=${chosen.map((item) => item.id).join(',')}#racikan`;
}

/** Slug koleksi yang punya halaman: paket kurasi berisi item + slug lama yang masih dipakai item. */
export function collectionSlugs(): string[] {
  const curated = CURATED_COLLECTIONS.filter((meta) => collectionItems(meta.slug).length > 0).map((meta) => meta.slug);
  const legacy = [...new Set((curatedJson as unknown as CatalogItem[]).map((item) => item.collection))].filter(
    (slug) => Boolean(COLLECTIONS[slug]) && !curated.includes(slug),
  );
  return [...curated, ...legacy];
}
