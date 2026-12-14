import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { BadgeCheck, Copy, FileDown, Globe, Link2, RefreshCw, Smartphone, X, ArrowUpRight } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { toast as notify } from 'sonner';
import {
  AGENT_SCOPES,
  AGENT_TARGETS,
  MAX_RACIKAN,
  buildAgentCliCommand,
  buildCombinedPrompt,
  buildCursorRules,
  buildSkillBlock,
  buildSkillMarkdown,
  buildWorkspaceRulesMarkdown,
  collectionPath,
  collectionTitle,
  conflictGroups,
  itemPath,
  repoUrl,
} from '../lib/catalog';
import type { AgentInstallScope, AgentTarget, CatalogItem, PromptItem } from '../lib/catalog';

export type WorkbenchItem = CatalogItem;

interface Props {
  items: WorkbenchItem[];
}
const PAGE = 24;
const spring = { type: 'spring' as const, stiffness: 420, damping: 42, mass: 0.7 };
const quick = { duration: 0.2, ease: [0.22, 1, 0.36, 1] as const };
const pad = (n: number) => String(n).padStart(2, '0');

const TABS = [
  { id: 'chat', label: 'Prompt Chat' },
  { id: 'rules', label: 'Rules / SKILL.md' },
  { id: 'install', label: 'Perintah Install' },
  { id: 'agent', label: 'Setup Agent' },
] as const;
type Mode = (typeof TABS)[number]['id'];

const EMPTY_TEMPLATE = `Contoh struktur:
Tujuan: ...
Target: ...
Stack: ...

Pakai skill agen berikut, satu sebagai pemandu utama:
1. nama-skill (skill, owner/repo)
   Picu kalau: ...`;

const searchText = (item: WorkbenchItem) =>
  [item.name, item.repo, item.summary, item.trigger, collectionTitle(item.collection), ...(item.tags ?? [])]
    .join(' ')
    .toLowerCase();

const toPromptItem = (item: WorkbenchItem): PromptItem => ({
  name: item.name,
  repo: item.repo,
  kind: item.kind,
  trigger: item.trigger,
  conflict_group: item.conflict_group,
});

export default function CatalogWorkbench({ items }: Props) {
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<'all' | 'skill' | 'library'>('all');
  const [status, setStatus] = useState<'all' | 'tested' | 'auto'>('all');
  const [collection, setCollection] = useState('all');
  const [platform, setPlatform] = useState<'all' | 'web' | 'mobile'>('all');
  const [tag, setTag] = useState('all');
  const [limit, setLimit] = useState(PAGE);
  const [picked, setPicked] = useState<string[]>([]);
  const [goal, setGoal] = useState('');
  const [target, setTarget] = useState('');
  const [stack, setStack] = useState('');
  const [mode, setMode] = useState<Mode>('chat');
  const [agent, setAgent] = useState<AgentTarget>('hermes');
  const [agentScope, setAgentScope] = useState<AgentInstallScope>('project');
  const [preview, setPreview] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);

  const searchRef = useRef<HTMLInputElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);

  const byId = useMemo(() => new Map(items.map((item) => [item.id, item])), [items]);

  const collections = useMemo(
    () => [...new Set(items.map((item) => item.collection))].filter(Boolean).sort(),
    [items],
  );

  const tags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of items) for (const value of item.tags ?? []) counts.set(value, (counts.get(value) ?? 0) + 1);
    return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'id')).map(([value, count]) => ({ value, count }));
  }, [items]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return items.filter((item) => {
      if (needle && !searchText(item).includes(needle)) return false;
      if (kind !== 'all' && item.kind !== kind) return false;
      if (status !== 'all' && item.status !== status) return false;
      if (collection !== 'all' && item.collection !== collection) return false;
      if (platform !== 'all' && !(item.platforms ?? []).includes(platform)) return false;
      if (tag !== 'all' && !(item.tags ?? []).includes(tag)) return false;
      return true;
    });
  }, [items, query, kind, status, collection, platform, tag]);

  const visible = filtered.slice(0, limit);
  const pickedItems = picked.map((id) => byId.get(id)).filter((item): item is WorkbenchItem => Boolean(item));
  const promptItems = pickedItems.map(toPromptItem);

  const resetPaging = () => setLimit(PAGE);

  const togglePick = useCallback((id: string) => {
    setPicked((current) => {
      if (current.includes(id)) return current.filter((value) => value !== id);
      if (current.length >= MAX_RACIKAN) {
        notify.warning(`Maksimal ${MAX_RACIKAN} item per racikan. Lepas satu dulu.`);
        return current;
      }
      notify.success('Item ditambahkan ke racikan');
      return [...current, id];
    });
  }, []);

  // Query string dibaca di klien saja agar SSR dan hidrasi tetap identik.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const requestedType = params.get('type');
    if (requestedType === 'skill' || requestedType === 'library') setKind(requestedType);
    const requestedTag = params.get('tag');
    if (requestedTag) setTag(requestedTag);
    setGoal(params.get('goal') ?? '');
    setTarget(params.get('audience') ?? '');
    setStack(params.get('stack') ?? '');
    const requestedItems = params.get('items');
    if (requestedItems) {
      const wanted = [...new Set(requestedItems.split(',').map((value) => value.trim()).filter(Boolean))];
      setPicked(wanted.filter((id) => byId.has(id)).slice(0, MAX_RACIKAN));
    }
    setHydrated(true);
  }, [byId]);

  useEffect(() => {
    if (!hydrated) return;
    const next = new URL(window.location.href);
    const set = (key: string, value: string) => (value ? next.searchParams.set(key, value) : next.searchParams.delete(key));
    set('tag', tag === 'all' ? '' : tag);
    set('type', kind === 'all' ? '' : kind);
    set('goal', goal.trim());
    set('audience', target.trim());
    set('stack', stack.trim());
    set('items', picked.join(','));
    window.history.replaceState(null, '', `${next.pathname}${next.search}${next.hash}`);
  }, [hydrated, tag, kind, goal, target, stack, picked]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return;
      const active = document.activeElement;
      if (active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement || active instanceof HTMLSelectElement) return;
      event.preventDefault();
      searchRef.current?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  useEffect(() => {
    if (!preview) return;
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPreview(null);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [preview]);

  const output = useMemo(() => {
    if (promptItems.length === 0) return { text: EMPTY_TEMPLATE, empty: true };
    if (mode === 'chat') return { text: buildCombinedPrompt(promptItems, { goal, target, stack }), empty: false };
    if (mode === 'rules') {
      const lines = ['# Project Rules'];
      for (const item of pickedItems) {
        lines.push('', `## ${item.name}`);
        const rules = item.prompt_rules ?? [];
        if (rules.length > 0) lines.push(...rules.map((rule) => `- ${rule}`));
        else lines.push(`- ${item.trigger}`);
        const avoid = item.avoid_rules ?? [];
        if (avoid.length > 0) lines.push('', '### Hindari', ...avoid.map((rule) => `- ${rule}`));
      }
      return { text: lines.join('\n'), empty: false };
    }
    if (mode === 'agent') {
      return { text: buildAgentCliCommand(pickedItems, agent, agentScope), empty: pickedItems.every((item) => item.kind !== 'skill') };
    }
    const installs = pickedItems
      .map((item) => item.install?.trim())
      .filter((value): value is string => Boolean(value) && value !== 'Lihat README');
    return {
      text: installs.length > 0
        ? installs.join('\n')
        : 'Item terpilih tidak menyediakan perintah install eksplisit. Buka README repositori untuk petunjuk setup.',
      empty: installs.length === 0,
    };
  }, [promptItems, pickedItems, mode, goal, target, stack, agent, agentScope]);

  const shareLink = pickedItems.length > 0 && typeof window !== 'undefined'
    ? `${window.location.origin}${window.location.pathname}?items=${picked.join(',')}#racikan`
    : '';

  const block = buildSkillBlock(promptItems);
  const conflicts = conflictGroups(promptItems);
  const conflictNote = conflicts.length > 0
    ? `Bentrok ${conflicts.join(', ')}: ${promptItems
        .filter((item) => conflicts.includes(item.conflict_group ?? ''))
        .map((item) => item.name)
        .join(' dan ')} saling menimpa. Jalankan satu per satu.`
    : '';

  const copy = async (text: string, message: string) => {
    if (!text.trim()) return;
    try {
      await navigator.clipboard.writeText(text.trim());
      notify.success(message);
    } catch {
      notify.error('Clipboard tidak tersedia');
    }
  };

  const download = (text: string, filename: string, message: string) => {
    if (!text.trim()) return;
    const url = URL.createObjectURL(new Blob([text], { type: 'text/markdown;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    notify.success(message);
  };

  const previewItem = preview ? byId.get(preview) : undefined;

  return (
    <MotionConfig reducedMotion="user">
      <div className="workspace catalog-page">
        <aside id="racikan" className="panel-sticky" aria-labelledby="racikan-title">
          <div className="workbench-left">
            <div className="workbench-titleline">
              <h2 id="racikan-title">Prompt Gabungan</h2>
              <span className="count" aria-live="polite">{pickedItems.length} / {MAX_RACIKAN}</span>
            </div>

          <div className="workbench-chips" aria-label="Item terpilih">
            <AnimatePresence initial={false}>
              {pickedItems.map((item) => (
                <motion.span
                  key={item.id}
                  layout
                  className="workbench-chip"
                  initial={{ opacity: 0, x: 16, scale: 0.96 }}
                  animate={{ opacity: 1, x: 0, scale: 1 }}
                  exit={{ opacity: 0, x: -16, scale: 0.96 }}
                  transition={quick}
                >
                  <span>{item.name}</span>
                  <button type="button" aria-label={`Hapus ${item.name} dari racikan`} onClick={() => togglePick(item.id)}><X size={15} strokeWidth={1.75} aria-hidden="true" /></button>
                </motion.span>
              ))}
            </AnimatePresence>
          </div>

          <div className="panel-fields">
            <div className="field">
              <label htmlFor="p-goal">Tujuan</label>
              <input id="p-goal" type="text" value={goal} placeholder="mis. rapikan komponen form checkout" onChange={(event) => setGoal(event.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="p-target">Target</label>
              <input id="p-target" type="text" value={target} placeholder="mis. pemilik warung, tim ops" onChange={(event) => setTarget(event.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="p-stack">Stack</label>
              <input id="p-stack" type="text" value={stack} placeholder="mis. Astro, TypeScript" onChange={(event) => setStack(event.target.value)} />
            </div>
          </div>

          <AnimatePresence initial={false}>
            {conflictNote && (
              <motion.p
                layout
                className="warn"
                role="status"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
              >
                {conflictNote}
              </motion.p>
            )}
          </AnimatePresence>
          <button className="btn-text workbench-clear" type="button" disabled={pickedItems.length === 0} onClick={() => setPicked([])}>Kosongkan</button>
          </div>

          <div className="workbench-right">
          <div className="terminal-box">
            <div className="terminal-head">OUTPUT WORKBENCH</div>
            <div className="output-tabs" role="tablist" aria-label="Format output">
              {TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={mode === tab.id}
                  onClick={() => setMode(tab.id)}
                  style={{ position: 'relative' }}
                >
                  {mode === tab.id && (
                    <motion.span layoutId="output-tab" className="tab-indicator" transition={spring} aria-hidden="true" />
                  )}
                  <span style={{ position: 'relative' }}>{tab.label}</span>
                </button>
              ))}
            </div>
            {mode === 'agent' && (
              <div className="agent-setup-options">
                <div className="project-options agent-picker" role="group" aria-label="Pilih agent">
                  {AGENT_TARGETS.map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      aria-pressed={agent === option.id}
                      className="btn project-choice"
                      style={{ position: 'relative' }}
                      onClick={() => setAgent(option.id)}
                    >
                      {agent === option.id && (
                        <motion.span layoutId="agent-target" className="tab-indicator" transition={spring} aria-hidden="true" />
                      )}
                      <span style={{ position: 'relative' }}>{option.label}</span>
                    </button>
                  ))}
                </div>
                <div className="project-options agent-scope-picker" role="group" aria-label="Cakupan instalasi">
                  {AGENT_SCOPES.map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      aria-pressed={agentScope === option.id}
                      className="btn project-choice"
                      style={{ position: 'relative' }}
                      onClick={() => setAgentScope(option.id)}
                    >
                      {agentScope === option.id && (
                        <motion.span layoutId="agent-scope" className="tab-indicator" transition={spring} aria-hidden="true" />
                      )}
                      <span style={{ position: 'relative' }}>{option.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div style={{ position: 'relative' }}>
              <AnimatePresence mode="wait" initial={false}>
                <motion.pre
                  id="prompt-out"
                  key={mode}
                  className={output.empty ? 'prompt-empty' : undefined}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.15 }}
                >
                  {output.text}
                </motion.pre>
              </AnimatePresence>
            </div>
          </div>

          <pre className="sr-only" id="block-out">{block}</pre>
          <p className="sr-only" id="link-out">{shareLink}</p>

          <div className="workbench-actions">
            <div className="workbench-action-row" aria-label="Aksi prompt dan ekspor">
              <motion.button
                className="btn btn-primary"
                type="button"
                whileTap={{ scale: 0.97 }}
                transition={quick}
                disabled={pickedItems.length === 0}
                onClick={() => copy(output.text, 'Prompt berhasil disalin')}
              >
                <Copy size={16} strokeWidth={1.75} aria-hidden="true" /> Salin Prompt
              </motion.button>
              <motion.button
                className="btn btn-secondary"
                type="button"
                whileTap={{ scale: 0.97 }}
                transition={quick}
                disabled={pickedItems.length === 0}
                onClick={() => copy(shareLink, 'Link racikan disalin')}
              >
                <Link2 size={16} strokeWidth={1.75} aria-hidden="true" /> Salin Link Racikan
              </motion.button>
            </div>
            <div className="workbench-download-row" aria-label="Unduh file aturan">
              <motion.button
                className="btn btn-secondary"
                type="button"
                whileTap={{ scale: 0.97 }}
                transition={quick}
                disabled={pickedItems.length === 0}
                onClick={() => download(buildSkillMarkdown(pickedItems, { goal, audience: target, stack }), 'SKILL.md', 'File SKILL.md diunduh')}
              >
                <FileDown size={16} strokeWidth={1.75} aria-hidden="true" /> Unduh SKILL.md
              </motion.button>
              {agent === 'antigravity-ide' && (
                <motion.button
                  className="btn btn-secondary"
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  transition={quick}
                  disabled={pickedItems.length === 0}
                  onClick={() => download(buildWorkspaceRulesMarkdown(pickedItems, { goal, audience: target, stack }, 'GEMINI.md'), 'GEMINI.md', 'File GEMINI.md diunduh')}
                >
                  <FileDown size={16} strokeWidth={1.75} aria-hidden="true" /> Unduh GEMINI.md
                </motion.button>
              )}
              {agent === 'codex' && (
                <motion.button
                  className="btn btn-secondary"
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  transition={quick}
                  disabled={pickedItems.length === 0}
                  onClick={() => download(buildWorkspaceRulesMarkdown(pickedItems, { goal, audience: target, stack }, 'AGENTS.md'), 'AGENTS.md', 'File AGENTS.md diunduh')}
                >
                  <FileDown size={16} strokeWidth={1.75} aria-hidden="true" /> Unduh AGENTS.md
                </motion.button>
              )}
              {agent === 'cursor' && (
                <motion.button
                  className="btn btn-secondary"
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  transition={quick}
                  disabled={pickedItems.length === 0}
                  onClick={() => download(buildCursorRules(pickedItems, { goal, audience: target, stack }), '.cursorrules', 'File .cursorrules diunduh')}
                >
                  <FileDown size={16} strokeWidth={1.75} aria-hidden="true" /> Unduh .cursorrules
                </motion.button>
              )}
            </div>
          </div>
          </div>
        </aside>

        <section id="daftar" aria-labelledby="daftar-title">
          <h2 id="daftar-title" className="sr-only">Daftar item</h2>

          <div className="filters">
            <div className="field">
              <label htmlFor="q">Cari</label>
              <div className="search-wrap">
                <input
                  id="q"
                  ref={searchRef}
                  type="search"
                  value={query}
                  placeholder="nama, repo, pemicu, atau tag"
                  autoComplete="off"
                  onChange={(event) => {
                    setQuery(event.target.value);
                    resetPaging();
                  }}
                />
                <kbd className="kbd-hint" aria-hidden="true">/</kbd>
              </div>
            </div>
            <div className="field">
              <label htmlFor="f-kind">Jenis</label>
              <select id="f-kind" value={kind} onChange={(event) => { setKind(event.target.value as typeof kind); resetPaging(); }}>
                <option value="all">Semua</option>
                <option value="skill">Skill</option>
                <option value="library">Library</option>
              </select>
            </div>
            <div className="field">
              <span>Status</span>
              <div className="filter-pills" role="group" aria-label="Saring status">
                <button type="button" aria-pressed={status === 'all'} onClick={() => { setStatus('all'); resetPaging(); }}>Semua</button>
                <button type="button" aria-pressed={status === 'tested'} onClick={() => { setStatus('tested'); resetPaging(); }}>
                  <BadgeCheck size={15} strokeWidth={1.75} aria-hidden="true" /> DIUJI
                </button>
                <button type="button" aria-pressed={status === 'auto'} onClick={() => { setStatus('auto'); resetPaging(); }}>
                  <RefreshCw size={15} strokeWidth={1.75} aria-hidden="true" /> SYNC
                </button>
              </div>
            </div>
            <div className="field">
              <span>Platform</span>
              <div className="filter-pills" role="group" aria-label="Saring platform">
                <button type="button" aria-pressed={platform === 'all'} onClick={() => { setPlatform('all'); resetPaging(); }}>Semua</button>
                <button type="button" aria-pressed={platform === 'web'} onClick={() => { setPlatform('web'); resetPaging(); }}>
                  <Globe size={15} strokeWidth={1.75} aria-hidden="true" /> Web
                </button>
                <button type="button" aria-pressed={platform === 'mobile'} onClick={() => { setPlatform('mobile'); resetPaging(); }}>
                  <Smartphone size={15} strokeWidth={1.75} aria-hidden="true" /> Mobile
                </button>
              </div>
            </div>
            <div className="field">
              <label htmlFor="f-collection">Koleksi</label>
              <select id="f-collection" value={collection} onChange={(event) => { setCollection(event.target.value); resetPaging(); }}>
                <option value="all">Semua</option>
                {collections.map((slug) => (
                  <option key={slug} value={slug}>{collectionTitle(slug)}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="filters" id="tag-filter" aria-label="Saring menurut tag">
            <button
              type="button"
              className="tag"
              data-tag="all"
              aria-current={tag === 'all' ? 'true' : undefined}
              onClick={() => { setTag('all'); resetPaging(); }}
            >
              semua tag
            </button>
            {tags.map(({ value, count }) => (
              <button
                key={value}
                type="button"
                className="tag"
                data-tag={value}
                aria-current={tag === value ? 'true' : undefined}
                onClick={() => {
                  setTag(value);
                  resetPaging();
                  document.querySelector('#daftar')?.scrollIntoView({ block: 'start' });
                }}
              >
                {value} <span className="muted">{count}</span>
              </button>
            ))}
          </div>

          <p className="count" id="count" aria-live="polite">
            {visible.length} dari {filtered.length} item
          </p>

          <ul className="rows" id="rows" data-page={PAGE}>
            <AnimatePresence initial={false}>
              {visible.map((item, index) => {
                const hasExample = Boolean(item.before && item.after);
                const selected = picked.includes(item.id);
                return (
                  <motion.li
                    layout
                    key={item.id}
                    className="row"
                    data-id={item.id}
                    data-picked={selected ? 'true' : 'false'}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.98 }}
                    transition={spring}
                    whileHover={{ y: -2 }}
                  >
                    <div className="item-row">
                      <motion.label className="pick-control" whileTap={{ scale: 0.97 }} transition={quick}>
                        <input
                          className="item-check"
                          type="checkbox"
                          aria-label={`Pilih ${item.name} ke Prompt Gabungan`}
                          checked={selected}
                          onChange={() => togglePick(item.id)}
                        />
                        <span className="pick-label">{selected ? 'Batal pilih' : 'Pilih item'}</span>
                      </motion.label>
                      <span className="row-num">{pad(index + 1)}</span>
                      <div className="row-main">
                        <div className="item-head">
                          <a className="row-title" href={itemPath(item.id)}>{item.name}</a>
                          <span className="tag" data-kind={item.kind}>{item.kind === 'skill' ? 'skill' : 'pustaka'}</span>
                          <span className="tag tag-icon" data-status={item.status}>
                            {item.status === 'tested'
                              ? <BadgeCheck size={15} strokeWidth={1.75} aria-hidden="true" />
                              : <RefreshCw size={15} strokeWidth={1.75} aria-hidden="true" />}
                            {item.status === 'tested' ? 'DIUJI' : 'SYNC'}
                          </span>
                          {(item.platforms ?? []).map((value) => (
                            <span className="tag tag-icon" data-platform={value} key={`${item.id}-${value}`}>
                              {value === 'web'
                                ? <Globe size={15} strokeWidth={1.75} aria-hidden="true" />
                                : <Smartphone size={15} strokeWidth={1.75} aria-hidden="true" />}
                              {value === 'web' ? 'Web' : 'Mobile'}
                            </span>
                          ))}
                          {item.conflict_group && <span className="tag">{item.conflict_group}</span>}
                        </div>
                        <p className="row-sum">{item.summary}</p>
                        {hasExample ? (
                          <div className="diff-stack">
                            <div className="diff-block diff-before">
                              <span className="diff-badge" aria-hidden="true">-</span>
                              <p>{item.before}</p>
                            </div>
                            <div className="diff-block diff-after">
                              <span className="diff-badge" aria-hidden="true">+</span>
                              <p>{item.after}</p>
                            </div>
                          </div>
                        ) : (
                          <p className="item-example muted">Belum ada contoh uji</p>
                        )}
                        <div className="item-links">
                          <button
                            className="btn-text"
                            type="button"
                            aria-label={`Pratinjau ${item.name}`}
                            onClick={() => {
                              returnFocus.current = document.activeElement as HTMLElement | null;
                              setPreview(item.id);
                            }}
                          >
                            Pratinjau
                          </button>
                          <a href={itemPath(item.id)}>Detail</a>
                          <a href={repoUrl(item.repo)}>GitHub ↗</a>
                          <a className="chip-link" href={collectionPath(item.collection)}>{collectionTitle(item.collection)}</a>
                          {(item.tags ?? []).slice(0, 4).map((value) => (
                            <button
                              key={value}
                              type="button"
                              className="tag"
                              data-tag={value}
                              onClick={() => { setTag(value); resetPaging(); }}
                            >
                              {value}
                            </button>
                          ))}
                          <motion.button
                            className="btn-text"
                            type="button"
                            whileTap={{ scale: 0.97 }}
                            transition={quick}
                            aria-pressed={selected}
                            onClick={() => togglePick(item.id)}
                          >
                            {selected ? 'Lepas' : 'Pilih'}
                          </motion.button>
                        </div>
                      </div>
                    </div>
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ul>

          {filtered.length === 0 && (
            <motion.p className="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              Tidak ada item yang cocok dengan filter ini. Longgarkan kata kunci atau pilih jenis lain.
            </motion.p>
          )}

          <div className="actions" id="rows-actions">
            {filtered.length > visible.length && (
              <motion.button layout className="btn" type="button" whileTap={{ scale: 0.97 }} onClick={() => setLimit(limit + PAGE)}>
                Muat lebih banyak ({Math.min(filtered.length - visible.length, PAGE)} dari {filtered.length - visible.length} sisa)
              </motion.button>
            )}
          </div>
        </section>


      </div>

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {preview && previewItem && (
          <motion.div
            key="preview-overlay"
            className="wb-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => setPreview(null)}
          >
            <motion.article
              className="wb-drawer preview-drawer"
              role="dialog"
              aria-modal="true"
              aria-labelledby="preview-title"
              initial={{ x: 32, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: 32, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 380, damping: 38 }}
              onClick={(event) => event.stopPropagation()}
            >
              <button
                ref={closeRef}
                className="preview-close"
                type="button"
                aria-label="Tutup pratinjau"
                onClick={() => {
                  setPreview(null);
                  returnFocus.current?.focus();
                }}
              >
                <X size={16} strokeWidth={1.75} aria-hidden="true" />
              </button>
              <p className="label">Pratinjau item</p>
              <h2 id="preview-title">{previewItem.name}</h2>
              <p>{previewItem.summary}</p>
              <section>
                <h3>Prompt rules</h3>
                <ul>
                  {(previewItem.prompt_rules?.length ? previewItem.prompt_rules : ['Belum ada aturan yang dicantumkan.'])
                    .map((rule) => <li key={rule}>{rule}</li>)}
                </ul>
              </section>
              <section>
                <h3>Avoid rules</h3>
                <ul>
                  {(previewItem.avoid_rules?.length ? previewItem.avoid_rules : ['Belum ada aturan yang dicantumkan.'])
                    .map((rule) => <li key={rule}>{rule}</li>)}
                </ul>
              </section>
              <section>
                <h3>Install / setup</h3>
                <pre>{previewItem.install || 'Lihat README'}</pre>
                <button
                  className="btn btn-secondary"
                  type="button"
                  aria-label="Salin perintah install"
                  onClick={() => copy(previewItem.install || 'Lihat README', 'Perintah install disalin')}
                >
                  <Copy size={15} strokeWidth={1.75} aria-hidden="true" /> Salin perintah
                </button>
              </section>
              <section>
                <h3>Sebelum → Sesudah</h3>
                <div className="preview-before"><b>Sebelum</b><p>{previewItem.before || 'Belum ada contoh.'}</p></div>
                <div className="preview-after"><b>Sesudah</b><p>{previewItem.after || 'Belum ada contoh.'}</p></div>
              </section>
              <div className="actions">
                <motion.button
                  className="btn btn-primary"
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  onClick={() => togglePick(previewItem.id)}
                >
                  {picked.includes(previewItem.id) ? 'Hapus dari Racikan' : 'Tambahkan ke Racikan'}
                </motion.button>
                <a className="btn btn-secondary" href={itemPath(previewItem.id)}>Buka Halaman Penuh <ArrowUpRight size={15} strokeWidth={1.75} aria-hidden="true" /></a>
              </div>
            </motion.article>
          </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )}

    </MotionConfig>
  );
}
