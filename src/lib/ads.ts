/**
 * Where Google AdSense's script may load. Not on pages where members sign in, type a password, manage
 * their account or send something in, nor on admin pages: ads do not belong there, and nothing from a third
 * party should run beside a password box or an admin's controls. Nor in the widgets other sites frame
 * (`/embed`, which have their own pages and policy anyway). Pure and tested.
 */
export const ADSENSE_CLIENT = 'ca-pub-1607890165811292';

const NO_ADS = [
  /^\/(admin|account|login|signup|forgot-password|reset-password|notifications|profile|saved|embed)(\/|$)/,
  /^\/photos\/submit(\/|$)/,
  /^\/treks\/suggest(\/|$)/,
  /^\/(events|places|voices)\/post(\/|$)/,
  /^\/city\/[^/]+\/post(\/|$)/,
];

export function adsAllowed(path: string): boolean {
  const p = (path.split(/[?#]/)[0] || '/').replace(/\/+$/, '') || '/';
  return !NO_ADS.some((re) => re.test(p));
}
