'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';

/** Sends signed-out visitors to sign in; with `next`, they come back to that path afterwards. */
export function useRequireAuth(next?: string): { ready: boolean } {
  const [ready, setReady] = useState(false);
  const router = useRouter();

  useEffect(() => {
    fetch('/api/auth/me')
      .then((res) => {
        if (!res.ok) {
          router.replace(next ? `/login?next=${encodeURIComponent(next)}` : '/login');
          return;
        }
        setReady(true);
      })
      .catch(() => {
        router.replace(next ? `/login?next=${encodeURIComponent(next)}` : '/login');
      });
  }, [router, next]);

  return { ready };
}

/**
 * For admin-only pages: signed-out visitors go to /login; signed-in members
 * who aren't admins stay put with `forbidden` set, so the page can say why.
 */
export function useRequireAdmin(): { ready: boolean; forbidden: boolean } {
  const [state, setState] = useState<'loading' | 'ready' | 'forbidden'>('loading');
  const router = useRouter();

  useEffect(() => {
    fetch('/api/auth/me')
      .then(async (res) => {
        if (!res.ok) {
          router.replace('/login');
          return;
        }
        const data = (await res.json()) as { user?: { isAdmin?: boolean } };
        setState(data.user?.isAdmin ? 'ready' : 'forbidden');
      })
      .catch(() => router.replace('/login'));
  }, [router]);

  return { ready: state === 'ready', forbidden: state === 'forbidden' };
}
