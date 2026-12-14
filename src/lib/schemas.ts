import { z } from 'zod';

export const TAG_PATTERN = /^[a-z0-9-]+$/;
export const tagSchema = z.string().regex(TAG_PATTERN, 'tag hanya huruf kecil, angka, atau tanda hubung');
export const platformSchema = z.enum(['web', 'mobile']);

export const catalogItemSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/, 'id harus slug'),
  repo: z.string().regex(/^[\w.-]+\/[\w.-]+$/, 'repo harus owner/name'),
  name: z.string().min(1),
  kind: z.enum(['skill', 'library']),
  status: z.enum(['tested', 'auto']),
  collection: z.string().min(1),
  collections: z.array(z.string().min(1)).default([]),
  summary: z.string().min(1),
  trigger: z.string().min(1),
  before: z.string().min(1),
  after: z.string().min(1),
  manual_fix: z.string().min(1),
  conflict_group: z.string().min(1).optional(),
  install: z.string().min(1).optional(),
  stars: z.number().int().nonnegative().optional(),
  updated_at: z.string().min(1).optional(),
  tags: z.array(tagSchema).max(8).default([]),
  platforms: z.array(platformSchema).default([]),
});

export const catalogSchema = z.array(catalogItemSchema);

export type ParsedItem = z.infer<typeof catalogItemSchema>;

export const recipeSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/, 'id resep harus slug'),
  name: z.string().min(1),
  platform: platformSchema,
  description: z.string().min(1),
  why_this_stack: z.string().min(1),
  item_ids: z.array(z.string().min(1)).min(1).max(5),
  default_goal: z.string().min(1),
  default_audience: z.string().min(1),
  default_stack: z.string().min(1),
});

export const recipesSchema = z.array(recipeSchema).min(5);

export type RecipeBlueprint = z.infer<typeof recipeSchema>;

export const collectionPlatformSchema = z.enum(['web', 'mobile', 'all']);

export const collectionSchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/, 'slug koleksi harus huruf kecil dan tanda hubung'),
  title: z.string().min(1),
  tagline: z.string().min(1),
  when_to_use: z.string().min(1),
  platform: collectionPlatformSchema,
});

export const collectionsSchema = z.array(collectionSchema).min(1);

export type CollectionMeta = z.infer<typeof collectionSchema>;
export type CollectionPlatform = z.infer<typeof collectionPlatformSchema>;
