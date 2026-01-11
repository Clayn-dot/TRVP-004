import React, { useMemo, useState } from 'react';
import { api } from '../utils/api';
import { formatDT } from '../utils/time';

export default function BookingPanel({ session, sessions, bookings, reloadBookings, reloadSessions, limits }) {
  const [customerName, setCustomerName] = useState('');
  const [tickets, setTickets] = useState(1);
  const [notice, setNotice] = useState(null);

  const targetSessions = useMemo(() => {
    if (!session) return [];
    return sessions.filter(s => s.id !== session.id && s.movieName === session.movieName);
  }, [sessions, session]);

  async function handleAddBooking(e) {
    e.preventDefault();
    setNotice(null);
    try {
      await api.createBooking(session.id, { customerName: customerName.trim(), tickets: Number(tickets) });
      setCustomerName('');
      setTickets(1);
      await reloadBookings();
      await reloadSessions();
      setNotice({ type: 'ok', text: 'Бронь сохранена' });
    } catch (err) {
      setNotice({ type: 'warn', text: err.message });
    }
  }

  async function handleDeleteBooking(b) {
    if (!confirm('Удалить бронь?')) return;
    setNotice(null);
    try {
      await api.deleteBooking(b.id);
      await reloadBookings();
      await reloadSessions();
      setNotice({ type: 'ok', text: 'Бронь удалена' });
    } catch (err) {
      setNotice({ type: 'warn', text: err.message });
    }
  }

  async function handleEditTickets(b) {
    const val = prompt(`Новое количество билетов (1..${limits.N})`, String(b.tickets));
    if (val === null) return;
    const newTickets = Number(val);
    setNotice(null);
    try {
      await api.updateBooking(b.id, { tickets: newTickets });
      await reloadBookings();
      await reloadSessions();
      setNotice({ type: 'ok', text: 'Бронь обновлена' });
    } catch (err) {
      setNotice({ type: 'warn', text: err.message });
    }
  }

  async function handleTransfer(b, toSessionId) {
    setNotice(null);
    try {
      await api.updateBooking(b.id, { sessionId: toSessionId });
      await reloadBookings();
      await reloadSessions();
      setNotice({ type: 'ok', text: 'Бронь перенесена' });
    } catch (err) {
      setNotice({ type: 'warn', text: err.message });
    }
  }

  const totalBooked = bookings.reduce((s, b) => s + Number(b.tickets), 0);
  const free = session.hall.capacity - totalBooked;

  return (
    <div className="card">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <div>
          <h3 style={{ margin: 0 }}>Брони</h3>
          <div className="small">
            <b>{session.movieName}</b> — {formatDT(session.startTime)} — {session.hall.name}
          </div>
          <div className="small">
            Вместимость: {session.hall.capacity}, забронировано: {totalBooked}, свободно: {free}
          </div>
        </div>
        <span className="badge">N ≤ {limits.N}, M = {limits.M} мин</span>
      </div>

      {notice && (
        <div className={notice.type === 'ok' ? 'notice ok' : 'notice'} style={{ marginTop: 10 }}>
          {notice.text}
        </div>
      )}

      <form onSubmit={handleAddBooking} className="row" style={{ marginTop: 12 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, flex: 1, minWidth: 220 }}>
          <label>ФИО</label>
          <input value={customerName} onChange={(e) => setCustomerName(e.target.value)} required placeholder="Иванов Иван Иванович" />
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <label>Билетов</label>
          <input type="number" min={1} max={limits.N} value={tickets} onChange={(e) => setTickets(e.target.value)} required />
        </div>
        <div style={{ alignSelf: 'end' }}>
          <button className="btn primary" type="submit">Добавить / суммировать</button>
        </div>
      </form>

      <div style={{ marginTop: 12, overflowX: 'auto' }}>
        <table className="table">
          <thead>
            <tr>
              <th>ФИО</th>
              <th>Билеты</th>
              <th>Перенос</th>
              <th>Действия</th>
            </tr>
          </thead>
          <tbody>
            {bookings.length === 0 && (
              <tr><td colSpan={4} className="small">Броней пока нет</td></tr>
            )}
            {bookings.map(b => (
              <tr key={b.id}>
                <td>{b.customerName}<div className="small mono">{b.id}</div></td>
                <td><b>{b.tickets}</b></td>
                <td>
                  {targetSessions.length === 0 ? (
                    <span className="small">Нет других сеансов этого фильма</span>
                  ) : (
                    <select defaultValue="" onChange={(e) => {
                      const val = e.target.value;
                      if (!val) return;
                      handleTransfer(b, val);
                      e.target.value = '';
                    }}>
                      <option value="">Выбрать…</option>
                      {targetSessions.map(ts => (
                        <option key={ts.id} value={ts.id}>
                          {formatDT(ts.startTime)} — {ts.hall.name}
                        </option>
                      ))}
                    </select>
                  )}
                </td>
                <td>
                  <div className="row">
                    <button className="btn" onClick={() => handleEditTickets(b)} type="button">Изменить</button>
                    <button className="btn danger" onClick={() => handleDeleteBooking(b)} type="button">Удалить</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
