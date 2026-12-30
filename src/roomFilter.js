export function parseMinCapacity(raw) {
  if (raw === null || raw === undefined) {
    return {valid: true, value: null, error: ''};
  }
  const trimmed = String(raw).trim();
  if (trimmed === '') {
    return {valid: true, value: null, error: ''};
  }
  if (!/^\d+$/.test(trimmed)) {
    return {
      valid: false,
      value: null,
      error: 'Số người dự họp phải là số nguyên dương (ví dụ: 8)',
    };
  }
  const value = Number(trimmed);
  if (!Number.isSafeInteger(value)) {
    return {
      valid: false,
      value: null,
      error: 'Số người dự họp quá lớn',
    };
  }
  if (value < 1) {
    return {
      valid: false,
      value: null,
      error: 'Số người dự họp phải lớn hơn 0',
    };
  }
  return {valid: true, value, error: ''};
}
