/**
 * The map's tool buttons (icons): the name shown first in each one's tooltip,
 * and the fuller description shown under it and used as the spoken name. The
 * description always contains the name, so what is seen and what is announced
 * agree.
 */
export const TOOL_BUTTONS = {
  measure: { label: 'Measure', description: 'Measure distance and area' },
  route: { label: 'Draw', description: 'Draw a route and see its elevation profile' },
  inspect: { label: 'What’s here', description: 'What’s here? Coordinates, elevation and municipality of a point' },
  rings: { label: 'Rings', description: 'Rings: count hospitals and everyday places within set distances of a spot' },
  compare: { label: 'Compare', description: 'Compare two districts: click them on the map to set their figures side by side' },
  import: { label: 'Import', description: 'Import a GPX, KML or GeoJSON file' },
  data: { label: 'Your data', description: 'Your data: put a table of points or figures by district on the map' },
  image: { label: 'Save image', description: 'Save image: download the map as a PNG with its scale and credits' },
  saved: { label: 'Saved', description: 'My saved routes' },
  locate: { label: 'Locate', description: 'Locate me on the map' },
} as const satisfies Record<string, { label: string; description: string }>;

export type ToolButtonKey = keyof typeof TOOL_BUTTONS;

/**
 * What a tool's tooltip shows: the name, and under it what the description
 * adds. A description that opens with the name ("Rings: count …") is split
 * there; one that is a sentence of its own ("Measure distance and area") is
 * shown whole, as the title.
 */
export function tooltipParts(key: ToolButtonKey): { title: string; detail: string | null } {
  const { label, description } = TOOL_BUTTONS[key];
  if (description.toLowerCase().startsWith(label.toLowerCase())) {
    const rest = description.slice(label.length);
    const m = /^[:?]\s*(.+)$/.exec(rest);
    if (m) return { title: label, detail: m[1].charAt(0).toUpperCase() + m[1].slice(1) };
  }
  return { title: description, detail: null };
}
