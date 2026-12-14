// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { Mission } from './Mission';

vi.mock('../audio/sound', () => ({ sound: { core: vi.fn(), coreOff: vi.fn(), effect: vi.fn(), say: vi.fn() } }));

it.each([true, false])('装填の点灯と消灯、発射時の判定（初回正解: %s）', first => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.useFakeTimers();
  const container = document.createElement('div');
  const root = createRoot(container);
  const onSolve = vi.fn();
  const onMiss = vi.fn();
  try {
    act(() => root.render(<Mission question={{
      kind: 'load', value: 4, skin: 'belt', options: [], prompt: 'コアを 4こ いれよう！', voice: '',
    }} onSolve={onSolve} onMiss={onMiss} voiceAllowed reduced />));
    act(() => vi.advanceTimersByTime(250));
    const cores = Array.from(container.querySelectorAll<HTMLButtonElement>('.charge-core'));
    const launch = container.querySelector<HTMLButtonElement>('.charge-launch')!;
    const click = (button: HTMLButtonElement) => act(() => button.click());
    if (!first) {
      click(launch);
      expect(container.textContent).toContain('コアを タップして ひからせよう！');
    }
    click(cores[8]);
    expect(cores[8].getAttribute('aria-pressed')).toBe('true');
    if (!first) {
      click(launch);
      expect(container.textContent).toContain('いま 1こ！');
    }
    for (const index of [0, 2, 4, 6]) click(cores[index]);
    expect(container.querySelectorAll('.charge-core.lit')).toHaveLength(5);
    if (!first) {
      click(launch);
      expect(container.textContent).toContain('いま 5こ！');
    }
    click(cores[8]);
    expect(cores[8].getAttribute('aria-pressed')).toBe('false');
    expect(container.querySelectorAll('.charge-core.lit')).toHaveLength(4);
    expect(onSolve).not.toHaveBeenCalled();
    click(launch);
    expect(onSolve).toHaveBeenCalledExactlyOnceWith(first, first ? 4 : 1);
    expect(onMiss).not.toHaveBeenCalled();
  } finally {
    act(() => root.unmount());
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});
