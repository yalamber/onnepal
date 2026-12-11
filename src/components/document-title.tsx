'use client';

import { useEffect } from 'react';

/** Sets the tab title where the page's metadata cannot (see NotFoundView). */
export function DocumentTitle({ title }: { title: string }) {
  useEffect(() => {
    document.title = title;
  }, [title]);
  return null;
}
