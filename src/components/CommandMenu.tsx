import { Command } from 'cmdk';
import { BookOpen, Layers3, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';

export interface CommandMenuEntry {
  title: string;
  detail: string;
  category: 'Blueprint Project' | 'Koleksi' | 'Katalog Skill/Library';
  href: string;
}

interface Props {
  entries: CommandMenuEntry[];
}

const categories: CommandMenuEntry['category'][] = ['Blueprint Project', 'Koleksi', 'Katalog Skill/Library'];

export default function CommandMenu({ entries }: Props) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setOpen((current) => !current);
      }
    };
    const onOpen = () => setOpen(true);
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('command-menu:open', onOpen);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('command-menu:open', onOpen);
    };
  }, []);

  const iconFor = (category: CommandMenuEntry['category']) => {
    const Icon = category === 'Blueprint Project' ? Sparkles : category === 'Koleksi' ? Layers3 : BookOpen;
    return <Icon size={16} strokeWidth={1.75} aria-hidden="true" />;
  };

  return (
    <Command.Dialog
      open={open}
      onOpenChange={setOpen}
      label="Cari blueprint project, koleksi, dan katalog skill atau library"
      className="command-menu-dialog"
      loop
    >
      <div className="command-menu-shell">
        <div className="command-menu-search">
          <span aria-hidden="true"><BookOpen size={17} strokeWidth={1.75} /></span>
          <Command.Input placeholder="Cari blueprint project atau item katalog…" autoComplete="off" />
          <kbd>ESC</kbd>
        </div>
        <Command.List>
          <Command.Empty>Tidak ada hasil yang cocok.</Command.Empty>
          {categories.map((category) => {
            const matches = entries.filter((entry) => entry.category === category);
            if (matches.length === 0) return null;
            return (
              <Command.Group key={category} heading={category}>
                {matches.map((entry) => (
                  <Command.Item
                    key={`${category}:${entry.href}:${entry.title}`}
                    value={`${entry.title} ${entry.detail} ${category}`}
                    onSelect={() => {
                      setOpen(false);
                      window.location.assign(entry.href);
                    }}
                  >
                    <span className="command-menu-icon">{iconFor(category)}</span>
                    <span className="command-menu-copy">
                      <strong>{entry.title}</strong>
                      <small>{entry.detail}</small>
                    </span>
                    <span className="command-menu-category">{category}</span>
                  </Command.Item>
                ))}
              </Command.Group>
            );
          })}
        </Command.List>
        <div className="command-menu-footer"><span>↑ ↓ pilih</span><span>Enter buka</span><span>Esc tutup</span></div>
      </div>
    </Command.Dialog>
  );
}
