import React, { useRef, useEffect, useState, forwardRef, useImperativeHandle } from 'react';
import { GESTURE_CONFIG } from '../utils/gestures.js';
import { renderStrokesToCroppedPng } from '../utils/snapshot.js';
import { Pen, Eraser, RotateCcw, Trash2, Keyboard, Send, Plus, Minus, Equal, X as MultiplyIcon } from 'lucide-react';

const InkCanvas = forwardRef(function InkCanvas({
  width = 1280,
  height = 720,
  activeGestureState = null,
  isMouseMode = false,
  onSubmitLine,
  onSubmitDirectLatex,
  onClearLine
}, ref) {
  const canvasRef = useRef(null);
  const [strokes, setStrokes] = useState([]); // Array of strokes: [ [ {x, y, color, size}, ... ], ... ]
  const [currentStroke, setCurrentStroke] = useState([]);
  const isPointerDownRef = useRef(false);

  // Drawing Tools State
  const [brushSize, setBrushSize] = useState(7);
  const [brushColor, setBrushColor] = useState('#C6FF3D');
  const [tool, setTool] = useState('pen'); // 'pen' | 'eraser'
  const [showKeypad, setShowKeypad] = useState(false);
  const [directInputText, setDirectInputText] = useState('');

  // Expose methods to parent
  useImperativeHandle(ref, () => ({
    clearStrokes: () => {
      setStrokes([]);
      setCurrentStroke([]);
    },
    undoStroke: () => {
      setStrokes(prev => prev.slice(0, -1));
    },
    eraseAt: (cx, cy, radius = 45) => {
      setStrokes(prevStrokes => {
        let modified = false;
        const newStrokes = [];

        for (const stroke of prevStrokes) {
          let currentSubStroke = [];
          for (const pt of stroke) {
            const dist = Math.hypot(pt.x - cx, pt.y - cy);
            if (dist > radius) {
              currentSubStroke.push(pt);
            } else {
              modified = true;
              if (currentSubStroke.length >= 2) {
                newStrokes.push(currentSubStroke);
              }
              currentSubStroke = [];
            }
          }
          if (currentSubStroke.length >= 2) {
            newStrokes.push(currentSubStroke);
          }
        }

        return modified ? newStrokes : prevStrokes;
      });
    },
    getStrokesCount: () => strokes.length + (currentStroke.length > 0 ? 1 : 0),
    getSnapshotPng: () => {
      const all = [...strokes];
      if (currentStroke.length > 0) all.push(currentStroke);
      return renderStrokesToCroppedPng(all, width, height);
    },
    addPointToCurrentStroke: (pt) => {
      setCurrentStroke(prev => [...prev, { ...pt, color: brushColor, size: brushSize }]);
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

  // Render canvas loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, width, height);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const drawSingleStroke = (pts) => {
      if (!pts || pts.length === 0) return;
      const strokeColor = pts[0].color || '#C6FF3D';
      const strokeWidth = pts[0].size || 6;

      ctx.save();
      ctx.strokeStyle = strokeColor;
      ctx.fillStyle = strokeColor;
      ctx.lineWidth = strokeWidth;
      ctx.shadowColor = strokeColor;
      ctx.shadowBlur = 12;

      if (pts.length === 1) {
        ctx.beginPath();
        ctx.arc(pts[0].x, pts[0].y, strokeWidth / 2, 0, Math.PI * 2);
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

    // Render saved strokes
    strokes.forEach(s => drawSingleStroke(s));

    // Render active stroke
    if (currentStroke.length > 0) {
      drawSingleStroke(currentStroke);
    }

    // Render Gesture Cursor & Hold Progress Ring (Camera mode)
    if (activeGestureState && !isMouseMode) {
      const { smoothedPoint, drawPoint, holdProgress, activeHoldGesture, handCenter, isPinching } = activeGestureState;
      const pointer = smoothedPoint || drawPoint;

      // Precision Cursor: Dual-state Inking vs Pen-Lift Hover
      if (pointer) {
        ctx.save();
        if (isPinching) {
          // INKING (Pen Down): Glowing neon lime core with inking aura
          ctx.beginPath();
          ctx.arc(pointer.x, pointer.y, 8, 0, Math.PI * 2);
          ctx.fillStyle = '#C6FF3D';
          ctx.shadowColor = '#C6FF3D';
          ctx.shadowBlur = 18;
          ctx.fill();

          ctx.beginPath();
          ctx.arc(pointer.x, pointer.y, 14, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(198, 255, 61, 0.5)';
          ctx.lineWidth = 2;
          ctx.stroke();

          ctx.fillStyle = '#C6FF3D';
          ctx.font = 'bold 11px Inter, sans-serif';
          ctx.fillText('• INK', pointer.x + 16, pointer.y - 8);
        } else {
          // HOVER (Pen Lifted / Space): Dashed cyan targeting reticle (zero ink)
          ctx.beginPath();
          ctx.arc(pointer.x, pointer.y, 12, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(0, 240, 255, 0.75)';
          ctx.lineWidth = 1.8;
          ctx.setLineDash([4, 4]);
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(pointer.x, pointer.y, 3, 0, Math.PI * 2);
          ctx.fillStyle = '#FFFFFF';
          ctx.fill();

          ctx.fillStyle = '#00F0FF';
          ctx.font = 'bold 11px Inter, sans-serif';
          ctx.fillText('LIFTED (SPACE)', pointer.x + 16, pointer.y - 8);
        }
        ctx.restore();
      }

      // 1. Spatial Air Duster Circle (Wipes only the area under the Open Palm)
      if (activeGestureState.isOpenPalm && handCenter) {
        const eraserRadius = Math.max(35, Math.min(80, (activeGestureState.scale || 100) * 0.45));
        ctx.save();
        // Translucent eraser fill
        ctx.beginPath();
        ctx.arc(handCenter.x, handCenter.y, eraserRadius, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 61, 203, 0.16)';
        ctx.fill();

        // Dashed glowing pink ring
        ctx.strokeStyle = '#FF3DCB';
        ctx.lineWidth = 2.5;
        ctx.setLineDash([6, 5]);
        ctx.shadowColor = '#FF3DCB';
        ctx.shadowBlur = 14;
        ctx.stroke();

        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 11px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('AIR DUSTER (ERASING)', handCenter.x, handCenter.y - eraserRadius - 10);
        ctx.restore();
      }

      // 2. Fist Submit Hold Ring (Hold 800ms to submit)
      if (activeHoldGesture === 'fist' && holdProgress > 0 && handCenter) {
        const ringRadius = 50;
        const startAngle = -Math.PI / 2;
        const endAngle = startAngle + (Math.PI * 2 * holdProgress);
        const ringColor = '#FF3DCB';

        ctx.save();
        ctx.beginPath();
        ctx.arc(handCenter.x, handCenter.y, ringRadius, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
        ctx.lineWidth = 5;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(handCenter.x, handCenter.y, ringRadius, startAngle, endAngle);
        ctx.strokeStyle = ringColor;
        ctx.lineWidth = 6;
        ctx.shadowColor = ringColor;
        ctx.shadowBlur = 14;
        ctx.stroke();

        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 12px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('SUBMITTING...', handCenter.x, handCenter.y);
        ctx.restore();
      }
    }

    // Run Real-Time Spatial Air Duster Point Deletion under the Palm
    if (activeGestureState && !isMouseMode && activeGestureState.isOpenPalm && activeGestureState.handCenter) {
      const { handCenter, scale } = activeGestureState;
      const eraserRadius = Math.max(35, Math.min(80, (scale || 100) * 0.45));
      const cx = handCenter.x;
      const cy = handCenter.y;

      let modified = false;
      const newStrokes = [];

      for (const stroke of strokes) {
        let currentSubStroke = [];
        for (const pt of stroke) {
          const dist = Math.hypot(pt.x - cx, pt.y - cy);
          if (dist > eraserRadius) {
            currentSubStroke.push(pt);
          } else {
            modified = true;
            if (currentSubStroke.length >= 2) {
              newStrokes.push(currentSubStroke);
            }
            currentSubStroke = [];
          }
        }
        if (currentSubStroke.length >= 2) {
          newStrokes.push(currentSubStroke);
        }
      }

      if (modified) {
        setStrokes(newStrokes);
      }
    }
  }, [strokes, currentStroke, activeGestureState, isMouseMode, width, height]);

  // Pointer Event Fallback Handlers
  const handlePointerDown = (e) => {
    if (!isMouseMode) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const x = (e.clientX - rect.left) * (width / rect.width);
    const y = (e.clientY - rect.top) * (height / rect.height);
    isPointerDownRef.current = true;

    if (tool === 'eraser') {
      // Erase strokes near pointer (within 25px)
      setStrokes(prev => prev.filter(stroke => {
        return !stroke.some(pt => Math.hypot(pt.x - x, pt.y - y) < 25);
      }));
      return;
    }

    setCurrentStroke([{ x, y, color: brushColor, size: brushSize }]);
  };

  const handlePointerMove = (e) => {
    if (!isMouseMode || !isPointerDownRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const x = (e.clientX - rect.left) * (width / rect.width);
    const y = (e.clientY - rect.top) * (height / rect.height);

    if (tool === 'eraser') {
      setStrokes(prev => prev.filter(stroke => {
        return !stroke.some(pt => Math.hypot(pt.x - x, pt.y - y) < 25);
      }));
      return;
    }

    setCurrentStroke(prev => [...prev, { x, y, color: brushColor, size: brushSize }]);
  };

  const handlePointerUp = () => {
    if (!isMouseMode || !isPointerDownRef.current) return;
    isPointerDownRef.current = false;
    if (tool === 'pen' && currentStroke.length > 0) {
      setStrokes(prev => [...prev, currentStroke]);
      setCurrentStroke([]);
    }
  };

  // Quick Math symbol insert
  const handleSymbolClick = (sym) => {
    setDirectInputText(prev => prev + sym);
  };

  const handleDirectSubmit = () => {
    if (!directInputText.trim()) return;
    onSubmitDirectLatex?.(directInputText.trim());
    setDirectInputText('');
  };

  return (
    <div className="absolute inset-0 w-full h-full pointer-events-auto">
      {/* Underlying Canvas */}
      <canvas
        ref={canvasRef}
        width={width}
        height={height}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        className={`w-full h-full touch-none ${isMouseMode
            ? tool === 'eraser'
              ? 'cursor-cell'
              : 'cursor-crosshair'
            : 'pointer-events-none'
          }`}
      />

      {/* Mouse Mode Floating Toolbar */}
      {isMouseMode && (
        <div className="absolute top-3 right-3 z-30 flex flex-wrap items-center gap-2 bg-[#13131A]/90 backdrop-blur-md p-1.5 rounded-xl border border-[#282836] shadow-xl">
          {/* Tool Selector: Pen vs Eraser */}
          <div className="flex bg-[#1B1B24] rounded-lg p-0.5 border border-[#282836]">
            <button
              onClick={() => setTool('pen')}
              className={`p-1.5 rounded-md text-xs transition-colors ${tool === 'pen' ? 'bg-[#C6FF3D] text-black font-semibold' : 'text-gray-400 hover:text-white'
                }`}
              title="Pen Tool"
            >
              <Pen size={14} />
            </button>
            <button
              onClick={() => setTool('eraser')}
              className={`p-1.5 rounded-md text-xs transition-colors ${tool === 'eraser' ? 'bg-[#FF2D55] text-white font-semibold' : 'text-gray-400 hover:text-white'
                }`}
              title="Eraser Tool (drag to erase)"
            >
              <Eraser size={14} />
            </button>
          </div>

          {/* Brush Thickness */}
          <div className="flex items-center gap-1 px-1.5 py-1 bg-[#1B1B24] rounded-lg border border-[#282836]">
            {[
              { size: 4, label: 'Fine' },
              { size: 7, label: 'Med' },
              { size: 11, label: 'Bold' }
            ].map(b => (
              <button
                key={b.size}
                onClick={() => setBrushSize(b.size)}
                className={`px-1.5 py-0.5 rounded text-[10px] font-mono transition-colors ${brushSize === b.size ? 'bg-white/20 text-[#C6FF3D] font-bold' : 'text-gray-400'
                  }`}
              >
                {b.label}
              </button>
            ))}
          </div>

          {/* Color Palette */}
          <div className="flex items-center gap-1.5 px-1.5 py-1 bg-[#1B1B24] rounded-lg border border-[#282836]">
            {['#C6FF3D', '#FF3DCB', '#00F0FF', '#FFFFFF'].map(c => (
              <button
                key={c}
                onClick={() => setBrushColor(c)}
                style={{ backgroundColor: c }}
                className={`w-3.5 h-3.5 rounded-full transition-transform ${brushColor === c ? 'scale-125 ring-2 ring-white' : 'opacity-70 hover:opacity-100'
                  }`}
              />
            ))}
          </div>

          {/* Toggle Virtual Math Keyboard */}
          <button
            onClick={() => setShowKeypad(!showKeypad)}
            className={`px-2 py-1 rounded-lg border text-xs flex items-center gap-1 transition-colors ${showKeypad ? 'bg-[#FF3DCB]/20 border-[#FF3DCB] text-[#FF3DCB]' : 'bg-[#1B1B24] border-[#282836] text-gray-300'
              }`}
            title="Toggle Math Keyboard"
          >
            <Keyboard size={13} />
            <span className="font-mono text-[11px]">Keypad</span>
          </button>
        </div>
      )}

      {/* Direct Type / Math Keypad Drawer */}
      {(showKeypad || isMouseMode) && (
        <div className="absolute bottom-16 left-1/2 transform -translate-x-1/2 z-30 w-11/12 max-w-xl bg-[#13131A]/95 backdrop-blur-md border border-[#282836] rounded-2xl p-3 shadow-2xl">
          {/* Quick Direct Math Expression Input */}
          <div className="flex items-center gap-2 mb-2">
            <input
              type="text"
              value={directInputText}
              onChange={(e) => setDirectInputText(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleDirectSubmit()}
              placeholder="Yahan type karein (e.g. 2*x + 5 = 15 ya x^2 - 4)"
              className="flex-1 bg-[#0B0B10] border border-[#282836] focus:border-[#C6FF3D] rounded-xl px-3 py-1.5 text-xs font-mono text-gray-100 focus:outline-none"
            />
            <button
              onClick={handleDirectSubmit}
              disabled={!directInputText.trim()}
              className="px-3 py-1.5 rounded-xl bg-[#C6FF3D] hover:bg-[#b0f025] disabled:opacity-40 text-black text-xs font-semibold flex items-center gap-1 transition-all"
            >
              <Send size={12} />
              <span>Submit Step</span>
            </button>
          </div>

          {/* Math Quick-Buttons Grid */}
          <div className="grid grid-cols-10 gap-1 text-[11px] font-mono">
            {['x', '+', '-', '=', '*', '/', '^2', '(', ')', 'd/dx', 'int', '+ C', 'sin(x)', 'cos(x)', '2', '3', '4', '5', '0', '1'].map(sym => (
              <button
                key={sym}
                onClick={() => handleSymbolClick(sym)}
                className="py-1 rounded bg-[#1B1B24] hover:bg-[#282836] hover:text-[#C6FF3D] text-gray-300 border border-[#282836] transition-colors text-center"
              >
                {sym}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
});

export default InkCanvas;
