// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { SampleAndWorkspace } from './SampleAndWorkspace';

let root: ReturnType<typeof createRoot>;
const main = document.createElement('main');
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  document.body.append(main);
  root = createRoot(main);
});
afterEach(() => {
  act(() => root.unmount());
  main.remove();
  vi.unstubAllGlobals();
});

it('puts the read-only model first and names each panel independently', () => {
  act(() => root.render(<>{['a','b'].map(key =>
    <SampleAndWorkspace key={key} className="stage"
      sample={<svg role="img" aria-label="みぎ"/>}
      workspace={<button type="button">まわす</button>}/>
  )}</>));
  const stages = main.querySelectorAll('[data-sample-workspace].stage');
  expect(stages).toHaveLength(2);
  const ids = new Set<string>();
  for (const stage of stages) {
    const [model,play] = stage.children;
    expect(model.hasAttribute('data-sample')).toBe(true);
    expect(play.hasAttribute('data-workspace')).toBe(true);
    expect(model.querySelector('[role=img]')?.closest('[aria-hidden=true], [inert]')).toBeNull();
    expect(model.querySelector('button')).toBeNull();
    expect(play.querySelector('button')?.textContent).toBe('まわす');
    for (const panel of [model,play]) {
      const heading = panel.querySelector('h2')!;
      ids.add(heading.id);
      expect(panel.getAttribute('aria-labelledby')).toBe(heading.id);
      expect(heading.textContent).toBe(panel === model ? 'みほん' : 'うごかす');
      expect(heading.querySelector('svg[aria-hidden=true]')).not.toBeNull();
    }
  }
  expect(ids.size).toBe(4);
});

it('keeps the focused play surface and live input when a reveal changes the sample', () => {
  const tap = vi.fn();
  const show = (revealed:boolean) => act(() => root.render(<SampleAndWorkspace
    sample={<svg>{revealed && <g data-reveal=""/>}</svg>}
    workspace={<button type="button" onClick={tap}>おく</button>}/>));
  show(false);
  const button = main.querySelector('button')!;
  button.focus();
  show(true);
  expect(main.querySelector('[data-sample] [data-reveal]')).not.toBeNull();
  expect(document.activeElement).toBe(button);
  button.click();
  expect(tap).toHaveBeenCalledTimes(1);
});
