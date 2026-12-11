import { getDb } from '@/lib/db';
import { getD1Database } from '@/lib/cloudflare';
import { listPublishedPhotos } from '@/lib/db/queries/member-photos';
import { buildGallery } from '@/lib/photos/gallery-items';
import { mapPhotos } from '@/lib/photos/map-photos';
import { kathmanduToday } from '@/lib/city-posts';

/**
 * The photos as pins for the map's "Photos" layer, each with its caption,
 * place and credit. Never cached: members' photos are among them, and one
 * that is withdrawn or taken down must be gone at once.
 */
export async function GET() {
  const members = await listPublishedPhotos(getDb(getD1Database()), { limit: 200 });
  const pins = mapPhotos(buildGallery({ members, day: kathmanduToday() }));
  return new Response(JSON.stringify({ photos: pins }), {
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}
