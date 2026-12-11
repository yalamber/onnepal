'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, X } from 'lucide-react';
import { bestMatch, filterOptions, moveActive, type OptionGroup } from '@/lib/ui/combobox';
import './combobox.css';

/**
 * A dropdown you can type in: for long lists (every trek and town) where a
 * plain menu means scrolling past a hundred names. Type to narrow, arrow
 * keys and Enter to choose, Escape to back out, the cross to clear.
 * `value` is '' when nothing is chosen.
 */
export function Combobox({ label, hint, groups, value, onChange, placeholder = 'Type to search', className }: {
  label: string;
  hint?: string;
  groups: OptionGroup[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const selectedLabel = useMemo(() => groups.flatMap((g) => g.options).find((o) => o.value === value)?.label ?? '', [groups, value]);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(selectedLabel);
  /** Until the visitor types, opening shows the whole list, not just what matches the chosen name. */
  const [typed, setTyped] = useState(false);
  const [active, setActive] = useState(-1);

  // Follow a value changed from outside (a filter reset, a link).
  useEffect(() => { if (!open) setText(selectedLabel); }, [selectedLabel, open]);

  const shown = useMemo(() => filterOptions(groups, typed ? text : ''), [groups, text, typed]);
  const flat = useMemo(() => shown.flatMap((g) => g.options), [shown]);

  const openList = () => {
    setOpen(true);
    setTyped(false);
    // The current choice is highlighted; with none, nothing is, so Enter cannot pick a place nobody chose.
    setActive(groups.flatMap((g) => g.options).findIndex((o) => o.value === value));
  };
  const close = (restore = true) => {
    setOpen(false);
    setTyped(false);
    setActive(-1);
    if (restore) setText(selectedLabel);
  };
  const choose = (v: string, labelOf: string) => {
    onChange(v);
    setText(labelOf);
    setOpen(false);
    setTyped(false);
    setActive(-1);
  };

  // Keep the highlighted option in sight while arrowing through a long list.
  useEffect(() => {
    if (!open || active < 0) return;
    listRef.current?.querySelector<HTMLElement>(`[data-i="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active, open]);

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) return openList();
      setActive((a) => moveActive(a, flat.length, e.key as 'ArrowDown' | 'ArrowUp'));
    } else if ((e.key === 'Home' || e.key === 'End') && open) {
      e.preventDefault();
      setActive((a) => moveActive(a, flat.length, e.key as 'Home' | 'End'));
    } else if (e.key === 'Enter') {
      if (!open) return;
      e.preventDefault(); // choosing an option must not send the form it sits in
      // The box was emptied: that clears the choice.
      if (typed && text.trim() === '') { onChange(''); setText(''); close(false); return; }
      const o = flat[active] ?? (typed && flat.length === 1 ? flat[0] : undefined);
      if (o) choose(o.value, o.label);
    } else if (e.key === 'Escape' && open) {
      e.preventDefault();
      e.stopPropagation(); // close the list, not the dialog or page around it
      close();
    }
  };

  let n = -1;
  return (
    <div className={`cbx${className ? ` ${className}` : ''}`} data-open={open}>
      <label className="cbx-label" htmlFor={`${id}-in`}>{label}</label>
      <div className="cbx-anchor">
      <div className="cbx-field">
        <input
          ref={inputRef}
          id={`${id}-in`}
          className="cbx-input"
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-activedescendant={open && active >= 0 ? `${id}-o${active}` : undefined}
          aria-describedby={hint ? `${id}-hint` : undefined}
          autoComplete="off"
          spellCheck={false}
          placeholder={placeholder}
          value={text}
          onFocus={(e) => { e.currentTarget.select(); }}
          onBlur={() => {
            // Focus left the box (Tab, a click elsewhere): the list closes. Left emptied, that
            // clears the choice; left with other text, it goes back to what was chosen.
            if (open && typed && text.trim() === '' && value) { onChange(''); close(false); return; }
            close();
          }}
          onClick={() => { if (!open) openList(); }}
          onChange={(e) => {
            const next = e.target.value;
            setText(next);
            setTyped(true);
            setOpen(true);
            setActive(bestMatch(filterOptions(groups, next).flatMap((g) => g.options), next));
          }}
          onKeyDown={onKeyDown}
        />
        {value && (
          <button type="button" className="cbx-btn" aria-label={`Clear ${label.toLowerCase()}`} onClick={() => { onChange(''); setText(''); close(false); inputRef.current?.focus(); }}>
            <X aria-hidden="true" />
          </button>
        )}
        <button type="button" className="cbx-btn cbx-toggle" tabIndex={-1} aria-label={open ? 'Close the list' : 'Open the list'} onMouseDown={(e) => e.preventDefault()} onClick={() => { if (open) close(); else { inputRef.current?.focus(); openList(); } }}>
          <ChevronDown aria-hidden="true" />
        </button>
      </div>
      {/* A press anywhere in the list (a heading, the padding) must not take focus from the box and close it. */}
      <ul ref={listRef} id={`${id}-list`} className="cbx-list" role="listbox" aria-label={label} hidden={!open} onMouseDown={(e) => e.preventDefault()}>
        {open && flat.length === 0 && <li className="cbx-none" role="presentation">Nothing matches “{text.trim()}”. Try fewer letters.</li>}
        {open && shown.map((g, gi) => (
          <li key={g.label} role="presentation">
            {/* Numbered, not named: an id cannot hold the spaces in "Towns in Nepal". */}
            <div className="cbx-group" id={`${id}-g${gi}`}>{g.label}</div>
            <ul role="group" aria-labelledby={`${id}-g${gi}`}>
              {g.options.map((o) => {
                n += 1;
                const i = n;
                return (
                  <li
                    key={o.value}
                    id={`${id}-o${i}`}
                    data-i={i}
                    role="option"
                    aria-selected={i === active}
                    className="cbx-option"
                    data-active={i === active}
                    data-chosen={o.value === value}
                    // Movement, not entry: a list scrolling under a resting pointer must not steal the highlight from the arrow keys.
                    onMouseMove={() => { if (active !== i) setActive(i); }}
                    onClick={() => choose(o.value, o.label)}
                  >
                    <span>{o.label}{o.value === value && <span className="sr-only"> (current choice)</span>}</span>
                    {o.value === value && <Check aria-hidden="true" />}
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ul>
      </div>
      {hint && <p id={`${id}-hint`} className="cbx-hint">{hint}</p>}
    </div>
  );
}
