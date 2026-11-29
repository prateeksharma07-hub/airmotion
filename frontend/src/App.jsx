import React, { useState, useRef, useCallback, useEffect } from 'react';
import confetti from 'canvas-confetti';
import CameraView from './components/CameraView.jsx';
import InkCanvas from './components/InkCanvas.jsx';
import NotebookPanel from './components/NotebookPanel.jsx';
import GestureLegend from './components/GestureLegend.jsx';
import OnboardingModal from './components/OnboardingModal.jsx';
import PracticeModal from './components/PracticeModal.jsx';
import StatsModal from './components/StatsModal.jsx';
import SolveModeModal from './components/SolveModeModal.jsx';
import ReplayModal from './components/ReplayModal.jsx';
import SettingsModal from './components/SettingsModal.jsx';
import TrainerModal from './components/TrainerModal.jsx';
import { readLineFromImage, verifyStepApi, getMistakeHintApi, saveAttemptApi } from './utils/api.js';
import { getDeviceId } from './utils/deviceId.js';
import { Sparkles, Lightbulb, PlayCircle, Video, Key, MousePointer, AlertCircle, X, GraduationCap } from 'lucide-react';

export default function App() {
  // Core Notebook State
  const [topic, setTopic] = useState('equation');
  const [problem, setProblem] = useState(null);
  const [lines, setLines] = useState([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isMouseMode, setIsMouseMode] = useState(false);
  const [cameraNotice, setCameraNotice] = useState(null);

  // Gesture Tracking State
  const [activeGestureState, setActiveGestureState] = useState(null);
  const [brightnessInfo, setBrightnessInfo] = useState(null);
  const [customSensitivity, setCustomSensitivity] = useState({ pinchStart: 0.22, pinchRelease: 0.28 });

  // Modals
  const [isOnboardingOpen, setIsOnboardingOpen] = useState(false);
  const [isTrainerOpen, setIsTrainerOpen] = useState(false);
  const [isPracticeOpen, setIsPracticeOpen] = useState(false);
  const [isStatsOpen, setIsStatsOpen] = useState(false);
  const [isSolveOpen, setIsSolveOpen] = useState(false);
  const [isReplayOpen, setIsReplayOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [hasApiKey, setHasApiKey] = useState(false);

  // Landmark Recording
  const [isRecording, setIsRecording] = useState(false);
  const [recordedData, setRecordedData] = useState([]);

  const inkCanvasRef = useRef(null);

  // Check backend API key status on load
  const checkKeyStatus = useCallback(() => {
    fetch('/api/config/status')
      .then(res => res.json())
      .then(d => {
        if (d.success) setHasApiKey(d.data.hasGeminiKey);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    checkKeyStatus();
  }, [checkKeyStatus]);

  // Stroke interaction callbacks from CameraView
  const handlePinchStart = useCallback((point) => {
    if (!isMouseMode && inkCanvasRef.current) {
      inkCanvasRef.current.addPointToCurrentStroke(point);
    }
  }, [isMouseMode]);

  const handlePinchMove = useCallback((point) => {
    if (!isMouseMode && inkCanvasRef.current) {
      inkCanvasRef.current.addPointToCurrentStroke(point);
    }
  }, [isMouseMode]);

  const handlePinchEnd = useCallback(() => {
    if (!isMouseMode && inkCanvasRef.current) {
      inkCanvasRef.current.finishCurrentStroke();
    }
  }, [isMouseMode]);

  const handlePalmErase = useCallback(() => {
    if (inkCanvasRef.current) {
      inkCanvasRef.current.clearStrokes();
    }
  }, []);

  // Shared step processing & verification logic
  const processStepVerification = async (latex, mathjs, ambiguous = [], confidence = 1.0) => {
    // If this is the very first line and problem is not loaded, treat as initial problem
    if (lines.length === 0 && !problem) {
      setProblem(latex);
      const newLine = {
        id: `line_${Date.now()}`,
        latex,
        mathjs: mathjs || latex,
        ambiguous: ambiguous || [],
        confidence,
        isProblem: true
      };
      setLines([newLine]);
      return;
    }

    // Verify step with Math Engine
    const prevLine = lines.length > 0 ? lines[lines.length - 1].mathjs || lines[lines.length - 1].latex : problem;
    const verifyRes = await verifyStepApi({
      topic,
      problem: problem || prevLine,
      previousLine: prevLine,
      currentLine: mathjs || latex
    });

    let mistakeType = null;
    let hint = null;

    // If step failed, get Hinglish teacher hint & mistake label
    if (verifyRes.verdict === 'incorrect') {
      const hintRes = await getMistakeHintApi({
        prevLine,
        studentLine: mathjs || latex,
        reference: verifyRes.reference || null,
        topic
      });
      mistakeType = hintRes.mistakeType;
      hint = hintRes.hint;
    }

    const newLine = {
      id: `line_${Date.now()}`,
      latex,
      mathjs: mathjs || latex,
      verdict: verifyRes.verdict,
      unverifiedReason: verifyRes.reason || null,
      mistakeType,
      hint,
      ambiguous: ambiguous || [],
      confidence,
      isProblem: false
    };

    const updatedLines = [...lines, newLine];
    setLines(updatedLines);

    // Save attempt to DB
    saveAttemptApi({
      deviceId: getDeviceId(),
      topic,
      problemLatex: problem || lines[0]?.latex || latex,
      score: updatedLines.filter(l => l.verdict === 'correct').length,
      lines: updatedLines
    }).catch(err => console.warn('Attempt save error:', err));

    // Trigger Confetti if correct
    if (verifyRes.verdict === 'correct') {
      confetti({
        particleCount: 50,
        spread: 65,
        origin: { y: 0.8 },
        colors: ['#C6FF3D', '#00E676', '#FF3DCB']
      });
    }
  };

  // Main Submit Pipeline (Fist hold 800ms or manual Submit button)
  const handleSubmitLine = useCallback(async () => {
    if (isSubmitting || !inkCanvasRef.current) return;
    const strokeCount = inkCanvasRef.current.getStrokesCount();
    if (strokeCount === 0) return;

    try {
      setIsSubmitting(true);
      const snapshotPng = inkCanvasRef.current.getSnapshotPng();
      if (!snapshotPng) {
        setIsSubmitting(false);
        return;
      }

      // 1. Transcribe line with Vision AI
      const transcription = await readLineFromImage(snapshotPng);
      const { latex, mathjs, ambiguous, confidence } = transcription;

      // 2. Clear canvas for next step
      inkCanvasRef.current.clearStrokes();

      // 3. Process verification
      await processStepVerification(latex, mathjs, ambiguous, confidence);
    } catch (err) {
      console.error('Submission pipeline error:', err);
    } finally {
      setIsSubmitting(false);
    }
  }, [isSubmitting, lines, problem, topic]);

  // Direct typed step submission (from Math Keypad or input)
  const handleSubmitDirectLatex = async (directLatex) => {
    if (!directLatex || !directLatex.trim()) return;
    try {
      setIsSubmitting(true);
      const transcription = await readLineFromImage('placeholder', directLatex);
      await processStepVerification(transcription.latex, transcription.mathjs, [], 1.0);
    } catch (err) {
      console.error('Direct submit error:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Update line after manual type-to-fix or ambiguous chip swap
  const handleUpdateLine = async (lineId, newLatex, newMathjs = null) => {
    const targetIdx = lines.findIndex(l => l.id === lineId);
    if (targetIdx === -1) return;

    const line = lines[targetIdx];
    const mathjsExpr = newMathjs || newLatex;

    let updatedVerdict = line.verdict;
    let updatedHint = line.hint;
    let updatedMistake = line.mistakeType;

    if (!line.isProblem) {
      const prevLine = targetIdx > 0 ? lines[targetIdx - 1].mathjs || lines[targetIdx - 1].latex : problem;
      try {
        const v = await verifyStepApi({
          topic,
          problem: problem || prevLine,
          previousLine: prevLine,
          currentLine: mathjsExpr
        });
        updatedVerdict = v.verdict;
        if (updatedVerdict === 'correct') {
          updatedHint = null;
          updatedMistake = null;
        }
      } catch (e) {
        console.warn('Re-verify failed:', e);
      }
    }

    setLines(prev => prev.map((l, idx) => {
      if (idx === targetIdx) {
        return {
          ...l,
          latex: newLatex,
          mathjs: mathjsExpr,
          verdict: updatedVerdict,
          hint: updatedHint,
          mistakeType: updatedMistake
        };
      }
      return l;
    }));
  };

  const handleRetryLine = (lineId) => {
    setLines(prev => prev.filter(l => l.id !== lineId));
  };

  const handleResetNotebook = () => {
    setLines([]);
    setProblem(null);
    if (inkCanvasRef.current) inkCanvasRef.current.clearStrokes();
  };

  const handleLoadProblem = (prob) => {
    setTopic(prob.topic);
    setProblem(prob.latex);
    setLines([{
      id: `line_init_${Date.now()}`,
      latex: prob.latex,
      mathjs: prob.mathjs,
      verdict: 'correct',
      isProblem: true
    }]);
    if (inkCanvasRef.current) inkCanvasRef.current.clearStrokes();
  };

  // When camera cannot be accessed, auto-switch to mouse mode
  const handleCameraUnavailable = useCallback((reason) => {
    setIsMouseMode(true);
    setCameraNotice(
      reason || 'Camera access nahi mil paya. Mouse/Touch mode automatically ON kar diya gaya hai — aap abhi bhi likh sakte hain!'
    );
  }, []);

  const handleRecordLandmark = (item) => {
    setRecordedData(prev => [...prev, item]);
  };

  const handlePlayReplay = (replayFrames) => {
    setIsReplayOpen(false);
  };

  return (
    <div className="flex flex-col h-screen w-screen bg-[#0B0B10] text-gray-100 overflow-hidden font-sans">
      {/* Top Navigation Bar */}
      <header className="h-14 border-b border-[#282836] bg-[#0E0E14] px-4 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xl">✍️</span>
            <h1 className="font-bold text-base tracking-tight">
              <span className="text-[#C6FF3D]">Air</span>
              <span className="text-white">Math</span>
            </h1>
          </div>
          <span className="hidden sm:inline-block text-xs text-gray-500 font-mono">
            Hawa mein likho, galti pakdo
          </span>
        </div>

        {/* Top Action Buttons */}
        <div className="flex items-center gap-2">
          {/* Air-Writing Trainer Button */}
          <button
            onClick={() => setIsTrainerOpen(true)}
            className="px-2.5 py-1.5 rounded-lg bg-[#C6FF3D]/10 border border-[#C6FF3D]/40 hover:bg-[#C6FF3D]/20 text-[#C6FF3D] text-xs font-semibold flex items-center gap-1.5 transition-colors glow-lime"
            title="Air-Writing Master Trainer: Pen Lift & Sensitivity"
          >
            <GraduationCap size={14} />
            <span className="hidden sm:inline">Trainer & Accuracy</span>
            <span className="sm:hidden">Trainer</span>
          </button>

          {/* Mouse Mode Pill Switcher */}
          <button
            onClick={() => setIsMouseMode(!isMouseMode)}
            className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors ${
              isMouseMode
                ? 'bg-[#C6FF3D] border-[#C6FF3D] text-black font-semibold'
                : 'bg-[#1B1B24] border-[#282836] text-gray-300 hover:border-[#C6FF3D]/50'
            }`}
            title="Toggle between Camera tracking and Mouse writing"
          >
            <MousePointer size={13} />
            <span>{isMouseMode ? 'Mouse Mode' : 'Camera Mode'}</span>
          </button>

          <button
            onClick={() => setIsOnboardingOpen(true)}
            className="hidden md:flex px-2.5 py-1.5 rounded-lg bg-[#1B1B24] border border-[#282836] hover:border-[#C6FF3D]/50 text-gray-300 hover:text-[#C6FF3D] text-xs font-medium items-center gap-1.5 transition-colors"
          >
            <Video size={13} />
            <span>Calibration</span>
          </button>

          <button
            onClick={() => setIsPracticeOpen(true)}
            className="px-2.5 py-1.5 rounded-lg bg-[#1B1B24] border border-[#282836] hover:border-[#C6FF3D]/50 text-gray-300 hover:text-[#C6FF3D] text-xs font-medium flex items-center gap-1.5 transition-colors"
          >
            <Sparkles size={13} />
            <span className="hidden sm:inline">Practice Sets</span>
            <span className="sm:hidden">Practice</span>
          </button>

          <button
            onClick={() => setIsSolveOpen(true)}
            className="hidden lg:flex px-2.5 py-1.5 rounded-lg bg-[#1B1B24] border border-[#282836] hover:border-[#FF3DCB]/50 text-gray-300 hover:text-[#FF3DCB] text-xs font-medium items-center gap-1.5 transition-colors"
          >
            <Lightbulb size={13} />
            <span>Solve</span>
          </button>

          {/* Settings / API Key Button */}
          <button
            onClick={() => setIsSettingsOpen(true)}
            className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors ${
              hasApiKey
                ? 'bg-[#1B1B24] border-[#00E676]/40 text-gray-200 hover:border-[#00E676]'
                : 'bg-amber-500/15 border-amber-500/50 text-amber-300 hover:bg-amber-500/25'
            }`}
            title="Configure Gemini API Key"
          >
            <Key size={13} />
            <span className="hidden sm:inline">{hasApiKey ? 'AI Active' : 'Setup AI Key'}</span>
            <span className={`w-1.5 h-1.5 rounded-full ${hasApiKey ? 'bg-[#00E676]' : 'bg-amber-400 animate-pulse'}`} />
          </button>

          <button
            onClick={() => setIsReplayOpen(true)}
            className="p-1.5 rounded-lg bg-[#1B1B24] border border-[#282836] hover:border-gray-500 text-gray-300 transition-colors"
            title="Record & Replay Gestures"
          >
            <PlayCircle size={15} />
          </button>
        </div>
      </header>

      {/* Camera Alert / Auto-fallback Notification Toast */}
      {cameraNotice && (
        <div className="bg-[#181822] border-b border-[#282836] px-4 py-2 flex items-center justify-between gap-3 text-xs text-amber-300 bg-amber-500/10">
          <div className="flex items-center gap-2">
            <AlertCircle size={15} className="shrink-0" />
            <span>{cameraNotice}</span>
          </div>
          <button
            onClick={() => setCameraNotice(null)}
            className="text-gray-400 hover:text-white p-1"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Main Workspace: Left Camera & Canvas + Right Notebook Panel */}
      <div className="flex-1 flex flex-col md:flex-row overflow-hidden relative">
        {/* Left Side: Camera & Ink Canvas */}
        <div className="relative flex-1 h-[50vh] md:h-full bg-black overflow-hidden flex flex-col">
          <div className="relative flex-1 w-full h-full">
            {/* Live Mirrored Camera View with MediaPipe Hand Tracking */}
            <CameraView
              onGestureFrame={setActiveGestureState}
              onPinchStart={handlePinchStart}
              onPinchMove={handlePinchMove}
              onPinchEnd={handlePinchEnd}
              onPalmErase={handlePalmErase}
              onFistSubmit={handleSubmitLine}
              onBrightnessChecked={setBrightnessInfo}
              onCameraUnavailable={handleCameraUnavailable}
              customSensitivity={customSensitivity}
              isRecording={isRecording}
              onRecordLandmark={handleRecordLandmark}
            />

            {/* Glowing Neon Ink Canvas Overlay */}
            <InkCanvas
              ref={inkCanvasRef}
              activeGestureState={activeGestureState}
              isMouseMode={isMouseMode}
              onSubmitLine={handleSubmitLine}
              onSubmitDirectLatex={handleSubmitDirectLatex}
              onClearLine={handlePalmErase}
            />
          </div>

          {/* Bottom Live Gesture Legend & Action Controls */}
          <GestureLegend
            activeGesture={activeGestureState?.gesture || 'none'}
            holdProgress={activeGestureState?.holdProgress || 0}
            activeHoldGesture={activeGestureState?.activeHoldGesture || null}
            isMouseMode={isMouseMode}
            onToggleMouseMode={() => setIsMouseMode(!isMouseMode)}
            onClear={handlePalmErase}
            onUndo={() => inkCanvasRef.current?.undoStroke()}
            onSubmit={handleSubmitLine}
            hasStrokes={inkCanvasRef.current?.getStrokesCount() > 0}
            isSubmitting={isSubmitting}
          />
        </div>

        {/* Right Side: Notebook Panel (Teacher Mode & Red Pen verification) */}
        <div className="w-full md:w-[420px] lg:w-[480px] h-[50vh] md:h-full flex-shrink-0">
          <NotebookPanel
            topic={topic}
            onSelectTopic={setTopic}
            problem={problem}
            lines={lines}
            onUpdateLine={handleUpdateLine}
            onRetryLine={handleRetryLine}
            onResetNotebook={handleResetNotebook}
            onOpenPracticeModal={() => setIsPracticeOpen(true)}
            onOpenStatsModal={() => setIsStatsOpen(true)}
            isAnalyzing={isSubmitting}
          />
        </div>
      </div>

      {/* Interactive Modals */}
      <TrainerModal
        isOpen={isTrainerOpen}
        onClose={() => setIsTrainerOpen(false)}
        activeGestureState={activeGestureState}
        currentSensitivity={customSensitivity}
        onUpdateSensitivity={setCustomSensitivity}
      />

      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        onKeyUpdated={checkKeyStatus}
      />

      <OnboardingModal
        isOpen={isOnboardingOpen}
        onClose={() => setIsOnboardingOpen(false)}
        activeGestureState={activeGestureState}
        brightnessInfo={brightnessInfo}
      />

      <PracticeModal
        isOpen={isPracticeOpen}
        onClose={() => setIsPracticeOpen(false)}
        onLoadProblem={handleLoadProblem}
      />

      <StatsModal
        isOpen={isStatsOpen}
        onClose={() => setIsStatsOpen(false)}
      />

      <SolveModeModal
        isOpen={isSolveOpen}
        onClose={() => setIsSolveOpen(false)}
        currentProblem={problem || '2*x + 5 = 15'}
        topic={topic}
      />

      <ReplayModal
        isOpen={isReplayOpen}
        onClose={() => setIsReplayOpen(false)}
        isRecording={isRecording}
        onStartRecord={() => {
          setRecordedData([]);
          setIsRecording(true);
        }}
        onStopRecord={() => setIsRecording(false)}
        recordedData={recordedData}
        onPlayReplay={handlePlayReplay}
      />
    </div>
  );
}
