export function getDeviceId() {
  const KEY = 'airmath_device_id';
  let id = localStorage.getItem(KEY);
  if (!id) {
    id = 'dev_' + Math.random().toString(36).substring(2, 10) + '_' + Date.now().toString(36);
    localStorage.setItem(KEY, id);
  }
  return id;
}
