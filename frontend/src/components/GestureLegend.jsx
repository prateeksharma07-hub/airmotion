import React from 'react';
import { MousePointer, Hand, Grab, Sparkles, RotateCcw, Trash2, Send } from 'lucide-react';

export default function GestureLegend({
  activeGesture = 'none',
  holdProgress = 0,
  activeHoldGesture = null,
  isMouseMode = false,
  onToggleMouseMode,
  onClear,
  onUndo,
  onSubmit,
  hasStrokes = false,
  isSubmitting = false
}) {
  return (
    <div className="w-full bg-[#13131A] border-t border-[#282836] px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
      {/* Gesture Status Cards */}
      <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
        {/* Pinch / Draw */}
        <div className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border transition-all ${
          activeGesture === 'pinch' && !isMouseMode
            ? 'bg-[#C6FF3D]/15 border-[#C6FF3D] text-[#C6FF3D] glow-lime'
            : 'bg-[#1B1B24] border-[#282836] text-gray-400'
        }`}>
          <Sparkles size={14} className={activeGesture === 'pinch' && !isMouseMode ? 'text-[#C6FF3D] animate-pulse' : ''} />
          <div>
            <span className="font-semibold text-gray-200">Pinch</span>
            <span className="ml-1 text-[11px] opacity-75">= Likho (Draw)</span>
          </div>
        </div>

        {/* Open Palm / Erase */}
        <div className={`relative flex items-center gap-2 px-3 py-1.5 rounded-lg border transition-all overflow-hidden ${
          activeHoldGesture === 'palm' && !isMouseMode
            ? 'bg-amber-500/15 border-amber-400 text-amber-300'
            : 'bg-[#1B1B24] border-[#282836] text-gray-400'
        }`}>
          {activeHoldGesture === 'palm' && holdProgress > 0 && !isMouseMode && (
            <div
              className="absolute left-0 bottom-0 top-0 bg-amber-500/25 transition-all duration-75"
              style={{ width: `${Math.round(holdProgress * 100)}%` }}
            />
          )}
          <Hand size={14} className={activeHoldGesture === 'palm' && !isMouseMode ? 'text-amber-400 animate-pulse' : ''} />
          <div className="relative z-10">
            <span className="font-semibold text-gray-200">Open Palm</span>
            <span className="ml-1 text-[11px] opacity-75">= Erase (600ms)</span>
          </div>
        </div>

        {/* Fist / Submit */}
        <div className={`relative flex items-center gap-2 px-3 py-1.5 rounded-lg border transition-all overflow-hidden ${
          activeHoldGesture === 'fist' && !isMouseMode
            ? 'bg-[#FF3DCB]/15 border-[#FF3DCB] text-[#FF3DCB] glow-magenta'
            : 'bg-[#1B1B24] border-[#282836] text-gray-400'
        }`}>
          {activeHoldGesture === 'fist' && holdProgress > 0 && !isMouseMode && (
            <div
              className="absolute left-0 bottom-0 top-0 bg-[#FF3DCB]/30 transition-all duration-75"
              style={{ width: `${Math.round(holdProgress * 100)}%` }}
            />
          )}
          <Grab size={14} className={activeHoldGesture === 'fist' && !isMouseMode ? 'text-[#FF3DCB] animate-pulse' : ''} />
          <div className="relative z-10">
            <span className="font-semibold text-gray-200">Fist</span>
            <span className="ml-1 text-[11px] opacity-75">= Submit (800ms)</span>
          </div>
        </div>
      </div>

      {/* Manual Actions & Mode Toggles */}
      <div className="flex items-center gap-2">
        {/* Mouse Mode Toggle */}
        <button
          onClick={onToggleMouseMode}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border transition-colors ${
            isMouseMode
              ? 'bg-[#C6FF3D] border-[#C6FF3D] text-black font-semibold'
              : 'bg-[#1B1B24] border-[#282836] text-gray-300 hover:border-[#C6FF3D]/50'
          }`}
          title="Toggle Mouse / Touch writing mode (no camera required)"
        >
          <MousePointer size={13} />
          <span>{isMouseMode ? 'Mouse Mode ON' : 'Mouse Fallback'}</span>
        </button>

        {/* Undo */}
        <button
          onClick={onUndo}
          disabled={!hasStrokes || isSubmitting}
          className="p-1.5 rounded-lg bg-[#1B1B24] border border-[#282836] hover:border-gray-500 text-gray-300 disabled:opacity-40 disabled:hover:border-[#282836] transition-colors"
          title="Undo last stroke"
        >
          <RotateCcw size={14} />
        </button>

        {/* Clear */}
        <button
          onClick={onClear}
          disabled={!hasStrokes || isSubmitting}
          className="p-1.5 rounded-lg bg-[#1B1B24] border border-[#282836] hover:border-red-500/50 text-gray-300 hover:text-red-400 disabled:opacity-40 disabled:hover:border-[#282836] transition-colors"
          title="Clear all strokes on screen"
        >
          <Trash2 size={14} />
        </button>

        {/* Submit Line Button */}
        <button
          onClick={onSubmit}
          disabled={!hasStrokes || isSubmitting}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FF3DCB] hover:bg-[#e030b1] disabled:opacity-40 text-black font-semibold shadow-sm transition-all"
        >
          {isSubmitting ? (
            <>
              <div className="w-3 h-3 border-2 border-black/40 border-t-black rounded-full animate-spin" />
              <span>Checking...</span>
            </>
          ) : (
            <>
              <Send size={13} />
              <span>Submit Step</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
