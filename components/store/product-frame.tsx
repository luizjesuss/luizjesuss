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

/* Each studio photo has a slightly different backdrop. Sample it once per
   image so the space around a narrow panel matches the photo exactly. */
const tones = new Map<string, string>();
function sampleTone(img: HTMLImageElement, x: number): string | null {
  const cached = tones.get(img.src);
  if (cached) return cached;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 1; canvas.height = 1;
    const context = canvas.getContext('2d', {willReadFrequently: true});
    if (!context) return null;
    context.drawImage(img, x + 4, 12, 12, 40, 0, 0, 1, 1);
    const [r, g, b] = context.getImageData(0, 0, 1, 1).data;
    const tone = `rgb(${r} ${g} ${b})`;
    tones.set(img.src, tone);
    return tone;
  } catch {
    return null;
  }
}

function Panel({image, alt, angle, eager, extra, onTone}: {image: string; alt: string; angle: number; eager?: boolean; extra?: string; onTone?: (tone: string) => void}) {
  const crop = panelCrop(image, angle);
  const cropX = crop?.x;
  const ref = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const img = ref.current;
    if (!img || !onTone || cropX === undefined) return;
    const read = () => { const tone = sampleTone(img, cropX); if (tone) onTone(tone); };
    if (img.complete && img.naturalWidth) read();
    else img.addEventListener('load', read, {once: true});
    return () => img.removeEventListener('load', read);
  }, [cropX, onTone]);

  if (!crop) {
    return <img className={'frame-single ' + (extra || '')} src={image} alt={alt} loading={eager ? 'eager' : 'lazy'} decoding="async"/>;
  }
  const style = {
    '--panel-ratio': `${crop.w} / ${crop.H}`,
    '--img-left': `${(-crop.x / crop.w) * 100}%`,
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
  return <span className={'frame ' + (className || '') + (hasHover ? ' has-hover' : '')} style={tone ? {backgroundColor: tone} : undefined}>
    <Panel image={image} alt={label} angle={angle} eager={eager} onTone={setTone}/>
    {hasHover && <Panel image={image} alt="" angle={hoverAngle} extra="frame-hover"/>}
  </span>;
}
