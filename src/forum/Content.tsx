import { Fragment, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, ImageOff, Maximize2 } from 'lucide-react';
import { safeUrl } from '../api';
import { formatLine } from '../presentation.js';
import { Dialog } from './shared';
import type { Picture } from './model';

const blockTag = /\[([bcius]+)\]/gi;
const imageTag = /\[IMG=([^\]\n]{1,64})\]/gi;
export function shortText(value: string) {
  return value.normalize('NFKC').replace(imageTag, ' ').replace(blockTag, '')
    .replace(/\[([^\]\n|]+)\|https?:\/\/[^\]\n]+\]/gi, '$1')
    .replace(/https?:\/\/[^\s]{50,}/g, 'Link')
    .replace(/[\u3164\u115F\u1160\u2800\u200B-\u200D\uFEFF]/g, ' ')
    .split('\n').map(x => x.trim()).filter(line => /[\p{L}\p{N}]{2,}|\p{Extended_Pictographic}/u.test(line))
    .join(' ').replace(/\s+/g, ' ').trim().slice(0, 420);
}

function links(text: string) {
  const out: ReactNode[] = [];
  let start = 0;
  const re = /\[([^\]\n|]{1,120})\|(https?:\/\/[^\s\]]+)\]|https?:\/\/[^\s\]]+/gi;
  for (const match of text.matchAll(re)) {
    const url = safeUrl(match[2] || match[0]);
    if (!url) continue;
    out.push(text.slice(start, match.index), <a href={url} key={match.index} target="_blank" rel="noopener noreferrer nofollow ugc">{match[1] || match[0]}</a>);
    start = match.index + match[0].length;
  }
  out.push(text.slice(start));
  return out;
}

export function RichText({ text, images = [] }: { text: string; images?: Picture[] }) {
  const byKey = new Map(images.filter(p => p.key).map(p => [p.key, p]));
  const inline = new Set<Picture>();
  const cleanText = text.replace(/\r/g, '').replace(/\n{4,}/g, '\n\n\n');
  const body = cleanText.split('\n').map((line, i) => {
    const styled = formatLine(line.trimStart());
    const parts = styled.text.split(imageTag);
    return <div key={i} style={styled.style as CSSProperties} dir="auto">
      {parts.map((value, j) => {
        if (j % 2 === 0) return <Fragment key={j}>{links(value)}</Fragment>;
        const pic = byKey.get(value);
        if (!pic) return null;
        inline.add(pic);
        return <Gallery key={j} images={[pic]} inline/>;
      })}
      {!line && <br/>}
    </div>;
  });
  const rest = images.filter(i => !inline.has(i));
  return <div className="aa-rich">{body}{rest.length > 0 && <Gallery images={rest}/>}</div>;
}

export function Gallery({ images, inline = false, priority = false }: { images: Picture[]; inline?: boolean; priority?: boolean }) {
  const [index, select] = useState(0);
  const [zoom, show] = useState(false);
  const [broken, fail] = useState<string[]>([]);
  const start = useRef<number | null>(null);
  const current = images[index] || images[0];
  const cycle = (n: number) => select(i => (i + n + images.length) % images.length);
  if (!current) return null;
  const controls = images.length > 1 && <>
    <span className="aa-gallery-count" aria-live="polite">{index + 1}/{images.length}</span>
    <button type="button" className="aa-gallery-btn prev" aria-label="Imagem anterior" onClick={() => cycle(-1)}><ChevronLeft size={21}/></button>
    <button type="button" className="aa-gallery-btn next" aria-label="Próxima imagem" onClick={() => cycle(1)}><ChevronRight size={21}/></button>
    {images.length <= 12 && <span className="aa-dots">{images.map((p, i) => <i key={p.url} className={i === index ? 'current' : ''}/>)}</span>}
  </>;
  const keys = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); cycle(e.key === 'ArrowRight' ? 1 : -1); }
  };
  const touch = {
    onTouchStart: (e: React.TouchEvent) => { start.current = e.touches[0].clientX; },
    onTouchEnd: (e: React.TouchEvent) => {
      if (start.current == null || images.length < 2) return;
      const dx = e.changedTouches[0].clientX - start.current;
      if (Math.abs(dx) > 50) cycle(dx < 0 ? 1 : -1);
      start.current = null;
    },
  };
  const bad = broken.includes(current.url);
  return <div className={'aa-gallery' + (inline ? ' aa-inline-img' : '')} onKeyDown={keys} {...touch}>
    {bad ? <span className="aa-image-fail"><ImageOff/>Imagem indisponível</span> :
      <button type="button" className="aa-image" onClick={() => show(true)} aria-label="Ampliar imagem">
        {!inline && <img src={current.url} alt="" aria-hidden className="aa-image-fill" loading={priority ? 'eager' : 'lazy'} referrerPolicy="no-referrer"/>}
        <img className="aa-image-main" src={current.url} alt={'Imagem ' + (index + 1) + ' da publicação'} decoding="async"
          referrerPolicy="no-referrer" loading={priority ? 'eager' : 'lazy'} fetchPriority={priority ? 'high' : 'auto'}
          onError={() => fail(old => [...old, current.url])}/>
        <Maximize2 className="aa-maximize" size={19}/>
      </button>}
    {controls}
    {zoom && <Dialog label="Visualizar imagem" className="aa-lightbox" close={() => show(false)}>
      <div className="aa-zoomed"><img src={current.url} alt={'Imagem ampliada ' + (index + 1)} referrerPolicy="no-referrer"/>{controls}</div>
    </Dialog>}
  </div>;
}
