import {randomUUID} from 'node:crypto';
import {
  addDaysISO,
  generateWeeklyDates,
  getCurrentLocalDateTime,
  isBookingNotStarted,
  isValidTimeRange,
} from '../src/date.js';
import {db} from './db.js';

export async function handleBookingRoutes(request, response, url, send) {
  if (request.method === 'GET' && url.pathname === '/api/bookings') {
    const owner = url.searchParams.get('owner');
    const baseQuery = `
      SELECT b.id, b.room_id AS roomId, r.name AS roomName, b.owner, b.title, b.date,
             b.start_time AS startTime, b.end_time AS endTime, b.status, b.series_id AS seriesId
      FROM bookings b
      JOIN rooms r ON r.id = b.room_id
    `;
    const rows = owner
      ? db.prepare(`${baseQuery} WHERE b.owner = ? ORDER BY b.date ASC, b.start_time ASC, b.id ASC`).all(owner)
      : db.prepare(`${baseQuery} ORDER BY b.date ASC, b.start_time ASC, b.id ASC`).all();
    send(response, 200, rows);
    return true;
  }

  if (request.method === 'POST' && url.pathname === '/api/bookings') {
    let raw = '';
    for await (const chunk of request) raw += chunk;
    let body;
    try {
      body = JSON.parse(raw) || {};
    } catch {
      send(response, 400, {error: 'Dữ liệu không hợp lệ'});
      return true;
    }
    const {
      roomId,
      owner,
      title,
      date,
      startTime,
      endTime,
      repeatWeekly = false,
      weeks,
      skipConflicts = false,
    } = body;

    const isValidDate = typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) && addDaysISO(date, 0) === date;
    const isFilled = (value) => typeof value === 'string' && value.trim() !== '';
    const room = db.prepare('SELECT id FROM rooms WHERE id = ?').get(Number(roomId) || 0);
    if (!room || !isFilled(owner) || !isFilled(title) || !isValidDate || !isValidTimeRange(startTime, endTime)) {
      send(response, 400, {error: 'Thông tin chưa hợp lệ'});
      return true;
    }

    const clashStmt = db.prepare(
      "SELECT id FROM bookings WHERE room_id = ? AND date = ? AND status = 'booked' AND start_time < ? AND end_time > ?",
    );

    if (!repeatWeekly) {
      const clash = clashStmt.get(roomId, date, endTime, startTime);
      if (clash) {
        send(response, 409, {error: 'Phòng đã có người đặt trong giờ này'});
        return true;
      }
      db.prepare("INSERT INTO bookings (room_id, owner, title, date, start_time, end_time, status) VALUES (?, ?, ?, ?, ?, ?, 'booked')").run(
        roomId, owner, title, date, startTime, endTime,
      );
      send(response, 201, {ok: true});
      return true;
    }

    if (!Number.isInteger(weeks) || weeks < 2 || weeks > 12) {
      send(response, 400, {error: 'Số tuần lặp phải là số nguyên từ 2 đến 12'});
      return true;
    }

    const candidateDates = generateWeeklyDates(date, weeks);
    const conflictDates = [];
    const availableDates = [];
    for (const candidateDate of candidateDates) {
      if (clashStmt.get(roomId, candidateDate, endTime, startTime)) {
        conflictDates.push(candidateDate);
      } else {
        availableDates.push(candidateDate);
      }
    }

    if (availableDates.length === 0) {
      send(response, 409, {error: 'Tất cả các tuần được chọn đều đã có lịch đặt'});
      return true;
    }

    if (conflictDates.length > 0 && !skipConflicts) {
      send(response, 409, {
        error: 'Một số tuần đã có lịch đặt',
        partialConflict: true,
        conflictDates,
        availableDates,
      });
      return true;
    }

    const seriesId = randomUUID();
    const insertStmt = db.prepare(
      "INSERT INTO bookings (room_id, owner, title, date, start_time, end_time, status, series_id) VALUES (?, ?, ?, ?, ?, ?, 'booked', ?)",
    );
    db.exec('BEGIN');
    try {
      for (const availableDate of availableDates) {
        insertStmt.run(roomId, owner, title, availableDate, startTime, endTime, seriesId);
      }
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }

    send(response, 201, {
      ok: true,
      createdCount: availableDates.length,
      seriesId,
      dates: availableDates,
    });
    return true;
  }

  const cancelMatch = url.pathname.match(/^\/api\/bookings\/(\d+)\/cancel$/);
  if ((request.method === 'PATCH' || request.method === 'POST') && cancelMatch) {
    const bookingId = Number(cancelMatch[1]);
    let raw = '';
    for await (const chunk of request) raw += chunk;
    let scope = 'single';
    if (raw.trim()) {
      let parsed;
      try {
        parsed = JSON.parse(raw);
      } catch {
        send(response, 400, {error: 'Dữ liệu không hợp lệ'});
        return true;
      }
      if (parsed?.scope === 'following') scope = 'following';
    }

    const existing = db
      .prepare('SELECT id, status, series_id AS seriesId, date, start_time AS startTime FROM bookings WHERE id = ?')
      .get(bookingId);
    if (!existing) {
      send(response, 404, {error: 'Không tìm thấy lịch đặt'});
      return true;
    }

    const current = getCurrentLocalDateTime();
    let cancelledIds = [];
    if (scope === 'following' && existing.seriesId) {
      const candidates = db
        .prepare(
          "SELECT id, date, start_time AS startTime FROM bookings WHERE series_id = ? AND date >= ? AND status = 'booked' ORDER BY date ASC, id ASC",
        )
        .all(existing.seriesId, existing.date);
      cancelledIds = candidates.filter((row) => isBookingNotStarted(row, current)).map((row) => row.id);
      if (candidates.length > 0 && cancelledIds.length === 0) {
        send(response, 409, {error: 'Không thể hủy lịch đã bắt đầu hoặc đã qua'});
        return true;
      }
      if (cancelledIds.length > 0) {
        const placeholders = cancelledIds.map(() => '?').join(', ');
        db.prepare(`UPDATE bookings SET status = 'cancelled' WHERE id IN (${placeholders})`).run(...cancelledIds);
      }
    } else {
      if (!isBookingNotStarted(existing, current)) {
        send(response, 409, {error: 'Không thể hủy lịch đã bắt đầu hoặc đã qua'});
        return true;
      }
      if (existing.status === 'booked') {
        db.prepare("UPDATE bookings SET status = 'cancelled' WHERE id = ?").run(bookingId);
        cancelledIds = [bookingId];
      }
    }

    send(response, 200, {ok: true, id: bookingId, status: 'cancelled', cancelledIds});
    return true;
  }

  const rescheduleMatch = url.pathname.match(/^\/api\/bookings\/(\d+)\/reschedule$/);
  if (request.method === 'PATCH' && rescheduleMatch) {
    const bookingId = Number(rescheduleMatch[1]);
    let raw = '';
    for await (const chunk of request) raw += chunk;
    let payload;
    try {
      payload = (raw.trim() && JSON.parse(raw)) || {};
    } catch {
      send(response, 400, {error: 'Dữ liệu không hợp lệ'});
      return true;
    }

    const {startTime, endTime} = payload;
    if (!isValidTimeRange(startTime, endTime)) {
      send(response, 400, {error: 'Giờ kết thúc phải sau giờ bắt đầu'});
      return true;
    }

    const existing = db
      .prepare('SELECT id, room_id AS roomId, status, date, start_time AS startTime, end_time AS endTime FROM bookings WHERE id = ?')
      .get(bookingId);
    if (!existing) {
      send(response, 404, {error: 'Không tìm thấy lịch đặt'});
      return true;
    }

    if (existing.status !== 'booked') {
      send(response, 409, {error: 'Chỉ đổi được lịch đang ở trạng thái đã đặt'});
      return true;
    }

    if (!isBookingNotStarted(existing, getCurrentLocalDateTime())) {
      send(response, 409, {error: 'Không thể đổi giờ lịch đã bắt đầu hoặc đã qua'});
      return true;
    }

    const clash = db
      .prepare(
        "SELECT id FROM bookings WHERE room_id = ? AND date = ? AND status = 'booked' AND id != ? AND start_time < ? AND end_time > ?",
      )
      .get(existing.roomId, existing.date, bookingId, endTime, startTime);
    if (clash) {
      send(response, 409, {error: 'Phòng đã có người đặt trong giờ này'});
      return true;
    }

    db.prepare('UPDATE bookings SET start_time = ?, end_time = ? WHERE id = ?').run(startTime, endTime, bookingId);
    send(response, 200, {ok: true, id: bookingId, startTime, endTime});
    return true;
  }

  return false;
}
