async function request(path, options = {}) {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options
  });

  if (res.status === 204) return null;

  const data = await res.json().catch(() => null);

  if (!res.ok) {
    const msg = (data && data.error) ? data.error : `HTTP ${res.status}`;
    const err = new Error(msg);
    err.status = res.status;
    err.data = data;
    throw err;
  }

  return data;
}

export const api = {
  health: () => request('/api/health'),
  halls: () => request('/api/halls'),
  sessions: () => request('/api/sessions'),
  createSession: (payload) => request('/api/sessions', { method: 'POST', body: JSON.stringify(payload) }),
  updateSession: (id, payload) => request(`/api/sessions/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteSession: (id) => request(`/api/sessions/${id}`, { method: 'DELETE' }),
  bookings: (sessionId) => request(`/api/sessions/${sessionId}/bookings`),
  createBooking: (sessionId, payload) => request(`/api/sessions/${sessionId}/bookings`, { method: 'POST', body: JSON.stringify(payload) }),
  updateBooking: (id, payload) => request(`/api/bookings/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteBooking: (id) => request(`/api/bookings/${id}`, { method: 'DELETE' })
};
