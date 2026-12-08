import panels from './gallery-panels.json';

type Panel = {width: number; height: number; bounds: number[]};
const byFile = panels as Record<string, Panel>;

/** Names of the four studio angles every catalog photo is composed of. */
export const angleLabels = ['Frente', 'Lado', 'Costas', 'Peça'];

export type PanelCrop = {x: number; w: number; W: number; H: number};

/** Crop of one angle inside a four-panel catalog photo, or null when the photo is a single picture. */
export function panelCrop(image: string, angle: number): PanelCrop | null {
  const panel = byFile[image.split('/').pop() || ''];
  if (!panel || angle < 0 || angle > 3 || panel.bounds.length < 5) return null;
  const x = panel.bounds[angle] + 6;
  const w = panel.bounds[angle + 1] - x - 6;
  return {x, w, W: panel.width, H: panel.height};
}

export const hasAngles = (image: string) => panelCrop(image, 0) !== null;
