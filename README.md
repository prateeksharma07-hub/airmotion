# Riftwright

Riftwright is AirMotion's four-mission webcam puzzle game. Power the shield relay, then time a shot through the rotating coolant port. Completing a mission unlocks the next one, and your browser remembers your fewest pulses per mission.

1. **The Rotating Reactor** introduces the reflector and coolant shield.
2. **Gravity Drift** takes the reflector offline and requires the gravity well.
3. **Debris Crossing** introduces two moving obstacles.
4. **The Final Aperture** combines offset bulkheads with a smaller opening.

```sh
npm --prefix frontend ci
npm run dev
```

Open [Riftwright](http://localhost:5173). The game runs in the frontend without a backend or API key.

- **Webcam:** Pinch with your left hand to move the gravity well, pinch and turn your right wrist to aim the reflector, and hold both palms open to launch. Webcam mode uses localhost or HTTPS.
- **Mouse or touch:** Drag either tool and use the tilt and launch buttons. Q, E, and Space are keyboard shortcuts.
- **Trajectory preview:** Green marks a predicted hit through the current obstacles and timing window.

## SignMirror

SignMirror helps ISL instructors, campus clubs, and learners practice a demonstrated hand movement. An instructor records a reference and can share its landmark file. A learner repeats the movement with a webcam and gets synchronized replay plus feedback on hand shape, wrist path, and palm angle.

## Try SignMirror

Run the frontend and open [SignMirror locally](http://localhost:5173/studios.html). The sample comparison needs no webcam permission. Live capture uses a browser webcam on localhost or HTTPS and downloads the MediaPipe model when first enabled.

```sh
npm run dev:sign
```

- **Try sample comparison** shows a deliberately short wrist movement beside the reference. Scrub the replay or switch to **Overlay** to see the difference.
- **Enable camera**, name a reference, then choose **Record reference** or **Load reference**. One or two hands can be captured.
- Choose **Record attempt** and repeat the demonstration. **Download reference** saves a file with the title and hand landmarks for sharing.

SignMirror uses hand landmarks, scale normalization, and time alignment to compare an attempt with a chosen reference. The scores describe that comparison. Facial expression, body position, and linguistic correctness are assessed by an instructor. The bundled motion drill illustrates the algorithm. A validated ISL library and feedback thresholds should be developed with Deaf ISL signers before classroom assessment.

Research behind the direction includes ASU's work on targeted feedback for sign practice and a study that used Dynamic Time Warping to compare signing performances. For vocabulary, consult the dictionary produced by the Indian Sign Language Research and Training Centre. [Learn2Sign](https://impact.lab.asu.edu/projects/sign-language-recognition/learn2sign) · [Similarity analysis study](https://www.mdpi.com/2227-7080/13/12/540) · [ISLRTC dictionary](https://divyangjan.depwd.gov.in/islrtc/)

## AirMath Studio prototype

AirMath is an air-writing math workbench. Write with one hand in front of a webcam, draw with a mouse or touch screen, or enter math directly. The workbench offers both worked solutions and line-by-line Teacher Mode.

## Run locally

Requirements are Node.js 18+ and npm. Webcam mode uses localhost or HTTPS and needs browser camera permission.

```sh
npm run install:all
npm run dev:math
```

Open [AirMath Studio](http://localhost:5173/studios.html?studio=math). The Express backend runs at `http://localhost:3001`. Start with **Draw** or select **Air** to enable the camera. Pinch to write, use your open palm to erase near your hand, and close your fist to solve the ink in the right-hand **Solution** panel. Live single-stroke digit suggestions run in the browser.

## Configure Groq

Create `backend/.env` and add `GROQ_API_KEY` locally. The server also accepts a project-root `.env`, with the backend file taking precedence. Check that Windows saved the file with the exact name `.env`. Restart the server after editing it. See [the example environment file](backend/.env.example) for optional model and storage settings.

Cloud scans send a cropped image of the ink to Groq. The webcam video and landmarks stay in the browser. Close your fist to scan and solve in one step, or use **Scan ink** to review the transcription before submitting. Try typed math and digit previews while Groq is unconfigured. [Groq vision documentation](https://console.groq.com/docs/vision)

## Try it

- **Quadratic** opens a two-root example with a graph and a slider that evaluates the polynomial.
- **Integral** evaluates `int_{0}^{2} (x^2 + 1) dx` as an exact fraction. Try `int x^2 dx` for an indefinite integral.
- **Derivative** demonstrates input such as `d/dx (3x^3 - 2x)`.
- In **Teacher**, choose **Simplify**, enter `(x+3)^2`, and try `x^2+3x+9` followed by `x^2+6x+9`.
- **Tools** opens practice, calibration, training, replay, and learning stats.

The solver supports linear and quadratic equations in one variable, supported elementary integrals, symbolic derivatives, and simplification. The verifier uses sampled equivalence for some steps and can return an unverified verdict when a check is inconclusive.

## Validate and build

```sh
npm test
node backend/src/tests/benchmark-30-lines.js
npm run build
```

For separate hosting, set public frontend `VITE_API_URL` to the backend origin and allow the frontend origin in server `ALLOWED_ORIGINS`. Set server secrets only in the backend host's environment.

See [the build roadmap](ROADMAP.md) for demo rehearsal, optional Supabase configuration, and follow-up work.
