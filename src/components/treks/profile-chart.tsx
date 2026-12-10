import { profilePath } from '@/lib/treks/copy';

const W = 640;
const H = 150;

/** Elevation profile as plain SVG, rendered on the server (no script needed). */
export function ProfileChart({ profile, label }: { profile: Array<[number, number]>; label: string }) {
  if (profile.length < 2) return null;
  const { line, area, min, max } = profilePath(profile, W, H);
  const km = profile[profile.length - 1][0];
  return (
    <figure className="trek-profile">
      <div className="trek-profile-box">
        <span className="trek-profile-y is-top">{max.toLocaleString('en-US')} m</span>
        <span className="trek-profile-y is-bottom">{min.toLocaleString('en-US')} m</span>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`${label}: from ${min.toLocaleString('en-US')} m to ${max.toLocaleString('en-US')} m over ${km} km`}>
          <path d={area} className="trek-profile-area" />
          <path d={line} className="trek-profile-line" vectorEffect="non-scaling-stroke" />
        </svg>
      </div>
      <div className="trek-profile-x"><span>0 km</span><span>{km} km</span></div>
      <figcaption>{label}. Heights come from a terrain model of about 30 m detail, so sharp ridges and gorges are smoothed.</figcaption>
    </figure>
  );
}
