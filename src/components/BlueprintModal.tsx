import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { useEffect, useMemo, useRef, useState } from 'react';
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
