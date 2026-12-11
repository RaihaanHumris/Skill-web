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
