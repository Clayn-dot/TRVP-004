import React from 'react';
import { formatDT, minutesToHHMM } from '../utils/time';

export default function SessionTable({ sessions, selectedId, onSelect, mode, onEdit, onDelete }) {
  return (
    <table className="table">
      <thead>
        <tr>
          <th>Начало</th>
          <th>Фильм</th>
          <th>Длительность</th>
          <th>Зал</th>
          <th>Брони</th>
          <th>Действия</th>
        </tr>
      </thead>
      <tbody>
        {sessions.length === 0 && (
          <tr><td colSpan={6} className="small">Сеансов пока нет</td></tr>
        )}
        {sessions.map(s => {
          const isSel = selectedId === s.id;
          const free = s.hall.capacity - (s.booked || 0);
          return (
            <tr key={s.id} style={{ background: isSel ? '#f3f4f6' : 'transparent' }}>
              <td>{formatDT(s.startTime)}</td>
              <td>
                <b>{s.movieName}</b>
                <div className="small mono session-id" title={s.id}>{s.id}</div>
              </td>
              <td>{minutesToHHMM(s.durationMinutes)}</td>
              <td>{s.hall.name} <span className="small">(мест: {s.hall.capacity})</span></td>
              <td>
                <span className="badge">{s.booked || 0}/{s.hall.capacity}</span>
                <span className="small" style={{ marginLeft: 8 }}>свободно: {free}</span>
              </td>
              <td>
                <div className="row">
                  {mode === 'cashier' && (
                    <button className="btn" onClick={() => onSelect?.(s)}>
                      Открыть брони
                    </button>
                  )}
                  {mode === 'admin' && (
                    <>
                      <button className="btn" onClick={() => onEdit?.(s)}>Редактировать</button>
                      <button className="btn danger" onClick={() => onDelete?.(s)}>Удалить</button>
                    </>
                  )}
                </div>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
