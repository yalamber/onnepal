/**
 * What a news link can be about: "candidate:h<id>" for a 2026 House candidate, "candidate:l<id>" for an elected
 * local head or ward chair of 2022. Server only (it reads the election indexes and the ward chairs' file).
 */
import { HOR, horCandidateHref, horCandidateWhere, localHead, localHeadHref } from './index';
import { wardChairById, wardChairHref } from '@/lib/offices';

/** Null when the subject names no one; throws when the ward chairs cannot be read, rather than calling them gone. */
export async function newsSubject(subject: string): Promise<{ name: string; href: string } | null> {
  const m = /^candidate:([hl])(\d{1,9})$/.exec(subject);
  if (!m) return null;
  const id = Number(m[2]);
  if (m[1] === 'h') {
    const w = horCandidateWhere(id);
    if (!w) return null;
    const latin = HOR.who[String(id)]?.[1] ?? '';
    const name = latin.split('-').map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join(' ');
    return { name: `${name} (${w.constituency.nameEn})`, href: horCandidateHref(id, name) };
  }
  const h = localHead(id);
  if (h) return { name: `${h.head.en} (${h.head.post}, ${h.level.name})`, href: localHeadHref(h.head) };
  const w = await wardChairById(id);
  if (w === 'gone') throw new Error('The ward chairs could not be read');
  return w ? { name: `${w.chair.en} (ward ${w.chair.ward} chair, ${w.office.level!.name})`, href: wardChairHref(w.chair) } : null;
}

export const subjectFor = (kind: 'h' | 'l', id: number) => `candidate:${kind}${id}`;
