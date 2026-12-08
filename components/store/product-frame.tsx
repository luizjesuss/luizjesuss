'use client';

import {useEffect, useRef, useState, type CSSProperties} from 'react';
import {angleLabels, panelCrop} from '../../lib/gallery';

type Props = {
  image: string;
  name: string;
  angle?: number;
  /** Second angle revealed on hover, for product cards. */
  hoverAngle?: number;
  className?: string;
  eager?: boolean;
};

/* Each studio photo has its own backdrop, lighter near the floor and darker
   at the top. Sample the outer columns of the panel in horizontal bands and
   paint the same vertical gradient behind it, so a narrow panel blends into
   the frame instead of showing as a box. */
const tones = new Map<string, string>();
const BANDS = 12;
function sampleBackdrop(img: HTMLImageElement, x: number, w: number): string | null {
  const key = img.src + '#' + x;
  const cached = tones.get(key);
  if (cached) return cached;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 2; canvas.height = BANDS;
    const context = canvas.getContext('2d', {willReadFrequently: true});
    if (!context) return null;
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    const h = img.naturalHeight;
    context.drawImage(img, x + 2, 0, 10, h, 0, 0, 1, BANDS);
    context.drawImage(img, x + w - 12, 0, 10, h, 1, 0, 1, BANDS);
    const data = context.getImageData(0, 0, 2, BANDS).data;
    const stops: string[] = [];
    let previous: number[] | null = null;
    for (let band = 0; band < BANDS; band++) {
      // Use the greyer of the two edges: a neighbouring panel's hair or arm
      // can reach one side, never the plain backdrop on both.
      const left = [0, 1, 2].map(c => data[band * 8 + c]);
      const right = [0, 1, 2].map(c => data[band * 8 + 4 + c]);
      const chroma = (rgb: number[]) => Math.max(...rgb) - Math.min(...rgb);
      let rgb = chroma(left) <= chroma(right) ? left : right;
      if (chroma(rgb) > 24 && previous) rgb = previous;
      previous = rgb;
      stops.push(`rgb(${rgb.join(' ')}) ${Math.round(((band + .5) / BANDS) * 100)}%`);
    }
    const gradient = `linear-gradient(180deg, ${stops.join(', ')})`;
    tones.set(key, gradient);
    return gradient;
  } catch {
    return null;
  }
}

function Panel({image, alt, angle, eager, extra, onTone}: {image: string; alt: string; angle: number; eager?: boolean; extra?: string; onTone?: (tone: string) => void}) {
  const crop = panelCrop(image, angle);
  const cropX = crop?.x;
  const cropW = crop?.w;
  const ref = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const img = ref.current;
    if (!img || !onTone || cropX === undefined) return;
    const read = () => { const tone = sampleBackdrop(img, cropX, cropW as number); if (tone) onTone(tone); };
    if (img.complete && img.naturalWidth) read();
    else img.addEventListener('load', read, {once: true});
    return () => img.removeEventListener('load', read);
  }, [cropX, cropW, onTone]);

  if (!crop) {
    return <img className={'frame-single ' + (extra || '')} src={image} alt={alt} loading={eager ? 'eager' : 'lazy'} decoding="async"/>;
  }
  // Trim a few pixels top and bottom: some photos have a thin light border.
  const inset = 4;
  const visibleH = crop.H - inset * 2;
  const style = {
    '--panel-ratio': `${crop.w} / ${visibleH}`,
    '--img-left': `${(-crop.x / crop.w) * 100}%`,
    '--img-width': `${(crop.W / crop.w) * 100}%`,
    '--img-top': `${(-inset / visibleH) * 100}%`,
    '--img-height': `${(crop.H / visibleH) * 100}%`,
  } as CSSProperties;
  return <span className={'frame-panel ' + (extra || '')} style={style}>
    <img ref={ref} src={image} alt={alt} loading={eager ? 'eager' : 'lazy'} decoding="async"/>
  </span>;
}

/** Shows one studio angle of a product photo inside its own backdrop colour. */
export function ProductFrame({image, name, angle = 0, hoverAngle, className, eager}: Props) {
  const [tone, setTone] = useState('');
  const hasHover = hoverAngle !== undefined && panelCrop(image, hoverAngle) !== null;
  const label = panelCrop(image, angle) ? `${name}, ${angleLabels[angle].toLowerCase()}` : name;
  return <span className={'frame ' + (className || '') + (hasHover ? ' has-hover' : '')} style={tone ? {backgroundImage: tone} : undefined}>
    <Panel image={image} alt={label} angle={angle} eager={eager} onTone={setTone}/>
    {hasHover && <Panel image={image} alt="" angle={hoverAngle} extra="frame-hover"/>}
  </span>;
}
