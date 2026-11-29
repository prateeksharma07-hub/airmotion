# AirMath — Project Context & Handoff for ChatGPT / Codex

> **Instructions for ChatGPT / Codex:**
> You are continuing development on **AirMath ("Hawa mein likho, galti pakdo")**, a production-ready class project combining MediaPipe computer vision hand tracking with symbolic math verification.

---

## 1. Project Overview & Philosophy
- **What it does**: A user writes math formulas in the air in front of a webcam with their finger (or uses the built-in Mouse/Touch fallback).
- **Core Principle**:
  - **AI = Eyes**: Vision AI (Google Gemini Flash, temperature 0) *only* transcribes messy handwriting into LaTeX and mathjs format. It never decides mathematical truth.
  - **Math Engine = Judge**: `mathjs` symbolic engine verifies algebraic/numeric equivalence across test points. Result: **Zero false accusations**.
- **Hero Feature = Teacher Mode**:
  - Line-by-line verification.
  - Animated SVG Red Pen wobble circle on the first error.
  - Handwritten margin notes in Caveat font with Hinglish hints (e.g. *"Distribution error: 2ab term mein 2 multiply karna bhool gaye"*).
  - Mistake categorization: sign error, arithmetic slip, chain rule bhoola, +C bhoola, distribution error, power rule error, copy galat, other.
  - Correction chips ($x$ vs $*$, $1$ vs $l$, $5$ vs $S$) & inline type-to-fix.

---

## 2. Tech Stack & Ports
- **Frontend**: React 18, Vite, Tailwind CSS, `@mediapipe/tasks-vision` (pinned `0.10.14`), KaTeX.
  - Port: `http://localhost:5173`
  - Dark stage theme: `#0B0B10` bg, `#C6FF3D` neon lime trail, `#FF3DCB` magenta, `#FF2D55` red pen.
- **Backend**: Node.js (ES modules), Express, `mathjs`, `@google/generative-ai`, `helmet`, `cors`, `express-rate-limit`, `zod`.
  - Port: `http://localhost:3001`
- **Database**: Local JSON storage (`backend/data/store.json`) with zero-config auto-fallback, plus full Supabase PostgreSQL schema ready.
- **Dev Runner**: Root `package.json` runs `npm run dev` with `concurrently`.

---

## 3. Key Modules & Directory Structure

```
AIR MATH/
├── backend/
│   ├── src/
│   │   ├── index.js                  # Express app, Helmet, CORS, Rate-limit (60 req/min)
│   │   ├── routes/api.js             # Endpoints: /api/read-line, /api/verify, /api/hint, /api/attempts, /api/stats, /api/practice, /api/solve, /api/config/key, /api/config/status
│   │   ├── verifier/verifier.js      # Symbolic math verifier for Topics A, B, C, D
│   │   ├── services/gemini.js        # Gemini Vision AI (transcribe exactly, temp 0, mathjs sanitize, offline fallback)
│   │   ├── services/hints.js         # Mistake diagnosis & Hinglish hints generator
│   │   ├── services/practice.js      # Procedural practice problem generator (guaranteed correct)
│   │   ├── services/db.js            # Device & attempt history storage (local + Supabase)
│   │   └── tests/
│   │       ├── verifier.test.js      # 11 unit tests for topics A, B, C, D
│   │       └── benchmark-30-lines.js # 30-line benchmark suite (60 evaluations, 100% accuracy, 0 false reds)
│   ├── .env.example
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── CameraView.jsx        # Immediate camera start, MediaPipe HandLandmarker, device picker, virtual demo
│   │   │   ├── InkCanvas.jsx         # One-Euro adaptive filter, Catmull-Rom/bezier trail, targeted spatial Air Duster, dual cursor
│   │   │   ├── NotebookPanel.jsx     # Teacher Mode, animated Red Pen wobble circle, Caveat margin notes, chips
│   │   │   ├── GestureLegend.jsx     # Real-time gesture status & mouse toggle
│   │   │   ├── TrainerModal.jsx      # Air-Writing Master Trainer, live pinch gauge, sensitivity presets
│   │   │   ├── SettingsModal.jsx     # In-app Gemini API Key setup and verification
│   │   │   ├── OnboardingModal.jsx   # 20s calibration walkthrough
│   │   │   ├── PracticeModal.jsx     # Practice sets loader
│   │   │   ├── StatsModal.jsx        # Learning analytics & mistake patterns
│   │   │   ├── SolveModeModal.jsx    # Step-by-step solver
│   │   │   └── ReplayModal.jsx       # Landmark JSON record/replay for backup demos
│   │   ├── utils/
│   │   │   ├── gestures.js           # Pure gesture math, One-Euro filter, scale invariance, hook suppression
│   │   │   ├── snapshot.js           # White BG, black ink, cropped PNG generator for Vision AI
│   │   │   ├── api.js                # Frontend API client
│   │   │   └── deviceId.js           # Persistent localStorage device identification
│   │   ├── App.jsx                   # Central state machine & layout
│   │   └── index.css                 # Theme tokens & animations
│   ├── index.html
│   ├── vite.config.js
│   └── tailwind.config.js
├── test-data/
│   ├── 30-lines-benchmark.json       # 30 standard lines benchmark data
│   └── recorded-gestures-sample.json # Sample recorded landmarks
├── package.json                      # Monorepo runner (`npm run dev`)
└── README.md
```

---

## 4. Supported Topics & Mathematical Checks
1. **(A) Simplify / Expand**:
   - Random point evaluation in range $[-3, 3]$; tolerates $|a - b| \le 10^{-6} \times \max(1, |a|, |b|)$.
2. **(B) Equations**:
   - Compares algebraic transformations $f = L - R$ and $g = L2 - R2$. Final $x = val$ substituted back into initial equation.
3. **(C) Differentiation**:
   - Evaluates against `math.derivative(expr, 'x')`. Intermediate notation ($d/dx$) marked unverified (`?`).
4. **(D) Basic Integration**:
   - Verifies student answer by differentiating and matching integrand. $+C$ constant of integration is strictly enforced.
5. **Unsupported Topics**:
   - Returns `"ye topic abhi supported nahi"` with status `unverified` (never false red).

---

## 5. Gesture Rules
- **Scale**: $\text{scale} = \text{dist}(\text{wrist}, \text{middle\_MCP})$. All thresholds normalized by scale.
- **Pinch (Likho)**: Start ratio $0.22$, release ratio $0.28$.
- **Pen Lift**: Opening fingers immediately terminates stroke and strips trailing flick points (hook suppression).
- **Open Palm (Air Duster)**: Targeted spatial eraser. Moving open palm wipes only strokes within palm circle radius ($~45\text{ px}$), leaving rest of canvas intact.
- **Fist (Submit)**: All 4 fingers folded, $750\text{ ms}$ hold ring.
- **One-Euro Filter**: Dynamic speed-adaptive cutoff ($\text{minCutoff} = 1.2$, $\beta = 0.05$) to eliminate micro-jitter at low speed while keeping zero latency at high speed.

---

## 6. How to Run & Verify
```bash
# 1. Install all dependencies
npm run install:all

# 2. Start both backend and frontend concurrently
npm run dev

# 3. Run test suite
npm test

# 4. Run 30-line benchmark suite
node backend/src/tests/benchmark-30-lines.js
```

---

## 7. Master Prompt to Paste into ChatGPT / Codex

```text
Hi ChatGPT / Codex! I am continuing work on my class project "AirMath (Hawa mein likho, galti pakdo)".
I have attached/provided the project context in CODEX_HANDOFF.md.
It's a full-stack Node.js (Express) + React (Vite + Tailwind) app with MediaPipe hand tracking, a symbolic mathjs verifier, and Gemini Vision AI.

Here is what I want to work on next:
[TYPE YOUR NEXT TASK OR QUESTION HERE, e.g. "Add voice reading of hints", "Add custom graphing of equations", "Refactor the backend route X"]
```
