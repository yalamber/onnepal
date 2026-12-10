'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { CalendarPlus, Feather, MapPinPlus, Users, Loader2 } from 'lucide-react';

export default function AdminOverview() {
  const [stats, setStats] = useState({ users: 0, voices: 0 });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetch_ = async () => {
      try {
        const [u, v] = await Promise.all([
          fetch('/api/admin/users').then(r => r.json()) as Promise<{ total: number }>,
          fetch('/api/admin/voices').then(r => r.json()) as Promise<{ total: number }>,
        ]);
        setStats({ users: u.total, voices: v.total });
      } catch {}
      finally { setLoading(false); }
    };
    fetch_();
  }, []);

  if (loading) return <div className="py-20 flex justify-center"><Loader2 className="h-5 w-5 animate-spin text-gray-400" /></div>;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-gray-950 tracking-tight">Admin panel</h1>
        <p className="mt-1 text-gray-400">Review submitted voices, add events and places, and see who has joined.</p>
      </div>

      <div className="grid sm:grid-cols-2 gap-4 max-w-xl">
        {[
          { label: 'Users', count: stats.users, href: '/admin/users', icon: Users },
          { label: 'Voices', count: stats.voices, href: '/admin/voices', icon: Feather },
        ].map((item) => (
          <Link key={item.href} href={item.href} className="p-5 border border-gray-100 rounded-lg hover:border-gray-200 transition-colors cursor-pointer">
            <item.icon className="h-5 w-5 text-gray-400 mb-3" />
            <p className="text-3xl font-bold text-gray-950">{item.count}</p>
            <p className="text-sm text-gray-400 mt-1">{item.label}</p>
          </Link>
        ))}
      </div>

      <div>
        <h2 className="text-sm font-semibold text-gray-950">Add content</h2>
        <p className="mt-1 text-sm text-gray-400">Only admins can add events and places.</p>
        <div className="mt-3 flex flex-wrap gap-3">
          <Link href="/events/post/new" className="inline-flex items-center gap-2 h-9 px-4 rounded-lg bg-gray-950 text-white text-sm font-medium hover:bg-gray-800 transition-colors">
            <CalendarPlus className="h-4 w-4" /> Add an event
          </Link>
          <Link href="/places/post/new" className="inline-flex items-center gap-2 h-9 px-4 rounded-lg border border-gray-200 text-sm font-medium text-gray-950 hover:border-gray-300 transition-colors">
            <MapPinPlus className="h-4 w-4" /> Add a place
          </Link>
        </div>
      </div>
    </div>
  );
}
