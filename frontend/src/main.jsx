import React, { lazy, Suspense } from 'react';
import ReactDOM from 'react-dom/client';
import SignMirror from './SignMirror.jsx';
import './index.css';

const AirMath = lazy(() => import('./App.jsx'));
const showAirMath = new URLSearchParams(window.location.search).get('studio') === 'math';
if (showAirMath) document.title = 'AirMath Studio';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <Suspense fallback={null}>{showAirMath ? <AirMath /> : <SignMirror />}</Suspense>
  </React.StrictMode>
);
