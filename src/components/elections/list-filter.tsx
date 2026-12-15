/** The filter form above a list of people elected: a plain GET form, so every view has an address. */
export interface FilterChoice { name: string; label: string; value: string | undefined; options: Array<{ value: string; label: string }> }

export function ListFilterForm({ action, q, placeholder, choices, csv, shown, total }: {
  action: string; q: string | undefined; placeholder: string; choices: FilterChoice[]; csv: string; shown: number; total: number;
}) {
  const narrowed = shown !== total;
  return (
    <div className="space-y-3">
      <form method="get" action={action} className="flex flex-wrap items-end gap-3 text-sm" role="search" aria-label="Narrow the list">
        <label className="flex flex-col gap-1">
          Name or place
          <input type="search" name="q" defaultValue={q ?? ''} placeholder={placeholder} className="dd-select" style={{ minWidth: 220 }} />
        </label>
        {choices.map((c) => (
          <label key={c.name} className="flex flex-col gap-1">
            {c.label}
            <select name={c.name} className="dd-select" defaultValue={c.value ?? ''}>
              <option value="">All</option>
              {c.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </label>
        ))}
        <button type="submit" className="btn btn-primary">Show</button>
        {narrowed && <a href={action} className="underline underline-offset-4 py-2">Clear</a>}
      </form>
      <p className="t-meta" aria-live="polite">
        {narrowed ? `${shown.toLocaleString('en-US')} of ${total.toLocaleString('en-US')} shown` : `${total.toLocaleString('en-US')} people`}
        {' · '}<a href={csv} className="underline underline-offset-4">Download {narrowed ? 'these' : 'the list'} as CSV</a>
      </p>
    </div>
  );
}

/** A column heading that sorts the list by that column, keeping the other choices. */
export function SortLink({ action, query, sort, current, children }: { action: string; query: Record<string, string | undefined>; sort: string; current: string | undefined; children: React.ReactNode }) {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) if (v && k !== 'sort') params.set(k, v);
  if (sort !== 'place') params.set('sort', sort);
  const s = params.toString();
  const on = (current ?? 'place') === sort;
  return <a href={s ? `${action}?${s}` : action} aria-current={on ? 'true' : undefined} className={on ? 'font-semibold' : 'underline underline-offset-4 decoration-[var(--ink-300)]'}>{children}</a>;
}

export function queryString(query: Record<string, string | undefined>): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) if (v) p.set(k, v);
  return p.toString();
}
