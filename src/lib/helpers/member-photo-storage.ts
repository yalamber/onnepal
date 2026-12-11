/** Where a member photo's copies are kept in R2, and moving them between private and public. */
import { getR2Bucket } from '@/lib/cloudflare';
import { PRIVATE_PHOTO_PREFIX, PUBLIC_PHOTO_PREFIX } from '@/lib/member-photos';

const SIZES = [1600, 800] as const;
const PUBLIC_CACHE = 'public, max-age=300';
const file = (base: string, size: number) => `${base}-${size}.jpg`;
const random = () => crypto.randomUUID().replace(/-/g, '');

/** A fresh private base: its random part is what keeps it private. */
export function newPrivateBase(id: string): string {
  return `${PRIVATE_PHOTO_PREFIX}${id}-${random()}`;
}

export async function putPrivateCopies(base: string, large: Uint8Array, small: Uint8Array): Promise<void> {
  const bucket = getR2Bucket();
  const meta = { httpMetadata: { contentType: 'image/jpeg', cacheControl: 'private, no-store' } };
  await Promise.all([bucket.put(file(base, 1600), large, meta), bucket.put(file(base, 800), small, meta)]);
}

export async function getCopy(base: string, size: 800 | 1600) {
  return getR2Bucket().get(file(base, size));
}

/**
 * Copy the private copies to a new public base. Cached for five minutes only, by browsers and by
 * Cloudflare in front of images.onnepal.com: deleting the file does not empty those caches, so a
 * photo taken down or withdrawn is gone from its old address within five minutes. A new address
 * each time it is published.
 */
export async function publish(id: string, privateBase: string): Promise<string> {
  const bucket = getR2Bucket();
  const base = `${PUBLIC_PHOTO_PREFIX}${id}-${random().slice(0, 10)}`;
  try {
    for (const size of SIZES) {
      const obj = await bucket.get(file(privateBase, size));
      if (!obj) throw new Error(`member photo ${id}: private copy ${size} missing`);
        await bucket.put(file(base, size), await obj.arrayBuffer(), {
        httpMetadata: { contentType: 'image/jpeg', cacheControl: PUBLIC_CACHE },
      });
    }
  } catch (err) {
    await deleteCopies(base).catch(() => {}); // no half-published copies left behind
    throw err;
  }
  return base;
}

export async function deleteCopies(base: string | null): Promise<void> {
  if (!base) return;
  await getR2Bucket().delete(SIZES.map((size) => file(base, size)));
}
