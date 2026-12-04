import { useEffect, useRef, useState } from 'react';
import { Check, Globe } from 'lucide-react';
import { LANGUAGES, currentLang, onLangChange, setLang, type Lang } from '../lib/i18n';

/**
 * Pick the language of the whole game (menus and questions): the footer button, or a small one
 * (globe and code) at the top of Home next to the sound button.
 */
export function LanguagePicker({ compact = false }: { compact?: boolean }) {
  const [lang, setL] = useState<Lang>(currentLang());
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => onLangChange(setL), []);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);

  const pick = async (l: Lang) => {
    setOpen(false);
    if (l === lang) return;
    setBusy(true);
    try {
      await setLang(l);
    } finally {
      setBusy(false);
    }
  };
  const name = LANGUAGES.find((l) => l.code === lang)!.name;

  return (
    <div ref={box} className={compact ? 'lang-picker compact' : 'lang-picker'} data-no-translate>
      {compact ? (
        <button
          type="button"
          className="btn btn-ghost h-9 gap-1 px-2 text-xs font-bold uppercase text-muted"
          onClick={() => setOpen((o) => !o)}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-label="Language"
          title={name}
        >
          <Globe size={17} /> {busy ? '…' : lang}
        </button>
      ) : (
        <button type="button" className="lang-btn" onClick={() => setOpen((o) => !o)} aria-haspopup="listbox" aria-expanded={open} aria-label="Language">
          <Globe size={16} strokeWidth={2.2} /> {busy ? '…' : name} <span aria-hidden>▾</span>
        </button>
      )}
      {open && (
        <ul className={compact ? 'lang-menu down' : 'lang-menu'} role="listbox" aria-label="Language">
          {LANGUAGES.map((l) => (
            <li key={l.code}>
              <button type="button" role="option" aria-selected={l.code === lang} lang={l.code} onClick={() => void pick(l.code)}>
                <span>{l.name}</span>
                {l.code === lang && <Check size={15} strokeWidth={2.6} />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
