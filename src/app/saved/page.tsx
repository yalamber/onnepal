'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Bookmark, Loader2, Calendar, Compass } from 'lucide-react';
import { useRequireAuth } from '@/hooks/use-require-auth';
import { SavedRoutes } from './saved-routes';
import './saved.css';
import { toast } from 'sonner';

interface BookmarkItem {
  id: string;
  targetType: string;
  targetId: string;
  createdAt: string;
  title?: string;
  subtitle?: string;
  href?: string;
}

const TYPE_CONFIG: Record<string, { label: string; icon: typeof Bookmark; color: string; pathPrefix: string }> = {
  event: { label: 'Event', icon: Calendar, color: 'bg-amber-50 text-amber-600', pathPrefix: '/events/' },
  place: { label: 'Place', icon: Compass, color: 'bg-teal-50 text-teal-600', pathPrefix: '/places/' },
};

export default function SavedPage() {
  const { ready } = useRequireAuth();
  const [items, setItems] = useState<BookmarkItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!ready) return;
    fetchBookmarks();
  }, [ready]);

  const fetchBookmarks = async () => {
    try {
      const res = await fetch('/api/bookmarks');
      if (!res.ok) return;
      const data = await res.json() as { bookmarks: BookmarkItem[] };
      // Saved items from sections that no longer exist are left out.
      const bmarks = (data.bookmarks || []).filter((b) => TYPE_CONFIG[b.targetType]);

      const resolved = await Promise.all(
        bmarks.map(async (b) => {
          const config = TYPE_CONFIG[b.targetType];
          if (!config) return { ...b, href: '#', title: 'Unknown item' };
          try {
            const apiPath = b.targetType + 's';
            const r = await fetch(`/api/${apiPath}/${b.targetId}`);
            if (!r.ok) return { ...b, href: config.pathPrefix + b.targetId, title: 'Item not available' };
            type Item = { title?: string; name?: string; location?: string; venue?: string; category?: string };
            const d = (await r.json()) as { item?: Item };
            const item: Item = d.item ?? {};
            return {
              ...b,
              href: config.pathPrefix + b.targetId,
              title: item.title || item.name || 'Untitled',
              subtitle: item.location || item.venue || item.category || undefined,
              createdAt: typeof b.createdAt === 'number' ? new Date(b.createdAt * 1000).toISOString() : b.createdAt,
            };
          } catch {
            return { ...b, href: config.pathPrefix + b.targetId, title: 'Item not available' };
          }
        })
      );

      setItems(resolved);
    } catch {} finally { setLoading(false); }
  };

  const removeBookmark = async (targetType: string, targetId: string) => {
    const res = await fetch('/api/bookmarks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetType, targetId }),
    });
    if (res.ok) {
      setItems(prev => prev.filter(i => !(i.targetType === targetType && i.targetId === targetId)));
      toast.success('Removed from saved');
    }
  };

  if (!ready) return <div className="flex justify-center py-20"><Loader2 className="h-5 w-5 animate-spin text-gray-400" /></div>;

  return (
    <div className="saved-page">
      <h1 className="t-display saved-title">Saved</h1>

      <SavedRoutes />

      <section className="saved-section" aria-labelledby="saved-items-h">
        <h2 id="saved-items-h">Events and places</h2>
        {loading ? (
          <p className="saved-note">Loading…</p>
        ) : items.length === 0 ? (
          <p className="saved-note">Nothing saved yet. Use the bookmark on an <Link href="/events">event</Link> or a <Link href="/places">place</Link> to keep it here.</p>
        ) : (
          <div className="space-y-2 pt-4">
            {items.map((item) => {
              const config = TYPE_CONFIG[item.targetType];
              const Icon = config?.icon || Bookmark;
              return (
                <div key={item.id} className="flex items-center gap-3 p-3 border border-gray-100 rounded-md hover:border-gray-200 transition-colors group">
                  <div className={`w-9 h-9 rounded-md flex items-center justify-center flex-shrink-0 ${config?.color || 'bg-gray-100 text-gray-500'}`}>
                    <Icon className="h-4 w-4" />
                  </div>
                  <Link href={item.href || '#'} className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-950 truncate group-hover:text-gray-700">{item.title}</p>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className="text-[11px] text-gray-400">{config?.label}</span>
                      {item.subtitle && <span className="text-[11px] text-gray-400 truncate">{item.subtitle}</span>}
                    </div>
                  </Link>
                  <button
                    onClick={() => removeBookmark(item.targetType, item.targetId)}
                    className="p-1.5 text-gray-300 hover:text-red-500 transition-colors cursor-pointer flex-shrink-0"
                    title="Remove"
                  >
                    <Bookmark className="h-4 w-4 fill-current" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
