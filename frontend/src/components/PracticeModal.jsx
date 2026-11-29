import React, { useState } from 'react';
import MathView from './MathView.jsx';
import { getPracticeProblemApi } from '../utils/api.js';
import { Sparkles, X, ArrowRight, RefreshCw } from 'lucide-react';

export default function PracticeModal({ isOpen, onClose, onLoadProblem }) {
  const [topic, setTopic] = useState('equation');
  const [level, setLevel] = useState('easy');
  const [loading, setLoading] = useState(false);
  const [generatedProblem, setGeneratedProblem] = useState(null);

  if (!isOpen) return null;

  const handleGenerate = async () => {
    try {
      setLoading(true);
      const data = await getPracticeProblemApi(topic, level);
      setGeneratedProblem(data);
    } catch (err) {
      console.error('Failed to generate practice:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleApply = () => {
    if (!generatedProblem) return;
    onLoadProblem({
      topic: generatedProblem.topic,
      latex: generatedProblem.latex,
      mathjs: generatedProblem.mathjs,
      instructions: generatedProblem.instructions
    });
    onClose();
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
          <Sparkles size={18} className="text-[#C6FF3D]" />
          <h2 className="text-base font-bold text-gray-100">Practice Problem Generator</h2>
        </div>
        <p className="text-xs text-gray-400 mb-5">
          Templates se procedural math questions generate karo (Code-derived guaranteed correct).
        </p>

        {/* Topic Picker */}
        <div className="mb-4">
          <label className="block text-xs font-semibold text-gray-300 mb-1.5">Topic Chuno:</label>
          <div className="grid grid-cols-2 gap-2">
            {[
              { id: 'equation', label: 'Linear/Quadratic Eq' },
              { id: 'simplify', label: 'Simplify & Expand' },
              { id: 'differentiate', label: 'Differentiation' },
              { id: 'integrate', label: 'Basic Integration' }
            ].map(t => (
              <button
                key={t.id}
                onClick={() => setTopic(t.id)}
                className={`py-2 px-3 rounded-xl border text-xs text-left transition-all ${
                  topic === t.id
                    ? 'bg-[#C6FF3D]/15 border-[#C6FF3D] text-[#C6FF3D] font-semibold glow-lime'
                    : 'bg-[#1B1B24] border-[#282836] text-gray-400 hover:text-gray-200'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* Level Picker */}
        <div className="mb-5">
          <label className="block text-xs font-semibold text-gray-300 mb-1.5">Difficulty Level:</label>
          <div className="flex gap-2">
            {['easy', 'medium'].map(lvl => (
              <button
                key={lvl}
                onClick={() => setLevel(lvl)}
                className={`flex-1 py-1.5 rounded-lg border text-xs uppercase tracking-wider font-mono transition-colors ${
                  level === lvl
                    ? 'bg-[#FF3DCB]/20 border-[#FF3DCB] text-[#FF3DCB] font-semibold'
                    : 'bg-[#1B1B24] border-[#282836] text-gray-400'
                }`}
              >
                {lvl}
              </button>
            ))}
          </div>
        </div>

        {/* Generate Button */}
        <button
          onClick={handleGenerate}
          disabled={loading}
          className="w-full py-2.5 rounded-xl bg-[#282836] hover:bg-[#323244] text-gray-200 text-xs font-semibold flex items-center justify-center gap-2 transition-all mb-4"
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          <span>Generate New Problem</span>
        </button>

        {/* Generated Problem Card */}
        {generatedProblem && (
          <div className="bg-[#181822] border border-[#3B3B4F] rounded-xl p-4 mb-5">
            <span className="text-[10px] font-mono uppercase tracking-wider text-[#C6FF3D] bg-[#C6FF3D]/10 px-2 py-0.5 rounded">
              {generatedProblem.title}
            </span>
            <div className="text-xl py-3 text-center font-mono text-gray-100">
              <MathView latex={generatedProblem.latex} displayMode={true} />
            </div>
            <p className="text-xs text-gray-400 text-center italic">
              {generatedProblem.instructions}
            </p>
          </div>
        )}

        {/* Actions */}
        <div className="flex justify-end gap-2">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs text-gray-400 hover:text-gray-200"
          >
            Cancel
          </button>
          <button
            onClick={handleApply}
            disabled={!generatedProblem}
            className="px-5 py-2 rounded-xl bg-[#C6FF3D] hover:bg-[#b0f025] disabled:opacity-40 text-black text-xs font-semibold shadow-md transition-all flex items-center gap-1.5"
          >
            <span>Notebook mein Load Karo</span>
            <ArrowRight size={13} />
          </button>
        </div>
      </div>
    </div>
  );
}
