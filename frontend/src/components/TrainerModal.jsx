import React, { useState } from 'react';
import {
  GraduationCap,
  Sparkles,
  CheckCircle2,
  XCircle,
  ArrowRight,
  Sliders,
  Hand,
  RotateCcw,
  X,
  Target,
  HelpCircle
} from 'lucide-react';

export default function TrainerModal({
  isOpen,
  onClose,
  activeGestureState,
  currentSensitivity,
  onUpdateSensitivity
}) {
  const [activeTab, setActiveTab] = useState('penlift'); // 'penlift' | 'sensitivity' | 'drills'
  const [selectedPreset, setSelectedPreset] = useState('normal');
  const [customStart, setCustomStart] = useState(currentSensitivity?.pinchStart || 0.22);
  const [customRelease, setCustomRelease] = useState(currentSensitivity?.pinchRelease || 0.28);
  const [drillStep, setDrillStep] = useState(0);

  if (!isOpen) return null;

  const currentPinch = activeGestureState?.pinchRatio || 0.5;
  const isPinching = activeGestureState?.isPinching || false;

  const handleApplySensitivity = (start, release, presetName) => {
    setCustomStart(start);
    setCustomRelease(release);
    setSelectedPreset(presetName);
    onUpdateSensitivity?.({ pinchStart: start, pinchRelease: release });
  };

  const drills = [
    {
      title: 'Drill 1: "1 + 1" Clean Separation',
      target: '1 + 1',
      instruction: 'Pehle "1" likho, ungliyan kholo (pen lift), haath right move karo, fir "+" likho.',
      tip: 'Agar connecting line ban rahi hai, to pinch ko thoda zyada kholo.'
    },
    {
      title: 'Drill 2: "x^2 - 4" Exponent & Minus',
      target: 'x^2 - 4',
      instruction: '"x" likh kar pen lift karo, upar chhota "2" likho, fir neeche aakar "- 4" likho.',
      tip: 'Lift karte waqt index finger ko thumb se 1 inch door rakhein.'
    },
    {
      title: 'Drill 3: "\\frac{d}{dx}" Calculus Derivative',
      target: 'd/dx',
      instruction: '"d" likho $\\to$ lift $\\to$ "/" slash line $\\to$ lift $\\to$ "dx" likho.',
      tip: 'Symbols ke beech me deliberate pause lein.'
    }
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4 select-none">
      <div className="bg-[#13131A] border border-[#282836] rounded-2xl w-full max-w-xl p-6 shadow-2xl relative">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-gray-400 hover:text-gray-100 p-1 rounded-lg hover:bg-white/5"
        >
          <X size={18} />
        </button>

        {/* Header */}
        <div className="flex items-center gap-2 mb-1">
          <GraduationCap size={22} className="text-[#C6FF3D]" />
          <h2 className="text-base font-bold text-gray-100">Air-Writing Master Trainer & Calibrator</h2>
        </div>
        <p className="text-xs text-gray-400 mb-4">
          Clean stroke segmentation, space banana, aur zero connecting line seekhein.
        </p>

        {/* Tab Navigation */}
        <div className="flex border-b border-[#282836] mb-5">
          {[
            { id: 'penlift', label: '1. Pen Lift Technique' },
            { id: 'sensitivity', label: '2. Sensitivity & Calibration' },
            { id: 'drills', label: '3. Practice Drills' }
          ].map(t => (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id)}
              className={`px-3 py-2 text-xs font-semibold border-b-2 transition-colors ${
                activeTab === t.id
                  ? 'border-[#C6FF3D] text-[#C6FF3D]'
                  : 'border-transparent text-gray-400 hover:text-gray-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* TAB 1: Pen Lift Golden Rule */}
        {activeTab === 'penlift' && (
          <div className="space-y-4">
            {/* Visual Comparison: Wrong vs Right */}
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-xl text-center">
                <div className="text-xs font-bold text-[#FF2D55] mb-1 flex items-center justify-center gap-1">
                  <XCircle size={14} />
                  <span>Kharab / Ganda (Scribble)</span>
                </div>
                <div className="h-16 flex items-center justify-center font-mono text-lg text-gray-400 relative">
                  <span className="line-through decoration-[#FF2D55] decoration-2">1 〰〰 +</span>
                </div>
                <p className="text-[11px] text-gray-400">
                  "1" ke baad ungli nahi kholi, isliye beech me connecting line ban gayi.
                </p>
              </div>

              <div className="p-3 bg-[#00E676]/10 border border-[#00E676]/30 rounded-xl text-center">
                <div className="text-xs font-bold text-[#00E676] mb-1 flex items-center justify-center gap-1">
                  <CheckCircle2 size={14} />
                  <span>Sahi (Clean Space)</span>
                </div>
                <div className="h-16 flex items-center justify-center font-mono text-2xl text-[#C6FF3D] font-bold">
                  1 &nbsp;&nbsp; +
                </div>
                <p className="text-[11px] text-gray-400">
                  "1" likhte hi ungli thumb se alag ki (pen lift), fir aage jaakar pinch kiya.
                </p>
              </div>
            </div>

            {/* Step-by-Step Technique Instructions */}
            <div className="bg-[#181822] border border-[#282836] p-4 rounded-xl text-xs space-y-2 text-gray-300">
              <h4 className="font-bold text-[#C6FF3D] mb-1">Hawa mein Space Banane ka Rule:</h4>
              <p><b>Step 1 (Pen Down):</b> Index finger aur thumb ko touch karke "1" likhein.</p>
              <p><b>Step 2 (Pen Lift):</b> "1" khatam hote hi thumb aur index finger ko 1 inch door karein. <i>(Screen pe reticle cyan ho jayega: "HOVER")</i>.</p>
              <p><b>Step 3 (Reposition):</b> Haath ko right side le jaayein jahan "+" likhna hai.</p>
              <p><b>Step 4 (Pen Down):</b> Dubara pinch karein aur "+" likhein!</p>
            </div>

            <button
              onClick={() => setActiveTab('sensitivity')}
              className="w-full py-2.5 rounded-xl bg-[#C6FF3D] hover:bg-[#b0f025] text-black text-xs font-bold flex items-center justify-center gap-2 shadow-md transition-all"
            >
              <span>Next: Live Pinch Meter & Calibration</span>
              <ArrowRight size={14} />
            </button>
          </div>
        )}

        {/* TAB 2: Live Sensitivity & Calibration */}
        {activeTab === 'sensitivity' && (
          <div className="space-y-4">
            {/* Real-time Hand Distance Gauge */}
            <div className="p-4 bg-[#181822] border border-[#282836] rounded-xl">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-gray-200">Live Pinch Distance Meter:</span>
                <span className={`text-xs font-mono font-bold px-2 py-0.5 rounded ${
                  isPinching ? 'bg-[#C6FF3D] text-black' : 'bg-gray-700 text-gray-300'
                }`}>
                  {isPinching ? 'PEN DOWN (WRITING)' : 'PEN LIFTED (HOVER)'}
                </span>
              </div>

              {/* Progress bar visualizing pinchRatio vs threshold */}
              <div className="relative w-full h-4 bg-[#0B0B10] rounded-full overflow-hidden border border-[#282836]">
                {/* Active Distance Bar */}
                <div
                  className={`h-full transition-all duration-75 ${
                    isPinching ? 'bg-[#C6FF3D]' : 'bg-cyan-400'
                  }`}
                  style={{ width: `${Math.min(100, Math.round(currentPinch * 200))}%` }}
                />
                {/* Threshold Marker */}
                <div
                  className="absolute top-0 bottom-0 w-1 bg-red-500 z-10"
                  style={{ left: `${Math.round(customStart * 200)}%` }}
                  title="Pinch Start Threshold"
                />
              </div>

              <div className="flex justify-between text-[10px] text-gray-400 font-mono mt-1.5">
                <span>Touch (0.0)</span>
                <span className="text-red-400">Trigger Line ({Math.round(customStart * 100)}%)</span>
                <span>Open (0.5+)</span>
              </div>
            </div>

            {/* Presets */}
            <div>
              <label className="block text-xs font-semibold text-gray-300 mb-1.5">
                Pinch Sensitivity Presets (Haath ke hisaab se chunein):
              </label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'tight', name: 'Tight (Firm Lift)', start: 0.19, release: 0.25, desc: 'Zero connecting line' },
                  { id: 'normal', name: 'Balanced (Default)', start: 0.22, release: 0.28, desc: 'Natural & accurate' },
                  { id: 'sensitive', name: 'Sensitive (Light)', start: 0.25, release: 0.32, desc: 'Halka touch' }
                ].map(p => (
                  <button
                    key={p.id}
                    onClick={() => handleApplySensitivity(p.start, p.release, p.id)}
                    className={`p-2.5 rounded-xl border text-left transition-all ${
                      selectedPreset === p.id
                        ? 'bg-[#C6FF3D]/15 border-[#C6FF3D] text-[#C6FF3D]'
                        : 'bg-[#181822] border-[#282836] text-gray-400 hover:text-white'
                    }`}
                  >
                    <div className="font-bold text-xs">{p.name}</div>
                    <div className="text-[10px] opacity-75">{p.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            <button
              onClick={() => setActiveTab('drills')}
              className="w-full py-2.5 rounded-xl bg-[#C6FF3D] hover:bg-[#b0f025] text-black text-xs font-bold flex items-center justify-center gap-2 shadow-md transition-all"
            >
              <span>Practice Drills Shuru Karein</span>
              <ArrowRight size={14} />
            </button>
          </div>
        )}

        {/* TAB 3: Guided Drills */}
        {activeTab === 'drills' && (
          <div className="space-y-4">
            <div className="p-4 bg-[#181822] border border-[#282836] rounded-xl">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] font-mono text-[#C6FF3D] uppercase tracking-wider">
                  {drills[drillStep].title}
                </span>
                <span className="text-xs text-gray-400 font-mono">
                  {drillStep + 1} / {drills.length}
                </span>
              </div>

              <div className="text-2xl font-bold font-mono text-center py-3 text-white">
                {drills[drillStep].target}
              </div>

              <p className="text-xs text-gray-300 text-center mb-2">
                {drills[drillStep].instruction}
              </p>

              <div className="bg-[#13131A] p-2.5 rounded-lg border border-amber-500/30 text-[11px] text-amber-300 flex items-center gap-1.5">
                <HelpCircle size={14} className="shrink-0" />
                <span><b>Pro-Tip:</b> {drills[drillStep].tip}</span>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2">
              <button
                onClick={() => setDrillStep(s => Math.max(0, s - 1))}
                disabled={drillStep === 0}
                className="px-4 py-2 rounded-xl bg-[#181822] border border-[#282836] text-xs font-semibold text-gray-300 disabled:opacity-40"
              >
                Pichla Drill
              </button>

              {drillStep < drills.length - 1 ? (
                <button
                  onClick={() => setDrillStep(s => s + 1)}
                  className="px-5 py-2 rounded-xl bg-[#C6FF3D] hover:bg-[#b0f025] text-black text-xs font-bold flex items-center gap-1 shadow-md"
                >
                  <span>Agla Drill</span>
                  <ArrowRight size={13} />
                </button>
              ) : (
                <button
                  onClick={onClose}
                  className="px-5 py-2 rounded-xl bg-[#00E676] hover:bg-[#00c864] text-black text-xs font-bold flex items-center gap-1 shadow-md"
                >
                  <CheckCircle2 size={13} />
                  <span>Training Done! Likhna Shuru Karein</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
