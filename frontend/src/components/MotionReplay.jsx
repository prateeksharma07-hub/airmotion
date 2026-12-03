import { useEffect, useMemo, useRef, useState } from 'react';
import { GitCompareArrows, Pause, Play } from 'lucide-react';
import { handConnections } from '../utils/handTracker.js';

const ink = { reference: '#85dfff', attempt: '#ffbd92' };

function TraceCanvas({ bounds, layers, position }) {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current;
    function paint() {
      const { clientWidth: width, clientHeight: height } = canvas;
      if (!width || !height) return;
      const density = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * density);
      canvas.height = Math.round(height * density);
      const ctx = canvas.getContext('2d');
      const scale = Math.min((width - 30) / (bounds.right - bounds.left), (height - 30) / (bounds.bottom - bounds.top));
      const centerX = (bounds.left + bounds.right) / 2, centerY = (bounds.top + bounds.bottom) / 2;
      const toScreen = ([x, y]) => [width / 2 - (x - centerX) * scale, height / 2 + (y - centerY) * scale];
      ctx.setTransform(density, 0, 0, density, 0, 0);
      ctx.lineCap = ctx.lineJoin = 'round';
      for (const { kind, frames } of layers) {
        ctx.strokeStyle = ctx.fillStyle = ink[kind];
        const frame = frames[position];
        for (const [handIndex, { points }] of frame.entries()) {
          ctx.globalAlpha = .46;
          ctx.lineWidth = 2;
          ctx.setLineDash([3, 5]);
          ctx.beginPath();
          frames.slice(0, position + 1).forEach((past, index) => {
            const point = toScreen(past[handIndex].points[0]);
            if (index === 0) ctx.moveTo(...point);
            else ctx.lineTo(...point);
          });
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.globalAlpha = .94;
          ctx.lineWidth = 2.5;
          const screen = points.map(toScreen);
          ctx.beginPath();
          for (const [from, to] of handConnections) {
            ctx.moveTo(...screen[from]);
            ctx.lineTo(...screen[to]);
          }
          ctx.stroke();
          ctx.beginPath();
          for (const [x, y] of screen) {
            ctx.moveTo(x + 2.9, y);
            ctx.arc(x, y, 2.9, 0, 2 * Math.PI);
          }
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    }
    const observer = new ResizeObserver(paint);
    observer.observe(canvas);
    paint();
    return () => observer.disconnect();
  }, [bounds, layers, position]);
  return <canvas ref={ref} role="img" aria-label={layers.length === 2 ? 'Overlaid reference and attempt hand landmarks' : layers[0].kind + ' hand landmarks and wrist trail'} />;
}

export default function MotionReplay({ reference, comparison }) {
  const [position, setPosition] = useState(comparison?.inspection ?? 0);
  const [playing, setPlaying] = useState(false);
  const [overlay, setOverlay] = useState(false);
  const traces = useMemo(() => comparison ? [
    { kind: 'reference', frames: comparison.pairs.map(pair => pair.reference) },
    { kind: 'attempt', frames: comparison.pairs.map(pair => pair.attempt) }
  ] : [{ kind: 'reference', frames: reference.frames }], [reference, comparison]);
  const last = traces[0].frames.length - 1;
  const bounds = useMemo(() => {
    const points = traces.flatMap(trace => trace.frames.flatMap(frame => frame.flatMap(hand => hand.points)));
    const x = points.map(point => point[0]), y = points.map(point => point[1]);
    return { left: Math.min(-.5, ...x), right: Math.max(.5, ...x), top: Math.min(-.5, ...y), bottom: Math.max(.5, ...y) };
  }, [traces]);

  useEffect(() => {
    if (!playing) return;
    let frame, start;
    const tick = now => {
      start ??= now;
      const next = Math.min(last, Math.floor((now - start) / 60));
      setPosition(next);
      if (next < last) frame = requestAnimationFrame(tick);
      else setPlaying(false);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, last]);

  const time = Math.round(position * 100 / last);
  return <div className="sm-replay">
    <div className={'sm-traces' + (overlay || traces.length === 1 ? ' single' : '')}>
      {overlay && traces.length === 2
        ? <div className="sm-trace"><span className="sm-trace-label both">Reference + attempt</span><TraceCanvas bounds={bounds} layers={traces} position={position} /></div>
        : traces.map(trace => <div className="sm-trace" key={trace.kind}>
          <span className={'sm-trace-label ' + trace.kind}>{trace.kind === 'reference' ? 'Reference' : 'Your attempt'}</span>
          <TraceCanvas bounds={bounds} layers={[trace]} position={position} />
        </div>)}
    </div>
    <div className="sm-replay-controls">
      <button type="button" className="sm-icon" onClick={() => setPlaying(!playing)} aria-label={playing ? 'Pause replay' : 'Play replay'}>{playing ? <Pause size={16} /> : <Play size={16} />}</button>
      <input type="range" min="0" max={last} value={position} aria-label="Replay position" aria-valuetext={time + '%'}
        onChange={event => { setPlaying(false); setPosition(Number(event.target.value)); }} />
      <span>{time}%</span>
      {traces.length === 2 && <button type="button" className="sm-secondary sm-overlay" onClick={() => setOverlay(!overlay)} aria-pressed={overlay}><GitCompareArrows size={15} /> Overlay</button>}
    </div>
  </div>;
}
