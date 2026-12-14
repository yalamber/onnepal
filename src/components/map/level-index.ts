import { decodeNation, indexLevels, type LevelIndex, type LevelShape } from '@/lib/coords';

// Large and shared by every tool that places a point in its local level: fetched once a session.
let levelsOnce: Promise<{ index: LevelIndex[]; nation: ReturnType<typeof decodeNation> }> | null = null;

/** The 753 local levels' outlines and Nepal's own, indexed for `locate`. A failure is not kept: the next call asks again. */
export const loadLevels = () => (levelsOnce ??= fetch('/map-assets/locallevels-all.json')
  .then((r) => (r.ok ? r.json() as Promise<{ levels: LevelShape[]; nation?: string[] }> : Promise.reject(new Error(String(r.status)))))
  .then((j) => ({ index: indexLevels(j.levels), nation: decodeNation(j.nation ?? []) }))
  .catch((e) => { levelsOnce = null; throw e; }));
