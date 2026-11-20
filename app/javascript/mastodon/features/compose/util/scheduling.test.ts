import { isValidSchedule, toSeoulDateTime } from './scheduling';

describe('scheduling', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-20T00:00:00Z'));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('requires a valid time strictly more than five minutes in the future', () => {
    expect(isValidSchedule('2026-11-20T00:05:01Z')).toBe(true);
    expect(isValidSchedule('2026-11-20T00:05:00Z')).toBe(false);
    expect(isValidSchedule('2026-11-19T00:00:00Z')).toBe(false);
    expect(isValidSchedule('')).toBe(false);
    expect(isValidSchedule('invalid')).toBe(false);
  });

  it('formats and round trips Korean time independently of the browser time zone', () => {
    const date = new Date('2026-11-21T00:00:00Z');
    expect(toSeoulDateTime(date)).toBe('2026-11-21T09:00');
    expect(new Date(`${toSeoulDateTime(date)}+09:00`).toISOString()).toBe(
      date.toISOString(),
    );
  });
});
