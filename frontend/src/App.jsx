import { useCallback, useEffect, useRef, useState } from 'react';
import 'katex/dist/katex.min.css';
import { ArrowDown, ArrowRight, ArrowUpRight, BookOpen, Camera, Check, ChevronDown, Command, Hand, Keyboard, MousePointer2, RotateCcw, ScanLine, Sparkles, Trash2, X, Zap } from 'lucide-react';
import CameraView from './components/CameraView.jsx';
import InkCanvas from './components/InkCanvas.jsx';
import MathView from './components/MathView.jsx';
import NotebookPanel from './components/NotebookPanel.jsx';
import OnboardingModal from './components/OnboardingModal.jsx';
import PracticeModal from './components/PracticeModal.jsx';
import ReplayModal from './components/ReplayModal.jsx';
import StatsModal from './components/StatsModal.jsx';
import TrainerModal from './components/TrainerModal.jsx';
import { WorkedAnswer } from './components/WorkedAnswer.jsx';
import { getApiStatus, getMistakeHintApi, getSolveStepsApi, readLineFromImage, saveAttemptApi, verifyStepApi } from './utils/api.js';
import { getDeviceId } from './utils/deviceId.js';

const demos = [
  { id: 'quadratic', label: 'Quadratic', input: 'x^2 - 5x + 6 = 0', latex: 'x^2-5x+6=0', topic: 'equation' },
  { id: 'integral', label: 'Integral', input: 'int_{0}^{2} (x^2 + 1) dx', latex: '\\int_0^2 (x^2+1)\\,dx', topic: 'integrate' },
  { id: 'derivative', label: 'Derivative', input: 'd/dx (3x^3 - 2x)', latex: '\\frac{d}{dx}(3x^3-2x)', topic: 'differentiate' }
];
const emptyInk = { count: 0, digit: null, active: false };
const evaluationTopic = (expression, selected) => {
  if (/^(?:\\int|∫|int\b|int_)/i.test(expression)) return 'integrate';
  if (/^\(?\(?d\)?\s*\/\s*\(?d[a-z]/i.test(expression)) return 'differentiate';
  if (expression.includes('=')) return 'equation';
  return selected === 'equation' ? 'simplify' : selected;
};
const makeLine = (latex, mathjs, properties = {}) => ({ id: crypto.randomUUID(), latex, mathjs, ...properties });

export default function App() {
  const [mode, setMode] = useState('pointer');
  const [view, setView] = useState('solve');
  const [topic, setTopic] = useState('equation');
  const [lines, setLines] = useState([]);
  const [answer, setAnswer] = useState(null);
  const [pending, setPending] = useState(null);
  const [entry, setEntry] = useState('');
  const [scan, setScan] = useState(null);
  const [notice, setNotice] = useState('');
  const [vision, setVision] = useState(null);
  const [ink, setInk] = useState(emptyInk);
  const [gesture, setGesture] = useState(null);
  const [brightness, setBrightness] = useState(null);
  const [sensitivity, setSensitivity] = useState({ pinchStart: .22, pinchRelease: .28 });
  const [modal, setModal] = useState(null);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recorded, setRecorded] = useState([]);
  const [replay, setReplay] = useState(null);
  const canvasRef = useRef(null);
  const inputRef = useRef(null);
  const working = useRef(false);
  const frames = useRef([]);
  const gestureUI = useRef({ time: 0, name: '' });
  const problem = lines[0] || null;
  const isPointer = mode === 'pointer';
  const closeModal = () => setModal(null);

  useEffect(() => {
    getApiStatus().then(setVision).catch(() => setVision({ hasGroqKey: false }));
  }, []);

  const cameraUnavailable = useCallback(message => {
    setMode('pointer');
    setGesture(null);
    setNotice(message);
  }, []);

  const handleFrame = useCallback(frame => {
    canvasRef.current?.setGestureFrame(frame);
    const now = performance.now(), name = frame?.gesture || 'none';
    if (now - gestureUI.current.time > 85 || name !== gestureUI.current.name) {
      gestureUI.current = { time: now, name };
      setGesture(frame);
    }
  }, []);

  function chooseMode(next) {
    setReplay(null);
    setGesture(null);
    setNotice('');
    setMode(next);
  }

  function reset() {
    if (working.current) return;
    setAnswer(null);
    setLines([]);
    setEntry('');
    setScan(null);
    setNotice('');
    canvasRef.current?.clearStrokes();
  }

  function chooseTopic(next) {
    if (working.current) return;
    if (problem && topic !== next) {
      setNotice('Start a new problem to switch the type of this notebook.');
      return;
    }
    setTopic(next);
  }

  async function run(label, operation) {
    if (working.current) return;
    working.current = true;
    setNotice('');
    setPending(label);
    try { return await operation(); }
    catch (error) { setNotice(error.message || 'That action did not complete. Try again.'); }
    finally { working.current = false; setPending(null); }
  }

  async function addExpression(transcription, { forceSolve = false, selected = topic } = {}) {
    const { latex, mathjs } = transcription;
    if (!mathjs?.trim()) throw new Error('Enter an expression first.');
    if (forceSolve || view === 'solve' || !problem) {
      const detectedTopic = evaluationTopic(mathjs, selected);
      const solution = forceSolve || view === 'solve' ? await getSolveStepsApi(mathjs, detectedTopic) : null;
      setTopic(solution?.topic || detectedTopic);
      setLines([makeLine(latex, mathjs, { isProblem: true })]);
      setAnswer(solution);
      return;
    }

    const previous = [...lines].reverse().find(line => line.verdict === 'correct') || problem;
    const checked = await verifyStepApi({ topic, problem: problem.mathjs, previousLine: previous.mathjs, currentLine: mathjs });
    const line = makeLine(latex, mathjs, { verdict: checked.verdict, unverifiedReason: checked.reason, hint: checked.hint, mistakeType: checked.mistakeType });
    setLines(current => [...current, line]);

    const persist = (savedLine) => saveAttemptApi({
      deviceId: getDeviceId(), topic, problemLatex: problem.latex,
      score: Number(savedLine.verdict === 'correct'), lines: [savedLine]
    }).catch(() => setNotice(current => current || 'The step was checked. Its history could not be saved.'));
    if (line.verdict !== 'incorrect' || line.hint) {
      void persist(line);
      return;
    }
    void getMistakeHintApi({ prevLine: previous.mathjs, studentLine: mathjs, reference: checked.reference, topic })
      .then(hint => {
        setLines(current => current.map(row => row.id === line.id ? { ...row, ...hint } : row));
        return persist({ ...line, ...hint });
      }).catch(() => persist(line));
  }

  function submitEntry(event) {
    event?.preventDefault();
    const value = entry.trim();
    if (!value) return;
    run(scan ? 'Confirming read' : view === 'solve' ? 'Working out the answer' : 'Checking the step', async () => {
      const transcription = scan?.result.mathjs === value ? scan.result : await readLineFromImage(null, value);
      await addExpression(transcription);
      if (scan && scan.revision === canvasRef.current?.getRevision()) canvasRef.current.clearStrokes();
      setEntry('');
      setScan(null);
    });
  }

  function scanInk(solveOnRead = false) {
    if (working.current || replay) return;
    canvasRef.current?.finishCurrentStroke();
    const snapshot = canvasRef.current?.getSnapshotPng();
    if (!snapshot) return;
    if (!vision?.hasGroqKey) {
      setNotice('Cloud scanning is off. Use the live digit suggestion or type the expression.');
      return;
    }
    const revision = canvasRef.current.getRevision();
    run('Reading handwriting', async () => {
      if (solveOnRead) setView('solve');
      const result = await readLineFromImage(snapshot);
      if (solveOnRead) {
        setPending('Working out the answer');
        try {
          await addExpression(result, { forceSolve: true, selected: 'simplify' });
        } catch (error) {
          setScan({ result, revision });
          setEntry(result.mathjs);
          inputRef.current?.focus();
          throw error;
        }
        if (revision === canvasRef.current?.getRevision()) canvasRef.current.clearStrokes();
        setEntry('');
        setScan(null);
        return;
      }
      setScan({ result, revision });
      setEntry(result.mathjs);
      inputRef.current?.focus();
    });
  }

  function acceptDigit() {
    if (!ink.digit || ink.active || working.current) return;
    setScan({ result: { latex: ink.digit, mathjs: ink.digit, source: 'local' }, revision: canvasRef.current.getRevision() });
    setEntry(ink.digit);
    inputRef.current?.focus();
  }

  function loadDemo(demo) {
    run('Working out the answer', async () => {
      await addExpression({ latex: demo.latex, mathjs: demo.input }, { forceSolve: true, selected: demo.topic });
      setView('solve');
      setEntry('');
      setScan(null);
    });
  }

  function loadPractice(next) {
    setTopic(next.topic);
    setView('work');
    setLines([makeLine(next.latex, next.mathjs, { isProblem: true })]);
    setAnswer(null);
    setEntry('');
    setScan(null);
    setNotice(next.instructions || '');
    canvasRef.current?.clearStrokes();
    inputRef.current?.focus();
  }

  function solveNotebook() {
    if (!problem) return;
    run('Working out the answer', async () => {
      setAnswer(await getSolveStepsApi(problem.mathjs, topic));
      setView('solve');
    });
  }

  function editLine(id, latex, canonical) {
    run('Rechecking notebook', async () => {
      const input = canonical ? { latex, mathjs: canonical } : await readLineFromImage(null, latex);
      const edited = lines.map(line => line.id === id ? { ...line, ...input, ambiguous: [] } : line);
      const [root, ...steps] = edited;
      let previous = root.mathjs;
      const updated = [root];
      for (const step of steps) {
        const result = await verifyStepApi({ topic, problem: root.mathjs, previousLine: previous, currentLine: step.mathjs });
        updated.push({ ...step, verdict: result.verdict, unverifiedReason: result.reason, hint: result.hint, mistakeType: result.mistakeType });
        if (result.verdict === 'correct') previous = step.mathjs;
      }
      setLines(updated);
      setAnswer(null);
    });
  }

  function removeLine(id) {
    if (working.current) return;
    const index = lines.findIndex(line => line.id === id);
    if (index > 0) {
      setLines(current => current.slice(0, index));
      inputRef.current?.focus();
    }
  }

  function playReplay(items) {
    const valid = items.slice(0, 6000).filter(frame => Number.isFinite(frame.timestamp) && frame.landmarks?.length === 21 &&
      frame.landmarks.every(point => Number.isFinite(point.x) && Number.isFinite(point.y))).sort((a, b) => a.timestamp - b.timestamp);
    closeModal();
    if (!valid.length) { setNotice('This replay contains no usable hand frames.'); return; }
    canvasRef.current?.clearStrokes();
    setReplay(valid.filter(item => item.timestamp - valid[0].timestamp < 60000));
    setMode('air');
  }

  function openTool(name) {
    setToolsOpen(false);
    setModal(name);
  }

  return (
    <div className="studio" onKeyDown={event => { if (event.key === 'Escape') setToolsOpen(false); }}>
      <header className="studio-header">
        <a className="studio-brand" href="./studios.html?studio=math" aria-label="AirMath Studio home">
          <span className="studio-mark"><Command size={21} strokeWidth={2.5} /></span>
          <span>AirMath<span className="studio-brand-sub">Studio</span></span>
        </a>
        <div className="studio-header-actions">
          <span className={'studio-provider' + (vision?.hasGroqKey ? ' is-online' : '')}><i />{vision?.hasGroqKey ? 'Groq ready' : 'Local mode'}</span>
          <div className="studio-menu">
            <button type="button" className="studio-quiet" onClick={() => setToolsOpen(!toolsOpen)} aria-expanded={toolsOpen}>Tools <ChevronDown size={15} /></button>
            {toolsOpen && <div className="studio-dropdown">
              <button type="button" onClick={() => openTool('practice')}>Practice sets</button>
              <button type="button" onClick={() => openTool('trainer')}>Gesture trainer</button>
              <button type="button" onClick={() => openTool('onboarding')}>Camera calibration</button>
              <button type="button" onClick={() => openTool('replay')}>Record & replay</button>
              <button type="button" onClick={() => openTool('stats')}>Learning stats</button>
            </div>}
          </div>
          <button type="button" className="studio-action studio-new" aria-label="New problem" disabled={Boolean(pending)} onClick={reset}>New problem <ArrowUpRight size={15} /></button>
        </div>
      </header>

      <main className="studio-main">
        <div className="studio-intro">
          <div><h1>Math in motion<span>.</span></h1><p>Write it in the air. See how it works.</p></div>
          <a className="studio-quiet" href="./">Play Riftwright</a>
          <div className="studio-examples" aria-label="Try an example">
            <span><Zap size={14} /> Try an example</span>
            {demos.map(demo => <button key={demo.id} type="button" disabled={Boolean(pending)} onClick={() => loadDemo(demo)}>{demo.label}<ArrowUpRight size={13} /></button>)}
          </div>
        </div>

        <div className="studio-layout">
          <section className="studio-stage" aria-label="Writing surface">
            <div className="studio-card-heading">
              <div><span className="studio-indicator"><ScanLine size={17} /></span><h2>Writing surface</h2></div>
              <div className="studio-toggle" role="group" aria-label="Input mode">
                <button type="button" aria-pressed={!isPointer} onClick={() => chooseMode('air')}><Camera size={15} /> Air</button>
                <button type="button" aria-pressed={isPointer} onClick={() => chooseMode('pointer')}><MousePointer2 size={15} /> Draw</button>
              </div>
            </div>

            <div className="studio-board">
              <CameraView enabled={!isPointer} replayFrames={replay} onReplayEnd={() => { setReplay(null); setMode('pointer'); }}
                onGestureFrame={handleFrame}
                onPinchStart={point => { if (!isPointer) canvasRef.current?.addPointToCurrentStroke(point); }}
                onPinchMove={point => { if (!isPointer) canvasRef.current?.addPointToCurrentStroke(point); }}
                onPinchEnd={trim => canvasRef.current?.finishCurrentStroke(trim)}
                onSpatialErase={({ x, y, radius }) => { if (!isPointer) canvasRef.current?.eraseAt(x, y, radius); }}
                onFistSubmit={() => { if (!modal) scanInk(true); }} onBrightnessChecked={setBrightness} onCameraUnavailable={cameraUnavailable}
                customSensitivity={sensitivity} isRecording={recording}
                onRecordLandmark={frame => { if (frames.current.length < 6000) frames.current.push(frame); }} />
              {isPointer && !ink.count && <div className="studio-board-empty" aria-hidden="true">
                <div className="studio-reticle"><span>+</span></div>
                <strong>Draw a digit to try live recognition</strong>
                <span>Try a tall “1” in one stroke</span>
              </div>}
              <InkCanvas ref={canvasRef} isMouseMode={isPointer} onInkState={setInk} locked={Boolean(pending)} />
              <div className="studio-board-label"><span />{isPointer ? 'Pointer input' : replay ? 'Recorded landmarks' : gesture?.isPenDown ? 'Pen down' : gesture?.drawPoint ? 'Hand tracked' : 'Show your hand'}</div>
            </div>

            <div className="studio-ink-bar">
              <div className="studio-recognition" aria-live="polite">
                <span className="studio-recognition-icon"><Sparkles size={16} /></span>
                <span><strong>Live recognition</strong><small>{ink.digit ? 'On-device suggestion' : 'Single-stroke digits'}</small></span>
                {ink.digit && <button type="button" disabled={ink.active || Boolean(pending)} onClick={acceptDigit} className="studio-digit" title="Use the suggested digit">{ink.digit}<ArrowDown size={13} /></button>}
              </div>
              <div className="studio-ink-actions">
                <button type="button" className="studio-icon" onClick={() => canvasRef.current?.undoStroke()} disabled={!ink.count || Boolean(pending)} aria-label="Undo last stroke" title="Undo last stroke"><RotateCcw size={17} /></button>
                <button type="button" className="studio-icon" onClick={() => canvasRef.current?.clearStrokes()} disabled={!ink.count || Boolean(pending)} aria-label="Clear ink" title="Clear ink"><Trash2 size={17} /></button>
                <button type="button" className="studio-action" onClick={() => scanInk()} disabled={!ink.count || Boolean(pending) || Boolean(replay)}><ScanLine size={16} /><span>Scan ink</span></button>
              </div>
            </div>
            {!isPointer && <div className="studio-gesture-guide"><Hand size={15} /> Pinch to write <b>·</b> Palm to erase <b>·</b> Close fist to solve</div>}

            <form onSubmit={submitEntry} className="studio-entry">
              {scan && <div className="studio-scan-result">
                <div><Check size={15} /><strong>{scan.result.source === 'groq' ? 'Confirm the transcription' : 'Confirm the digit'}</strong>
                  {scan.result.source === 'groq' && (scan.result.confidence < .8 || scan.result.ambiguous.length > 0) && <span>Check the reading before submitting</span>}
                  <MathView latex={scan.result.latex} />
                </div>
                <button type="button" aria-label="Dismiss transcription" onClick={() => { setScan(null); setEntry(''); }}><X size={16} /></button>
              </div>}
              <div className="studio-entry-line">
                <Keyboard size={18} />
                <input ref={inputRef} value={entry} onChange={event => setEntry(event.target.value)} maxLength={500} spellCheck={false}
                  aria-label={view === 'solve' ? 'Math expression' : 'Notebook step'}
                  placeholder={view === 'solve' ? 'Type an equation or integral…' : problem ? 'Type your next step…' : 'Type the original problem…'} />
                <button className="studio-solid" type="submit" disabled={!entry.trim() || Boolean(pending)}>{view === 'solve' ? 'Solve' : problem ? 'Check step' : 'Set problem'}<ArrowRight size={16} /></button>
              </div>
            </form>
            {notice && <div className="studio-notice" role="status"><span>{notice}</span><button type="button" aria-label="Dismiss message" onClick={() => setNotice('')}><X size={15} /></button></div>}
          </section>

          <section className="studio-results" aria-label="Math results">
            <div className="studio-card-heading">
              <div><span className="studio-indicator"><BookOpen size={17} /></span><h2>Math desk</h2></div>
              <div className="studio-toggle" role="group" aria-label="Result view">
                <button type="button" aria-pressed={view === 'solve'} onClick={() => setView('solve')}>Solution</button>
                <button type="button" aria-pressed={view === 'work'} onClick={() => setView('work')}>Teacher</button>
              </div>
            </div>
            {view === 'solve'
              ? <WorkedAnswer answer={answer} problem={problem} pending={pending} onSolve={solveNotebook} onExample={() => loadDemo(demos[0])} />
              : <NotebookPanel topic={topic} onSelectTopic={chooseTopic} problem={problem?.latex} lines={lines}
                  onUpdateLine={editLine} onRetryLine={removeLine} onResetNotebook={reset}
                  onOpenPracticeModal={() => setModal('practice')} onOpenStatsModal={() => setModal('stats')} isAnalyzing={Boolean(pending)} />}
          </section>
        </div>
      </main>

      <TrainerModal isOpen={modal === 'trainer'} onClose={closeModal} activeGestureState={gesture} currentSensitivity={sensitivity} onUpdateSensitivity={setSensitivity} />
      <OnboardingModal isOpen={modal === 'onboarding'} onClose={closeModal} activeGestureState={gesture} brightnessInfo={brightness} />
      <PracticeModal isOpen={modal === 'practice'} onClose={closeModal} onLoadProblem={loadPractice} />
      <StatsModal isOpen={modal === 'stats'} onClose={closeModal} />
      <ReplayModal isOpen={modal === 'replay'} onClose={closeModal} isRecording={recording}
        onStartRecord={() => { frames.current = []; setRecorded([]); setRecording(true); chooseMode('air'); closeModal(); }}
        onStopRecord={() => { setRecording(false); setRecorded(frames.current.slice()); }}
        recordedData={recorded} onPlayReplay={playReplay} />
      {recording && <button type="button" className="studio-recording" onClick={() => { setRecording(false); setRecorded(frames.current.slice()); setModal('replay'); }}><i /> Stop recording</button>}
    </div>
  );
}
