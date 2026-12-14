import { NotFoundView } from '@/components/not-found-view';

export default function TrekNotFound() {
  return (
    <NotFoundView
      label="Trek not found"
      title="Trek not found"
      heading={<>That trek isn&rsquo;t here</>}
      text="It may have been renamed, or a shared trek may have been withdrawn."
      links={[{ href: '/treks', label: 'See all treks' }, { href: '/map', label: 'Open the map' }]}
    />
  );
}
