import React, { useRef, useEffect, useState, useCallback } from 'react';
import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import { normalizeToPixels, GestureStateMachine } from '../utils/gestures.js';
import { AlertCircle, Camera, VideoOff, Eye, EyeOff } from 'lucide-react';

// Landmark connectivity for skeleton drawing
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

  const [isLoading, setIsLoading] = useState(true);
  const [cameraError, setCameraError] = useState(null);
  const [fps, setFps] = useState(0);
  const [lowLightWarning, setLowLightWarning] = useState(false);
  const [internalSkeleton, setInternalSkeleton] = useState(showSkeleton);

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
        // Luminance formula: 0.299*R + 0.587*G + 0.114*B
        totalLuma += 0.299 * imgData[i] + 0.587 * imgData[i + 1] + 0.114 * imgData[i + 2];
      }
      const avgLuma = totalLuma / (imgData.length / 4);
      const isDim = avgLuma < 45; // Below 45 is poor lighting
      setLowLightWarning(isDim);
      onBrightnessChecked?.({ avgLuma, isDim });
    } catch {
      // ignore
    }
  }, [onBrightnessChecked]);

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

        // Initialize Webcam stream
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            width: { ideal: 1280 },
            height: { ideal: 720 },
            facingMode: 'user'
          },
          audio: false
        });

        if (!isMounted) return;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.onloadedmetadata = () => {
            videoRef.current.play();
            setIsLoading(false);
          };
        }
      } catch (err) {
        console.error('HandLandmarker or Webcam init error:', err);
        if (isMounted) {
          setCameraError(err.message || 'Camera permission denied or not found');
          setIsLoading(false);
        }
      }
    }

    initMediaPipe();

    return () => {
      isMounted = false;
      if (animFrameIdRef.current) cancelAnimationFrame(animFrameIdRef.current);
      if (videoRef.current && videoRef.current.srcObject) {
        videoRef.current.srcObject.getTracks().forEach(t => t.stop());
      }
      if (landmarkerRef.current) landmarkerRef.current.close();
    };
  }, []);

  // Main Detection Loop
  useEffect(() => {
    let frameCount = 0;
    let lastFpsTime = performance.now();
    let brightnessCheckCounter = 0;

    const renderLoop = () => {
      const video = videoRef.current;
      const landmarker = landmarkerRef.current;
      const canvas = skeletonCanvasRef.current;

      if (video && video.readyState >= 2 && landmarker && canvas) {
        // Run detection only when video frame time advances
        if (video.currentTime !== lastVideoTimeRef.current) {
          lastVideoTimeRef.current = video.currentTime;
          const nowMs = performance.now();

          // Brightness check every 60 frames (~2 seconds)
          brightnessCheckCounter++;
          if (brightnessCheckCounter % 60 === 0) {
            checkBrightness(video);
          }

          // Measure FPS
          frameCount++;
          if (nowMs - lastFpsTime >= 1000) {
            setFps(Math.round((frameCount * 1000) / (nowMs - lastFpsTime)));
            frameCount = 0;
            lastFpsTime = nowMs;
          }

          const detections = landmarker.detectForVideo(video, nowMs);

          // Clear skeleton canvas
          const ctx = canvas.getContext('2d');
          ctx.clearRect(0, 0, canvas.width, canvas.height);

          if (detections.landmarks && detections.landmarks.length > 0) {
            const rawLandmarks = detections.landmarks[0];

            // Convert to pixel space with horizontal mirror flip (x = 1 - x)
            const pixelLandmarks = normalizeToPixels(rawLandmarks, canvas.width, canvas.height, true);

            // Record landmarks if recording mode active
            if (isRecording && onRecordLandmark) {
              onRecordLandmark({ timestamp: nowMs, landmarks: rawLandmarks });
            }

            // Process landmarks through gesture state machine
            if (stateMachineRef.current) {
              const gestureState = stateMachineRef.current.processFrame(pixelLandmarks, nowMs);
              onGestureFrame?.(gestureState);
            }

            // Draw skeleton overlay
            if (internalSkeleton) {
              ctx.save();
              // Connections
              ctx.lineWidth = 2;
              ctx.strokeStyle = 'rgba(198, 255, 61, 0.4)'; // neon lime transparent
              for (const [startIdx, endIdx] of HAND_CONNECTIONS) {
                const p1 = pixelLandmarks[startIdx];
                const p2 = pixelLandmarks[endIdx];
                ctx.beginPath();
                ctx.moveTo(p1.x, p1.y);
                ctx.lineTo(p2.x, p2.y);
                ctx.stroke();
              }

              // Landmarks dots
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
            // Hand not detected in frame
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
  }, [checkBrightness, internalSkeleton, isRecording, onRecordLandmark, onGestureFrame]);

  return (
    <div className="relative w-full h-full bg-[#0B0B10] overflow-hidden flex items-center justify-center select-none">
      {/* Loading State */}
      {isLoading && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-[#0B0B10]/90 backdrop-blur-sm">
          <div className="w-12 h-12 border-4 border-[#C6FF3D]/30 border-t-[#C6FF3D] rounded-full animate-spin mb-4" />
          <p className="text-gray-300 font-mono text-sm tracking-wider">MEDIA-PIPE VISION LOADING...</p>
          <p className="text-gray-500 text-xs mt-1">Starting hand tracking engine</p>
        </div>
      )}

      {/* Camera Error / Permission Fallback */}
      {cameraError && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-[#13131A] p-6 text-center">
          <div className="w-14 h-14 rounded-full bg-red-500/10 border border-red-500/30 flex items-center justify-center mb-4 text-[#FF2D55]">
            <VideoOff size={28} />
          </div>
          <h3 className="text-lg font-bold text-gray-100 mb-2">Camera Unavailable</h3>
          <p className="text-sm text-gray-400 max-w-md mb-4">
            {cameraError}. Don't worry! You can use <span className="text-[#C6FF3D] font-semibold">Mouse / Touch Mode</span> to draw directly on screen.
          </p>
        </div>
      )}

      {/* Mirrored Video Feed (Spec Section 4: video CSS scaleX(-1)) */}
      <video
        ref={videoRef}
        playsInline
        muted
        className="w-full h-full object-cover transform -scale-x-100"
      />

      {/* Skeleton Canvas Overlay */}
      <canvas
        ref={skeletonCanvasRef}
        width={1280}
        height={720}
        className="absolute inset-0 w-full h-full pointer-events-none z-0"
      />

      {/* Top Floating HUD: FPS & Skeleton toggle */}
      <div className="absolute top-3 left-3 z-20 flex items-center gap-2">
        <div className="px-2.5 py-1 rounded-md bg-black/60 border border-white/10 backdrop-blur-md flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-[#C6FF3D] animate-pulse" />
          <span className="text-[11px] font-mono text-gray-300 tracking-wider">
            {fps > 0 ? `${fps} FPS` : 'CONNECTING'}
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

      {/* Low Light Warning Banner (Spec Section 4 & 10) */}
      {lowLightWarning && (
        <div className="absolute top-3 right-3 z-20 px-3 py-1.5 rounded-lg bg-amber-500/20 border border-amber-500/50 backdrop-blur-md flex items-center gap-2 text-amber-300 text-xs animate-bounce">
          <AlertCircle size={14} />
          <span>Light thodi kam hai, screen ke saamne aao</span>
        </div>
      )}
    </div>
  );
}
