const KEY = 'fintrack-session';
let expired = () => {};

// sessionStorage is per tab, so closing the tab signs out while a refresh keeps the session.
export const session = {
  get: () => sessionStorage.getItem(KEY),
  set: token => sessionStorage.setItem(KEY, token),
  clear: () => sessionStorage.removeItem(KEY),
};

export function onSessionExpired(handler) {
  expired = handler;
}

export async function api(path, { method = 'GET', body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  const token = session.get();
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(`/api/${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const payload = await response.json().catch(() => ({}));
  if (response.status === 401) {
    session.clear();
    expired();
  }
  if (!response.ok) {
    const detail = payload.detail;
    throw new Error(typeof detail === 'string' ? detail : Array.isArray(detail) ? 'Periksa kembali isian formulir.' : `Permintaan gagal (${response.status}).`);
  }
  return payload;
}
