/**
 * Plain text from members, made safe to show next to other text: no
 * control characters, no characters that are invisible or that reverse the
 * direction of the line they sit in, no towers of accents. The joiners
 * Nepali spelling needs (U+200C, U+200D) are kept.
 */

// Controls (not tab or newline), soft hyphen, zero-width space, direction marks and isolates,
// word joiner and invisible operators, BOM, and characters that only look blank.
const INVISIBLE = /[\u0000-\u0008\u000B-\u001F\u007F-\u009F­؜ᅟᅠ᠎​‎‏‪-‮⁠-⁩⠀ㅤ﻿ﾠ]|[\u{E0000}-\u{E007F}]/gu;

export function stripInvisible(s: string): string {
  return s.replace(INVISIBLE, '').replace(/(\p{M}{3})\p{M}+/gu, '$1');
}

/** True when there is at least one letter or digit: not just punctuation or symbols. */
export function hasWords(s: string): boolean {
  return /[\p{L}\p{N}]/u.test(s);
}

/** At most this many lines in a multi-line text; the rest runs on in the last one. */
const MAX_LINES = 9;

/** Tidy spacing; one line, or a few lines with at most one blank line in a row. */
export function cleanPlainText(v: unknown, multiline: boolean): string {
  if (typeof v !== 'string') return '';
  const s = stripInvisible(v.replace(/\r\n?/g, '\n'));
  if (!multiline) return s.replace(/\s+/g, ' ').trim();
  const lines = s.split('\n').map((line) => line.replace(/[ \t\f\v]+/g, ' ').trim()).join('\n').replace(/\n{3,}/g, '\n\n').trim().split('\n');
  return lines.length <= MAX_LINES ? lines.join('\n') : [...lines.slice(0, MAX_LINES - 1), lines.slice(MAX_LINES - 1).filter(Boolean).join(' ')].join('\n');
}
