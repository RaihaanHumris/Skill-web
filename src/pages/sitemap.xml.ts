import type { APIRoute } from 'astro';
import curatedJson from '../../data/curated.json';
import type { CatalogItem } from '../lib/catalog';
import { collectionSlugs } from '../lib/collections';

const escape = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Sitemap statis: halaman tetap + koleksi + setiap halaman item kurasi. */
export const GET: APIRoute = ({ site }) => {
  const origin = (site ?? new URL('https://dev2.raihaanhumris.my.id')).href.replace(/\/$/, '');
  const items = curatedJson as unknown as CatalogItem[];
  const routes = [
    { loc: '/', priority: '1.0' },
    { loc: '/katalog', priority: '0.9' },
    { loc: '/koleksi', priority: '0.8' },
    { loc: '/tentang', priority: '0.6' },
    ...collectionSlugs().map((slug) => ({ loc: `/koleksi/${slug}`, priority: '0.7' })),
    ...items.map((item) => ({
      loc: `/item/${item.id}`,
      priority: '0.6',
      lastmod: item.updated_at?.slice(0, 10),
    })),
  ];

  const body = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...routes.map((route) =>
      [
        '  <url>',
        `    <loc>${escape(`${origin}${route.loc}`)}</loc>`,
        route.lastmod ? `    <lastmod>${route.lastmod}</lastmod>` : '',
        `    <priority>${route.priority}</priority>`,
        '  </url>',
      ]
        .filter(Boolean)
        .join('\n'),
    ),
    '</urlset>',
  ].join('\n');

  return new Response(body, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
