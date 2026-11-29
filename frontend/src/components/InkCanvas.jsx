import React, { useRef, useEffect, useState, forwardRef, useImperativeHandle } from 'react';
import { GESTURE_CONFIG } from '../utils/gestures.js';
import { renderStrokesToCroppedPng } from '../utils/snapshot.js';

const InkCanvas = forwardRef(function InkCanvas({
  width = 1280,
  height = 720,
  activeGestureState = null,
  isMouseMode = false,
  onSubmitLine,
  onClearLine
}, ref) {
  const canvasRef = useRef(null);
  const [strokes, setStrokes] = useState([]); // Array of strokes: [ [ {x, y}, ... ], ... ]
  const [currentStroke, setCurrentStroke] = useState([]);
  const isPointerDownRef = useRef(false);

  // Expose stroke count, methods, and snapshot export to parent
  useImperativeHandle(ref, () => ({
    clearStrokes: () => {
      setStrokes([]);
      setCurrentStroke([]);
    },
    undoStroke: () => {
      setStrokes(prev => prev.slice(0, -1));
    },
    getStrokesCount: () => strokes.length + (currentStroke.length > 0 ? 1 : 0),
    getSnapshotPng: () => {
      const all = [...strokes];
      if (currentStroke.length > 0) all.push(currentStroke);
      return renderStrokesToCroppedPng(all, width, height);
    },
    addPointToCurrentStroke: (pt) => {
      setCurrentStroke(prev => [...prev, pt]);
    },
    finishCurrentStroke: () => {
      setCurrentStroke(prev => {
        if (prev.length > 0) {
          setStrokes(s => [...s, prev]);
        }
        return [];
      });
    }
  }));

  // Re-render canvas whenever strokes or current drawing changes
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, width, height);

    // Draw completed strokes
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const drawSingleStroke = (pts, color = '#C6FF3D', lineWidth = 6) => {
      if (pts.length === 0) return;
      ctx.save();
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = lineWidth;
      ctx.shadowColor = color;
      ctx.shadowBlur = 12;

      if (pts.length === 1) {
        ctx.beginPath();
        ctx.arc(pts[0].x, pts[0].y, lineWidth / 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        return;
      }

      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length - 1; i++) {
        const xc = (pts[i].x + pts[i + 1].x) / 2;
        const yc = (pts[i].y + pts[i + 1].y) / 2;
        ctx.quadraticCurveTo(pts[i].x, pts[i].y, xc, yc);
      }
      ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
      ctx.stroke();
      ctx.restore();
    };

    // Render all saved strokes
    strokes.forEach(s => drawSingleStroke(s));

    // Render current active stroke
    if (currentStroke.length > 0) {
      drawSingleStroke(currentStroke);
    }

    // Render Gesture Cursor & Hold Progress Ring
    if (activeGestureState && !isMouseMode) {
      const { smoothedPoint, drawPoint, holdProgress, activeHoldGesture, handCenter, isPinching } = activeGestureState;

      // Finger tip pointer
      const pointer = smoothedPoint || drawPoint;
      if (pointer) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(pointer.x, pointer.y, isPinching ? 8 : 5, 0, Math.PI * 2);
        ctx.fillStyle = isPinching ? '#C6FF3D' : 'rgba(198, 255, 61, 0.4)';
        ctx.shadowColor = '#C6FF3D';
        ctx.shadowBlur = 16;
        ctx.fill();
        ctx.restore();
      }

      // Hold Progress Ring (Palm or Fist)
      if (holdProgress > 0 && activeHoldGesture && handCenter) {
        const ringRadius = 50;
        const startAngle = -Math.PI / 2;
        const endAngle = startAngle + (Math.PI * 2 * holdProgress);
        const ringColor = activeHoldGesture === 'fist' ? '#FF3DCB' : '#FFB800'; // Magenta for fist, Amber for palm

        ctx.save();
        // Background track circle
        ctx.beginPath();
        ctx.arc(handCenter.x, handCenter.y, ringRadius, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
        ctx.lineWidth = 5;
        ctx.stroke();

        // Progress arc
        ctx.beginPath();
        ctx.arc(handCenter.x, handCenter.y, ringRadius, startAngle, endAngle);
        ctx.strokeStyle = ringColor;
        ctx.lineWidth = 6;
        ctx.shadowColor = ringColor;
        ctx.shadowBlur = 14;
        ctx.stroke();

        // Text label
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 12px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const label = activeHoldGesture === 'fist' ? 'SUBMITTING...' : 'ERASING...';
        ctx.fillText(label, handCenter.x, handCenter.y);
        ctx.restore();
      }
    }
  }, [strokes, currentStroke, activeGestureState, isMouseMode, width, height]);

  // Mouse / Pointer Event Fallback Handlers
  const handlePointerDown = (e) => {
    if (!isMouseMode) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const x = (e.clientX - rect.left) * (width / rect.width);
    const y = (e.clientY - rect.top) * (height / rect.height);
    isPointerDownRef.current = true;
    setCurrentStroke([{ x, y }]);
  };

  const handlePointerMove = (e) => {
    if (!isMouseMode || !isPointerDownRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const x = (e.clientX - rect.left) * (width / rect.width);
    const y = (e.clientY - rect.top) * (height / rect.height);
    setCurrentStroke(prev => [...prev, { x, y }]);
  };

  const handlePointerUp = () => {
    if (!isMouseMode || !isPointerDownRef.current) return;
    isPointerDownRef.current = false;
    if (currentStroke.length > 0) {
      setStrokes(prev => [...prev, currentStroke]);
      setCurrentStroke([]);
    }
  };

  return (
    <canvas
      ref={canvasRef}
      width={width}
      height={height}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerUp}
      className={`absolute inset-0 w-full h-full touch-none z-10 ${isMouseMode ? 'cursor-crosshair' : 'pointer-events-none'}`}
    />
  );
});

export default InkCanvas;
