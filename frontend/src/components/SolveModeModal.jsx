import React, { useState } from 'react';
import MathView from './MathView.jsx';
import { getSolveStepsApi } from '../utils/api.js';
import { Lightbulb, X, ArrowRight, Loader2 } from 'lucide-react';

export default function SolveModeModal({ isOpen, onClose, currentProblem, topic = 'equation' }) {
  const [problemInput, setProblemInput] = useState(currentProblem || '2*x + 5 = 15');
  const [steps, setSteps] = useState(null);
  const [loading, setLoading] = useState(false);

  if (!isOpen) return null;

  const handleSolve = async () => {
    try {
      setLoading(true);
      const res = await getSolveStepsApi(problemInput, topic);
      setSteps(res.steps || []);
    } catch (err) {
      console.error('Solve error:', err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4">
      <div className="bg-[#13131A] border border-[#282836] rounded-2xl w-full max-w-lg p-6 shadow-2xl relative">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-gray-400 hover:text-gray-100 p-1 rounded-lg hover:bg-white/5"
        >
          <X size={18} />
        </button>

        <div className="flex items-center gap-2 mb-1">
          <Lightbulb size={18} className="text-[#C6FF3D]" />
          <h2 className="text-base font-bold text-gray-100">AirMath Solve Mode</h2>
        </div>
        <p className="text-xs text-gray-400 mb-5">
          Step-by-step breakdown (Math Engine ke steps + Hinglish explanation).
        </p>

        {/* Input */}
        <div className="flex gap-2 mb-4">
          <input
            type="text"
            value={problemInput}
            onChange={(e) => setProblemInput(e.target.value)}
            placeholder="Math problem enter karo (e.g. 2*x + 5 = 15)"
            className="flex-1 bg-[#181822] border border-[#282836] rounded-xl px-3 py-2 text-xs font-mono text-gray-200 focus:outline-none focus:border-[#C6FF3D]"
          />
          <button
            onClick={handleSolve}
            disabled={loading || !problemInput}
            className="px-4 py-2 rounded-xl bg-[#C6FF3D] hover:bg-[#b0f025] text-black text-xs font-semibold flex items-center gap-1.5 transition-all"
          >
            {loading ? <Loader2 size={13} className="animate-spin" /> : <span>Solve</span>}
          </button>
        </div>

        {/* Solution Steps List */}
        {steps && (
          <div className="space-y-3 max-h-72 overflow-y-auto mb-4 p-1">
            {steps.map((st, idx) => (
              <div key={idx} className="p-3 bg-[#181822] border border-[#282836] rounded-xl">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] font-mono text-[#C6FF3D]">Step {idx + 1}</span>
                </div>
                <div className="text-base font-mono text-gray-100 py-1">
                  <MathView latex={st.latex} displayMode={false} />
                </div>
                <p className="text-xs text-gray-400 mt-1 italic">
                  💡 {st.explanation}
                </p>
              </div>
            ))}
          </div>
        )}

        <button
          onClick={onClose}
          className="w-full py-2 rounded-xl bg-[#1B1B24] border border-[#282836] text-gray-300 text-xs font-semibold hover:text-white"
        >
          Close
        </button>
      </div>
    </div>
  );
}
