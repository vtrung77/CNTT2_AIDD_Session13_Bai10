import {useEffect, useState} from 'react';
import DateField from './DateField.jsx';
import {parseMinCapacity} from './roomFilter.js';

export default function RoomsView({onBookRoom}) {
  const [date, setDate] = useState('2027-03-15');
  const [minCapacityInput, setMinCapacityInput] = useState('');
  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const capacityFilter = parseMinCapacity(minCapacityInput);

  useEffect(() => {
    if (!capacityFilter.valid) {
      setLoading(false);
      setError('');
      return undefined;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => {
      setLoading(true);
      setError('');

      const params = new URLSearchParams({date});
      if (capacityFilter.value !== null) {
        params.set('minCapacity', String(capacityFilter.value));
      }

      fetch(`/api/rooms?${params.toString()}`, {signal: controller.signal})
        .then(async (response) => {
          const data = await response.json().catch(() => null);
          if (!response.ok) {
            throw new Error(data?.error || 'Không tải được danh sách phòng');
          }
          return Array.isArray(data) ? data : [];
        })
        .then((data) => {
          setRooms(data);
        })
        .catch((err) => {
          if (err.name === 'AbortError') return;
          setRooms([]);
          setError(err.message);
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, capacityFilter.value === null ? 0 : 150);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [date, capacityFilter.valid, capacityFilter.value]);

  const activeError = !capacityFilter.valid ? capacityFilter.error : error;

  return (
    <section className="page-section">
      <h1 className="page-title">Phòng họp</h1>

      <div className="filter-bar">
        <DateField
          value={date}
          onChange={setDate}
          prefix="Ngày: "
          className="date-pill"
          ariaLabel="Lọc theo ngày"
        />

        <label className="capacity-filter">
          <span className="capacity-filter-label">Số người:</span>
          <input
            type="text"
            inputMode="numeric"
            className={`capacity-filter-input ${!capacityFilter.valid ? 'invalid' : ''}`}
            value={minCapacityInput}
            onChange={(event) => setMinCapacityInput(event.target.value)}
            placeholder="Tất cả"
            aria-label="Lọc theo số người dự họp"
            aria-invalid={!capacityFilter.valid}
          />
        </label>
      </div>

      {activeError && (
        <p className="feedback error" role="alert">
          {activeError}
        </p>
      )}

      {loading ? (
        <p className="muted-text">Đang tải danh sách phòng...</p>
      ) : activeError ? null : rooms.length === 0 ? (
        <p className="muted-text">
          {capacityFilter.value !== null
            ? `Không có phòng nào chứa được từ ${capacityFilter.value} người.`
            : 'Không có phòng họp nào.'}
        </p>
      ) : (
        <div className="card-grid">
          {rooms.map((room) => {
            const slots = room.bookedSlots || [];
            return (
              <article key={room.id} className="card">
                <h2 className="card-title">{room.name}</h2>
                <p className="card-meta">Sức chứa: {room.capacity} người</p>
                <div className="slot-list">
                  {slots.length === 0 ? (
                    <p className="slot-empty">Còn trống cả ngày</p>
                  ) : (
                    slots.map((slot, index) => (
                      <p key={`${slot.startTime}-${slot.endTime}-${index}`} className="slot-booked">
                        {slot.startTime}–{slot.endTime} đã đặt
                      </p>
                    ))
                  )}
                </div>
                <div className="card-actions">
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() => onBookRoom(String(room.id), date)}
                  >
                    Đặt phòng này
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
