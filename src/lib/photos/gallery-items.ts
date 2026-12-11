/**
 * Builds the gallery's list on the server: members' photos first (newest
 * first), then the photo chosen for each trek and city page, in an order
 * that changes once a day. Server only: it reads the trek and city tables.
 */
import { allPhotos } from './index';
import { photoUrl } from './credit';
import { seededShuffle, type GalleryGroup, type GalleryItem } from './gallery';
import type { OptionGroup } from '@/lib/ui/combobox';
import { MEMBER_LICENCE, memberPhotoUrl, takenOnLabel, type MemberPhoto } from '@/lib/member-photos';
import { parsePlace, placeHref } from '@/lib/member-photo-places';
import { NEPAL_CITIES } from '@/lib/nepal-cities';

const IN_NEPAL = new Set(NEPAL_CITIES.map((c) => c.slug));

function placed(place: string | null): Pick<GalleryItem, 'place' | 'placeName' | 'placeHref' | 'group'> {
  const p = parsePlace(place);
  if (!p || p === 'invalid') return { place: null, placeName: null, placeHref: null, group: null };
  const group: GalleryGroup = p.kind === 'trek' ? 'trek' : IN_NEPAL.has(p.slug) ? 'nepal' : 'abroad';
  return { place: `${p.kind}:${p.slug}`, placeName: p.name, placeHref: placeHref(`${p.kind}:${p.slug}`), group };
}

/** `day` (YYYY-MM-DD) seeds the order of the page photos. */
export function buildGallery({ members, day }: { members: MemberPhoto[]; day: string }): GalleryItem[] {
  const fromMembers: GalleryItem[] = [...members].sort((a, b) => b.publishedAt - a.publishedAt).map((m) => ({
    id: `m:${m.id}`, small: memberPhotoUrl(m.key, 800), large: memberPhotoUrl(m.key, 1600), w: m.w, h: m.h, caption: m.caption,
    ...placed(m.place),
    from: 'member', by: m.by, licence: MEMBER_LICENCE.name, licenceUrl: MEMBER_LICENCE.url, source: null, taken: takenOnLabel(m.takenOn),
  }));
  const fromPages: GalleryItem[] = allPhotos().flatMap(({ kind, slug, photo }) => {
    const where = placed(`${kind}:${slug}`);
    if (!where.place) return []; // a photo whose page is gone
    return [{
      id: `c:${kind}:${slug}`, small: photoUrl(photo.key, 800), large: photoUrl(photo.key, 1600), w: photo.w, h: photo.h, caption: photo.caption,
      ...where, from: 'commons' as const, by: photo.author, licence: photo.licence, licenceUrl: photo.licenceUrl, source: photo.source, taken: null,
    }];
  });
  return [...fromMembers, ...seededShuffle(fromPages, day)];
}

/** The places that have at least one photo, for the gallery's place picker. */
export function galleryPlaceGroups(items: GalleryItem[]): OptionGroup[] {
  const seen = new Map<string, { label: string; group: GalleryGroup }>();
  for (const i of items) if (i.place && i.placeName && i.group && !seen.has(i.place)) seen.set(i.place, { label: i.placeName, group: i.group });
  const of = (g: GalleryGroup) => [...seen.entries()].filter(([, v]) => v.group === g).map(([value, v]) => ({ value, label: v.label })).sort((a, b) => a.label.localeCompare(b.label));
  return [{ label: 'Treks', options: of('trek') }, { label: 'Towns in Nepal', options: of('nepal') }, { label: 'Cities abroad', options: of('abroad') }].filter((g) => g.options.length > 0);
}
