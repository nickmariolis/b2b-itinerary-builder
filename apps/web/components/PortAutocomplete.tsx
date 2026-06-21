'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { type Port, searchPorts } from '@/lib/ports';

/**
 * Controlled port combobox. The agent types a name or code; the dropdown shows
 * matches from the bundled port list; selecting one calls onChange with the
 * resolved {code,name}. Keyboard: ↑/↓ to move, Enter to pick, Esc to close.
 */
export function PortAutocomplete({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: Port | null;
  onChange: (port: Port | null) => void;
  placeholder?: string;
}) {
  const [text, setText] = useState(value?.name ?? '');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [matches, setMatches] = useState<Port[]>([]);
  const listId = useId();
  const rootRef = useRef<HTMLDivElement>(null);

  // Keep the input text in sync when the selection is changed externally.
  useEffect(() => {
    setText(value?.name ?? '');
  }, [value]);

  // Close the dropdown on outside click.
  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [open]);

  const refresh = (q: string) => {
    const next = searchPorts(q);
    setMatches(next);
    setActive(0);
  };

  const handleInput = (q: string) => {
    setText(q);
    // Typing invalidates any prior selection until the agent picks again.
    if (value) onChange(null);
    refresh(q);
    setOpen(true);
  };

  const pick = (port: Port) => {
    onChange(port);
    setText(port.name);
    setOpen(false);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      refresh(text);
      setOpen(true);
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((i) => Math.min(i + 1, matches.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter') {
      const sel = matches[active];
      if (open && sel) {
        e.preventDefault();
        pick(sel);
      }
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  return (
    <div ref={rootRef} style={{ position: 'relative' }}>
      <label style={fieldLabel}>{label}</label>
      <input
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        value={text}
        placeholder={placeholder}
        onChange={(e) => handleInput(e.target.value)}
        onFocus={() => {
          refresh(text);
          setOpen(true);
        }}
        onKeyDown={onKeyDown}
        style={input}
      />
      {open && matches.length > 0 && (
        <ul id={listId} role="listbox" style={dropdown}>
          {matches.map((p, i) => (
            <li
              key={p.code}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => {
                e.preventDefault();
                pick(p);
              }}
              onMouseEnter={() => setActive(i)}
              style={{
                ...option,
                background: i === active ? 'var(--accent)' : 'transparent',
                color: i === active ? '#fff' : 'var(--text)',
              }}
            >
              <span>{p.name}</span>
              <span style={{ opacity: 0.7, fontSize: 12 }}>{p.code}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const fieldLabel: React.CSSProperties = {
  display: 'block',
  fontSize: 12,
  color: 'var(--muted)',
  marginBottom: 4,
};
const input: React.CSSProperties = {
  background: '#0e1426',
  border: '1px solid var(--line)',
  borderRadius: 8,
  color: 'var(--text)',
  padding: '8px 10px',
  fontSize: 14,
  width: '100%',
};
const dropdown: React.CSSProperties = {
  position: 'absolute',
  zIndex: 10,
  top: '100%',
  left: 0,
  right: 0,
  margin: '4px 0 0',
  padding: 4,
  listStyle: 'none',
  background: '#0e1426',
  border: '1px solid var(--line)',
  borderRadius: 8,
  maxHeight: 240,
  overflowY: 'auto',
  boxShadow: '0 8px 24px rgba(0,0,0,0.4)',
};
const option: React.CSSProperties = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  padding: '8px 10px',
  borderRadius: 6,
  cursor: 'pointer',
};
