import { useEffect, useImperativeHandle, useRef, type Ref } from 'react';
import { Curtain } from './curtain';
import { party } from './party';
import { fanfare } from './sound';
import { draw, hasSprite } from './sprites';
import './stage.css';

export interface StageCard { id: string; title: string; icon: string; done: boolean }
export interface StageHandle { celebrate: (sound: boolean, done: () => void) => void; wiggle: () => void; fanfare: () => void }

export function Sprite({ name }: { name: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => { if (ref.current) draw(ref.current, hasSprite(name) ? name : 'doekje'); }, [name]);
  return <canvas ref={ref} width={32} height={32} aria-hidden="true" />;
}

const Tick = () => <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#FFFCF0" strokeWidth="4" strokeLinecap="square" aria-hidden="true"><path d="M4 13l5 5L20 6" /></svg>;

interface Props {
  open: boolean; // curtain open
  cards: StageCard[]; // empty = a free day
  hint: string;
  onTap: () => void;
  onCheck: (id: string) => void;
  ref?: Ref<StageHandle>;
}

// The animated stage: a pixel-art curtain over the day's task cards. Self-contained artwork, see stage.css.
// Everything around it (top bar, navigation, buttons, text) is Material.
export function Stage({ open, cards, hint, onTap, onCheck, ref }: Props) {
  const stage = useRef<HTMLDivElement>(null), cloth = useRef<HTMLCanvasElement>(null), valance = useRef<HTMLCanvasElement>(null);
  const party_ = useRef<HTMLCanvasElement>(null), yay = useRef<HTMLDivElement>(null), btn = useRef<HTMLButtonElement>(null);
  const curtain = useRef<Curtain>(undefined);

  useEffect(() => {
    const c = new Curtain(stage.current!, cloth.current!, valance.current!);
    curtain.current = c;
    const paint = () => { c.paint(); c.paintValance(); };
    paint();
    const ro = new ResizeObserver(paint);
    ro.observe(stage.current!);
    return () => { ro.disconnect(); c.stop(); };
  }, []);
  useEffect(() => { curtain.current?.set(open); }, [open]);

  useImperativeHandle(ref, () => ({
    celebrate: (sound, done) => party(party_.current!, yay.current!, sound, done),
    wiggle: () => { const b = btn.current!; b.classList.remove('wiggle'); void b.offsetWidth; b.classList.add('wiggle'); },
    fanfare: () => { if (!matchMedia('(prefers-reduced-motion: reduce)').matches) fanfare(); },
  }), []);

  return (
    <div className="stage-art">
      <div className="stage" ref={stage}>
        <div className="scene" inert={!open}>
          {(cards.length ? cards : [null]).map((c) => (
            <article key={c?.id ?? 'free'} className={c?.done ? 'card done' : 'card'}>
              <Sprite name={c ? c.icon : 'koffie'} />
              <h2>{c ? c.title : 'Vrije dag'}</h2>
              <button className="check" hidden={!c} disabled={!!c?.done} aria-label={c ? `${c.title} volbracht` : ''} onClick={() => c && onCheck(c.id)}><Tick /></button>
            </article>
          ))}
        </div>
        <button ref={btn} className={open ? 'curtain open' : 'curtain'} aria-label="Open het gordijn" tabIndex={open ? -1 : 0} onClick={onTap}>
          <canvas ref={cloth} />
          <span className="hint">{hint}</span>
        </button>
        <canvas ref={valance} className="valance" aria-hidden="true" />
      </div>
      <canvas ref={party_} className="party" hidden aria-hidden="true" />
      <div ref={yay} className="yay" role="status" hidden><span>Goed gedaan!</span></div>
    </div>
  );
}
