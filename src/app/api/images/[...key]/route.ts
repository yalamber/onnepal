import { NextRequest, NextResponse } from 'next/server';
import { getR2Bucket } from '@/lib/cloudflare';
import { PRIVATE_PHOTO_PREFIX } from '@/lib/member-photos';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ key: string[] }> }
) {
  try {
    const { key } = await params;
    const objectKey = key.join('/');
    // Members' photos waiting for review are private: only /api/photos/<id>/image serves them, to their owner and admins.
    if (objectKey.startsWith(PRIVATE_PHOTO_PREFIX) || objectKey.includes('..')) return new NextResponse('Not found', { status: 404 });

    const bucket = getR2Bucket();
    const object = await bucket.get(objectKey);

    if (!object) {
      return new NextResponse('Not found', { status: 404 });
    }

    const headers = new Headers();
    headers.set('Content-Type', object.httpMetadata?.contentType || 'image/jpeg');
    // An object's own setting wins (members' photos are cached briefly, so take-downs take effect).
    headers.set('Cache-Control', object.httpMetadata?.cacheControl || 'public, max-age=31536000, immutable');

    return new NextResponse(object.body as ReadableStream, { headers });
  } catch {
    return new NextResponse('Error', { status: 500 });
  }
}
