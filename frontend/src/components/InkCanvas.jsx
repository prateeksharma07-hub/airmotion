import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Eraser, Pen } from 'lucide-react';
import { predictDigit } from '../utils/digitPreview.js';
import { renderStrokesToCroppedPng } from '../utils/snapshot.js';

function drawStroke(ctx, points) {
  if (!points.length) return;
  const first = points[0];
  ctx.strokeStyle = ctx.fillStyle = '#d4f982';
  ctx.lineWidth = 3.8;
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.beginPath();
  if (points.length === 1) {
    ctx.arc(first.x, first.y, ctx.lineWidth / 2, 0, 2 * Math.PI);
    ctx.fill();
    return;
  }
  ctx.moveTo(first.x, first.y);
  for (let index = 1; index < points.length - 1; index++) {
    const point = points[index], next = points[index + 1];
    ctx.quadraticCurveTo(point.x, point.y, (point.x + next.x) / 2, (point.y + next.y) / 2);
  }
  const last = points.at(-1);
  ctx.lineTo(last.x, last.y);
  ctx.stroke();
}

function drawGesture(ctx, frame) {
  if (!frame) return;
  const { handCenter, isOpenPalm, activeHoldGesture, holdProgress, scale, isPenDown } = frame;
  const pointer = frame.smoothedPoint || frame.drawPoint;
  const holding = activeHoldGesture === 'fist' || isOpenPalm;
  const center = holding ? handCenter : pointer;
  if (!center) return;
  const radius = isOpenPalm ? Math.max(22, Math.min(58, (scale || 80) * .45))
    : holding ? 25 : isPenDown ? 5 : 9;
  ctx.lineWidth = holding ? 2.5 : 1.4;
  ctx.strokeStyle = isOpenPalm ? '#ffd19a' : '#d4f982';
  ctx.fillStyle = isPenDown && !holding ? '#d4f982' : 'rgba(212,249,130,.08)';
  ctx.beginPath();
  ctx.arc(center.x, center.y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  if (activeHoldGesture === 'fist') {
    ctx.beginPath();
    ctx.strokeStyle = '#fff6e3';
    ctx.lineWidth = 4;
    ctx.arc(center.x, center.y, radius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * holdProgress);
    ctx.stroke();
  }
}

const InkCanvas = forwardRef(function InkCanvas({ isMouseMode, onInkState, locked = false }, ref) {
  const rootRef = useRef(null);
  const savedCanvasRef = useRef(null);
  const liveCanvasRef = useRef(null);
  const model = useRef({
    strokes: [], active: [], gesture: null, revision: 0, pointerId: null,
    dimensions: { width: 0, height: 0, pixelRatio: 1 }, raf: null, savedDirty: true,
    lastPrediction: 0, reported: { count: 0, digit: null, active: false }, locked: false
  }).current;
  model.locked = locked;
  const [tool, setTool] = useState('pen');

  function report(force = false) {
    const { strokes, active } = model;
    const count = strokes.length + Number(active.length > 0);
    const now = performance.now();
    if (!force && now - model.lastPrediction < 55 && count === model.reported.count) return;
    model.lastPrediction = now;
    const digit = count === 1 ? predictDigit(active.length ? [active] : strokes) : null;
    if (count !== model.reported.count || digit !== model.reported.digit || Boolean(active.length) !== model.reported.active) {
      model.reported = { count, digit, active: Boolean(active.length) };
      onInkState?.(model.reported);
    }
  }

  function paint() {
    model.raf = null;
    const { width, height, pixelRatio } = model.dimensions;
    const saved = savedCanvasRef.current?.getContext('2d');
    const live = liveCanvasRef.current?.getContext('2d');
    if (!saved || !live || !width || !height) return;
    if (model.savedDirty) {
      saved.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      saved.clearRect(0, 0, width, height);
      for (const stroke of model.strokes) drawStroke(saved, stroke);
      model.savedDirty = false;
    }
    live.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    live.clearRect(0, 0, width, height);
    drawStroke(live, model.active);
    drawGesture(live, model.gesture);
  }

  function schedule(savedDirty = false) {
    model.savedDirty ||= savedDirty;
    model.raf ??= requestAnimationFrame(paint);
  }

  function addPoint(point) {
    if (model.locked) return;
    const last = model.active.at(-1);
    if (last && Math.hypot(point.x - last.x, point.y - last.y) < 0.8) return;
    if (model.active.length >= 1800) return;
    model.active.push({ x: point.x, y: point.y });
    model.revision++;
    report();
    schedule();
  }

  function finish(trim = 0) {
    if (!model.active.length) return;
    if (trim && model.active.length >= 5) model.active.splice(-trim);
    model.strokes.push(model.active);
    model.active = [];
    model.revision++;
    report(true);
    schedule(true);
  }

  function erase(x, y, radius) {
    if (model.locked) return;
    let removed = false;
    const strokes = [];
    for (const stroke of model.strokes) {
      let run = [];
      for (const point of stroke) {
        if (Math.hypot(point.x - x, point.y - y) <= radius) {
          if (run.length) strokes.push(run);
          run = [];
          removed = true;
        } else run.push(point);
      }
      if (run.length) strokes.push(run);
    }
    if (!removed) return;
    model.strokes = strokes;
    model.revision++;
    report(true);
    schedule(true);
  }

  useImperativeHandle(ref, () => ({
    addPointToCurrentStroke: addPoint,
    finishCurrentStroke: finish,
    eraseAt: erase,
    setGestureFrame(frame) {
      if (!isMouseMode && (frame?.drawPoint || model.gesture)) {
        model.gesture = frame?.drawPoint ? frame : null;
        schedule();
      }
    },
    clearStrokes() {
      model.strokes = [];
      model.active = [];
      model.revision++;
      report(true);
      schedule(true);
    },
    undoStroke() {
      if (model.active.length) model.active = [];
      else model.strokes.pop();
      model.revision++;
      report(true);
      schedule(true);
    },
    getRevision: () => model.revision,
    getSnapshotPng() {
      const { width, height } = model.dimensions;
      const all = model.active.length ? [...model.strokes, model.active] : model.strokes;
      return renderStrokesToCroppedPng(all, width, height);
    }
  }));

  useEffect(() => {
    const root = rootRef.current;
    const resize = () => {
      const width = root.clientWidth, height = root.clientHeight;
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
      if (!width || !height) return;
      const previous = model.dimensions;
      if (previous.width && previous.height && (previous.width !== width || previous.height !== height)) {
        for (const path of [...model.strokes, model.active]) {
          for (const point of path) {
            point.x *= width / previous.width;
            point.y *= height / previous.height;
          }
        }
      }
      model.dimensions = { width, height, pixelRatio };
      for (const canvas of [savedCanvasRef.current, liveCanvasRef.current]) {
        canvas.width = Math.round(width * pixelRatio);
        canvas.height = Math.round(height * pixelRatio);
      }
      schedule(true);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(root);
    resize();
    return () => {
      observer.disconnect();
      if (model.raf != null) cancelAnimationFrame(model.raf);
      model.raf = null;
    };
  }, []);

  useEffect(() => {
    model.gesture = null;
    model.pointerId = null;
    finish();
    schedule();
  }, [isMouseMode]);

  function applyPointer(event) {
    const rect = rootRef.current.getBoundingClientRect();
    const coalesced = event.nativeEvent.getCoalescedEvents?.();
    const points = coalesced?.length ? coalesced : [event];
    for (const point of points) {
      const x = point.clientX - rect.left, y = point.clientY - rect.top;
      if (tool === 'eraser') erase(x, y, 17);
      else addPoint({ x, y });
    }
  }

  function start(event) {
    if (!isMouseMode || model.locked || event.button !== 0 || model.pointerId != null) return;
    model.pointerId = event.pointerId;
    event.currentTarget.setPointerCapture(event.pointerId);
    applyPointer(event);
  }

  function stop(event) {
    if (model.pointerId !== event.pointerId) return;
    model.pointerId = null;
    finish();
  }

  return (
    <div className="studio-ink" ref={rootRef}>
      <canvas ref={savedCanvasRef} aria-hidden="true" />
      <canvas
        ref={liveCanvasRef}
        className={isMouseMode && !locked ? 'pointer-ink ' + tool : ''}
        onPointerDown={start}
        onPointerMove={event => { if (model.pointerId === event.pointerId) applyPointer(event); }}
        onPointerUp={stop}
        onPointerCancel={stop}
        onLostPointerCapture={stop}
        aria-label="Math drawing canvas"
      />
      {isMouseMode && (
        <div className="studio-pencil-tools" aria-label="Drawing tools">
          <button type="button" title="Pen" aria-label="Pen" aria-pressed={tool === 'pen'} onClick={() => setTool('pen')}><Pen size={15} /></button>
          <button type="button" title="Eraser" aria-label="Eraser" aria-pressed={tool === 'eraser'} onClick={() => setTool('eraser')}><Eraser size={16} /></button>
        </div>
      )}
    </div>
  );
});

export default InkCanvas;
