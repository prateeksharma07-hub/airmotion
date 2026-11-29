import React, { useState } from 'react';
import MathView from './MathView.jsx';
import {
  CheckCircle2,
  XCircle,
  HelpCircle,
  Edit2,
  Check,
  RotateCcw,
  Sparkles,
  BookOpen,
  Award,
  AlertTriangle
} from 'lucide-react';

/**
 * Animated SVG Red Pen Circle with organic wobble
 * Spec Section 7 & 8: "SVG ellipse, thoda wobble, stroke animate hota hai"
 */
function RedPenWobbleCircle({ className = '' }) {
  return (
    <svg
      className={`absolute inset-0 w-full h-full pointer-events-none overflow-visible ${className}`}
      viewBox="0 0 300 80"
      preserveAspectRatio="none"
    >
      <path
        d="M 15,40 C 15,18 70,8 150,8 C 230,8 285,18 285,40 C 285,62 230,72 150,72 C 60,72 10,58 25,35 C 35,20 90,14 160,15"
        fill="none"
        stroke="#FF2D55"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="red-pen-circle drop-shadow-[0_0_8px_rgba(255,45,85,0.6)]"
      />
    </svg>
  );
}

export default function NotebookPanel({
  topic = 'equation',
  onSelectTopic,
  problem = null,
  lines = [], // [ { id, latex, mathjs, verdict, mistakeType, hint, ambiguous, isProblem } ]
  onUpdateLine,
  onRetryLine,
  onResetNotebook,
  onOpenPracticeModal,
  onOpenStatsModal,
  isAnalyzing = false
}) {
  const [editingLineId, setEditingLineId] = useState(null);
  const [editLatexValue, setEditLatexValue] = useState('');

  const handleStartEdit = (line) => {
    setEditingLineId(line.id);
    setEditLatexValue(line.latex);
  };

  const handleSaveEdit = (line) => {
    onUpdateLine?.(line.id, editLatexValue);
    setEditingLineId(null);
  };

  const handleChipReplace = (line, oldSymbol, newSymbol) => {
    const updatedLatex = line.latex.replaceAll(oldSymbol, newSymbol);
    const updatedMathjs = line.mathjs ? line.mathjs.replaceAll(oldSymbol, newSymbol) : updatedLatex;
    onUpdateLine?.(line.id, updatedLatex, updatedMathjs);
  };

  // Find first incorrect line to circle
  const firstErrorLineIndex = lines.findIndex(l => l.verdict === 'incorrect');

  // Summary counts
  const correctCount = lines.filter(l => l.verdict === 'correct').length;
  const errorCount = lines.filter(l => l.verdict === 'incorrect').length;
  const isFinished = lines.length > 1 && lines[lines.length - 1]?.isFinished;

  return (
    <div className="flex flex-col h-full bg-[#13131A] border-l border-[#282836] overflow-hidden select-none">
      {/* Top Header */}
      <div className="p-4 border-b border-[#282836] bg-[#0E0E14] flex items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold text-gray-100 flex items-center gap-1.5">
              <span className="text-[#C6FF3D]">AirMath</span> Notebook
            </h2>
            <span className="px-2 py-0.5 rounded text-[10px] font-mono tracking-wider bg-[#FF3DCB]/15 border border-[#FF3DCB]/40 text-[#FF3DCB]">
              TEACHER MODE
            </span>
          </div>
          <p className="text-xs text-gray-400 mt-0.5">Line-by-line real-time symbolic verifier</p>
        </div>

        {/* Topic Selector */}
        <div className="flex items-center gap-1 bg-[#1B1B24] p-1 rounded-lg border border-[#282836]">
          {[
            { id: 'simplify', label: 'Simplify' },
            { id: 'equation', label: 'Equation' },
            { id: 'differentiate', label: 'Deriv' },
            { id: 'integrate', label: 'Integ' }
          ].map(t => (
            <button
              key={t.id}
              onClick={() => onSelectTopic(t.id)}
              className={`px-2.5 py-1 rounded text-xs transition-colors ${
                topic === t.id
                  ? 'bg-[#C6FF3D] text-black font-semibold shadow-sm'
                  : 'text-gray-400 hover:text-gray-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Notebook Lines Area */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {lines.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-6 text-gray-500">
            <div className="w-14 h-14 rounded-full bg-[#1B1B24] border border-[#282836] flex items-center justify-center mb-3 text-[#C6FF3D]">
              <BookOpen size={24} />
            </div>
            <h3 className="text-sm font-semibold text-gray-300 mb-1">Notebook Khali Hai</h3>
            <p className="text-xs text-gray-500 max-w-xs mb-4">
              Camera ke saamne ungli se pehla math problem likho, ya neeche practice set se load karo!
            </p>
            <button
              onClick={onOpenPracticeModal}
              className="px-3.5 py-1.5 rounded-lg bg-[#C6FF3D] hover:bg-[#b0f025] text-black text-xs font-semibold shadow-md transition-all flex items-center gap-1.5"
            >
              <Sparkles size={13} />
              <span>Generate Practice Problem</span>
            </button>
          </div>
        ) : (
          lines.map((line, idx) => {
            const isFirstError = idx === firstErrorLineIndex;
            const isEditing = editingLineId === line.id;

            return (
              <div
                key={line.id || idx}
                className={`relative rounded-xl p-3.5 border transition-all ${
                  line.isProblem
                    ? 'bg-[#181822] border-[#3B3B4F]'
                    : isFirstError
                    ? 'bg-[#FF2D55]/5 border-[#FF2D55]/60 shadow-[0_0_15px_rgba(255,45,85,0.15)]'
                    : line.verdict === 'correct'
                    ? 'bg-[#00E676]/5 border-[#00E676]/30'
                    : 'bg-[#1B1B24] border-[#282836]'
                }`}
              >
                {/* SVG Red Pen Wobble Circle on First Error */}
                {isFirstError && <RedPenWobbleCircle />}

                {/* Line Meta & Verdict Chip */}
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs text-gray-400">
                      {line.isProblem ? 'Problem:' : `Step ${idx}:`}
                    </span>

                    {/* Verdict Chips matching Spec Section 7 */}
                    {!line.isProblem && (
                      <>
                        {line.verdict === 'correct' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#00E676]/15 border border-[#00E676]/40 text-[#00E676]">
                            <CheckCircle2 size={12} />
                            <span>✓ sahi</span>
                          </span>
                        )}
                        {line.verdict === 'incorrect' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#FF2D55]/15 border border-[#FF2D55]/50 text-[#FF2D55]">
                            <XCircle size={12} />
                            <span>✗ galat</span>
                          </span>
                        )}
                        {line.verdict === 'unverified' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-500/15 border border-amber-500/40 text-amber-400" title={line.unverifiedReason || 'Ambiguous or unsupported step'}>
                            <HelpCircle size={12} />
                            <span>? verify nahi ho paya</span>
                          </span>
                        )}
                      </>
                    )}
                  </div>

                  {/* Edit / Type-to-fix toggle */}
                  <button
                    onClick={() => handleStartEdit(line)}
                    className="p-1 rounded text-gray-400 hover:text-[#C6FF3D] hover:bg-white/5 transition-colors"
                    title="Type karke fix karo"
                  >
                    <Edit2 size={13} />
                  </button>
                </div>

                {/* Math Expression Display or Inline Input Editor */}
                {isEditing ? (
                  <div className="flex items-center gap-2 mt-2">
                    <input
                      type="text"
                      value={editLatexValue}
                      onChange={(e) => setEditLatexValue(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleSaveEdit(line);
                        if (e.key === 'Escape') setEditingLineId(null);
                      }}
                      className="flex-1 bg-[#0E0E14] border border-[#C6FF3D] rounded px-2.5 py-1 text-sm font-mono text-gray-100 focus:outline-none"
                      autoFocus
                    />
                    <button
                      onClick={() => handleSaveEdit(line)}
                      className="p-1.5 rounded bg-[#C6FF3D] text-black hover:bg-[#b0f025]"
                    >
                      <Check size={14} />
                    </button>
                  </div>
                ) : (
                  <div className="text-lg py-1 px-1 font-mono text-gray-100 overflow-x-auto">
                    <MathView latex={line.latex} displayMode={false} />
                  </div>
                )}

                {/* Ambiguous Alternatives Chips (Spec Section 6) */}
                {line.ambiguous && line.ambiguous.length > 0 && (
                  <div className="mt-2 pt-2 border-t border-white/5 flex items-center gap-2 flex-wrap">
                    <span className="text-[11px] text-gray-400">Ambiguous chips:</span>
                    {line.ambiguous.map((amb, ambIdx) => (
                      <div key={ambIdx} className="flex items-center gap-1 bg-[#0E0E14] px-1.5 py-0.5 rounded border border-[#282836]">
                        <span className="text-xs text-gray-300 font-mono">{amb.symbol}</span>
                        <span className="text-[10px] text-gray-500">→</span>
                        {amb.alternatives.map((alt, altIdx) => (
                          <button
                            key={altIdx}
                            onClick={() => handleChipReplace(line, amb.symbol, alt)}
                            className="text-[11px] font-mono px-1 py-0.5 rounded bg-[#282836] hover:bg-[#C6FF3D] hover:text-black text-gray-300 transition-colors"
                            title={`Replace ${amb.symbol} with ${alt}`}
                          >
                            {alt}
                          </button>
                        ))}
                      </div>
                    ))}
                  </div>
                )}

                {/* Teacher Margin Note & Hinglish Hint (Spec Section 7 & 8) */}
                {line.verdict === 'incorrect' && line.hint && (
                  <div className="mt-3 pt-2.5 border-t border-[#FF2D55]/30 flex flex-col gap-1">
                    <div className="flex items-center gap-1.5 text-xs text-[#FF2D55] font-semibold">
                      <span className="px-1.5 py-0.2 rounded bg-[#FF2D55]/20 uppercase tracking-wider text-[10px]">
                        {line.mistakeType || 'Mistake'}
                      </span>
                    </div>

                    {/* Teacher handwriting font Caveat */}
                    <p className="font-handwriting text-xl text-[#FF2D55] leading-snug pl-1">
                      ✎ "{line.hint}"
                    </p>

                    {/* Rewrite Button */}
                    <div className="mt-1 flex items-center justify-end">
                      <button
                        onClick={() => onRetryLine?.(line.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#FF2D55]/20 hover:bg-[#FF2D55]/30 text-[#FF2D55] text-xs font-medium transition-colors"
                      >
                        <RotateCcw size={12} />
                        <span>Dobara likho (Retry)</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}

        {/* In-flight Line Analysis Spinner */}
        {isAnalyzing && (
          <div className="rounded-xl p-4 border border-[#FF3DCB]/40 bg-[#FF3DCB]/5 animate-pulse flex items-center gap-3">
            <div className="w-5 h-5 border-2 border-[#FF3DCB] border-t-transparent rounded-full animate-spin" />
            <div>
              <p className="text-xs font-semibold text-gray-200">AI Reading & Math Engine Verifying...</p>
              <p className="text-[11px] text-gray-400">Aankhein transcribe kar rahi hain, math.js faisla karega</p>
            </div>
          </div>
        )}
      </div>

      {/* Notebook Bottom Action Footer */}
      <div className="p-3 bg-[#0E0E14] border-t border-[#282836] flex items-center justify-between gap-2">
        <div className="flex items-center gap-3 text-xs">
          <div className="flex items-center gap-1 text-gray-400">
            <span>Sahi:</span>
            <span className="font-mono text-[#00E676] font-bold">{correctCount}</span>
          </div>
          <div className="flex items-center gap-1 text-gray-400">
            <span>Galti:</span>
            <span className="font-mono text-[#FF2D55] font-bold">{errorCount}</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={onOpenStatsModal}
            className="px-2.5 py-1.5 rounded-lg bg-[#1B1B24] border border-[#282836] hover:border-gray-500 text-gray-300 text-xs font-medium transition-colors flex items-center gap-1"
          >
            <Award size={13} />
            <span>Stats</span>
          </button>

          <button
            onClick={onResetNotebook}
            className="px-2.5 py-1.5 rounded-lg bg-[#1B1B24] border border-[#282836] hover:border-red-500/50 hover:text-red-400 text-gray-300 text-xs font-medium transition-colors"
          >
            New Problem
          </button>
        </div>
      </div>
    </div>
  );
}
