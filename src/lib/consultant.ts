import { getAllItems, type CatalogItem } from './catalog';
import recipesJson from '../../data/recipes.json';

export type Recipe = { id: string; name: string; description: string; why_this_stack: string; item_ids: string[]; default_goal: string; default_audience: string; default_stack: string };
export type ConsultantResult = { explanation: string; skills: CatalogItem[]; libraries: CatalogItem[]; suggestedGoal: string; suggestedAudience: string; suggestedStack: string; recipe?: Recipe; notice?: string };
const recipes = recipesJson as Recipe[];
const normalize = (s: string) => String(s ?? '').toLocaleLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9+#.\s-]/g, ' ');
const words = (s: string) => normalize(s).split(/\s+/).filter((w) => w.length > 2);
// ponytail: hard 20s ceiling so a hung provider falls back instead of freezing the panel.
const post = (url: string, init: RequestInit) => fetch(url, { ...init, signal: AbortSignal.timeout(20000) });

export function recommendLocal(message: string): ConsultantResult {
  const items = getAllItems();
  const query = normalize(message);
  const terms = new Set(words(message));
  const score = (item: CatalogItem) => {
    const fields: [string, number][] = [[item.name, 5], [item.summary, 2], [(item.tags ?? []).join(' '), 2], [(item.collections ?? [item.collection]).join(' '), 1.5], [(item.platforms ?? []).join(' '), 1.5], [item.trigger, 1.5], [item.before, 1], [item.after, 1]];
    return fields.reduce((sum, [value, weight]) => sum + words(value).reduce((n, word) => n + (terms.has(word) ? weight : 0), 0), 0) + (item.status === 'tested' ? .01 : 0);
  };
  const ranked = items.map((item) => ({ item, score: score(item) })).filter((x) => x.score > 0).sort((a, b) => b.score - a.score);
  const skills = ranked.filter((x) => x.item.kind === 'skill').slice(0, 3).map((x) => x.item);
  const libraries = ranked.filter((x) => x.item.kind === 'library').slice(0, 2).map((x) => x.item);
  const recipeRank = recipes.map((recipe) => ({ recipe, score: words(`${recipe.name} ${recipe.description} ${recipe.why_this_stack} ${recipe.default_goal} ${recipe.default_audience} ${recipe.default_stack}`).filter((w) => terms.has(w)).length })).sort((a, b) => b.score - a.score);
  const recipe = recipeRank[0]?.score ? recipeRank[0].recipe : undefined;
  const goalMatch = message.match(/(?:ingin|mau|butuh|buat|bangun|build|create|need)\s+(.{8,140}?)(?:\s+(?:untuk|buat|for|with|pakai|dengan)\s+|[.!?]|$)/i);
  const audienceMatch = message.match(/(?:untuk|buat|for|target(?:nya)?|audience)\s+([^,.!?]{3,70})/i);
  const stackMatch = message.match(/(?:pakai|dengan|stack|using|with)\s+((?:react|next(?:\.js)?|astro|vue|svelte|typescript|javascript|tailwind|flutter|expo|react native|python|node(?:\.js)?)(?:[\s,+/]*(?:react|next(?:\.js)?|astro|vue|svelte|typescript|javascript|tailwind|flutter|expo|react native|python|node(?:\.js)?))*)/i);
  return { explanation: recipe ? `${recipe.why_this_stack}\n\nSaya mencocokkan item katalog dengan kebutuhanmu dan menaruh skill sebagai panduan, lalu library sebagai pendukung implementasi.` : 'Saya mencocokkan kata kunci kebutuhanmu dengan nama, ringkasan, tag, koleksi, platform, dan pemicu penggunaan item katalog. Skill memberi panduan kerja; library membantu implementasinya.', skills, libraries, suggestedGoal: goalMatch?.[1]?.trim() || recipe?.default_goal || message.trim(), suggestedAudience: audienceMatch?.[1]?.trim() || recipe?.default_audience || '', suggestedStack: stackMatch?.[1]?.trim() || recipe?.default_stack || '', recipe };
}

export async function recommend(message: string, settings?: { apiKey: string; endpoint: string; model: string; provider: 'free' | 'openai' | 'gemini' }): Promise<ConsultantResult> {
  const local = recommendLocal(message);
  // ponytail: Pollinations free tier now demands a Cloudflare Turnstile token (403 MISSING_TURNSTILE) and 1 reply/45s, so free mode answers locally instead of hanging on a doomed request.
  if (!settings || settings.provider === 'free' || !settings.apiKey.trim()) return local;
  try {
    const candidates = getAllItems();
    // ponytail: prompts stay small; shortlist 30 by keyword + 120-char summary fits. Swap for full catalog once a keyed/Pollinations-auth route exists.
    const terms = new Set(words(message));
    const catalog = JSON.stringify(candidates.map((item) => ({ item, score: words(`${item.name} ${item.summary} ${(item.tags ?? []).join(' ')}`).filter((w) => terms.has(w)).length })).sort((a, b) => b.score - a.score).slice(0, 30).map(({ item: { id, name, kind, summary } }) => ({ id, name, kind, summary: String(summary ?? '').slice(0, 120) })));
    const endpoint = settings.provider === 'gemini' ? `${settings.endpoint.replace(/\/$/, '')}/models/${settings.model}:generateContent?key=${encodeURIComponent(settings.apiKey)}` : settings.endpoint;
    const response = await post(endpoint, { method: 'POST', headers: settings.provider === 'openai' ? { 'Content-Type': 'application/json', Authorization: `Bearer ${settings.apiKey}` } : { 'Content-Type': 'application/json' }, body: JSON.stringify(settings.provider === 'gemini' ? { contents: [{ parts: [{ text: `Hanya pilih ID dari katalog berikut. Jangan membuat ID. Balas JSON {ids:[...], explanation:"..."}. Maksimal 3 skill dan 2 library.\nKatalog: ${catalog}\nPertanyaan: ${message}` }] }] } : { model: settings.model, temperature: 0.2, messages: [{ role: 'system', content: `Rekomendasikan hanya ID yang tersedia. Balas JSON {ids:[...], explanation:"..."}; maksimal 3 skill dan 2 library. Katalog: ${catalog}` }, { role: 'user', content: message }] }) });
    if (!response.ok) {
      const body = await response.text().catch(() => '');
      return { ...local, notice: /free_limit|free limit/i.test(body) ? 'Kuota AI gratis sedang habis (batasnya 1 balasan per 45 detik). Ini hasil mesin katalog lokal — coba lagi sebentar lagi, atau isi API key sendiri lewat tombol pengaturan.' : `AI sedang tidak tersedia (HTTP ${response.status}). Ini hasil mesin katalog lokal.` };
    }
    const json = await response.json();
    const raw = settings.provider === 'gemini' ? json.candidates?.[0]?.content?.parts?.[0]?.text : json.choices?.[0]?.message?.content;
    const parsed = JSON.parse(String(raw).replace(/```json|```/g, '').trim());
    const valid = new Set(candidates.map((item) => item.id));
    const selected = [...new Set((parsed.ids as string[]).filter((id) => valid.has(id)))].map((id) => candidates.find((item) => item.id === id)!);
    return { ...local, explanation: typeof parsed.explanation === 'string' ? parsed.explanation : local.explanation, skills: selected.filter((x) => x.kind === 'skill').slice(0, 3), libraries: selected.filter((x) => x.kind === 'library').slice(0, 2) };
  } catch (error) {
    const name = (error as Error)?.name;
    return { ...local, notice: name === 'TimeoutError' || name === 'AbortError' ? 'AI tidak merespons dalam 20 detik. Ini hasil mesin katalog lokal.' : 'Gagal menghubungi AI atau balasannya tidak bisa dibaca. Ini hasil mesin katalog lokal.' };
  }
}
