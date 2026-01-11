import React, { useEffect, useMemo, useState } from 'react';
import { api } from './utils/api';
import RoleBar from './components/RoleBar';
import SessionForm from './components/SessionForm';
import SessionTable from './components/SessionTable';
import BookingPanel from './components/BookingPanel';
import { parseMySQLDateTime } from './utils/time';

export default function App() {
  const [role, setRole] = useState('cashier');
  const [health, setHealth] = useState({ M: 15, N: 10 });

  const [halls, setHalls] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [editingSession, setEditingSession] = useState(null);
  const [selectedSession, setSelectedSession] = useState(null);
  const [bookings, setBookings] = useState([]);

  async function loadAll() {
    setLoading(true);
    setError(null);
    try {
      const [h, hs, ss] = await Promise.all([api.health(), api.halls(), api.sessions()]);
      setHealth({ M: h.M, N: h.N });
      setHalls(hs);
      setSessions(ss);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    setEditingSession(null);
    if (role === 'admin') {
      setSelectedSession(null);
      setBookings([]);
    }
  }, [role]);

  async function reloadSessions() {
    const ss = await api.sessions();
    setSessions(ss);
  }

  async function reloadBookings() {
    if (!selectedSession) return;
    const bs = await api.bookings(selectedSession.id);
    setBookings(bs);
  }

  useEffect(() => {
    if (!selectedSession) {
      setBookings([]);
      return;
    }
    reloadBookings().catch(() => {});
  }, [selectedSession]);

  const sortedSessions = useMemo(() => {
    return [...sessions].sort((a, b) => parseMySQLDateTime(a.startTime) - parseMySQLDateTime(b.startTime));
  }, [sessions]);

  async function handleCreateSession(payload) {
    setError(null);
    try {
      const created = await api.createSession(payload);
      await reloadSessions();
      setEditingSession(null);
      alert(`Сеанс создан. ID: ${created.id}`);
    } catch (e) {
      alert(e.message);
    }
  }

  async function handleUpdateSession(payload) {
    try {
      await api.updateSession(editingSession.id, payload);
      await reloadSessions();
      setEditingSession(null);
      alert('Сеанс обновлён');
    } catch (e) {
      alert(e.message);
    }
  }

  async function handleDeleteSession(s) {
    if (!confirm('Удалить сеанс? (Все его брони удалятся автоматически)')) return;
    try {
      await api.deleteSession(s.id);
      await reloadSessions();
      if (selectedSession?.id === s.id) {
        setSelectedSession(null);
        setBookings([]);
      }
    } catch (e) {
      alert(e.message);
    }
  }

  function openCashierSession(s) {
    setSelectedSession(s);
  }

  return (
    <div className="container">
      <div className="header">
        <div>
          <h2 style={{ margin: 0 }}>Кинотеатр — Сеансы и Бронирования</h2>
          <div className="small">M = {health.M} мин (тех.пауза), N = {health.N} билетов в одни руки</div>
        </div>
        <div className="header-right">
          <button className="btn" onClick={loadAll} title="Перезагрузить данные из БД">Обновить</button>
          <RoleBar role={role} setRole={setRole} />
        </div>
      </div>

      {loading && <div className="card">Загрузка…</div>}
      {error && <div className="card notice">Ошибка: {error}</div>}

      {!loading && !error && role === 'admin' && (
        <div className="grid">
          <div className="card" style={{ overflowX: 'auto' }}>
            <h3 style={{ marginTop: 0 }}>Список сеансов (CRUD)</h3>
            <SessionTable
              sessions={sortedSessions}
              mode="admin"
              onEdit={(s) => setEditingSession(s)}
              onDelete={handleDeleteSession}
            />
            <div className="small" style={{ marginTop: 10 }}>
              При создании/редактировании сервер проверяет пересечения по времени в одном зале с учётом M.
            </div>
          </div>

          <div>
            <SessionForm
              halls={halls}
              initial={editingSession}
              onCancel={() => setEditingSession(null)}
              onSubmit={(payload) => {
                if (editingSession?.id) return handleUpdateSession(payload);
                return handleCreateSession(payload);
              }}
              M={health.M}
            />
          </div>
        </div>
      )}

      {!loading && !error && role === 'cashier' && (
        <div className="grid">
          <div className="card" style={{ overflowX: 'auto' }}>
            <h3 style={{ marginTop: 0 }}>Сеансы</h3>
            <SessionTable
              sessions={sortedSessions}
              mode="cashier"
              selectedId={selectedSession?.id}
              onSelect={openCashierSession}
            />
            <div className="small" style={{ marginTop: 10 }}>
              Выберите сеанс, чтобы управлять бронями. Перенос брони возможен только на другой сеанс с тем же фильмом.
            </div>
          </div>

          {selectedSession ? (
            <BookingPanel
              session={selectedSession}
              sessions={sortedSessions}
              bookings={bookings}
              reloadBookings={reloadBookings}
              reloadSessions={reloadSessions}
              limits={health}
            />
          ) : (
            <div className="card">
              <h3 style={{ marginTop: 0 }}>Брони</h3>
              <div className="small">Сначала выберите сеанс слева.</div>
            </div>
          )}
        </div>
      )}

    </div>
  );
}
