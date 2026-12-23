/**
 * Where Google AdSense's script may load. Not on pages where members sign in, type a password, manage
 * their account or send something in, nor on admin pages: ads do not belong there, and nothing from a third
 * party should run beside a password box or an admin's controls. Nor in the widgets other sites frame
 * (`/embed`, which have their own pages and policy anyway). Not on the two researcher tools that promise a
 * table never leaves the browser, and not on a map opened from a link that carries one (`hasDataLink`). Pure
 * and tested. Nor on the pages kept out of search for being thin or other publishers' (`NOT_LISTED_PATHS`).
 */
import { hasDataLink } from './map/data-link';
import { NOT_LISTED_PATHS } from './not-listed';

export const ADSENSE_CLIENT = 'ca-pub-1607890165811292';

const NO_ADS = [
  /^\/(admin|account|login|signup|forgot-password|reset-password|notifications|profile|saved|embed)(\/|$)/,
  /^\/(map-your-data|coordinates-to-places)(\/|$)/,
  /^\/photos\/submit(\/|$)/,
  /^\/treks\/suggest(\/|$)/,
  /^\/(events|places|voices)\/post(\/|$)/,
  /^\/city\/[^/]+\/post(\/|$)/,
  /^\/offices\/[^/]+\/suggest(\/|$)/,
];

export function adsAllowed(path: string, hash = ''): boolean {
  if (hasDataLink(hash)) return false;
  const p = (path.split(/[?#]/)[0] || '/').replace(/\/+$/, '') || '/';
  return !NO_ADS.some((re) => re.test(p)) && !NOT_LISTED_PATHS.some((re) => re.test(p));
}
