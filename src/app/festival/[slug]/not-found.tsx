import { NotFoundView } from '@/components/not-found-view';

export default function FestivalNotFound() {
  return (
    <NotFoundView
      label="Festival not found"
      title="Festival not found"
      heading={<>That festival <em>isn&rsquo;t in our calendar.</em></>}
      links={[{ href: '/festivals', label: 'See the festival calendar' }]}
    />
  );
}
