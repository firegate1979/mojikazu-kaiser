// @vitest-environment jsdom
import { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PilotId } from '../game/pilotProfiles';
import { PilotSwitch } from './PilotSwitch';

let root: ReturnType<typeof createRoot>;
let host: HTMLDivElement;
const choices = () => Array.from(host.querySelectorAll<HTMLButtonElement>('.pilot-choice'));
const pressed = () => choices().map(button => button.getAttribute('aria-pressed'));
const select = (index: number) => act(() => choices()[index].click());

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

describe('あそぶ ひとのきりかえ', () => {
  it('両方とも名前だけで選べるボタンで、色以外でも区別がつく', () => {
    act(() => root.render(<PilotSwitch active="ao" onSelect={vi.fn()} placement="title"/>));
    const group = host.querySelector('[role=group]')!;
    expect(group.getAttribute('aria-label')).toBe('あそぶ ひと');
    expect(group.getAttribute('data-pilot-switch')).toBe('title');
    expect(choices().map(e => [e.type, e.getAttribute('aria-label')])).toEqual([
      ['button', 'あお'], ['button', 'りく'],
    ]);
    expect(choices().map(e => e.querySelector('.pilot-choice-name')!.textContent)).toEqual(['あお', 'りく']);
    expect(choices().map(e => e.querySelector('.pilot-mark')!.getAttribute('data-mark'))).toEqual(['ao', 'riku']);
    expect(choices().map(e => e.tabIndex)).toEqual([0, 0]);
    expect(pressed()).toEqual(['true', 'false']);
    expect(choices().map(e => Boolean(e.querySelector('.pilot-choice-indicator svg')))).toEqual([true, false]);
  });

  it('選択済みの再タップを無視し、切り替えのあとも同じボタンにフォーカスを保つ', () => {
    const onSelect = vi.fn();
    function Screen() {
      const [active, setActive] = useState<PilotId>('ao');
      return <PilotSwitch active={active} onSelect={id => { onSelect(id); setActive(id); }}/>;
    }
    act(() => root.render(<Screen/>));
    expect(host.querySelector('[data-pilot-switch="home"]')).not.toBeNull();
    const other = choices()[1];
    other.focus();
    select(0);
    expect(onSelect).not.toHaveBeenCalled();
    select(1);
    expect(onSelect).toHaveBeenCalledExactlyOnceWith('riku');
    expect(document.activeElement).toBe(other);
    expect(pressed()).toEqual(['false', 'true']);
    expect(choices()[0].querySelector('.pilot-choice-indicator svg')).toBeNull();
    expect(choices()[1].querySelector('.pilot-choice-indicator svg')).not.toBeNull();
    select(1);
    expect(onSelect).toHaveBeenCalledTimes(1);
    select(0);
    expect(onSelect).toHaveBeenLastCalledWith('ao');
  });

  it('外から渡された選択だけを表示し、ふたりを同時に選ばない', () => {
    const change = vi.fn();
    act(() => root.render(<PilotSwitch active="riku" onSelect={change}/>));
    expect(pressed()).toEqual(['false', 'true']);
    select(0);
    expect(change).toHaveBeenCalledExactlyOnceWith('ao');
    expect(pressed()).toEqual(['false', 'true']);
    act(() => root.render(<PilotSwitch active="ao" onSelect={change}/>));
    expect(pressed()).toEqual(['true', 'false']);
  });
});
