require('dotenv').config();

const express = require('express');
const cors = require('cors');
const { v4: uuidv4 } = require('uuid');
const pool = require('./db');

const app = express();
app.use(cors());
app.use(express.json());

const PORT = Number(process.env.PORT || 3001);
const M = Number(process.env.M || 15); // technical break (minutes)
const N = Number(process.env.N || 10); // max tickets per person

const ms = (minutes) => minutes * 60 * 1000;

function pad2(n) {
  return String(n).padStart(2, '0');
}

// Format Date to MySQL DATETIME (local time): YYYY-MM-DD HH:mm:ss
function toMySQLDateTime(d) {
  const dt = (d instanceof Date) ? d : new Date(d);
  return `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())} ${pad2(dt.getHours())}:${pad2(dt.getMinutes())}:${pad2(dt.getSeconds())}`;
}

// Parse MySQL DATETIME string (YYYY-MM-DD HH:mm[:ss]) to Date in local timezone
function parseMySQLDateTime(s) {
  if (s instanceof Date) return s;
  if (typeof s !== 'string') return new Date(s);

  const t = s.trim();
  // accept ISO like "YYYY-MM-DDTHH:mm"
  if (t.includes('T')) {
    const [d, time] = t.split('T');
    const [Y, M, D] = d.split('-').map(Number);
    const [h, m, sec = 0] = time.split(':').map(Number);
    return new Date(Y, (M || 1) - 1, D || 1, h || 0, m || 0, sec || 0);
  }

  const [datePart, timePart = '00:00:00'] = t.split(' ');
  const [Y, Mo, D] = datePart.split('-').map(Number);
  const [h = 0, m = 0, sec = 0] = timePart.split(':').map(Number);
  return new Date(Y, (Mo || 1) - 1, D || 1, h, m, sec);
}

// Normalize startTime to "YYYY-MM-DD HH:mm:ss"
function normalizeStartTime(value) {
  if (!value) return null;

  if (value instanceof Date) return toMySQLDateTime(value);

  if (typeof value === 'string') {
    const t = value.trim();
    if (!t) return null;

    if (t.includes('T')) {
      // "YYYY-MM-DDTHH:mm" or "YYYY-MM-DDTHH:mm:ss"
      let v = t.replace('T', ' ');
      if (v.length === 16) v += ':00';
      return v;
    }

    // Already in MySQL-like format
    if (t.length === 16) return t + ':00';
    return t;
  }

  // number / other
  return toMySQLDateTime(new Date(value));
}

async function getSessionById(conn, sessionId) {
  const [rows] = await conn.execute(
    `SELECT s.id, s.movie_name, s.start_time, s.duration_minutes, s.hall_id,
            h.name AS hall_name, h.capacity AS hall_capacity
     FROM sessions s
     JOIN halls h ON h.id = s.hall_id
     WHERE s.id = ?`,
    [sessionId]
  );
  return rows[0] || null;
}

function computeEndTime(startTime, durationMinutes) {
  const start = (startTime instanceof Date) ? startTime : parseMySQLDateTime(startTime);
  return new Date(start.getTime() + ms(durationMinutes));
}

async function hasTimeConflict(conn, { sessionIdToExclude = null, hallId, startTime, durationMinutes }) {
  const params = sessionIdToExclude ? [hallId, sessionIdToExclude] : [hallId];
  const [rows] = await conn.execute(
    `SELECT id, start_time, duration_minutes
     FROM sessions
     WHERE hall_id = ? ${sessionIdToExclude ? 'AND id <> ?' : ''}`,
    params
  );

  const newStart = parseMySQLDateTime(startTime);
  const newEnd = computeEndTime(newStart, durationMinutes);
  const gap = ms(M);

  for (const r of rows) {
    const existingStart = (r.start_time instanceof Date) ? r.start_time : parseMySQLDateTime(r.start_time);
    const existingEnd = computeEndTime(existingStart, r.duration_minutes);

    const noConflict =
      (newStart.getTime() >= existingEnd.getTime() + gap) ||
      (existingStart.getTime() >= newEnd.getTime() + gap);

    if (!noConflict) {
      return { conflict: true, withSessionId: r.id };
    }
  }

  return { conflict: false, withSessionId: null };
}

// ---- API ----
app.get('/api/health', (req, res) => {
  res.json({ ok: true, M, N });
});

app.get('/api/halls', async (req, res) => {
  try {
    const [rows] = await pool.execute('SELECT id, name, capacity FROM halls ORDER BY id');
    res.json(rows);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Database error' });
  }
});

app.get('/api/sessions', async (req, res) => {
  try {
    const [rows] = await pool.execute(
      `SELECT s.id, s.movie_name, s.start_time, s.duration_minutes, s.hall_id,
              h.name AS hall_name, h.capacity AS hall_capacity,
              (SELECT COALESCE(SUM(b.tickets),0) FROM bookings b WHERE b.session_id = s.id) AS booked
       FROM sessions s
       JOIN halls h ON h.id = s.hall_id
       ORDER BY s.start_time ASC`
    );

    const sessions = rows.map(r => {
      const start = (r.start_time instanceof Date) ? r.start_time : parseMySQLDateTime(r.start_time);
      const end = computeEndTime(start, r.duration_minutes);

      return {
        id: r.id,
        movieName: r.movie_name,
        startTime: toMySQLDateTime(start),
        endTime: toMySQLDateTime(end),
        durationMinutes: r.duration_minutes,
        hall: { id: r.hall_id, name: r.hall_name, capacity: r.hall_capacity },
        booked: Number(r.booked)
      };
    });

    res.json(sessions);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Database error' });
  }
});

app.post('/api/sessions', async (req, res) => {
  const { movieName, startTime, durationMinutes, hallId } = req.body;

  if (!movieName || !startTime || !durationMinutes || !hallId) {
    return res.status(400).json({ error: 'Missing required fields' });
  }

  const dur = Number(durationMinutes);
  if (!Number.isFinite(dur) || dur <= 0) {
    return res.status(400).json({ error: 'Invalid durationMinutes' });
  }

  const normalizedStart = normalizeStartTime(startTime);
  if (!normalizedStart) return res.status(400).json({ error: 'Invalid startTime' });

  const conn = await pool.getConnection();
  try {
    const conflict = await hasTimeConflict(conn, {
      hallId: Number(hallId),
      startTime: normalizedStart,
      durationMinutes: dur
    });

    if (conflict.conflict) {
      return res.status(409).json({
        error: `Time conflict in this hall (technical break M=${M} minutes)`,
        conflictWith: conflict.withSessionId
      });
    }

    const id = uuidv4();
    await conn.execute(
      'INSERT INTO sessions (id, movie_name, start_time, duration_minutes, hall_id) VALUES (?, ?, ?, ?, ?)',
      [id, String(movieName).trim(), normalizedStart, dur, Number(hallId)]
    );

    res.status(201).json({ id });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Database error' });
  } finally {
    conn.release();
  }
});

app.put('/api/sessions/:id', async (req, res) => {
  const { id } = req.params;
  const { movieName, startTime, durationMinutes, hallId } = req.body;

  if (!movieName || !startTime || !durationMinutes || !hallId) {
    return res.status(400).json({ error: 'Missing required fields' });
  }

  const dur = Number(durationMinutes);
  if (!Number.isFinite(dur) || dur <= 0) {
    return res.status(400).json({ error: 'Invalid durationMinutes' });
  }

  const normalizedStart = normalizeStartTime(startTime);
  if (!normalizedStart) return res.status(400).json({ error: 'Invalid startTime' });

  const conn = await pool.getConnection();
  try {
    const existing = await getSessionById(conn, id);
    if (!existing) return res.status(404).json({ error: 'Session not found' });

    const conflict = await hasTimeConflict(conn, {
      sessionIdToExclude: id,
      hallId: Number(hallId),
      startTime: normalizedStart,
      durationMinutes: dur
    });

    if (conflict.conflict) {
      return res.status(409).json({
        error: `Time conflict in this hall (technical break M=${M} minutes)`,
        conflictWith: conflict.withSessionId
      });
    }

    await conn.execute(
      'UPDATE sessions SET movie_name=?, start_time=?, duration_minutes=?, hall_id=? WHERE id=?',
      [String(movieName).trim(), normalizedStart, dur, Number(hallId), id]
    );

    res.json({ ok: true });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Database error' });
  } finally {
    conn.release();
  }
});

app.delete('/api/sessions/:id', async (req, res) => {
  const { id } = req.params;
  try {
    const [result] = await pool.execute('DELETE FROM sessions WHERE id=?', [id]);
    if (result.affectedRows === 0) return res.status(404).json({ error: 'Session not found' });
    // bookings deleted by ON DELETE CASCADE
    res.sendStatus(204);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Database error' });
  }
});

app.get('/api/sessions/:id/bookings', async (req, res) => {
  const { id } = req.params;
  try {
    const [rows] = await pool.execute(
      'SELECT id, session_id AS sessionId, customer_name AS customerName, tickets FROM bookings WHERE session_id=? ORDER BY customer_name',
      [id]
    );
    res.json(rows);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Database error' });
  }
});

app.post('/api/sessions/:id/bookings', async (req, res) => {
  const sessionId = req.params.id;
  const { customerName, tickets } = req.body;

  const addTickets = Number(tickets);
  if (!customerName || !Number.isInteger(addTickets) || addTickets <= 0) {
    return res.status(400).json({ error: 'Invalid booking data' });
  }
  if (addTickets > N) {
    return res.status(400).json({ error: `In one hand no more than ${N} tickets` });
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const session = await getSessionById(conn, sessionId);
    if (!session) {
      await conn.rollback();
      return res.status(404).json({ error: 'Session not found' });
    }

    const [bookRows] = await conn.execute(
      'SELECT id, customer_name, tickets FROM bookings WHERE session_id=? FOR UPDATE',
      [sessionId]
    );

    const totalBooked = bookRows.reduce((s, b) => s + Number(b.tickets), 0);
    const existing = bookRows.find(b => b.customer_name === customerName) || null;

    if (existing) {
      const newTotalForPerson = Number(existing.tickets) + addTickets;
      if (newTotalForPerson > N) {
        await conn.rollback();
        return res.status(400).json({ error: `In one hand no more than ${N} tickets` });
      }
      if (totalBooked + addTickets > session.hall_capacity) {
        await conn.rollback();
        return res.status(400).json({ error: 'Not enough seats in the hall' });
      }

      await conn.execute('UPDATE bookings SET tickets=? WHERE id=?', [newTotalForPerson, existing.id]);
      await conn.commit();
      return res.json({ id: existing.id, sessionId, customerName, tickets: newTotalForPerson, merged: true });
    }

    if (totalBooked + addTickets > session.hall_capacity) {
      await conn.rollback();
      return res.status(400).json({ error: 'Not enough seats in the hall' });
    }

    const bookingId = uuidv4();
    await conn.execute(
      'INSERT INTO bookings (id, session_id, customer_name, tickets) VALUES (?, ?, ?, ?)',
      [bookingId, sessionId, customerName, addTickets]
    );

    await conn.commit();
    res.status(201).json({ id: bookingId, sessionId, customerName, tickets: addTickets, merged: false });
  } catch (e) {
    console.error(e);
    try { await conn.rollback(); } catch (_) {}
    if (String(e && e.code) === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'Duplicate booking for this person (try again)' });
    }
    res.status(500).json({ error: 'Database error' });
  } finally {
    conn.release();
  }
});

app.put('/api/bookings/:id', async (req, res) => {
  const bookingId = req.params.id;
  const { tickets, sessionId: targetSessionId } = req.body;

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [bkRows] = await conn.execute(
      'SELECT id, session_id, customer_name, tickets FROM bookings WHERE id=? FOR UPDATE',
      [bookingId]
    );
    const booking = bkRows[0];
    if (!booking) {
      await conn.rollback();
      return res.status(404).json({ error: 'Booking not found' });
    }

    const currentSessionId = booking.session_id;
    const customerName = booking.customer_name;
    const currentTickets = Number(booking.tickets);

    const newTickets = (tickets === undefined || tickets === null) ? currentTickets : Number(tickets);
    if (!Number.isInteger(newTickets) || newTickets <= 0) {
      await conn.rollback();
      return res.status(400).json({ error: 'Invalid tickets value' });
    }
    if (newTickets > N) {
      await conn.rollback();
      return res.status(400).json({ error: `In one hand no more than ${N} tickets` });
    }

    const newSessionId = targetSessionId || currentSessionId;

    if (newSessionId === currentSessionId) {
      const session = await getSessionById(conn, currentSessionId);
      if (!session) {
        await conn.rollback();
        return res.status(404).json({ error: 'Session not found' });
      }

      const [rows] = await conn.execute(
        'SELECT tickets FROM bookings WHERE session_id=? AND id<>? FOR UPDATE',
        [currentSessionId, bookingId]
      );
      const othersBooked = rows.reduce((s, r) => s + Number(r.tickets), 0);

      if (othersBooked + newTickets > session.hall_capacity) {
        await conn.rollback();
        return res.status(400).json({ error: 'Not enough seats in the hall' });
      }

      await conn.execute('UPDATE bookings SET tickets=? WHERE id=?', [newTickets, bookingId]);
      await conn.commit();
      return res.json({ id: bookingId, sessionId: currentSessionId, customerName, tickets: newTickets });
    }

    // transfer
    const currentSession = await getSessionById(conn, currentSessionId);
    const targetSession = await getSessionById(conn, newSessionId);

    if (!currentSession || !targetSession) {
      await conn.rollback();
      return res.status(404).json({ error: 'Source or target session not found' });
    }

    if (currentSession.movie_name !== targetSession.movie_name) {
      await conn.rollback();
      return res.status(400).json({ error: 'Transfer allowed only within the same movie' });
    }

    const [targetBookings] = await conn.execute(
      'SELECT id, customer_name, tickets FROM bookings WHERE session_id=? FOR UPDATE',
      [newSessionId]
    );
    const targetTotal = targetBookings.reduce((s, b) => s + Number(b.tickets), 0);
    const existingTarget = targetBookings.find(b => b.customer_name === customerName) || null;

    if (existingTarget) {
      const combined = Number(existingTarget.tickets) + newTickets;
      if (combined > N) {
        await conn.rollback();
        return res.status(400).json({ error: `In one hand no more than ${N} tickets` });
      }
      if (targetTotal + newTickets > targetSession.hall_capacity) {
        await conn.rollback();
        return res.status(400).json({ error: 'Not enough seats in target hall' });
      }

      await conn.execute('UPDATE bookings SET tickets=? WHERE id=?', [combined, existingTarget.id]);
      await conn.execute('DELETE FROM bookings WHERE id=?', [bookingId]);
      await conn.commit();

      return res.json({
        id: existingTarget.id,
        sessionId: newSessionId,
        customerName,
        tickets: combined,
        merged: true,
        fromBookingId: bookingId
      });
    }

    if (targetTotal + newTickets > targetSession.hall_capacity) {
      await conn.rollback();
      return res.status(400).json({ error: 'Not enough seats in target hall' });
    }

    await conn.execute('UPDATE bookings SET session_id=?, tickets=? WHERE id=?', [newSessionId, newTickets, bookingId]);
    await conn.commit();

    res.json({ id: bookingId, sessionId: newSessionId, customerName, tickets: newTickets, merged: false });
  } catch (e) {
    console.error(e);
    try { await conn.rollback(); } catch (_) {}
    res.status(500).json({ error: 'Database error' });
  } finally {
    conn.release();
  }
});

app.delete('/api/bookings/:id', async (req, res) => {
  const bookingId = req.params.id;
  try {
    const [result] = await pool.execute('DELETE FROM bookings WHERE id=?', [bookingId]);
    if (result.affectedRows === 0) return res.status(404).json({ error: 'Booking not found' });
    res.sendStatus(204);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Database error' });
  }
});

// ---- Start ----
app.listen(PORT, () => {
  console.log(`Server listening on http://localhost:${PORT}`);
  console.log(`Business rules: M=${M} minutes, N=${N} tickets per person`);
});
