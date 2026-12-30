import {after, before, describe, it} from 'node:test';
import assert from 'node:assert/strict';
import {parseMinCapacity} from '../src/roomFilter.js';
import {startServer} from './server-helper.js';

describe('roomFilter helpers', () => {
  it('treats empty, whitespace, null, and undefined as no filter', () => {
    for (const input of ['', '   ', null, undefined]) {
      assert.deepEqual(parseMinCapacity(input), {valid: true, value: null, error: ''});
    }
  });

  it('parses valid positive integers', () => {
    assert.deepEqual(parseMinCapacity('8'), {valid: true, value: 8, error: ''});
    assert.deepEqual(parseMinCapacity(' 10 '), {valid: true, value: 10, error: ''});
    assert.deepEqual(parseMinCapacity('1'), {valid: true, value: 1, error: ''});
  });

  it('rejects negative numbers, decimals, and non-numeric strings', () => {
    for (const input of ['-1', '-8', 'abc', '8a', '8.5', '1e2', '+8']) {
      const result = parseMinCapacity(input);
      assert.equal(result.valid, false, `expected ${input} to be invalid`);
      assert.equal(result.value, null);
      assert.match(result.error, /số nguyên dương/i);
    }
  });

  it('rejects zero and overly large integers with distinct messages', () => {
    const zeroResult = parseMinCapacity('0');
    assert.equal(zeroResult.valid, false);
    assert.equal(zeroResult.value, null);
    assert.match(zeroResult.error, /lớn hơn 0/i);

    const hugeResult = parseMinCapacity('99999999999999999999');
    assert.equal(hugeResult.valid, false);
    assert.equal(hugeResult.value, null);
    assert.match(hugeResult.error, /quá lớn/i);
  });
});

describe('GET /api/rooms capacity filter', () => {
  let server;

  before(async () => {
    server = await startServer();
  });

  after(async () => {
    await server.stop();
  });

  it('returns all rooms when minCapacity is omitted or empty', async () => {
    const omitted = await server.api('/api/rooms');
    assert.equal(omitted.status, 200);
    assert.equal(omitted.body.length, 3);

    const empty = await server.api('/api/rooms?minCapacity=');
    assert.equal(empty.status, 200);
    assert.equal(empty.body.length, 3);
  });

  it('filters rooms with capacity >= minCapacity', async () => {
    const res8 = await server.api('/api/rooms?minCapacity=8');
    assert.equal(res8.status, 200);
    assert.deepEqual(
      res8.body.map((r) => r.name),
      ['Phòng Trúc', 'Phòng Mai'],
    );
    assert.ok(res8.body.every((r) => r.capacity >= 8));

    const res20 = await server.api('/api/rooms?minCapacity=20');
    assert.equal(res20.status, 200);
    assert.deepEqual(
      res20.body.map((r) => r.name),
      ['Phòng Mai'],
    );

    const res25 = await server.api('/api/rooms?minCapacity=25');
    assert.equal(res25.status, 200);
    assert.deepEqual(res25.body, []);
  });

  it('combines minCapacity filter with date availability slots', async () => {
    const res = await server.api('/api/rooms?date=2027-03-15&minCapacity=8');
    assert.equal(res.status, 200);
    assert.deepEqual(
      res.body.map((r) => r.name),
      ['Phòng Trúc', 'Phòng Mai'],
    );
    const truc = res.body.find((r) => r.name === 'Phòng Trúc');
    const mai = res.body.find((r) => r.name === 'Phòng Mai');
    assert.deepEqual(truc.bookedSlots, [{startTime: '13:30', endTime: '14:30'}]);
    assert.deepEqual(mai.bookedSlots, []);
  });

  it('returns 400 with accurate error messages for invalid, huge, or duplicate minCapacity', async () => {
    for (const badValue of ['-5', 'abc', '0', '8.5']) {
      const res = await server.api(`/api/rooms?minCapacity=${encodeURIComponent(badValue)}`);
      assert.equal(res.status, 400, `expected 400 for minCapacity=${badValue}`);
      assert.equal(typeof res.body.error, 'string');
      assert.ok(res.body.error.length > 0);
    }

    const hugeRes = await server.api('/api/rooms?minCapacity=99999999999999999999');
    assert.equal(hugeRes.status, 400);
    assert.match(hugeRes.body.error, /quá lớn/i);

    const dupRes = await server.api('/api/rooms?minCapacity=8&minCapacity=abc');
    assert.equal(dupRes.status, 400);
    assert.match(dupRes.body.error, /lặp lại/i);

    const health = await server.api('/api/health');
    assert.equal(health.status, 200);
  });
});
