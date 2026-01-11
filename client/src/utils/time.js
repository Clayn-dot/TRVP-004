export function pad2(n) {
  return String(n).padStart(2, '0');
}

export function parseMySQLDateTime(s) {
  if (s instanceof Date) return s;
  if (!s) return null;

  const t = String(s).trim();
  if (!t) return null;

  // ISO like 2026-01-11T15:30 or 2026-01-11T15:30:00Z
  if (t.includes('T')) {
    // If contains 'Z' or offset => let Date parse it
    if (t.endsWith('Z') || t.includes('+') || t.includes('-') && t.split('T')[1]?.includes('-')) {
      return new Date(t);
    }
    const [d, time] = t.split('T');
    const [Y, M, D] = d.split('-').map(Number);
    const [h, m, sec = 0] = time.replace('Z','').split(':').map(Number);
    return new Date(Y, (M || 1) - 1, D || 1, h || 0, m || 0, sec || 0);
  }

  // MySQL: YYYY-MM-DD HH:mm[:ss]
  const [datePart, timePart = '00:00:00'] = t.split(' ');
  const [Y, M, D] = datePart.split('-').map(Number);
  const [h = 0, m = 0, sec = 0] = timePart.split(':').map(Number);
  return new Date(Y, (M || 1) - 1, D || 1, h, m, sec);
}

export function toDateTimeLocalValue(dateOrString) {
  const d = parseMySQLDateTime(dateOrString);
  if (!d) return '';
  const yyyy = d.getFullYear();
  const mm = pad2(d.getMonth() + 1);
  const dd = pad2(d.getDate());
  const hh = pad2(d.getHours());
  const min = pad2(d.getMinutes());
  return `${yyyy}-${mm}-${dd}T${hh}:${min}`;
}

export function formatDT(dateOrString) {
  const d = parseMySQLDateTime(dateOrString);
  if (!d) return '';
  return `${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}.${d.getFullYear()} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

export function minutesToHHMM(totalMinutes) {
  const m = Number(totalMinutes) || 0;
  const hh = Math.floor(m / 60);
  const mm = m % 60;
  return `${pad2(hh)}:${pad2(mm)}`;
}

export function hhmmToMinutes(hhmm) {
  const [h, m] = String(hhmm).split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
  return h * 60 + m;
}

// Convert "YYYY-MM-DDTHH:mm" to MySQL DATETIME: "YYYY-MM-DD HH:mm:ss"
export function datetimeLocalToMySQL(dtLocal) {
  if (!dtLocal) return null;
  const t = String(dtLocal).trim();
  if (!t) return null;
  let v = t.replace('T', ' ');
  if (v.length === 16) v += ':00';
  return v;
}
