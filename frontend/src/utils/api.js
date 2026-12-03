const API = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '') + '/api';

async function request(path, body) {
  const response = await fetch(API + path, body == null ? undefined : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  });
  const payload = await response.json().catch(() => null);
  if (!payload?.success) {
    throw new Error(payload?.error || 'AirMath could not reach the backend. Check that the server is running.');
  }
  return payload.data;
}

export const getApiStatus = () => request('/config/status');
export const readLineFromImage = (image, directLatex) => request('/read-line', { image: image || undefined, directLatex });
export const verifyStepApi = payload => request('/verify', payload);
export const getMistakeHintApi = payload => request('/hint', payload);
export const saveAttemptApi = payload => request('/attempts', payload);
export const getDeviceStatsApi = deviceId => request('/stats?' + new URLSearchParams({ deviceId }));
export const getPracticeProblemApi = (topic = 'equation', level = 'easy') => request('/practice?' + new URLSearchParams({ topic, level }));
export const getSolveStepsApi = (problem, topic = 'auto') => request('/solve', { problem, topic });
