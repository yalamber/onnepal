import { NextRequest, NextResponse } from 'next/server';
import { resolveCity } from '@/lib/helpers/city';
import { getDb } from '@/lib/db';
import { getD1Database } from '@/lib/cloudflare';
import { getEvents, getEventsCount, createEvent } from '@/lib/db/queries/events';
import { requireAdmin } from '@/lib/helpers/admin-auth';
import { createEventSchema } from '@/lib/validators/listings';

export async function GET(request: NextRequest) {
  try {
    const sp = request.nextUrl.searchParams;
    const category = sp.get('category') || undefined;
    const search = sp.get('search') || undefined;
    const location = sp.get('location') || undefined;
    const city = await resolveCity(request, sp.get('city'));
    const page = Math.max(1, parseInt(sp.get('page') || '1', 10));
    const limit = Math.min(48, Math.max(1, parseInt(sp.get('limit') || '12', 10)));

    const d1 = getD1Database();
    const db = getDb(d1);

    const [items, total] = await Promise.all([
      getEvents(db, { category, search, location, city, page, limit }),
      getEventsCount(db, { category, search, location, city }),
    ]);

    const res = NextResponse.json({ items, total, page, totalPages: Math.ceil(total / limit) });
    // With no ?city= the list may have been narrowed to the reader's own town (a cookie): that
    // answer is theirs alone. The worker's edge cache makes the same check (worker/index.ts).
    const personal = (sp.get('city') ?? '').trim().length === 0 && !!city;
    res.headers.set('Cache-Control', personal ? 'private, no-store' : 'public, s-maxage=300');
    return res;
  } catch (error) {
    console.error('Events API error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    // Only admins add events: the site has no moderation queue for them.
    const admin = await requireAdmin();
    if ('error' in admin) return admin.error;
    const session = admin.session;

    const d1 = getD1Database();
    const body = await request.json();
    const validation = createEventSchema.safeParse(body);
    if (!validation.success) return NextResponse.json({ error: 'Invalid input', details: validation.error.flatten() }, { status: 400 });

    if (validation.data.imageUrls) {
      const invalid = validation.data.imageUrls.some((url) => !url.startsWith(session.userId + '/'));
      if (invalid) return NextResponse.json({ error: 'Invalid image' }, { status: 400 });
    }

    const db = getDb(d1);
    const result = await createEvent(db, session.userId, {
      ...validation.data,
      description: validation.data.description ?? undefined,
      endDate: validation.data.endDate ?? undefined,
      startTime: validation.data.startTime ?? undefined,
      endTime: validation.data.endTime ?? undefined,
      venue: validation.data.venue ?? undefined,
      location: validation.data.location ?? undefined,
      ticketPrice: validation.data.ticketPrice ?? undefined,
      ticketUrl: validation.data.ticketUrl ?? undefined,
      contactPhone: validation.data.contactPhone ?? undefined,
      contactWhatsapp: validation.data.contactWhatsapp ?? undefined,
    });

    return NextResponse.json({ success: true, id: result.id }, { status: 201 });
  } catch (error) {
    console.error('Create event error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
