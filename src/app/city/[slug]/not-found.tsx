import { NotFoundView } from '@/components/not-found-view';

export default function CityNotFound() {
  return (
    <NotFoundView
      label="Not in our list yet"
      title="City not found"
      heading={<>That city <em>isn&rsquo;t on OnNepal yet.</em></>}
      text="OnNepal covers 80+ cities in Nepal and 20+ Nepali community hubs abroad."
      links={[{ href: '/cities', label: 'See all cities' }, { href: '/diaspora', label: 'Cities abroad' }]}
    />
  );
}
