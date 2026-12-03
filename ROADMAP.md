# AirMath Studio build plan

## 1. Make air writing feel immediate

- Keep stroke points and the drawing loop out of React renders. Align hand coordinates to the mirrored video crop and preserve localized palm erasing.
- Preview a likely digit on-device from the current stroke. Close a fist to scan and solve directly, or review the transcription using **Scan ink**.
- Rehearse with slow precision writing, fast strokes, pen lifts, low light, two camera aspect ratios, and temporary hand occlusion. Aim to render ink on the next display frame after MediaPipe returns a landmark.

## 2. Make the math trustworthy

- Recognize equation and calculus notation. Show worked solutions for linear and quadratic equations, supported definite and indefinite integrals, derivatives, and simplification.
- Show the first wrong line even if explanations fail and let corrected work use the last valid step as its reference.
- Keep ink available when a scan fails. Prefer an inconclusive verdict where the verifier runs out of domain coverage.

## 3. Prepare the classroom demo

- Give the workspace a dedicated writing stage, live recognition, and an answer panel built for projection. Include quadratic and integral demos that work without a key.
- Rehearse an air-written digit, equation capture, an intentional mistake, corrected work, and a worked integral.
- Next additions can include a verified function graph, notebook export, and evaluation with labeled, consented handwriting recordings. Measure actual webcam behavior before making accuracy or latency claims.

## Private configuration

Add credentials to `backend/.env` locally. Restart the server after editing the file.

| Name | Purpose |
| --- | --- |
| `GROQ_API_KEY` | Enables cloud handwriting scan. |
| `GROQ_VISION_MODEL` | Optional override. Defaults to `qwen/qwen3.8-27b`. |
| `SUPABASE_URL` | Optional Supabase project URL. |
| `SUPABASE_SERVICE_ROLE_KEY` | Optional server-side key for the existing Supabase adapter. |
| `ALLOWED_ORIGINS` | Optional comma-separated frontend origins for split deployment. |

Attempts use local JSON by default. The optional Supabase adapter expects `devices`, `attempts`, and `lines` tables. For a split deployment set `VITE_API_URL` to the public backend origin in the frontend build environment. Groq calls happen on explicit scan. Local digit previews and worked solutions do not require Groq. [Groq vision documentation](https://console.groq.com/docs/vision)
