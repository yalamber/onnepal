import { notFound } from 'next/navigation';

/**
 * Any address no other route matches. Calling notFound() renders
 * app/not-found.tsx with a 404 status. Required catch-all (not optional)
 * so the homepage at app/page.tsx still wins for `/`.
 */
export default function CatchAll() {
  notFound();
}
