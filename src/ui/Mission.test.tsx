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
      expect(container.textContent).toContain('あと 4こ！');
    }
    click(cores[8]);
    expect(cores[8].getAttribute('aria-pressed')).toBe('true');
    if (!first) {
      click(launch);
      expect(container.textContent).toContain('あと 3こ！');
    }
    for (const index of [0, 2, 4, 6]) click(cores[index]);
    expect(container.querySelectorAll('.charge-core.lit')).toHaveLength(5);
    if (!first) {
      click(launch);
      expect(container.textContent).toContain('1こ けそう！');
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

it.each(['read', 'word'] as const)('見本はひとつだけで、%sの選択肢は操作面から使える', kind => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.useFakeTimers();
  const container = document.createElement('div');
  const root = createRoot(container);
  const onSolve = vi.fn();
  const onMiss = vi.fn();
  const base = { skin: 'train' as const, options: ['ね', 'こ', 'と', 'り'], prompt: '', voice: '' };
  try {
    act(() => root.render(<Mission question={kind === 'read'
      ? {...base, kind, value: 'ね', support: true}
      : {...base, kind, icon: '🐈', value: 'ねこ'}}
      onSolve={onSolve} onMiss={onMiss} voiceAllowed reduced/>));
    act(() => vi.advanceTimersByTime(250));
    const sample = container.querySelector('[data-sample]')!;
    const space = container.querySelector('[data-workspace]')!;
    expect(sample.textContent).toContain(kind === 'read' ? 'ね' : 'ねこ');
    expect(sample.querySelector('button, input')).toBeNull();
    expect(space.querySelectorAll('.choice')).toHaveLength(4);
    expect(space.querySelectorAll('.car')).toHaveLength(kind === 'word' ? 2 : 0);
    const choice = (label: string) => space.querySelector<HTMLButtonElement>(`.choice[aria-label="${label}"]`)!;
    act(() => choice('ね').click());
    if (kind === 'word') {
      expect(space.querySelector('.car.linked')?.textContent).toBe('ね');
      expect(onSolve).not.toHaveBeenCalled();
      act(() => choice('こ').click());
    }
    expect(onSolve).toHaveBeenCalledTimes(1);
    expect(onMiss).not.toHaveBeenCalled();
  } finally {
    act(() => root.unmount());
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});
