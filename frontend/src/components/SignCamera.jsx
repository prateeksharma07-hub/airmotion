import { useEffect, useRef } from 'react';
import { Camera } from 'lucide-react';
import { createHandTracker, handConnections } from '../utils/handTracker.js';

function drawHands(canvas, video, hands) {
  const width = canvas.clientWidth, height = canvas.clientHeight;
  if (!width || !height) return;
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, width, height);
  const scale = Math.min(width / video.videoWidth, height / video.videoHeight);
  const frameWidth = video.videoWidth * scale, frameHeight = video.videoHeight * scale;
  const toScreen = ([x, y]) => [(1 - x) * frameWidth + (width - frameWidth) / 2, y * frameWidth + (height - frameHeight) / 2];
  for (const { points, side } of hands) {
    const screen = points.map(toScreen);
    ctx.lineWidth = 2.3;
    ctx.lineCap = 'round';
    ctx.strokeStyle = ctx.fillStyle = side === 'Left' ? '#ffb888' : '#9fe7ff';
    ctx.beginPath();
    for (const [from, to] of handConnections) {
      ctx.moveTo(...screen[from]);
      ctx.lineTo(...screen[to]);
    }
    ctx.stroke();
    ctx.beginPath();
    for (const [x, y] of screen) {
      ctx.moveTo(x + 2.8, y);
      ctx.arc(x, y, 2.8, 0, 2 * Math.PI);
    }
    ctx.fill();
  }
}

export default function SignCamera({ enabled, ready, onEnable, onStatus, onFrame, overlay }) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const callbacks = useRef({});
  callbacks.current = { onStatus, onFrame };

  useEffect(() => {
    if (!enabled) return;
    const video = videoRef.current;
    let stream, tracker, frameId, lastTime = -1, stopped = false;
    const useVideoFrames = typeof video.requestVideoFrameCallback === 'function';
    const queue = () => { frameId = useVideoFrames ? video.requestVideoFrameCallback(scan) : requestAnimationFrame(scan); };
    function scan(time) {
      if (stopped) return;
      try {
        if (video.readyState >= 2 && video.videoWidth && video.currentTime !== lastTime) {
          lastTime = video.currentTime;
          const result = tracker.detectForVideo(video, time);
          const aspect = video.videoHeight / video.videoWidth;
          const hands = result.landmarks.flatMap((points, index) => {
            const side = result.handedness[index]?.[0]?.categoryName;
            if (side !== 'Left' && side !== 'Right') return [];
            return [{ side, points: points.map(({ x, y, z }) => [x, y * aspect, z]) }];
          }).filter((hand, index, list) => list.findIndex(other => other.side === hand.side) === index);
          drawHands(canvasRef.current, video, hands);
          callbacks.current.onFrame(time, hands);
        }
        queue();
      } catch {
        callbacks.current.onStatus('error', 'Hand tracking stopped. Turn the camera on again to retry.');
      }
    }

    async function start() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('Open SignMirror on localhost or HTTPS to use the webcam.');
        }
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 960 }, height: { ideal: 540 } }, audio: false });
        if (stopped) { stream.getTracks().forEach(track => track.stop()); return; }
        video.srcObject = stream;
        await video.play();
        if (stopped) return;
        const model = await createHandTracker(2);
        if (stopped) { model.close(); return; }
        tracker = model;
        callbacks.current.onStatus('ready');
        queue();
      } catch (error) {
        if (stopped) return;
        const message = error.name === 'NotAllowedError' ? 'Camera access was blocked. Allow it in your browser to record.' :
          error.name === 'NotFoundError' ? 'No webcam found. You can still try the sample comparison.' :
          !navigator.mediaDevices?.getUserMedia ? error.message : 'The camera or hand tracker could not start. Try the sample or enable the camera again.';
        callbacks.current.onStatus('error', message);
      }
    }
    start();
    return () => {
      stopped = true;
      if (frameId != null) {
        if (useVideoFrames) video.cancelVideoFrameCallback(frameId);
        else cancelAnimationFrame(frameId);
      }
      tracker?.close();
      stream?.getTracks().forEach(track => track.stop());
      video.srcObject = null;
    };
  }, [enabled]);

  return <div className="sm-camera">
    <video ref={videoRef} autoPlay muted playsInline hidden={!enabled} aria-label="Mirrored webcam preview" />
    <canvas ref={canvasRef} hidden={!ready} aria-hidden="true" />
    {!ready && <div className="sm-camera-empty">
      <div className="sm-camera-icon"><Camera size={26} strokeWidth={1.65} /></div>
      <strong>{enabled ? 'Starting camera…' : 'Ready when you are'}</strong>
      <span>{enabled ? 'Allow camera access in your browser.' : 'Frame your hand or both hands with room to move.'}</span>
      {!enabled && <button type="button" className="sm-primary" onClick={onEnable}><Camera size={16} /> Enable camera</button>}
    </div>}
    {overlay && <div className="sm-capture-overlay" role="status">{overlay}</div>}
  </div>;
}
