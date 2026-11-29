import React, { useState, useRef, useCallback } from 'react';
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
import { readLineFromImage, verifyStepApi, getMistakeHintApi, saveAttemptApi } from './utils/api.js';
import { getDeviceId } from './utils/deviceId.js';
import { Sparkles, HelpCircle, Lightbulb, PlayCircle, Video } from 'lucide-react';

export default function App() {
  // Core Notebook State
  const [topic, setTopic] = useState('equation');
  const [problem, setProblem] = useState(null);
  const [lines, setLines] = useState([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isMouseMode, setIsMouseMode] = useState(false);

  // Gesture Tracking State
  const [activeGestureState, setActiveGestureState] = useState(null);
  const [brightnessInfo, setBrightnessInfo] = useState(null);

  // Modals
  const [isOnboardingOpen, setIsOnboardingOpen] = useState(false);
  const [isPracticeOpen, setIsPracticeOpen] = useState(false);
  const [isStatsOpen, setIsStatsOpen] = useState(false);
  const [isSolveOpen, setIsSolveOpen] = useState(false);
  const [isReplayOpen, setIsReplayOpen] = useState(false);

  // Landmark Recording
  const [isRecording, setIsRecording] = useState(false);
  const [recordedData, setRecordedData] = useState([]);

  const inkCanvasRef = useRef(null);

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

  // Main Submit Pipeline (Triggered by Fist hold 800ms or manual Submit button)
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

      // If this is the very first line and problem is not loaded, treat as initial problem
      if (lines.length === 0 && !problem) {
        setProblem(latex);
        const newLine = {
          id: `line_${Date.now()}`,
          latex,
          mathjs,
          ambiguous: ambiguous || [],
          confidence,
          isProblem: true
        };
        setLines([newLine]);
        setIsSubmitting(false);
        return;
      }

      // 3. Verify step with Math Engine
      const prevLine = lines.length > 0 ? lines[lines.length - 1].mathjs || lines[lines.length - 1].latex : problem;
      const verifyRes = await verifyStepApi({
        topic,
        problem: problem || prevLine,
        previousLine: prevLine,
        currentLine: mathjs || latex
      });

      let mistakeType = null;
      let hint = null;

      // 4. If step failed, get Hinglish teacher hint & mistake label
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
        mathjs,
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
          particleCount: 45,
          spread: 60,
          origin: { y: 0.8 },
          colors: ['#C6FF3D', '#00E676', '#FF3DCB']
        });
      }
    } catch (err) {
      console.error('Submission pipeline error:', err);
    } finally {
      setIsSubmitting(false);
    }
  }, [isSubmitting, lines, problem, topic]);

  // Update line after manual type-to-fix or ambiguous chip swap
  const handleUpdateLine = async (lineId, newLatex, newMathjs = null) => {
    const targetIdx = lines.findIndex(l => l.id === lineId);
    if (targetIdx === -1) return;

    const line = lines[targetIdx];
    const mathjsExpr = newMathjs || newLatex;

    // Re-verify if not line 0 problem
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
    // Remove the incorrect line so user can re-draw it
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

  const handleRecordLandmark = (item) => {
    setRecordedData(prev => [...prev, item]);
  };

  const handlePlayReplay = (replayFrames) => {
    setIsReplayOpen(false);
    if (!replayFrames || replayFrames.length === 0) return;

    let index = 0;
    const interval = setInterval(() => {
      if (index >= replayFrames.length) {
        clearInterval(interval);
        return;
      }
      const frame = replayFrames[index];
      // simulate frame
      index++;
    }, 33);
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
          <button
            onClick={() => setIsOnboardingOpen(true)}
            className="px-2.5 py-1.5 rounded-lg bg-[#1B1B24] border border-[#282836] hover:border-[#C6FF3D]/50 text-gray-300 hover:text-[#C6FF3D] text-xs font-medium flex items-center gap-1.5 transition-colors"
          >
            <Video size={13} />
            <span>20s Calibration</span>
          </button>

          <button
            onClick={() => setIsPracticeOpen(true)}
            className="px-2.5 py-1.5 rounded-lg bg-[#1B1B24] border border-[#282836] hover:border-[#C6FF3D]/50 text-gray-300 hover:text-[#C6FF3D] text-xs font-medium flex items-center gap-1.5 transition-colors"
          >
            <Sparkles size={13} />
            <span>Practice Sets</span>
          </button>

          <button
            onClick={() => setIsSolveOpen(true)}
            className="px-2.5 py-1.5 rounded-lg bg-[#1B1B24] border border-[#282836] hover:border-[#FF3DCB]/50 text-gray-300 hover:text-[#FF3DCB] text-xs font-medium flex items-center gap-1.5 transition-colors"
          >
            <Lightbulb size={13} />
            <span>Solve Mode</span>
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
              isRecording={isRecording}
              onRecordLandmark={handleRecordLandmark}
            />

            {/* Glowing Neon Ink Canvas Overlay */}
            <InkCanvas
              ref={inkCanvasRef}
              activeGestureState={activeGestureState}
              isMouseMode={isMouseMode}
              onSubmitLine={handleSubmitLine}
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
