import React, { useState, useEffect } from 'react';
import { CheckCircle2, Circle, Sparkles, Hand, Grab, Sun, ArrowRight, X } from 'lucide-react';

export default function OnboardingModal({
  isOpen,
  onClose,
  activeGestureState,
  brightnessInfo
}) {
  const [currentStep, setCurrentStep] = useState(0);
  const [completedSteps, setCompletedSteps] = useState({
    0: false, // Brightness
    1: false, // Pinch
    2: false, // Palm
    3: false  // Fist
  });

  const steps = [
    {
      id: 'brightness',
      title: 'Lighting & Position',
      hint: 'Screen ke saamne aao, room ki lights check karo.',
      check: () => brightnessInfo && !brightnessInfo.isDim
    },
    {
      id: 'pinch',
      title: 'Pinch karo (Likho)',
      hint: 'Angootha aur index finger ko paas lao.',
      check: () => activeGestureState?.isPinching
    },
    {
      id: 'palm',
      title: 'Open Palm dikhao (Erase)',
      hint: 'Chaaron ungliyan kholo aur haath rok ke rakho.',
      check: () => activeGestureState?.isOpenPalm
    },
    {
      id: 'fist',
      title: 'Fist banao (Submit)',
      hint: 'Ungliyan band karke mutthi banao.',
      check: () => activeGestureState?.isFist
    }
  ];

  useEffect(() => {
    if (!isOpen) return;
    const step = steps[currentStep];
    if (step && step.check()) {
      setCompletedSteps(prev => ({ ...prev, [currentStep]: true }));
      const timer = setTimeout(() => {
        if (currentStep < steps.length - 1) {
          setCurrentStep(s => s + 1);
        }
      }, 700);
      return () => clearTimeout(timer);
    }
  }, [isOpen, currentStep, activeGestureState, brightnessInfo]);

  if (!isOpen) return null;

  const allCompleted = Object.values(completedSteps).every(Boolean);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4">
      <div className="bg-[#13131A] border border-[#282836] rounded-2xl w-full max-w-md p-6 shadow-2xl relative">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-gray-400 hover:text-gray-100 p-1 rounded-lg hover:bg-white/5"
        >
          <X size={18} />
        </button>

        <div className="flex items-center gap-2 mb-1">
          <span className="w-2 h-2 rounded-full bg-[#C6FF3D]" />
          <h2 className="text-base font-bold text-gray-100">AirMath 20s Calibration</h2>
        </div>
        <p className="text-xs text-gray-400 mb-5">
          Teeno gestures ko ek-ek baar test karlo taaki writing smooth chale.
        </p>

        {/* Steps Progress Checklist */}
        <div className="space-y-3 mb-6">
          {steps.map((step, idx) => {
            const isDone = completedSteps[idx];
            const isCurrent = currentStep === idx;

            return (
              <div
                key={step.id}
                className={`flex items-center justify-between p-3 rounded-xl border transition-all ${
                  isDone
                    ? 'bg-[#00E676]/10 border-[#00E676]/40 text-gray-200'
                    : isCurrent
                    ? 'bg-[#C6FF3D]/10 border-[#C6FF3D] text-gray-100 glow-lime'
                    : 'bg-[#1B1B24] border-[#282836] text-gray-500'
                }`}
              >
                <div className="flex items-center gap-3">
                  {isDone ? (
                    <CheckCircle2 size={18} className="text-[#00E676]" />
                  ) : (
                    <Circle size={18} className={isCurrent ? 'text-[#C6FF3D] animate-pulse' : 'text-gray-600'} />
                  )}
                  <div>
                    <h4 className="text-xs font-semibold">{step.title}</h4>
                    <p className="text-[11px] text-gray-400">{step.hint}</p>
                  </div>
                </div>

                {isDone && (
                  <span className="text-[11px] font-mono text-[#00E676] font-semibold">OK ✓</span>
                )}
              </div>
            );
          })}
        </div>

        {/* Calibration Completion Button */}
        <button
          onClick={onClose}
          className={`w-full py-2.5 rounded-xl font-semibold text-xs transition-all flex items-center justify-center gap-2 ${
            allCompleted
              ? 'bg-[#C6FF3D] text-black shadow-lg glow-lime hover:bg-[#b0f025]'
              : 'bg-[#1B1B24] text-gray-400 border border-[#282836] hover:text-gray-200'
          }`}
        >
          <span>{allCompleted ? 'Calibration Done! Shuru Karo' : 'Skip Calibration'}</span>
          <ArrowRight size={14} />
        </button>
      </div>
    </div>
  );
}
