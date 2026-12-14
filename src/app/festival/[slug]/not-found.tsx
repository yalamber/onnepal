import { NotFoundView } from '@/components/not-found-view';

export default function FestivalNotFound() {
  return (
    <NotFoundView
      label="Festival not found"
      title="Festival not found"
      heading={<>That festival isn&rsquo;t in our calendar</>}
      links={[{ href: '/festivals', label: 'See the festival calendar' }]}
    />
  );
}
