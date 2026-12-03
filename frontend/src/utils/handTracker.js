export const handConnections = [[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],[9,13],[13,14],[14,15],[15,16],[13,17],[17,18],[18,19],[19,20],[0,17]];

const wasmUrl = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm';
const modelAssetPath = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
let visionFiles;

export async function createHandTracker(numHands = 1) {
  const { FilesetResolver, HandLandmarker } = await import('@mediapipe/tasks-vision');
  visionFiles ??= FilesetResolver.forVisionTasks(wasmUrl).catch(error => { visionFiles = undefined; throw error; });
  const files = await visionFiles;
  const options = { runningMode: 'VIDEO', numHands, minHandDetectionConfidence: .55, minHandPresenceConfidence: .55, minTrackingConfidence: .6 };
  try {
    return await HandLandmarker.createFromOptions(files, { ...options, baseOptions: { modelAssetPath, delegate: 'GPU' } });
  } catch {
    return HandLandmarker.createFromOptions(files, { ...options, baseOptions: { modelAssetPath, delegate: 'CPU' } });
  }
}
