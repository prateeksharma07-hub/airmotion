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
  MousePointer,
  HelpCircle,
  Play,
  Settings2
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

  const [isLoading, setIsLoading] = useState(true);
  const [cameraError, setCameraError] = useState(null);
  const [errorType, setErrorType] = useState(null); // 'permission', 'inuse', 'notfound', 'insecure'
  const [fps, setFps] = useState(0);
  const [lowLightWarning, setLowLightWarning] = useState(false);
  const [internalSkeleton, setInternalSkeleton] = useState(showSkeleton);
  const [availableDevices, setAvailableDevices] = useState([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState('');
  const [isVirtualMode, setIsVirtualMode] = useState(false);
  const [showTroubleshoot, setShowTroubleshoot] = useState(false);

  // Initialize gesture state machine
  useEffect(() => {
    stateMachineRef.current = new GestureStateMachine({
      onPinchStart,
      onPinchMove,
      onPinchEnd,
      onPalmErase,
      onFistSubmit
    });
  }, [onPinchStart, onPinchMove, onPinchEnd, onPalmErase, onFistSubmit]);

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

  // Start Webcam stream
  const startCamera = async (deviceId = null) => {
    try {
      setIsLoading(true);
      setCameraError(null);
      setErrorType(null);

      // Check browser mediaDevices support
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('INSECURE_OR_UNSUPPORTED');
      }

      // Stop previous stream if any
      if (videoRef.current && videoRef.current.srcObject) {
        videoRef.current.srcObject.getTracks().forEach(t => t.stop());
      }

      const constraints = {
        video: deviceId
          ? { deviceId: { exact: deviceId }, width: { ideal: 1280 }, height: { ideal: 720 } }
          : { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
        audio: false
      };

      const stream = await navigator.mediaDevices.getUserMedia(constraints);

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.onloadedmetadata = () => {
          videoRef.current.play();
          setIsLoading(false);
          setIsVirtualMode(false);
          listVideoDevices();
        };
      }
    } catch (err) {
      console.warn('Webcam stream request error:', err);
      setIsLoading(false);

      let msg = 'Camera access nahi mil paya.';
      let type = 'general';

      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        type = 'permission';
        msg = 'Camera permission block hai. Browser ke address bar mein lock/camera icon par click karke Allow karein.';
      } else if (err.name === 'NotReadableError' || err.name === 'TrackStartError') {
        type = 'inuse';
        msg = 'Camera kisi dusre program (Zoom, Teams, Camera app) mein open hai. Use band karein aur retry karein.';
      } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
        type = 'notfound';
        msg = 'Device par koi camera detect nahi hua. External webcam connect karein ya Mouse Mode use karein.';
      } else if (err.message === 'INSECURE_OR_UNSUPPORTED') {
        type = 'insecure';
        msg = 'Browser security context: Camera ke liye http://localhost:5173 use karein (IP address nahi).';
      }

      setCameraError(msg);
      setErrorType(type);
      onCameraUnavailable?.(msg);
    }
  };

  // Initialize MediaPipe Vision HandLandmarker
  useEffect(() => {
    let isMounted = true;

    async function initMediaPipe() {
      try {
        setIsLoading(true);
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

        // Now start camera
        await startCamera(selectedDeviceId);
      } catch (err) {
        console.warn('HandLandmarker init error:', err);
        if (isMounted) {
          setIsLoading(false);
          setCameraError(err.message || 'MediaPipe initialize nahi ho paya');
          onCameraUnavailable?.(err.message);
        }
      }
    }

    initMediaPipe();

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
    if (isVirtualMode) return;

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
  }, [checkBrightness, internalSkeleton, isRecording, onRecordLandmark, onGestureFrame, isVirtualMode]);

  // Virtual Demo Mode Simulator: creates animated hand moving and writing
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

      // Draw virtual stage background pattern
      ctx.save();
      ctx.fillStyle = '#08080D';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Simulated hand position moving in a figure-8
      const cx = canvas.width / 2 + Math.sin(elapsed * 1.5) * 180;
      const cy = canvas.height / 2 + Math.sin(elapsed * 3) * 80;

      // Pinching occurs rhythmically
      const isPinchingSim = Math.sin(elapsed * 2) > 0.2;
      const pinchDist = isPinchingSim ? 15 : 60;

      // Synthetic landmarks array
      const lm = [];
      for (let i = 0; i < 21; i++) {
        lm[i] = { x: cx + (i - 10) * 8, y: cy + (i % 5) * 15 };
      }
      lm[0] = { x: cx, y: cy + 120 }; // wrist
      lm[4] = { x: cx - 20, y: cy - 30 }; // thumb tip
      lm[8] = { x: cx - 20 + pinchDist, y: cy - 30 }; // index tip
      lm[9] = { x: cx, y: cy }; // middle mcp

      if (stateMachineRef.current) {
        const state = stateMachineRef.current.processFrame(lm, performance.now());
        onGestureFrame?.(state);
      }

      // Draw visual representation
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
      {/* Loading State */}
      {isLoading && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-[#0B0B10]/95 backdrop-blur-sm">
          <div className="w-12 h-12 border-4 border-[#C6FF3D]/30 border-t-[#C6FF3D] rounded-full animate-spin mb-4" />
          <p className="text-gray-200 font-mono text-sm tracking-wider font-semibold">CONNECTING CAMERA & MEDIAPIPE...</p>
          <p className="text-gray-500 text-xs mt-1">Starting browser vision landmarker</p>
        </div>
      )}

      {/* Camera Error Resolution View with Direct Action Buttons */}
      {cameraError && !isVirtualMode && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#13131A] p-6 text-center max-w-lg mx-auto">
          <div className="w-14 h-14 rounded-full bg-red-500/10 border border-red-500/30 flex items-center justify-center mb-3 text-[#FF2D55]">
            <VideoOff size={28} />
          </div>

          <h3 className="text-base font-bold text-gray-100 mb-1.5">Camera Access Nahi Mil Raha</h3>
          <p className="text-xs text-gray-300 mb-4 leading-relaxed">
            {cameraError}
          </p>

          {/* Quick Action Buttons */}
          <div className="flex flex-col sm:flex-row items-center gap-2 w-full justify-center mb-4">
            {/* Retry Button */}
            <button
              onClick={() => startCamera(selectedDeviceId)}
              className="w-full sm:w-auto px-4 py-2 rounded-xl bg-[#C6FF3D] hover:bg-[#b0f025] text-black font-semibold text-xs flex items-center justify-center gap-1.5 transition-all shadow-md"
            >
              <RefreshCw size={14} />
              <span>Retry Camera Permission</span>
            </button>

            {/* Virtual Demo Simulator */}
            <button
              onClick={startVirtualDemo}
              className="w-full sm:w-auto px-4 py-2 rounded-xl bg-[#FF3DCB]/20 hover:bg-[#FF3DCB]/30 border border-[#FF3DCB]/40 text-[#FF3DCB] font-semibold text-xs flex items-center justify-center gap-1.5 transition-all"
            >
              <Play size={14} />
              <span>Virtual Demo Simulator</span>
            </button>
          </div>

          {/* Device Selector (If multiple cameras present) */}
          {availableDevices.length > 1 && (
            <div className="w-full mb-3 flex items-center gap-2 bg-[#181822] p-2 rounded-lg border border-[#282836]">
              <Settings2 size={14} className="text-gray-400" />
              <select
                value={selectedDeviceId}
                onChange={(e) => {
                  setSelectedDeviceId(e.target.value);
                  startCamera(e.target.value);
                }}
                className="bg-transparent text-xs text-gray-200 focus:outline-none flex-1"
              >
                {availableDevices.map(d => (
                  <option key={d.deviceId} value={d.deviceId} className="bg-[#181822]">
                    {d.label || `Camera ${d.deviceId.substring(0, 6)}...`}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Step-by-Step Fix Guide toggle */}
          <button
            onClick={() => setShowTroubleshoot(!showTroubleshoot)}
            className="text-[11px] text-gray-400 hover:text-gray-200 underline mt-1 flex items-center gap-1"
          >
            <HelpCircle size={12} />
            <span>Browser mein camera kaise unblock karein? (Steps)</span>
          </button>

          {showTroubleshoot && (
            <div className="mt-3 text-left bg-[#181822] border border-[#282836] p-3 rounded-xl text-[11px] text-gray-300 space-y-1.5">
              <p className="font-semibold text-[#C6FF3D]">Chrome / Edge Fix Guide:</p>
              <p>1. URL bar ke left mein 🔒 (lock) ya 📷 (camera) icon pe click karein.</p>
              <p>2. <b>Camera</b> setting ko <b>Allow</b> par set karein.</p>
              <p>3. Upar <b>"Retry Camera Permission"</b> button dabayein.</p>
              <p className="text-gray-400 text-[10px] mt-1 italic">
                * Agar Windows Settings mein Camera block hai: Windows Settings $\to$ Privacy $\to$ Camera $\to$ "Allow desktop apps" on karein.
              </p>
            </div>
          )}
        </div>
      )}

      {/* Mirrored Video Feed */}
      <video
        ref={videoRef}
        playsInline
        muted
        className={`w-full h-full object-cover transform -scale-x-100 ${isVirtualMode || cameraError ? 'hidden' : 'block'}`}
      />

      {/* Skeleton / Demo Canvas Overlay */}
      <canvas
        ref={skeletonCanvasRef}
        width={1280}
        height={720}
        className="absolute inset-0 w-full h-full pointer-events-none z-0"
      />

      {/* Top Floating HUD: FPS & Skeleton toggle */}
      {!cameraError && (
        <div className="absolute top-3 left-3 z-20 flex items-center gap-2">
          <div className="px-2.5 py-1 rounded-md bg-black/60 border border-white/10 backdrop-blur-md flex items-center gap-2">
            <span className={`w-2 h-2 rounded-full ${isVirtualMode ? 'bg-[#FF3DCB]' : 'bg-[#C6FF3D]'} animate-pulse`} />
            <span className="text-[11px] font-mono text-gray-300 tracking-wider">
              {isVirtualMode ? 'VIRTUAL DEMO' : fps > 0 ? `${fps} FPS` : 'CONNECTING'}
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
        </div>
      )}

      {/* Low Light Warning Banner */}
      {lowLightWarning && !cameraError && (
        <div className="absolute top-3 right-3 z-20 px-3 py-1.5 rounded-lg bg-amber-500/20 border border-amber-500/50 backdrop-blur-md flex items-center gap-2 text-amber-300 text-xs animate-bounce">
          <AlertCircle size={14} />
          <span>Light thodi kam hai, screen ke saamne aao</span>
        </div>
      )}
    </div>
  );
}
