// @vitest-environment jsdom
import {expect,it,vi} from 'vitest';
import {resolveHandover,shouldOfferHandover,todayPlayMinutes,trackPlayTime} from './playClock';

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

it('offers one reminder per pilot and day only after fifteen active minutes',()=>{
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026,11,29,14));
  const hidden=vi.spyOn(document,'hidden','get').mockReturnValue(false);
  const stop=trackPlayTime('ao');
  try {
    vi.advanceTimersByTime(899_999);
    expect(shouldOfferHandover('ao')).toBe(false);
    vi.advanceTimersByTime(1);
    expect(shouldOfferHandover('ao')).toBe(true);
    expect(shouldOfferHandover('riku')).toBe(false);
    resolveHandover('ao');
    expect(shouldOfferHandover('ao')).toBe(false);
  } finally {
    stop();
    hidden.mockRestore();
    vi.useRealTimers();
    localStorage.removeItem('kaiser:play-time:ao');
    localStorage.removeItem('kaiser:play-time:ao:handover');
  }
});
