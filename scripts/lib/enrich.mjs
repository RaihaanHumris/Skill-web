// Turunan fakta repo (topik, bahasa, manifest) menjadi tags/collection/platforms.
// Tidak menebak: hanya membaca field yang benar-benar ada di respons GitHub.

export const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const MOBILE = /react-native|reactnative|expo|flutter|dart|android|ios|swiftui|kotlin|mobile|ionic|capacitor|cordova/;

const SIGNALS = [
  ['ui', /(^|[-_ ])ui([-_ ]|$)|component|design-system|design system|widget|kit|library of components/],
  ['layout', /layout|grid|flexbox|stack|sheet/],
  ['a11y', /accessib|a11y|aria|screen-reader|wcag/],
  ['forms', /form|input|validation|schema/],
  ['state', /state|store|redux|zustand|jotai|recoil|mobx|riverpod|provider|bloc|xstate|signals/],
  ['animation', /animat|motion|transition|gesture|lottie|gsap|tween|3d|webgl/],
  ['charts', /chart|graph|plot|visuali[sz]|dashboard|data-viz/],
  ['icons', /icon|svg-icon|glyph/],
  ['testing', /test|jest|vitest|playwright|cypress|lint/],
  ['copy', /copy|writing|content|editorial|copywriting|文案|official/],
  ['docs', /doc|markdown|readme|guide|mdx|handbook/],
  ['styling', /css|tailwind|style|sass|scss|styled/],
  ['build', /build|bundler|vite|webpack|rollup|cli|toolchain/],
];

export function platformsFor({ text = '', hints = [] }) {
  const set = new Set(hints);
  if (MOBILE.test(text)) set.add('mobile');
  if (!set.has('mobile')) set.add('web');
  return [...set];
}

export function tagsFor({ kind, text = '', topics = [], hints = [], platforms = [] }) {
  const hay = `${text} ${topics.join(' ')}`.toLowerCase();
  const tags = new Set(hints);
  for (const [tag, re] of SIGNALS) if (re.test(hay)) tags.add(tag);
  if (kind === 'skill') tags.add('agent-skill');
  for (const p of platforms) tags.add(p === 'mobile' ? 'mobile' : 'web');
  if (tags.size < 2) tags.add(kind === 'skill' ? 'docs' : 'build');
  return [...tags].slice(0, 5);
}

export function collectionFor({ kind, tags = [], platforms = [] }) {
  if (kind === 'library') {
    if (platforms.includes('mobile')) return 'mobile-app';
    if (tags.includes('a11y')) return 'komponen-aksesibel';
    return 'web-frontend';
  }
  if (tags.includes('copy')) return 'copy-produk';
  if (platforms.includes('mobile')) return 'mobile-app';
  return 'devtools-ai';
}

export function excerpt(markdown, limit = 220) {
  return (markdown ?? '')
    .replace(/^---[\s\S]*?---/, '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[#>*_`|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, limit);
}

// Klien GitHub: tanpa token kuota 60/jam, jadi tunggu jendela reset alih-alih gagal.
export function createClient({ token = process.env.GITHUB_TOKEN, wait = process.env.SEED_WAIT !== '0', log = console.log } = {}) {
  const headers = {
    accept: 'application/vnd.github+json',
    'x-github-api-version': '2022-11-28',
    'user-agent': 'skill-catalog-seed',
  };
  if (token) headers.authorization = `Bearer ${token}`;

  let calls = 0;
  let waits = 0;

  async function get(url) {
    for (;;) {
      const res = await fetch(url, { headers });
      calls += 1;
      if (res.status === 403 || res.status === 429) {
        const reset = Number(res.headers.get('x-ratelimit-reset') ?? 0) * 1000;
        const patience = wait && waits < 8 && reset > Date.now();
        if (!patience) {
          const err = new Error(`rate limit (${res.status}) ${url}`);
          err.rateLimited = true;
          throw err;
        }
        waits += 1;
        const pause = Math.min(reset - Date.now() + 5000, 70 * 60 * 1000);
        log(`  kuota habis, tunggu ${Math.round(pause / 60000)} menit (jendela ${waits}/8)`);
        await new Promise((r) => setTimeout(r, pause));
        continue;
      }
      return res;
    }
  }

  return {
    calls: () => calls,
    async json(url) {
      const res = await get(url);
      if (!res.ok) return { ok: false, status: res.status, body: null };
      return { ok: true, status: res.status, body: await res.json() };
    },
    async text(url) {
      const res = await get(url);
      if (!res.ok) return { ok: false, status: res.status, body: '' };
      return { ok: true, status: res.status, body: await res.text() };
    },
  };
}

export const rawUrl = (repo, file) => `https://raw.githubusercontent.com/${repo}/HEAD/${file}`;

// Perintah pasang hanya ditulis kalau manifest benar-benar menyebutkannya.
export function installFromManifests({ pkg, pubspec, skillFrontmatter }) {
  if (skillFrontmatter?.install) return String(skillFrontmatter.install);
  if (pubspec?.name) return `flutter pub add ${pubspec.name}`;
  if (pkg?.name && pkg.private !== true) return `npm i ${pkg.name}`;
  return 'Lihat README';
}
