/** The logic of a searchable dropdown: which options match what was typed, and where the arrow keys go. No imports: it ships to the browser. */

export interface Option { value: string; label: string }
export interface OptionGroup { label: string; options: Option[] }

/** Lower case, without accents, so "brasil" finds "Brasília". */
const plain = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** The options whose name contains the text, names that start with it first; groups left empty are dropped. */
export function filterOptions(groups: OptionGroup[], query: string): OptionGroup[] {
  const q = plain(query.trim());
  if (!q) return groups;
  return groups
    .map((g) => {
      const starts: Option[] = [];
      const contains: Option[] = [];
      for (const o of g.options) {
        const at = plain(o.label).indexOf(q);
        if (at === 0) starts.push(o); else if (at > 0) contains.push(o);
      }
      return { label: g.label, options: [...starts, ...contains] };
    })
    .filter((g) => g.options.length > 0);
}

/**
 * Which option to highlight after typing: the first whose name starts with
 * the text, wherever its group comes in the list ("pok" means Pokhara, not
 * the first trek with "pokhari" in it); otherwise the first shown.
 */
export function bestMatch(options: Option[], query: string): number {
  const q = plain(query.trim());
  // Nothing typed, nothing highlighted: Enter must not pick an option nobody chose.
  if (options.length === 0 || !q) return -1;
  const at = options.findIndex((o) => plain(o.label).startsWith(q));
  return at >= 0 ? at : 0;
}

/** The option the highlight moves to; -1 is none. */
export function moveActive(active: number, count: number, key: 'ArrowDown' | 'ArrowUp' | 'Home' | 'End'): number {
  if (count <= 0) return -1;
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  if (key === 'ArrowDown') return Math.min(count - 1, active + 1);
  return active < 0 ? count - 1 : Math.max(0, active - 1);
}
