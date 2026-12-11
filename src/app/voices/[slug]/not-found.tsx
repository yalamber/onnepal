import { NotFoundView } from '@/components/not-found-view';

export default function VoiceNotFound() {
  return (
    <NotFoundView
      label="Voice not found"
      title="Voice not found"
      heading={<>That voice <em>has moved or doesn&rsquo;t exist.</em></>}
      text="It may have been unpublished, or the link is from an older draft."
      links={[{ href: '/voices', label: 'Browse all voices' }, { href: '/voices/post/new', label: 'Write your own' }]}
    />
  );
}
