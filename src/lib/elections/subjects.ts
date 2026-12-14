/**
 * What a news link can be about: "candidate:h<id>" for a 2026 House candidate, "candidate:l<id>" for an elected
 * local head of 2022. Server only (it reads the election indexes).
 */
import { HOR, horCandidateHref, horCandidateWhere, localHead, localHeadHref } from './index';

export function newsSubject(subject: string): { name: string; href: string } | null {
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
  return h ? { name: `${h.head.en} (${h.head.post}, ${h.level.name})`, href: localHeadHref(h.head) } : null;
}

export const subjectFor = (kind: 'h' | 'l', id: number) => `candidate:${kind}${id}`;
