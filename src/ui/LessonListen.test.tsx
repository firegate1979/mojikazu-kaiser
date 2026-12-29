// @vitest-environment jsdom
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {act} from 'react';
import {createRoot,type Root} from 'react-dom/client';
import {LessonAudio,LessonListen} from './LessonListen';

let host:HTMLDivElement;
let root:Root;
beforeEach(()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  host=document.createElement('div');
  document.body.append(host);
  root=createRoot(host);
});
afterEach(()=>{
  act(()=>root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

it('restores master sound, presents a caption with voice off, and otherwise replays',()=>{
  const enable=vi.fn(), onReplay=vi.fn();
  function show(sound:boolean,voice:boolean) {
    act(()=>root.render(<LessonAudio.Provider value={{sound,voice,enable}}>
      <LessonListen caption="みほんと おなじ はし" onReplay={onReplay}/>
    </LessonAudio.Provider>));
    return host.querySelector('button')!;
  }
  let button=show(false,true);
  expect(button.getAttribute('aria-label')).toBe('おとを だす');
  act(()=>button.click());
  expect(enable).toHaveBeenCalledOnce();
  expect(onReplay).not.toHaveBeenCalled();
  button=show(true,false);
  expect(button.getAttribute('aria-label')).toBe('おだいを みる');
  act(()=>button.click());
  expect(host.querySelector('[role=status]')?.textContent).toBe('みほんと おなじ はし');
  expect(onReplay).not.toHaveBeenCalled();
  button=show(true,true);
  expect(button.getAttribute('aria-label')).toBe('きく');
  act(()=>button.click());
  expect(onReplay).toHaveBeenCalledOnce();
});
