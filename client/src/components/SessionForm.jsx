import React, { useEffect, useMemo, useState } from 'react';
import { datetimeLocalToMySQL, hhmmToMinutes, minutesToHHMM, toDateTimeLocalValue } from '../utils/time';

export default function SessionForm({ halls, initial, onSubmit, onCancel, M = 15 }) {
  const isEdit = Boolean(initial && initial.id);

  const defaultHallId = useMemo(() => {
    return halls && halls.length ? String(halls[0].id) : '';
  }, [halls]);

  const [movieName, setMovieName] = useState('');
  const [startTime, setStartTime] = useState(''); // datetime-local value
  const [durationHHMM, setDurationHHMM] = useState('01:30');
  const [hallId, setHallId] = useState(defaultHallId);

  useEffect(() => {
    if (!initial) {
      setMovieName('');
      setStartTime('');
      setDurationHHMM('01:30');
      setHallId(defaultHallId);
      return;
    }
    setMovieName(initial.movieName || '');
    setStartTime(initial.startTime ? toDateTimeLocalValue(initial.startTime) : '');
    setDurationHHMM(minutesToHHMM(initial.durationMinutes || 90));
    setHallId(String(initial.hall?.id ?? initial.hallId ?? defaultHallId));
  }, [initial, defaultHallId]);

  function handleSubmit(e) {
    e.preventDefault();
    const durationMinutes = hhmmToMinutes(durationHHMM);
    if (!durationMinutes || durationMinutes <= 0) {
      alert('Некорректная длительность');
      return;
    }
    if (!startTime) {
      alert('Укажите дату и время');
      return;
    }

    const startTimeMySQL = datetimeLocalToMySQL(startTime);
    onSubmit({
      movieName: movieName.trim(),
      startTime: startTimeMySQL,
      durationMinutes,
      hallId: Number(hallId)
    });
  }

  return (
    <form onSubmit={handleSubmit} className="card">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <h3 style={{ margin: 0 }}>{isEdit ? 'Редактирование сеанса' : 'Новый сеанс'}</h3>
        {isEdit && <span className="small mono">ID: {initial.id}</span>}
      </div>

      <div className="row" style={{ marginTop: 10 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 240, flex: 1 }}>
          <label>Фильм</label>
          <input value={movieName} onChange={(e) => setMovieName(e.target.value)} required placeholder="Наименование фильма" />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <label>Начало (дата/время)</label>
          <input type="datetime-local" value={startTime} onChange={(e) => setStartTime(e.target.value)} required />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <label>Длительность (чч:мм)</label>
          <input value={durationHHMM} onChange={(e) => setDurationHHMM(e.target.value)} placeholder="01:30" required />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <label>Зал</label>
          <select value={hallId} onChange={(e) => setHallId(e.target.value)}>
            {halls.map(h => (
              <option key={h.id} value={String(h.id)}>
                {h.name} (мест: {h.capacity})
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="row" style={{ marginTop: 12 }}>
        <button className="btn primary" type="submit">
          {isEdit ? 'Сохранить' : 'Добавить'}
        </button>
        {onCancel && (
          <button className="btn" type="button" onClick={onCancel}>
            Отмена
          </button>
        )}
      </div>

      <div className="small" style={{ marginTop: 10 }}>
        Между сеансами в одном зале должен быть технологический перерыв M={M} минут (проверка на сервере).
      </div>
    </form>
  );
}
