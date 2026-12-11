import { commonsFileName, type GalleryItem } from '@/lib/photos/gallery';

const NEW_TAB = { target: '_blank', rel: 'noopener noreferrer' } as const;

/**
 * Who took a photo and under what licence, with the links the licences ask
 * for. For a Commons photo: photographer, licence, where the original is,
 * and that our copy was changed. For a member's: their name and CC BY 4.0.
 */
export function PhotoCredit({ item }: { item: Pick<GalleryItem, 'from' | 'by' | 'licence' | 'licenceUrl' | 'source'> }) {
  const licence = item.licenceUrl
    ? <a href={item.licenceUrl} {...NEW_TAB} rel="noopener noreferrer license">{item.licence}</a>
    : item.licence;
  if (item.from === 'commons') {
    return (
      <>
        Photo: {item.by ? `${item.by}, ` : ''}{licence}, via{' '}
        {item.source ? <a href={item.source} {...NEW_TAB} title={`Original: ${commonsFileName(item.source)}`}>Wikimedia Commons</a> : 'Wikimedia Commons'}. Resized and cropped.
      </>
    );
  }
  return <>Photo: {item.by}, {licence}. Shared by an OnNepal member.</>;
}
