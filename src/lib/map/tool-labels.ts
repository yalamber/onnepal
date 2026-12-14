/**
 * The map's tool buttons: the word shown under each icon, and the fuller
 * description used for the hover text and the spoken name. The description
 * always contains the label, so what is seen and what is announced agree.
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
