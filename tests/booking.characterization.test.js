import {after, before, describe, it} from 'node:test';
import assert from 'node:assert/strict';
import {startServer} from './server-helper.js';

function localIsoDate(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

describe('Booking API characterization tests', () => {
  let server;

  before(async () => {
    server = await startServer();
  });

  after(async () => {
    await server.stop();
  });

  it('lists all bookings across owners sorted by date/startTime/id and returns empty array for unknown owner', async () => {
    const allRes = await server.api('/api/bookings');
    assert.equal(allRes.status, 200);
    assert.ok(Array.isArray(allRes.body));
    assert.ok(allRes.body.length >= 3);

    const owners = new Set(allRes.body.map((b) => b.owner));
    assert.ok(owners.has('Nam'));
    assert.ok(owners.has('Hà'));

    for (const item of allRes.body) {
      assert.equal(typeof item.id, 'number');
      assert.equal(typeof item.roomId, 'number');
      assert.equal(typeof item.roomName, 'string');
      assert.equal(typeof item.owner, 'string');
      assert.equal(typeof item.title, 'string');
      assert.equal(typeof item.date, 'string');
      assert.equal(typeof item.startTime, 'string');
      assert.equal(typeof item.endTime, 'string');
      assert.equal(typeof item.status, 'string');
      assert.ok('seriesId' in item);
    }

    for (let i = 1; i < allRes.body.length; i += 1) {
      const prev = allRes.body[i - 1];
      const curr = allRes.body[i];
      const cmp =
        prev.date.localeCompare(curr.date) ||
        prev.startTime.localeCompare(curr.startTime) ||
        prev.id - curr.id;
      assert.ok(cmp <= 0);
    }

    const emptyRes = await server.api('/api/bookings?owner=KhongTonTai');
    assert.equal(emptyRes.status, 200);
    assert.deepEqual(emptyRes.body, []);
  });

  it('rejects recurring bookings when all weeks conflict or weeks is out of range/non-integer', async () => {
    for (const badWeeks of [13, 2.5, '3']) {
      const res = await server.api('/api/bookings', {
        method: 'POST',
        body: JSON.stringify({
          roomId: 1,
          owner: 'Nam',
          title: 'Lặp sai số tuần',
          date: '2032-03-01',
          startTime: '09:00',
          endTime: '10:00',
          repeatWeekly: true,
          weeks: badWeeks,
        }),
      });
      assert.equal(res.status, 400);
      assert.equal(res.body.error, 'Số tuần lặp phải là số nguyên từ 2 đến 12');
    }

    for (const d of ['2032-03-01', '2032-03-08']) {
      const block = await server.api('/api/bookings', {
        method: 'POST',
        body: JSON.stringify({
          roomId: 1,
          owner: 'Hà',
          title: 'Chặn hết tuần',
          date: d,
          startTime: '09:00',
          endTime: '10:00',
        }),
      });
      assert.equal(block.status, 201);
    }

    for (const skipConflicts of [false, true]) {
      const res = await server.api('/api/bookings', {
        method: 'POST',
        body: JSON.stringify({
          roomId: 1,
          owner: 'Nam',
          title: 'Chuỗi trùng toàn bộ',
          date: '2032-03-01',
          startTime: '09:00',
          endTime: '10:00',
          repeatWeekly: true,
          weeks: 2,
          skipConflicts,
        }),
      });
      assert.equal(res.status, 409);
      assert.deepEqual(res.body, {error: 'Tất cả các tuần được chọn đều đã có lịch đặt'});
    }
  });

  it('supports POST /api/bookings/:id/cancel with empty body and handles re-cancelling an already cancelled future booking', async () => {
    const createRes = await server.api('/api/bookings', {
      method: 'POST',
      body: JSON.stringify({
        roomId: 2,
        owner: 'Nam',
        title: 'Hủy bằng POST body rỗng',
        date: '2032-04-10',
        startTime: '10:00',
        endTime: '11:00',
      }),
    });
    assert.equal(createRes.status, 201);

    const created = (await server.api('/api/bookings?owner=Nam')).body.find(
      (b) => b.title === 'Hủy bằng POST body rỗng' && b.date === '2032-04-10',
    );
    assert.ok(created);

    const firstCancel = await server.api(`/api/bookings/${created.id}/cancel`, {
      method: 'POST',
    });
    assert.equal(firstCancel.status, 200);
    assert.deepEqual(firstCancel.body, {
      ok: true,
      id: created.id,
      status: 'cancelled',
      cancelledIds: [created.id],
    });

    const secondCancel = await server.api(`/api/bookings/${created.id}/cancel`, {
      method: 'POST',
    });
    assert.equal(secondCancel.status, 200);
    assert.deepEqual(secondCancel.body, {
      ok: true,
      id: created.id,
      status: 'cancelled',
      cancelledIds: [],
    });
  });

  it('returns 409 when cancelling following occurrences of a series that has already started or passed', async () => {
    const startDate = localIsoDate(-14);
    const seriesRes = await server.api('/api/bookings', {
      method: 'POST',
      body: JSON.stringify({
        roomId: 3,
        owner: 'Nam',
        title: 'Chuỗi đã qua hoàn toàn',
        date: startDate,
        startTime: '08:00',
        endTime: '09:00',
        repeatWeekly: true,
        weeks: 2,
      }),
    });
    assert.equal(seriesRes.status, 201);

    const occurrences = (await server.api('/api/bookings?owner=Nam')).body.filter(
      (b) => b.seriesId === seriesRes.body.seriesId,
    );
    assert.equal(occurrences.length, 2);

    const cancelRes = await server.api(`/api/bookings/${occurrences[0].id}/cancel`, {
      method: 'PATCH',
      body: JSON.stringify({scope: 'following'}),
    });
    assert.equal(cancelRes.status, 409);
    assert.deepEqual(cancelRes.body, {error: 'Không thể hủy lịch đã bắt đầu hoặc đã qua'});

    const after = (await server.api('/api/bookings?owner=Nam')).body.filter(
      (b) => b.seriesId === seriesRes.body.seriesId,
    );
    assert.ok(after.every((b) => b.status === 'booked'));
  });

  it('returns 400 on malformed JSON for reschedule and returns exact payload + persists updated time on valid reschedule', async () => {
    const createRes = await server.api('/api/bookings', {
      method: 'POST',
      body: JSON.stringify({
        roomId: 1,
        owner: 'Nam',
        title: 'Kiểm tra đổi giờ chi tiết',
        date: '2032-05-15',
        startTime: '13:00',
        endTime: '14:00',
      }),
    });
    assert.equal(createRes.status, 201);

    const created = (await server.api('/api/bookings?owner=Nam')).body.find(
      (b) => b.title === 'Kiểm tra đổi giờ chi tiết' && b.date === '2032-05-15',
    );
    assert.ok(created);

    const brokenJson = await server.api(`/api/bookings/${created.id}/reschedule`, {
      method: 'PATCH',
      body: '{invalid-json',
    });
    assert.equal(brokenJson.status, 400);
    assert.deepEqual(brokenJson.body, {error: 'Dữ liệu không hợp lệ'});

    const rescheduleRes = await server.api(`/api/bookings/${created.id}/reschedule`, {
      method: 'PATCH',
      body: JSON.stringify({startTime: '14:30', endTime: '16:00'}),
    });
    assert.equal(rescheduleRes.status, 200);
    assert.deepEqual(rescheduleRes.body, {
      ok: true,
      id: created.id,
      startTime: '14:30',
      endTime: '16:00',
    });

    const updated = (await server.api('/api/bookings?owner=Nam')).body.find(
      (b) => b.id === created.id,
    );
    assert.equal(updated.startTime, '14:30');
    assert.equal(updated.endTime, '16:00');

    const roomsRes = await server.api('/api/rooms?date=2032-05-15');
    const room1 = roomsRes.body.find((r) => r.id === 1);
    assert.deepEqual(room1.bookedSlots, [{startTime: '14:30', endTime: '16:00'}]);
  });
});
