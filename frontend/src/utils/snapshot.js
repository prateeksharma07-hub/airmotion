/**
 * Generates an optimized cropped image of strokes for Vision AI transcription
 * Spec Section 5:
 * - Offscreen canvas: Pure white background, pitch black ink
 * - Thick stroke: 8 to 10 px
 * - Bounding box + 40 px padding crop
 * - Max side 1024 px
 * - PNG base64 output
 */
export function renderStrokesToCroppedPng(strokes, fullWidth = 1280, fullHeight = 720) {
  if (!strokes || strokes.length === 0) return null;

  // 1. Calculate bounding box of all points across all strokes
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let pointCount = 0;

  for (const stroke of strokes) {
    for (const pt of stroke) {
      if (pt.x < minX) minX = pt.x;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.y < minY) minY = pt.y;
      if (pt.y > maxY) maxY = pt.y;
      pointCount++;
    }
  }

  if (pointCount < 2) return null;

  // Add 40px padding
  const padding = 40;
  minX = Math.max(0, minX - padding);
  minY = Math.max(0, minY - padding);
  maxX = Math.min(fullWidth, maxX + padding);
  maxY = Math.min(fullHeight, maxY + padding);

  let cropWidth = Math.max(50, maxX - minX);
  let cropHeight = Math.max(50, maxY - minY);

  // Maintain max side <= 1024px
  const maxSide = 1024;
  let scale = 1.0;
  if (Math.max(cropWidth, cropHeight) > maxSide) {
    scale = maxSide / Math.max(cropWidth, cropHeight);
  }

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(cropWidth * scale);
  canvas.height = Math.round(cropHeight * scale);
  const ctx = canvas.getContext('2d');

  if (!ctx) return null;

  // Fill pure white background
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Set thick black ink
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = Math.max(6, Math.round(9 * scale));
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  ctx.save();
  ctx.scale(scale, scale);
  ctx.translate(-minX, -minY);

  // Draw each stroke
  for (const stroke of strokes) {
    if (stroke.length === 0) continue;
    if (stroke.length === 1) {
      ctx.beginPath();
      ctx.arc(stroke[0].x, stroke[0].y, ctx.lineWidth / 2, 0, Math.PI * 2);
      ctx.fillStyle = '#000000';
      ctx.fill();
      continue;
    }

    ctx.beginPath();
    ctx.moveTo(stroke[0].x, stroke[0].y);

    for (let i = 1; i < stroke.length - 1; i++) {
      const xc = (stroke[i].x + stroke[i + 1].x) / 2;
      const yc = (stroke[i].y + stroke[i + 1].y) / 2;
      ctx.quadraticCurveTo(stroke[i].x, stroke[i].y, xc, yc);
    }
    const last = stroke[stroke.length - 1];
    ctx.lineTo(last.x, last.y);
    ctx.stroke();
  }

  ctx.restore();

  return canvas.toDataURL('image/png');
}
