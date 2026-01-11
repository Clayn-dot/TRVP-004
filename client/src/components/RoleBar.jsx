import React from 'react';

export default function RoleBar({ role, setRole }) {
  return (
    <div className="row">
      <span className="badge">Роль</span>
      <button
        className={role === 'cashier' ? 'btn primary' : 'btn'}
        onClick={() => setRole('cashier')}
      >
        Кассир
      </button>
      <button
        className={role === 'admin' ? 'btn primary' : 'btn'}
        onClick={() => setRole('admin')}
      >
        Администратор
      </button>
    </div>
  );
}
