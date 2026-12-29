// @vitest-environment jsdom
import {act, useState} from 'react';
import {createRoot} from 'react-dom/client';
import {expect, it, vi} from 'vitest';
import {sound} from '../audio/sound';
import {voiceIds} from '../audio/voice';
import {kotobaLines, type KotobaPlan} from '../learning/kotoba';
import {LessonAudio} from './LessonListen';
import {WordReadMission} from './WordReadMission';
import {KaiserCommsMission} from './KaiserCommsMission';

vi.mock('../audio/sound',()=>({sound:{say:vi.fn(),effect:vi.fn(),playStory:vi.fn().mockResolvedValue(true)}}));

it('replays the joined word and picture cue from the speaker and after unmuting',()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  const host=document.createElement('div');
  const root=createRoot(host);
  const plan:KotobaPlan={kind:'kotoba',domain:'reading',stage:0,item:0,order:[0,1,2]};
  const expected='いぬ。 '+kotobaLines.picture;
  const click=(selector:string)=>act(()=>host.querySelector<HTMLButtonElement>(selector)!.click());
  function Harness() {
    const [audio,setAudio]=useState(true);
    return <LessonAudio.Provider value={{sound:audio,voice:true,enable:()=>setAudio(true)}}>
      <button id="quiet" onClick={()=>setAudio(false)}>消音</button>
      <WordReadMission plan={plan} voiceAllowed={audio} onSolve={vi.fn()}/>
    </LessonAudio.Provider>;
  }
  try {
    act(()=>root.render(<Harness/>));
    click('.lesson-listen');
    expect(sound.say).toHaveBeenLastCalledWith(kotobaLines.sounds);
    click('[data-letter-index="0"]');
    click('[data-letter-index="1"]');
    expect(voiceIds(expected)).toHaveLength(2);
    expect(host.querySelector('.kotoba-prompt')?.textContent).toContain('いぬ');
    click('.lesson-listen');
    expect(sound.say).toHaveBeenLastCalledWith(expected);
    click('#quiet');
    expect(host.querySelector('.lesson-listen')?.textContent).toBe('おとを だす');
    vi.mocked(sound.say).mockClear();
    click('.lesson-listen');
    expect(sound.say).toHaveBeenCalledExactlyOnceWith(expected);
  } finally {act(()=>root.unmount());vi.unstubAllGlobals();}
});

it('matches the replay label and uses a dialogue heading when practising conversation',async()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  const host=document.createElement('div');
  const root=createRoot(host);
  try {
    const plan:KotobaPlan={kind:'kotoba',domain:'dialogue',stage:0,item:0,order:[0,1]};
    await act(async()=>root.render(<KaiserCommsMission plan={plan} voiceAllowed reduced onSolve={vi.fn()}/>));
    expect(host.querySelector('h2')?.textContent).toBe('やりとり');
    const listen=host.querySelector('.lesson-listen');
    expect(listen?.getAttribute('aria-label')).toBe('もういちど きく');
    expect(listen?.textContent).toBe(listen?.getAttribute('aria-label'));
  } finally {act(()=>root.unmount());vi.unstubAllGlobals();}
});

it('shows the caregiver cue when a replay fails after the first successful playback',async()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  const host=document.createElement('div');
  const root=createRoot(host);
  const play=vi.mocked(sound.playStory);
  play.mockResolvedValueOnce(true).mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  try {
    const plan:KotobaPlan={kind:'kotoba',domain:'listen',stage:0,item:0,order:[0,1]};
    await act(async()=>root.render(<KaiserCommsMission plan={plan} voiceAllowed reduced onSolve={vi.fn()}/>));
    const listen=host.querySelector<HTMLButtonElement>('.lesson-listen')!;
    expect(host.querySelector('.caregiver-cue')).toBeNull();
    await act(async()=>listen.click());
    expect(host.querySelector('.caregiver-cue')?.textContent).toContain('おうちのひと');
    await act(async()=>listen.click());
    expect(host.querySelector('.caregiver-cue')).toBeNull();
  } finally {act(()=>root.unmount());vi.unstubAllGlobals();}
});
