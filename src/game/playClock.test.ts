// @vitest-environment jsdom
import {expect,it,vi} from 'vitest';
import {todayPlayMinutes,trackPlayTime} from './playClock';

it('counts visible play separately per pilot and starts a new daily total',()=>{
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026,11,29,14));
  const hidden=vi.spyOn(document,'hidden','get').mockReturnValue(false);
  const stopAo=trackPlayTime('ao');
  try {
    vi.advanceTimersByTime(60_000);
    hidden.mockReturnValue(true);
    document.dispatchEvent(new Event('visibilitychange'));
    vi.advanceTimersByTime(180_000);
    expect(todayPlayMinutes('ao')).toBe(1);
    expect(todayPlayMinutes('riku')).toBe(0);
    hidden.mockReturnValue(false);
    document.dispatchEvent(new Event('visibilitychange'));
    vi.advanceTimersByTime(60_000);
    expect(todayPlayMinutes('ao')).toBe(2);
    vi.setSystemTime(new Date(2026,11,30,10));
    expect(todayPlayMinutes('ao')).toBe(0);
  } finally {
    stopAo();
    hidden.mockRestore();
    vi.useRealTimers();
    localStorage.removeItem('kaiser:play-time:ao');
  }
});
