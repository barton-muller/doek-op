import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { Curtain } from './curtain';
import { party } from './party';
import { fanfare } from './sound';
import { draw, hasSprite } from './sprites';
import './stage.css';

export interface StageCard { id: string; title: string; icon: string; done: boolean; info: string }
export interface DockButton { id: string; label: string; title: string; onClick: () => void }
export interface StageHandle { celebrate: (sound: boolean, done: () => void) => void; fanfare: () => void }

export function Sprite({ name }: { name: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => { if (ref.current) draw(ref.current, hasSprite(name) ? name : 'doekje'); }, [name]);
  return <canvas ref={ref} width={32} height={32} aria-hidden="true" />;
}

const Tick = () => <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#FFFCF0" strokeWidth="4" strokeLinecap="square" aria-hidden="true"><path d="M4 13l5 5L20 6" /></svg>;

interface Props {
  open: boolean; // curtain open
  dim: boolean; // the show is over: lights down, nothing moves
  cards: StageCard[]; // empty = a free day
  hint: string;
  dock: DockButton[]; // extra actions, drawn on the closed curtain
  notice?: { label: string; title: string; onClick: () => void }; // small warning at the top of the closed curtain
  onUndo?: () => void; // "toch niet gedaan", bottom right of the closed curtain
  onTap: () => void;
  onCheck: (id: string) => void;
  ref?: Ref<StageHandle>;
}

// The animated stage: a pixel-art curtain over the day's task cards. Self-contained artwork, see stage.css.
// Everything around it (top bar, navigation, dialogs) is Material.
export function Stage({ open, dim, cards, hint, dock, notice, onUndo, onTap, onCheck, ref }: Props) {
  const stage = useRef<HTMLDivElement>(null), cloth = useRef<HTMLCanvasElement>(null), valance = useRef<HTMLCanvasElement>(null);
  const party_ = useRef<HTMLCanvasElement>(null), yay = useRef<HTMLDivElement>(null);
  const curtain = useRef<Curtain>(undefined);
  const [info, setInfo] = useState<string | null>(null);

  useEffect(() => {
    const c = new Curtain(stage.current!, cloth.current!, valance.current!);
    curtain.current = c;
    const paint = () => { c.paint(); c.paintValance(); };
    paint();
    const ro = new ResizeObserver(paint);
    ro.observe(stage.current!);
    return () => { ro.disconnect(); c.stop(); };
  }, []);
  useEffect(() => { curtain.current?.set(open); if (!open) setInfo(null); }, [open]);

  useImperativeHandle(ref, () => ({
    celebrate: (sound, done) => party(party_.current!, yay.current!, sound, done),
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
              {c && <button className="pbtn info" aria-label={`Info over ${c.title}`} aria-expanded={info === c.id} onClick={() => setInfo(info === c.id ? null : c.id)}>i</button>}
              <button className="check" hidden={!c} disabled={!!c?.done} aria-label={c ? `${c.title} afvinken` : ''} onClick={() => c && onCheck(c.id)}><Tick /></button>
              {c && info === c.id && <p className="note">{c.info}</p>}
            </article>
          ))}
        </div>
        <button className={`curtain${open ? ' open' : ''}${dim ? ' dim' : ''}`} aria-label="Open het gordijn" tabIndex={open || dim ? -1 : 0} disabled={dim} onClick={onTap}>
          <canvas ref={cloth} />
          {hint && !dim && <span className="hint">{hint}</span>}
        </button>
        {dim && !open && <div className="lights" aria-hidden="true"><span>Klaar voor vandaag</span></div>}
        <canvas ref={valance} className="valance" aria-hidden="true" />
        {!open && notice && <button className="pbtn notice" aria-label={notice.title} onClick={notice.onClick}>{notice.label}</button>}
        {!open && onUndo && <button className="pbtn undo" onClick={onUndo}>Toch niet gedaan</button>}
        {!open && dock.length > 0 && (
          <div className="dock">
            {dock.map((b) => <button key={b.id} className="pbtn" aria-label={b.title} onClick={b.onClick}>{b.label}</button>)}
          </div>
        )}
      </div>
      <canvas ref={party_} className="party" hidden aria-hidden="true" />
      <div ref={yay} className="yay" role="status" hidden><span>Goed gedaan!</span></div>
    </div>
  );
}
