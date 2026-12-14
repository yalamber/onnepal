import { describe, expect, test } from 'vitest';
import { TOOLS } from '@/lib/tools';
import { staticSitemapPaths } from '@/lib/sitemap-paths';

describe('the list of tools', () => {
  test('each is a page the site has, named once', () => {
    const paths = new Set(staticSitemapPaths().map((p) => p.path));
    for (const t of TOOLS) {
      expect(paths.has(t.href.split('#')[0]), t.href).toBe(true);
      expect(t.title.length).toBeGreaterThan(3);
      expect(t.blurb.endsWith('.')).toBe(true);
    }
    expect(new Set(TOOLS.map((t) => t.href)).size).toBe(TOOLS.length);
    expect(new Set(TOOLS.map((t) => t.title)).size).toBe(TOOLS.length);
  });
});

import { TOOL_GROUPS, currentTool, toolsByGroup } from '@/lib/tools';

describe('the tools menu', () => {
  test('every tool is in a section, and every section has a tool', () => {
    const groups = toolsByGroup();
    expect(groups.map((g) => g.key)).toEqual(TOOL_GROUPS.map((g) => g.key));
    expect(groups.flatMap((g) => g.tools).length).toBe(TOOLS.length);
  });

  test('marks one entry for a page, ignoring the #part', () => {
    expect(currentTool('/date-converter')).toBe('/date-converter');
    expect(currentTool('/names')).toBe('/names');
    expect(currentTool('/data/forex')).toBe('/data/forex#convert');
    expect(currentTool('/tools')).toBeNull();
  });
});
