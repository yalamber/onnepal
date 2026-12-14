import { NotFoundView } from '@/components/not-found-view';

export default function NotFound() {
  return (
    <NotFoundView
      label="Page not found"
      title="Page not found"
      heading={<>That page isn&rsquo;t here</>}
      text="The link you followed may be old, or the page has moved."
      links={[
        { href: '/', label: 'Home' },
        { href: '/map', label: 'Map' },
        { href: '/data', label: 'Data' },
        { href: '/treks', label: 'Treks' },
        { href: '/cities', label: 'Cities' },
      ]}
    />
  );
}
