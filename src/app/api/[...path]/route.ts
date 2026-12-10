import { NextResponse } from 'next/server';

// Any /api/ address with no route of its own (including the retired
// marketplace endpoints) gets a JSON 404 instead of the HTML "not found" page.
function notFound() {
  return NextResponse.json({ error: 'Not found' }, { status: 404, headers: { 'Cache-Control': 'public, max-age=300' } });
}

export { notFound as GET, notFound as POST, notFound as PUT, notFound as PATCH, notFound as DELETE };
