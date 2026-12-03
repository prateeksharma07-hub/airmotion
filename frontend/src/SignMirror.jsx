import { useMemo, useRef, useState } from 'react';
import { ArrowDownToLine, ArrowRight, ArrowUpRight, Camera, Circle, Fingerprint, Hand, Radio, ShieldCheck, Upload, VideoOff } from 'lucide-react';
import SignCamera from './components/SignCamera.jsx';
import MotionReplay from './components/MotionReplay.jsx';
import { compareSignClips, prepareSignClip, validateSignClip } from './utils/signComparison.js';
import { createSignSample } from './utils/signSample.js';
import './sign-mirror.css';

const countdownMs = 3000;
const captureMs = 2700;

export default function SignMirror() {
  const [cameraOn, setCameraOn] = useState(false);
  const [cameraStatus, setCameraStatus] = useState('off');
  const [handCount, setHandCount] = useState(0);
  const [display, setDisplay] = useState('live');
  const [title, setTitle] = useState('');
  const [reference, setReference] = useState(null);
  const [comparison, setComparison] = useState(null);
  const [prompt, setPrompt] = useState('');
  const [notice, setNotice] = useState('');
  const [sample, setSample] = useState(false);
  const capture = useRef(null);
  const fileInput = useRef(null);
  const visibleHands = useRef(0);
  const prepared = useMemo(() => reference ? prepareSignClip(reference) : null, [reference]);
  const ready = cameraStatus === 'ready';
  const busy = Boolean(prompt);

  function setCamera(next) {
    capture.current = null;
    setPrompt('');
    visibleHands.current = 0;
    setHandCount(0);
    setCameraStatus(next ? 'starting' : 'off');
    setCameraOn(next);
    if (next) {
      setNotice('');
      setDisplay('live');
    }
  }

  function reportCamera(status, message) {
    setCameraStatus(status);
    if (status === 'error') {
      setCamera(false);
      setNotice(message);
    }
  }

  function startRecording(kind) {
    if (!ready || capture.current) return;
    setNotice('');
    setDisplay('live');
    capture.current = { kind, title: title.trim() || 'Recorded movement', start: performance.now() + countdownMs, frames: [], last: -100 };
    setPrompt('Get ready · 3');
  }

  function receiveFrame(now, hands) {
    if (visibleHands.current !== hands.length) {
      visibleHands.current = hands.length;
      setHandCount(hands.length);
    }
    const recording = capture.current;
    if (!recording) return;
    const elapsed = now - recording.start;
    if (elapsed < 0) {
      setPrompt('Get ready · ' + Math.ceil(-elapsed / 1000));
      return;
    }
    if (elapsed < captureMs) {
      setPrompt('Recording · ' + Math.ceil((captureMs - elapsed) / 1000) + 's');
      if (elapsed - recording.last >= 26) {
        recording.frames.push({ time: Math.round(elapsed), hands });
        recording.last = elapsed;
      }
      return;
    }

    capture.current = null;
    setPrompt('');
    const clip = { version: 1, title: recording.kind === 'reference' ? recording.title : 'Practice attempt', frames: recording.frames };
    try {
      if (recording.kind === 'reference') {
        prepareSignClip(clip);
        setReference(clip);
        setComparison(null);
        setSample(false);
        setTitle(clip.title);
      } else {
        setComparison(compareSignClips(reference, clip));
      }
      setDisplay('replay');
    } catch (error) {
      setNotice(error.message);
    }
  }

  function loadSample() {
    setCamera(false);
    const clip = createSignSample();
    setTitle(clip.title);
    setReference(clip);
    setComparison(compareSignClips(clip, createSignSample('attempt')));
    setSample(true);
    setNotice('');
    setDisplay('replay');
  }

  async function importReference(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setNotice('');
    try {
      if (file.size > 850000) throw new Error('Choose a SignMirror reference file under 850 KB.');
      const clip = validateSignClip(JSON.parse(await file.text()));
      prepareSignClip(clip);
      setTitle(clip.title);
      setReference(clip);
      setComparison(null);
      setSample(false);
      setDisplay('replay');
    } catch (error) {
      setNotice(error instanceof SyntaxError ? 'This file is not valid SignMirror JSON.' : error.message);
    }
  }

  function exportReference() {
    if (!reference) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(reference)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = (reference.title.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'sign-reference') + '.signmirror.json';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return <div className="sm-app">
    <header className="sm-header">
      <a className="sm-brand" href="./" aria-label="SignMirror home"><span><Hand strokeWidth={1.8} size={22} /></span>SignMirror</a>
      <div><a className="sm-resource" href="./riftwright.html">Play Riftwright</a><span className="sm-privacy"><ShieldCheck size={15} /> Local processing</span><a className="sm-resource" href="https://divyangjan.depwd.gov.in/islrtc/" target="_blank" rel="noreferrer">ISL dictionary <ArrowUpRight size={15} /></a></div>
    </header>

    <main className="sm-main">
      <div className="sm-intro">
        <div><h1>Practice a sign.<br /><em>See what to adjust.</em></h1>
          <p>Record a reference, repeat it with your webcam, and compare your hand shape, wrist path, and palm angle.</p></div>
        <button type="button" className="sm-secondary sm-sample" onClick={loadSample} disabled={busy}>Try sample comparison <ArrowRight size={16} /></button>
      </div>

      <div className="sm-workspace">
        <section className="sm-panel sm-stage" aria-labelledby="motion-workspace">
          <div className="sm-panel-top">
            <h2 id="motion-workspace"><Fingerprint size={18} /> Motion workspace</h2>
            <div className="sm-switch" role="group" aria-label="Workspace view">
              <button type="button" aria-pressed={display === 'live'} onClick={() => setDisplay('live')}>Live capture</button>
              <button type="button" aria-pressed={display === 'replay'} disabled={!prepared || busy} onClick={() => setDisplay('replay')}>Replay</button>
            </div>
          </div>
          <div className="sm-stage-body">
            <div hidden={display !== 'live'}>
              <SignCamera enabled={cameraOn} ready={ready} onEnable={() => setCamera(true)}
                onStatus={reportCamera} onFrame={receiveFrame} overlay={prompt} />
            </div>
            {display === 'replay' && prepared && <MotionReplay key={comparison ? 'comparison' : 'reference'} reference={prepared} comparison={comparison} />}
          </div>
          <div className="sm-stage-footer">
            <span className={cameraOn ? 'sm-live-status active' : 'sm-live-status'}><i />{ready ? handCount + (handCount === 1 ? ' hand detected' : ' hands detected') : cameraOn ? 'Camera starting' : 'Camera off'}</span>
            {cameraOn && <button type="button" className="sm-text" onClick={() => setCamera(false)}><VideoOff size={15} /> Stop camera</button>}
            {!cameraOn && display === 'replay' && <button type="button" className="sm-text" onClick={() => setCamera(true)}><Camera size={15} /> Enable camera</button>}
          </div>
        </section>

        <section className="sm-panel sm-feedback" aria-labelledby="comparison-heading">
          <div className="sm-panel-top"><h2 id="comparison-heading"><Radio size={17} /> Comparison</h2>{sample && <span className="sm-tag">Sample motion drill</span>}</div>
          {comparison ? <div className="sm-feedback-body">
            <div className="sm-focus">
              <span>{comparison.weakest.score >= 90 ? 'Closest to the reference' : 'Focus on this next'}</span>
              <h3>{comparison.weakest.score >= 90 ? 'A close match' : comparison.weakest.title}</h3>
              <p>{comparison.weakest.score >= 90 ? 'This attempt closely follows the reference on the three measured features.' : comparison.weakest.hint}</p>
            </div>
            <div className="sm-metrics" aria-label="Reference similarity">
              {comparison.metrics.map(metric => <div className={'sm-metric ' + metric.key} key={metric.key}>
                <div><span>{metric.title}</span><strong>{metric.score}%</strong></div>
                <meter min="0" max="100" value={metric.score} aria-label={metric.title + ' similarity'} />
              </div>)}
            </div>
            <p className="sm-footnote">Similarity to this reference. {comparison.mirrored ? 'The one-hand attempt was mirrored for comparison.' : 'Replay pauses at the largest difference for the suggested focus.'}</p>
          </div> : <div className="sm-feedback-empty">
            <Hand size={30} strokeWidth={1.5} />
            <h3>{reference ? 'Ready for your attempt' : 'Start with a reference'}</h3>
            <p>{reference ? 'Repeat the movement once. You’ll see which feature differs most from the reference.' : 'Ask an instructor to demonstrate, load a shared reference, or try the sample motion drill.'}</p>
          </div>}
        </section>
      </div>

      <section className="sm-panel sm-actions" aria-label="Recordings">
        <div className="sm-record-group">
          <div><h2>Reference</h2><p>{reference ? reference.title + ' · ' + prepared.sides.length + (prepared.sides.length === 1 ? ' hand' : ' hands') : 'Record a demonstration or load one shared by your instructor.'}</p></div>
          <input type="text" maxLength={70} value={title} onChange={event => setTitle(event.target.value)} placeholder="Reference name" aria-label="Reference name" disabled={busy} />
          <div className="sm-buttons">
            <button type="button" className="sm-secondary" disabled={!ready || busy} onClick={() => startRecording('reference')}><Circle size={14} /> Record reference</button>
            <button type="button" className="sm-icon" disabled={busy} onClick={() => fileInput.current?.click()} aria-label="Load reference" title="Load reference"><Upload size={16} /></button>
            <button type="button" className="sm-icon" disabled={!reference || busy} onClick={exportReference} aria-label="Download reference" title="Download reference"><ArrowDownToLine size={16} /></button>
            <input type="file" accept=".json,application/json" ref={fileInput} onChange={importReference} hidden />
          </div>
        </div>
        <div className="sm-record-group sm-attempt">
          <div><h2>Practice attempt</h2><p>Start in the same pose. A countdown gives you time to get ready.</p></div>
          <button type="button" className="sm-primary" disabled={!ready || !reference || busy} onClick={() => startRecording('attempt')}>Record attempt <ArrowRight size={16} /></button>
        </div>
        {notice && <p className="sm-notice" role="alert">{notice}</p>}
      </section>
      <footer className="sm-footer">Webcam video stays on this device. SignMirror compares hand movements from a reference and leaves facial expression, body position, and language interpretation to instruction.</footer>
    </main>
  </div>;
}
