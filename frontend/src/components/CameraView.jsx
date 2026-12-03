import { useEffect, useRef, useState } from 'react';
import { Camera, Eye, EyeOff } from 'lucide-react';
import { GestureStateMachine, mapVideoLandmarks } from '../utils/gestures.js';
import { createHandTracker, handConnections } from '../utils/handTracker.js';

function paintSkeleton(canvas, points, visible) {
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (!visible || points.length !== 21) return;
  ctx.strokeStyle = 'rgba(212,249,130,.55)';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  for (const [from, to] of handConnections) {
    ctx.moveTo(points[from].x, points[from].y);
    ctx.lineTo(points[to].x, points[to].y);
  }
  ctx.stroke();
}

export default function CameraView({
  enabled, replayFrames, onReplayEnd, onGestureFrame, onPinchStart, onPinchMove, onPinchEnd,
  onSpatialErase, onFistSubmit, onBrightnessChecked, onCameraUnavailable, customSensitivity, isRecording, onRecordLandmark
}) {
  const boardRef = useRef(null);
  const videoRef = useRef(null);
  const skeletonRef = useRef(null);
  const trackerRef = useRef(null);
  const machine = useRef(null);
  machine.current ??= new GestureStateMachine();
  const callbacks = useRef({});
  callbacks.current = { onReplayEnd, onGestureFrame, onBrightnessChecked, onCameraUnavailable, isRecording, onRecordLandmark };
  machine.current.callbacks = { onPinchStart, onPinchMove, onPinchEnd, onSpatialErase, onFistSubmit };

  const [cameraId, setCameraId] = useState('');
  const [devices, setDevices] = useState([]);
  const [status, setStatus] = useState('starting');
  const [showSkeleton, setShowSkeleton] = useState(false);
  const skeletonVisible = useRef(false);
  skeletonVisible.current = showSkeleton;
  const [fps, setFps] = useState(0);
  const [isDim, setIsDim] = useState(false);

  useEffect(() => { machine.current.setSensitivity(customSensitivity || {}); }, [customSensitivity]);

  const live = enabled && !replayFrames;
  useEffect(() => {
    if (!live) return;
    const video = videoRef.current;
    let cancelled = false;
    let stream;
    let tracker;
    let queuedFrame;
    let frames = 0;
    let lastStats = performance.now();
    let lastMediaTime = -1;
    const brightness = document.createElement('canvas');
    brightness.width = 32;
    brightness.height = 24;
    const sample = brightness.getContext('2d', { willReadFrequently: true });
    const nativeFrames = typeof video.requestVideoFrameCallback === 'function';

    const queue = () => { queuedFrame = nativeFrames ? video.requestVideoFrameCallback(process) : requestAnimationFrame(process); };
    function process(now) {
      if (cancelled) return;
      try {
        if (video.readyState >= 2 && video.currentTime !== lastMediaTime) {
          lastMediaTime = video.currentTime;
          const canvas = skeletonRef.current;
          const width = boardRef.current.clientWidth, height = boardRef.current.clientHeight;
          if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
          const landmarks = tracker.detectForVideo(video, now).landmarks[0];
          const points = mapVideoLandmarks(landmarks, width, height, video.videoWidth, video.videoHeight);
          if (landmarks && callbacks.current.isRecording) callbacks.current.onRecordLandmark?.({ timestamp: now, landmarks });
          callbacks.current.onGestureFrame?.(machine.current.processFrame(points, now));
          if (skeletonVisible.current || canvas.dataset.drawn === 'true') {
            paintSkeleton(canvas, points, skeletonVisible.current);
            canvas.dataset.drawn = String(skeletonVisible.current);
          }
          frames++;
          if (now - lastStats >= 1000) {
            setFps(Math.round(frames * 1000 / (now - lastStats)));
            frames = 0;
            lastStats = now;
            if (sample) {
              sample.drawImage(video, 0, 0, 32, 24);
              const { data } = sample.getImageData(0, 0, 32, 24);
              let luma = 0;
              for (let i = 0; i < data.length; i += 4) luma += .299 * data[i] + .587 * data[i + 1] + .114 * data[i + 2];
              const avgLuma = luma / (data.length / 4);
              setIsDim(avgLuma < 45);
              callbacks.current.onBrightnessChecked?.({ avgLuma, isDim: avgLuma < 45 });
            }
          }
        }
        queue();
      } catch {
        callbacks.current.onCameraUnavailable?.('Hand tracking paused. Switch back to Air mode to retry.');
      }
    }

    setStatus('starting');
    setFps(0);
    setIsDim(false);
    async function start() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera mode needs HTTPS or localhost.');
        stream = await navigator.mediaDevices.getUserMedia({
          video: { ...(cameraId ? { deviceId: { exact: cameraId } } : { facingMode: 'user' }), width: { ideal: 960 }, height: { ideal: 540 }, frameRate: { ideal: 60 } },
          audio: false
        });
        if (cancelled) { stream.getTracks().forEach(track => track.stop()); return; }
        video.srcObject = stream;
        await video.play();
        navigator.mediaDevices.enumerateDevices().then(list => {
          if (!cancelled) setDevices(list.filter(device => device.kind === 'videoinput'));
        }).catch(() => {});
        tracker = await createHandTracker();
        if (cancelled) { tracker.close(); return; }
        trackerRef.current = tracker;
        setStatus('ready');
        queue();
      } catch (error) {
        if (cancelled) return;
        setStatus('failed');
        const message = error.name === 'NotAllowedError' ? 'Camera access is blocked. Allow it in your browser, then select Air mode.'
          : error.name === 'NotFoundError' ? 'No webcam was found. You can still draw or type.'
          : 'The camera or hand-tracking model could not start. Try Air mode again.';
        callbacks.current.onCameraUnavailable?.(message);
      }
    }
    start();
    return () => {
      cancelled = true;
      if (queuedFrame != null) {
        if (nativeFrames) video.cancelVideoFrameCallback(queuedFrame);
        else cancelAnimationFrame(queuedFrame);
      }
      if (trackerRef.current === tracker) trackerRef.current = null;
      tracker?.close();
      stream?.getTracks().forEach(track => track.stop());
      if (video.srcObject === stream) video.srcObject = null;
      machine.current.processFrame([], performance.now() + 100);
      machine.current.reset();
    };
  }, [live, cameraId]);

  useEffect(() => {
    if (!replayFrames?.length) return;
    let index = 0, frame;
    const start = performance.now(), first = replayFrames[0].timestamp;
    const tick = now => {
      const board = boardRef.current;
      while (index < replayFrames.length && replayFrames[index].timestamp - first <= now - start) {
        const item = replayFrames[index++];
        const points = mapVideoLandmarks(item.landmarks, board.clientWidth, board.clientHeight, 16, 9);
        callbacks.current.onGestureFrame?.(machine.current.processFrame(points, start + item.timestamp - first));
      }
      if (index < replayFrames.length) frame = requestAnimationFrame(tick);
      else {
        const state = machine.current.processFrame([], performance.now() + 100);
        callbacks.current.onGestureFrame?.(state);
        callbacks.current.onReplayEnd?.();
      }
    };
    frame = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(frame); machine.current.reset(); };
  }, [replayFrames]);

  return (
    <div ref={boardRef} className={'studio-camera' + (live ? ' is-live' : '')}>
      <video ref={videoRef} autoPlay muted playsInline hidden={!live} aria-label="Mirrored camera view" />
      <canvas ref={skeletonRef} aria-hidden="true" hidden={!live} />
      {enabled && (live || replayFrames) && (
        <div className="studio-camera-tools">
          <span><Camera size={14} /> {replayFrames ? 'Replay' : status === 'ready' ? (fps ? fps + ' fps' : 'Air camera') : 'Starting camera'}</span>
          {live && status === 'ready' && (
            <button type="button" onClick={() => setShowSkeleton(!showSkeleton)} aria-label="Show hand landmarks" aria-pressed={showSkeleton} title="Show hand landmarks">
              {showSkeleton ? <Eye size={15} /> : <EyeOff size={15} />}
            </button>
          )}
          {live && devices.length > 1 && (
            <select value={cameraId} onChange={event => setCameraId(event.target.value)} aria-label="Select webcam">
              <option value="">Default camera</option>
              {devices.map((device, index) => <option value={device.deviceId} key={device.deviceId}>{device.label || 'Camera ' + (index + 1)}</option>)}
            </select>
          )}
          {live && isDim && <span className="studio-low-light">Low light</span>}
        </div>
      )}
    </div>
  );
}
