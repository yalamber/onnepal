import Link from 'next/link';
import type { ReactNode } from 'react';
import { currentTool, toolsByGroup } from '@/lib/tools';
import './tools-frame.css';

/** The tools, by section, with the current page marked. */
function ToolsList({ current }: { current: string | null }) {
  return (
    <>
      <Link href="/tools" className="tf-all" aria-current={current === null ? 'page' : undefined}>All tools</Link>
      {toolsByGroup().map((g) => (
        <div key={g.key} className="tf-group">
          <h2 className="tf-group-title">{g.title}</h2>
          <ul>
            {g.tools.map((t) => (
              <li key={t.href}>
                <Link href={t.href} className="tf-link" aria-current={t.href === current ? 'page' : undefined}>{t.title}</Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </>
  );
}

/**
 * A tool page with the menu of every tool beside it: a column on the left on wide screens,
 * a list to open at the top on narrow ones. `path` is the page's own address, without #part.
 */
export function ToolsFrame({ path, children }: { path: string; children: ReactNode }) {
  const current = path === '/tools' ? null : currentTool(path);
  return (
    <div className="tf-frame">
      <aside className="tf-side">
        <details className="tf-drop">
          <summary>More tools</summary>
          <nav aria-label="Tools"><ToolsList current={current} /></nav>
        </details>
        <nav aria-label="Tools" className="tf-nav"><ToolsList current={current} /></nav>
      </aside>
      <div className="tf-main">{children}</div>
    </div>
  );
}
