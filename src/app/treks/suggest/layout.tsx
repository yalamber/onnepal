import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Share a trek',
  description: 'Send your own GPS recording of a trek in Nepal. It is reviewed before it appears, then gets a page with a map, an elevation profile and downloads.',
  robots: { index: false },
};

export default function SuggestTrekLayout({ children }: { children: React.ReactNode }) {
  return children;
}
