import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { buildPrompt } from '../lib/catalog';
import type { PromptItem } from '../lib/catalog';

export interface BlueprintItem {
  id: string;
  name: string;
  kind: string;
  repo: string;
  trigger: string;
  conflict_group?: string;
}

export interface BlueprintRecipe {
  id: string;
  name: string;
  description: string;
  why_this_stack: string;
  default_goal: string;
  default_audience: string;
  default_stack: string;
  items: BlueprintItem[];
}

interface Props {
  recipes: BlueprintRecipe[];
}

const listVariants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.035 } },
};

const itemVariants = {
  hidden: { opacity: 0, y: 8 },
  show: { opacity: 1, y: 0, transition: { duration: 0.2, ease: [0.22, 1, 0.36, 1] as const } },
};

const toPromptItem = (item: BlueprintItem): PromptItem => ({
  name: item.name,
  repo: item.repo,
  kind: item.kind === 'library' ? 'library' : 'skill',
  trigger: item.trigger,
  conflict_group: item.conflict_group,
});

export default function BlueprintModal({ recipes }: Props) {
  const [open, setOpen] = useState(false);
  const [activeId, setActiveId] = useState<string>(recipes[0]?.id ?? '');
  const [checked, setChecked] = useState<string[]>(recipes[0]?.items.map((item) => item.id) ?? []);
  const [goal, setGoal] = useState(recipes[0]?.default_goal ?? '');
  const [audience, setAudience] = useState(recipes[0]?.default_audience ?? '');
  const [stack, setStack] = useState(recipes[0]?.default_stack ?? '');
  const [toast, setToast] = useState<string | null>(null);

  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  const active = useMemo(
    () => recipes.find((recipe) => recipe.id === activeId) ?? recipes[0],
    [recipes, activeId],
  );

  const selectRecipe = (recipe: BlueprintRecipe) => {
    setActiveId(recipe.id);
    setChecked(recipe.items.map((item) => item.id));
    setGoal(recipe.default_goal ?? '');
    setAudience(recipe.default_audience ?? '');
    setStack(recipe.default_stack ?? '');
  };

  // Prefill sekali saat modal pertama kali dibuka; pilihan berikutnya menjaga isian user.
  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
    };
  }, [open]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const selectedItems = (active?.items ?? []).filter((item) => checked.includes(item.id));

  // Blok instruksi memakai buildPrompt() yang sama dengan halaman katalog.
  const prompt = useMemo(() => {
    const body = buildPrompt(selectedItems.map(toPromptItem));
    if (!body) return '';
    const meta = [`Tujuan: ${goal}`.trim(), `Target: ${audience}`.trim(), `Stack: ${stack}`.trim()]
      .filter((line) => line.split(': ')[1])
      .join('\n');
    return meta ? `${meta}\n\n${body}` : body;
  }, [selectedItems, goal, audience, stack]);

  const editHref = `/katalog?items=${selectedItems.map((item) => item.id).join(',')}&goal=${encodeURIComponent(goal)}&audience=${encodeURIComponent(audience)}&stack=${encodeURIComponent(stack)}`;

  const copy = async () => {
    if (!prompt) return;
    try {
      await navigator.clipboard.writeText(prompt);
      setToast('Prompt berhasil disalin');
    } catch {
      setToast('Clipboard tidak tersedia');
    }
  };

  const toggle = (id: string) => {
    setChecked((current) => (current.includes(id) ? current.filter((value) => value !== id) : [...current, id]));
  };

  return (
    <MotionConfig reducedMotion="user">
      <motion.button
        ref={triggerRef}
        className="btn btn-secondary project-open"
        type="button"
        aria-haspopup="dialog"
        whileTap={{ scale: 0.97 }}
        onClick={() => setOpen(true)}
      >
        Mau Bangun Project?
      </motion.button>

      {/* Portal ke body: transform pada hero membuat `fixed` terkurung di kolomnya. */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {open && (
          <motion.div
            className="wb-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => {
              setOpen(false);
              triggerRef.current?.focus();
            }}
          >
            <motion.div
              className="wb-modal project-dialog"
              role="dialog"
              aria-modal="true"
              aria-labelledby="project-title"
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 6 }}
              transition={{ type: 'spring', stiffness: 380, damping: 34 }}
              onClick={(event) => event.stopPropagation()}
            >
              <div className="project-shell">
                <div className="project-head">
                  <p className="label">Racik blueprint</p>
                  <button
                    ref={closeRef}
                    className="project-close"
                    type="button"
                    aria-label="Tutup dialog"
                    onClick={() => {
                      setOpen(false);
                      triggerRef.current?.focus();
                    }}
                  >
                    ×
                  </button>
                </div>
                <h2 id="project-title">Mau bangun project apa?</h2>

                <div className="project-options" role="tablist" aria-label="Jenis project">
                  {recipes.map((recipe) => (
                    <button
                      key={recipe.id}
                      type="button"
                      role="tab"
                      aria-selected={recipe.id === active?.id}
                      className="btn project-choice"
                      style={{ position: 'relative' }}
                      onClick={() => selectRecipe(recipe)}
                    >
                      {recipe.id === active?.id && (
                        <motion.span
                          layoutId="blueprint-type"
                          className="tab-indicator"
                          transition={{ type: 'spring', stiffness: 420, damping: 40 }}
                          aria-hidden="true"
                        />
                      )}
                      <span style={{ position: 'relative' }}>{recipe.name}</span>
                    </button>
                  ))}
                </div>

                {active && (
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.div
                      key={active.id}
                      className="project-grid"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                    >
                      <div className="project-col">
                        <p className="project-desc">{active.description}</p>
                        <h3>Rekomendasi item</h3>
                        <motion.div className="project-checks" variants={listVariants} initial="hidden" animate="show">
                          {active.items.map((item) => (
                            <motion.label
                              key={item.id}
                              className="project-item-check"
                              variants={itemVariants}
                              whileTap={{ scale: 0.97 }}
                              data-checked={checked.includes(item.id) ? 'true' : 'false'}
                            >
                              <input
                                type="checkbox"
                                value={item.id}
                                checked={checked.includes(item.id)}
                                onChange={() => toggle(item.id)}
                              />
                              <span className="project-badge">{item.kind === 'library' ? 'Library' : 'Skill'}</span>
                              <span>{item.name}</span>
                            </motion.label>
                          ))}
                        </motion.div>
                        <p className="project-why">{active.why_this_stack}</p>

                        <div className="project-fields">
                          <label className="field">Tujuan
                            <input value={goal} onChange={(event) => setGoal(event.target.value)} />
                          </label>
                          <label className="field">Target pengguna
                            <input value={audience} onChange={(event) => setAudience(event.target.value)} />
                          </label>
                          <label className="field">Stack
                            <input value={stack} onChange={(event) => setStack(event.target.value)} />
                          </label>
                        </div>
                      </div>

                      <div className="project-col">
                        <h3>Pratinjau Prompt Gabungan</h3>
                        <div className="project-preview">
                          <pre>{prompt || 'Centang minimal satu item untuk melihat prompt gabungan.'}</pre>
                        </div>
                        <div className="project-actions">
                          <motion.button
                            className="btn btn-primary"
                            type="button"
                            whileTap={{ scale: 0.97 }}
                            disabled={!prompt}
                            onClick={copy}
                          >
                            Salin Prompt Sekarang
                          </motion.button>
                          <a className="btn btn-secondary" href={editHref}>Sesuaikan di Katalog</a>
                        </div>
                      </div>
                    </motion.div>
                  </AnimatePresence>
                )}
              </div>
            </motion.div>
          </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )}

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {toast && (
          <motion.div
            className="catalog-toast"
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.16 }}
          >
            {toast}
          </motion.div>
        )}
          </AnimatePresence>,
          document.body,
        )}
    </MotionConfig>
  );
}
