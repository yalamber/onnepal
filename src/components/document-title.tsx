'use client';

import { useEffect } from 'react';

/**
 * Sets the tab title where the page's metadata cannot (see NotFoundView).
 * On leaving, puts the previous title back unless something else has set one
 * since, so a page whose own title matches the layout's is not left with ours.
 */
export function DocumentTitle({ title }: { title: string }) {
  useEffect(() => {
    const before = document.title;
    document.title = title;
    return () => {
      if (document.title === title) document.title = before;
    };
  }, [title]);
  return null;
}
