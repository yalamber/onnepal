import type { PopupContent } from '@/lib/map/overlays';

/**
 * Popup body as DOM nodes. Everything is set with textContent: names come
 * from OpenStreetMap and other open data, so they are never treated as HTML.
 */
export function popupNode(content: PopupContent, actions: Array<{ label: string; onClick: () => void }> = []): HTMLElement {
  const root = document.createElement('div');
  root.className = 'nmap-popup';

  const h = document.createElement('h3');
  h.textContent = content.title;
  root.appendChild(h);

  if (content.subtitle) {
    const sub = document.createElement('div');
    sub.className = 'ne';
    sub.textContent = content.subtitle;
    root.appendChild(sub);
  }

  if (content.rows.length) {
    const dl = document.createElement('dl');
    for (const [k, v] of content.rows) {
      const dt = document.createElement('dt');
      dt.textContent = k;
      const dd = document.createElement('dd');
      dd.textContent = v;
      dl.appendChild(dt);
      dl.appendChild(dd);
    }
    root.appendChild(dl);
  }

  if (content.list?.length) {
    const ul = document.createElement('ul');
    ul.className = 'list';
    for (const item of content.list) {
      const li = document.createElement('li');
      const a = document.createElement('a');
      a.href = item.href;
      a.textContent = item.label;
      if (item.lang) a.lang = item.lang;
      if (/^https?:/.test(item.href)) {
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
      }
      const note = document.createElement('span');
      note.textContent = item.text;
      li.appendChild(a);
      li.appendChild(note);
      ul.appendChild(li);
    }
    root.appendChild(ul);
  }

  if (content.link || content.links?.length || actions.length) {
    const row = document.createElement('div');
    row.className = 'actions';
    if (content.link) {
      const a = document.createElement('a');
      a.href = content.link.href;
      a.textContent = `${content.link.label} →`;
      if (/^https?:/.test(content.link.href)) {
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
      }
      row.appendChild(a);
    }
    for (const l of content.links ?? []) {
      const a = document.createElement('a');
      a.href = l.href;
      a.textContent = l.label;
      if (l.download) a.download = '';
      row.appendChild(a);
    }
    for (const act of actions) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'nmap-link';
      b.textContent = act.label;
      b.addEventListener('click', act.onClick);
      row.appendChild(b);
    }
    root.appendChild(row);
  }
  return root;
}
