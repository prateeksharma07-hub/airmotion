import React, { useRef, useEffect, useState, useCallback } from 'react';
import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import { normalizeToPixels, GestureStateMachine } from '../utils/gestures.js';
import {
  AlertCircle,
  Camera,
  VideoOff,
  Eye,
  EyeOff,
  RefreshCw,
  HelpCircle,
  Play,
  Settings2,
  CheckCircle2
} from 'lucide-react';

const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],       // Thumb
  [0, 5], [5, 6], [6, 7], [7, 8],       // Index
  [5, 9], [9, 10], [10, 11], [11, 12],  // Middle
  [9, 13], [13, 14], [14, 15], [15, 16],// Ring
  [13, 17], [17, 18], [18, 19], [19, 20],// Pinky
  [0, 17]                               // Palm base
];

export default function CameraView({
  onGestureFrame,
  onPinchStart,
  onPinchMove,
  onPinchEnd,
  onPalmErase,
  onFistSubmit,
  onBrightnessChecked,
  onCameraUnavailable,
  customSensitivity = null,
  isRecording = false,
  onRecordLandmark = null,
  showSkeleton = true
}) {
  const videoRef = useRef(null);
  const skeletonCanvasRef = useRef(null);
  const landmarkerRef = useRef(null);
  const animFrameIdRef = useRef(null);
  const lastVideoTimeRef = useRef(-1);
  const stateMachineRef = useRef(null);
  const virtualAnimRef = useRef(null);

  const [cameraConnected, setCameraConnected] = useState(false);
  const [mediaPipeReady, setMediaPipeReady] = useState(false);
  const [cameraError, setCameraError] = useState(null);
  const [errorType, setErrorType] = useState(null); // 'permission', 'inuse', 'notfound', 'insecure'
  const [fps, setFps] = useState(0);
  const [lowLightWarning, setLowLightWarning] = useState(false);
  const [internalSkeleton, setInternalSkeleton] = useState(showSkeleton);
  const [availableDevices, setAvailableDevices] = useState([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState('');
  const [isVirtualMode, setIsVirtualMode] = useState(false);
  const [showTroubleshoot, setShowTroubleshoot] = useState(false);
  const [isRequestingCamera, setIsRequestingCamera] = useState(false);

  // Initialize gesture state machine
  useEffect(() => {
    stateMachineRef.current = new GestureStateMachine({
      onPinchStart,
      onPinchMove,
      onPinchEnd,
      onPalmErase,
      onFistSubmit
    }, customSensitivity || {});
  }, [onPinchStart, onPinchMove, onPinchEnd, onPalmErase, onFistSubmit, customSensitivity]);

  // Check frame brightness
  const checkBrightness = useCallback((videoElement) => {
    try {
      const offCanvas = document.createElement('canvas');
      offCanvas.width = 64;
      offCanvas.height = 48;
      const ctx = offCanvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      ctx.drawImage(videoElement, 0, 0, 64, 48);
      const imgData = ctx.getImageData(0, 0, 64, 48).data;
      let totalLuma = 0;
      for (let i = 0; i < imgData.length; i += 4) {
        totalLuma += 0.299 * imgData[i] + 0.587 * imgData[i + 1] + 0.114 * imgData[i + 2];
      }
      const avgLuma = totalLuma / (imgData.length / 4);
      const isDim = avgLuma < 45;
      setLowLightWarning(isDim);
      onBrightnessChecked?.({ avgLuma, isDim });
    } catch {
      // ignore
    }
  }, [onBrightnessChecked]);

  // Enumerate video devices
  const listVideoDevices = async () => {
    try {
      if (navigator.mediaDevices && navigator.mediaDevices.enumerateDevices) {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const videoDevs = devices.filter(d => d.kind === 'videoinput');
        setAvailableDevices(videoDevs);
      }
    } catch {
      // ignore
    }
  };

  // Direct start camera function - prompts user immediately
  const requestCameraStream = async (deviceId = null) => {
    try {
      setIsRequestingCamera(true);
      setCameraError(null);
      setErrorType(null);

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('INSECURE_OR_UNSUPPORTED');
      }

      // Stop previous stream
      if (videoRef.current && videoRef.current.srcObject) {
        videoRef.current.srcObject.getTracks().forEach(t => t.stop());
      }

      let stream = null;

      // Try with constraints first, then fallback to basic { video: true }
      try {
        const constraints = {
          video: deviceId
            ? { deviceId: { exact: deviceId } }
            : { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false
        };
        stream = await navigator.mediaDevices.getUserMedia(constraints);
      } catch (conErr) {
        console.warn('Constrained getUserMedia failed, trying fallback { video: true }:', conErr);
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      }

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.onloadedmetadata = () => {
          videoRef.current.play().catch(e => console.warn('Play error:', e));
          setCameraConnected(true);
          setIsRequestingCamera(false);
          setIsVirtualMode(false);
          listVideoDevices();
        };
      }
    } catch (err) {
      console.warn('Webcam stream error:', err);
      setIsRequestingCamera(false);
      setCameraConnected(false);

      let msg = 'Camera permission prompt show nahi hua ya block hai.';
      let type = 'general';

      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        type = 'permission';
        msg = 'Camera permission blocked hai! Chrome ke URL bar mein 🔒 ya 📷 icon par click karke "Allow" karein.';
      } else if (err.name === 'NotReadableError' || err.name === 'TrackStartError') {
        type = 'inuse';
        msg = 'Camera kisi doosre app (Zoom, Teams, Camera app) mein chal raha hai. Use band karke retry karein.';
      } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
        type = 'notfound';
        msg = 'Device par koi camera nahi mila. Webcam connect karein ya Mouse Mode use karein.';
      } else if (err.message === 'INSECURE_OR_UNSUPPORTED') {
        type = 'insecure';
        msg = 'Browser security context: Camera access ke liye http://localhost:5173 use karein.';
      }

      setCameraError(msg);
      setErrorType(type);
      onCameraUnavailable?.(msg);
    }
  };

  // 1. Immediately request camera on mount without waiting for MediaPipe!
  useEffect(() => {
    requestCameraStream(selectedDeviceId);
  }, []);

  // 2. Load MediaPipe HandLandmarker in parallel
  useEffect(() => {
    let isMounted = true;

    async function loadMediaPipe() {
      try {
        const vision = await FilesetResolver.forVisionTasks(
          'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm'
        );

        if (!isMounted) return;

        const handLandmarker = await HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
            delegate: 'GPU'
          },
          runningMode: 'VIDEO',
          numHands: 1
        });

        if (!isMounted) return;
        landmarkerRef.current = handLandmarker;
        setMediaPipeReady(true);
      } catch (err) {
        console.warn('MediaPipe parallel loading notice:', err);
      }
    }

    loadMediaPipe();

    return () => {
      isMounted = false;
      if (animFrameIdRef.current) cancelAnimationFrame(animFrameIdRef.current);
      if (virtualAnimRef.current) cancelAnimationFrame(virtualAnimRef.current);
      if (videoRef.current && videoRef.current.srcObject) {
        videoRef.current.srcObject.getTracks().forEach(t => t.stop());
      }
      if (landmarkerRef.current) landmarkerRef.current.close();
    };
  }, []);

  // Main Detection Loop (Webcam)
  useEffect(() => {
    if (isVirtualMode || !cameraConnected) return;

    let frameCount = 0;
    let lastFpsTime = performance.now();
    let brightnessCheckCounter = 0;

    const renderLoop = () => {
      const video = videoRef.current;
      const landmarker = landmarkerRef.current;
      const canvas = skeletonCanvasRef.current;

      if (video && video.readyState >= 2 && landmarker && canvas) {
        if (video.currentTime !== lastVideoTimeRef.current) {
          lastVideoTimeRef.current = video.currentTime;
          const nowMs = performance.now();

          brightnessCheckCounter++;
          if (brightnessCheckCounter % 60 === 0) {
            checkBrightness(video);
          }

          frameCount++;
          if (nowMs - lastFpsTime >= 1000) {
            setFps(Math.round((frameCount * 1000) / (nowMs - lastFpsTime)));
            frameCount = 0;
            lastFpsTime = nowMs;
          }

          const detections = landmarker.detectForVideo(video, nowMs);
          const ctx = canvas.getContext('2d');
          ctx.clearRect(0, 0, canvas.width, canvas.height);

          if (detections.landmarks && detections.landmarks.length > 0) {
            const rawLandmarks = detections.landmarks[0];
            const pixelLandmarks = normalizeToPixels(rawLandmarks, canvas.width, canvas.height, true);

            if (isRecording && onRecordLandmark) {
              onRecordLandmark({ timestamp: nowMs, landmarks: rawLandmarks });
            }

            if (stateMachineRef.current) {
              const gestureState = stateMachineRef.current.processFrame(pixelLandmarks, nowMs);
              onGestureFrame?.(gestureState);
            }

            if (internalSkeleton) {
              ctx.save();
              ctx.lineWidth = 2;
              ctx.strokeStyle = 'rgba(198, 255, 61, 0.4)';
              for (const [startIdx, endIdx] of HAND_CONNECTIONS) {
                const p1 = pixelLandmarks[startIdx];
                const p2 = pixelLandmarks[endIdx];
                ctx.beginPath();
                ctx.moveTo(p1.x, p1.y);
                ctx.lineTo(p2.x, p2.y);
                ctx.stroke();
              }

              for (let i = 0; i < pixelLandmarks.length; i++) {
                const pt = pixelLandmarks[i];
                ctx.beginPath();
                ctx.arc(pt.x, pt.y, i === 8 ? 6 : 3, 0, Math.PI * 2);
                ctx.fillStyle = i === 8 ? '#C6FF3D' : 'rgba(255, 61, 203, 0.8)';
                ctx.fill();
              }
              ctx.restore();
            }
          } else {
            if (stateMachineRef.current) {
              const gestureState = stateMachineRef.current.processFrame(null, nowMs);
              onGestureFrame?.(gestureState);
            }
          }
        }
      }

      animFrameIdRef.current = requestAnimationFrame(renderLoop);
    };

    animFrameIdRef.current = requestAnimationFrame(renderLoop);

    return () => {
      if (animFrameIdRef.current) cancelAnimationFrame(animFrameIdRef.current);
    };
  }, [cameraConnected, checkBrightness, internalSkeleton, isRecording, onRecordLandmark, onGestureFrame, isVirtualMode]);

  // Virtual Demo Simulator
  const startVirtualDemo = () => {
    setIsVirtualMode(true);
    setCameraError(null);
    let startTime = performance.now();

    const loop = (time) => {
      const elapsed = (time - startTime) / 1000;
      const canvas = skeletonCanvasRef.current;
      if (!canvas) return;

      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      ctx.save();
      ctx.fillStyle = '#08080D';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const cx = canvas.width / 2 + Math.sin(elapsed * 1.5) * 180;
      const cy = canvas.height / 2 + Math.sin(elapsed * 3) * 80;

      const isPinchingSim = Math.sin(elapsed * 2) > 0.2;
      const pinchDist = isPinchingSim ? 15 : 60;

      const lm = [];
      for (let i = 0; i < 21; i++) {
        lm[i] = { x: cx + (i - 10) * 8, y: cy + (i % 5) * 15 };
      }
      lm[0] = { x: cx, y: cy + 120 };
      lm[4] = { x: cx - 20, y: cy - 30 };
      lm[8] = { x: cx - 20 + pinchDist, y: cy - 30 };
      lm[9] = { x: cx, y: cy };

      if (stateMachineRef.current) {
        const state = stateMachineRef.current.processFrame(lm, performance.now());
        onGestureFrame?.(state);
      }

      ctx.strokeStyle = '#C6FF3D';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, 30, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = isPinchingSim ? '#C6FF3D' : '#FF3DCB';
      ctx.font = 'bold 16px Inter, sans-serif';
      ctx.fillText(isPinchingSim ? 'PINCHING (WRITING)' : 'HOVERING', cx - 50, cy - 50);

      ctx.restore();
      virtualAnimRef.current = requestAnimationFrame(loop);
    };

    virtualAnimRef.current = requestAnimationFrame(loop);
  };

  return (
    <div className="relative w-full h-full bg-[#0B0B10] overflow-hidden flex items-center justify-center select-none">
      {/* 1. Camera Not Connected Initial Prompt Card */}
      {!cameraConnected && !isVirtualMode && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#13131A] p-6 text-center max-w-lg mx-auto">
          <div className="w-16 h-16 rounded-full bg-[#C6FF3D]/10 border border-[#C6FF3D]/30 flex items-center justify-center mb-4 text-[#C6FF3D]">
            <Camera size={32} />
          </div>

          <h3 className="text-lg font-bold text-gray-100 mb-1.5">
            {cameraError ? 'Camera Permission Issue' : 'Camera Access Allow Karein'}
          </h3>

          <p className="text-xs text-gray-300 mb-5 leading-relaxed">
            {cameraError ? (
              <span className="text-[#FF2D55] font-semibold">{cameraError}</span>
            ) : (
              'Webcam ke saamne haath se math likhne ke liye camera access grant karein. Neeche button dabayein:'
            )}
          </p>

          {/* Big Explicit Button to trigger browser permission dialog */}
          <button
            onClick={() => requestCameraStream(selectedDeviceId)}
            disabled={isRequestingCamera}
            className="w-full sm:w-auto px-6 py-3 rounded-xl bg-[#C6FF3D] hover:bg-[#b0f025] disabled:opacity-50 text-black font-bold text-sm flex items-center justify-center gap-2 transition-all shadow-lg glow-lime mb-3"
          >
            {isRequestingCamera ? (
              <RefreshCw size={16} className="animate-spin" />
            ) : (
              <Camera size={16} />
            )}
            <span>Click Here: Allow Camera Permission</span>
          </button>

          {/* Quick Virtual Demo Option */}
          <button
            onClick={startVirtualDemo}
            className="text-xs text-gray-400 hover:text-[#FF3DCB] flex items-center gap-1.5 py-1 transition-colors"
          >
            <Play size={13} />
            <span>Camera nahi hai? Try Virtual Demo Simulator</span>
          </button>

          {/* Step-by-Step Fix Guide Accordion */}
          <div className="w-full mt-4 text-left bg-[#181822] border border-[#282836] p-3 rounded-xl text-xs text-gray-300 space-y-2">
            <div className="flex items-center gap-1.5 text-[#C6FF3D] font-semibold">
              <HelpCircle size={14} />
              <span>Permission Prompt Nahi Aaya? Yeh Check Karein:</span>
            </div>
            <p>1. Chrome/Edge ke URL bar mein left side 🔒 <b>(lock)</b> ya 📷 <b>(camera)</b> icon pe click karein.</p>
            <p>2. <b>Camera</b> ko <b>"Allow"</b> par set karein (agar "Blocked" hai to reset karein).</p>
            <p>3. Upar green <b>"Click Here: Allow Camera Permission"</b> button dabayein.</p>
            <p className="text-[11px] text-gray-400 italic">
              * Windows users: Windows Settings $\to$ Privacy & Security $\to$ Camera $\to$ "Let desktop apps access your camera" ON hona chahiye.
            </p>
          </div>
        </div>
      )}

      {/* Mirrored Video Feed */}
      <video
        ref={videoRef}
        playsInline
        muted
        className={`w-full h-full object-cover transform -scale-x-100 ${!cameraConnected || isVirtualMode ? 'hidden' : 'block'}`}
      />

      {/* Skeleton / Demo Canvas Overlay */}
      <canvas
        ref={skeletonCanvasRef}
        width={1280}
        height={720}
        className="absolute inset-0 w-full h-full pointer-events-none z-0"
      />

      {/* Top Floating HUD: FPS & Skeleton toggle */}
      {cameraConnected && (
        <div className="absolute top-3 left-3 z-20 flex items-center gap-2">
          <div className="px-2.5 py-1 rounded-md bg-black/60 border border-white/10 backdrop-blur-md flex items-center gap-2">
            <span className={`w-2 h-2 rounded-full ${isVirtualMode ? 'bg-[#FF3DCB]' : 'bg-[#C6FF3D]'} animate-pulse`} />
            <span className="text-[11px] font-mono text-gray-300 tracking-wider">
              {isVirtualMode ? 'VIRTUAL DEMO' : fps > 0 ? `${fps} FPS` : 'CAMERA LIVE'}
            </span>
          </div>

          <button
            onClick={() => setInternalSkeleton(!internalSkeleton)}
            title="Toggle hand skeleton visualizer"
            className="px-2 py-1 rounded-md bg-black/60 border border-white/10 hover:border-[#C6FF3D]/50 text-gray-300 hover:text-[#C6FF3D] text-[11px] flex items-center gap-1.5 transition-colors"
          >
            {internalSkeleton ? <Eye size={13} /> : <EyeOff size={13} />}
            <span className="font-mono">SKELETON</span>
          </button>

          {!mediaPipeReady && (
            <span className="text-[10px] text-gray-400 font-mono bg-black/50 px-2 py-1 rounded">
              AI Hand Tracker loading...
            </span>
          )}
        </div>
      )}

      {/* Low Light Warning Banner */}
      {lowLightWarning && cameraConnected && (
        <div className="absolute top-3 right-3 z-20 px-3 py-1.5 rounded-lg bg-amber-500/20 border border-amber-500/50 backdrop-blur-md flex items-center gap-2 text-amber-300 text-xs animate-bounce">
          <AlertCircle size={14} />
          <span>Light thodi kam hai, screen ke saamne aao</span>
        </div>
      )}
    </div>
  );
}
