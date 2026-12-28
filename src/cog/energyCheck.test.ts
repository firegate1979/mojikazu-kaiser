import {describe,expect,it} from 'vitest';
import {newPilotSave} from '../game/pilotProfiles';
import {energyCheckOffer} from './energyCheck';
import {firstTask,harderOrEasier,heldOutTask,reportItem} from './heldOut';
import {cogForms} from './protocol';

const when=(day:number,time:string)=>Date.parse('2028-04-'+String(day).padStart(2,'0')+'T'+time+'+09:00');

describe('energy check invitation',()=>{
  it('uses JST, a completed run or ten answers, and a per-slot 14-day interval',()=>{
    const ao={...newPilotSave('ao'),plays:1};
    const riku={...newPilotSave('riku'),giantEnergy:{charge:10,bonus:0,used:0},energyCheckV1:{day:'2028-04-01',cycle:1}};
    expect(energyCheckOffer(ao,undefined,when(15,'05:59'))).toBeUndefined();
    expect(energyCheckOffer(ao,undefined,when(15,'06:00'))).toBe('A');
    expect(energyCheckOffer(ao,undefined,when(15,'19:29'))).toBe('A');
    expect(energyCheckOffer(ao,undefined,when(15,'19:30'))).toBeUndefined();
    expect(energyCheckOffer(ao,'2028-04-15',when(15,'10:00'))).toBeUndefined();
    expect(energyCheckOffer(riku,undefined,when(14,'10:00'))).toBeUndefined();
    expect(energyCheckOffer(riku,undefined,when(15,'10:00'))).toBe('B');
    expect(energyCheckOffer(newPilotSave('riku'),undefined,when(15,'10:00'))).toBeUndefined();
    expect(energyCheckOffer({...newPilotSave('riku'),totalTests:10},undefined,when(15,'10:00'))).toBeUndefined();
  });
  it('branches to spans of four and five and substitutes visuals for sound',()=>{
    const settings={memory:1,rule:1,space:1,number:1,sound:1};
    let task=firstTask('A','memory',settings,false);
    for(const id of ['mem2','mem3','mem4','mem5']){
      expect(task.key).toBe(id);
      const follow=harderOrEasier('A',task,true,0);
      if(follow)task=follow;
    }
    expect(harderOrEasier('A',task,true,0)).toBeUndefined();
    expect(harderOrEasier('A',heldOutTask('A','mem3'),false,0)).toBeUndefined();
    expect(firstTask('B','sound',settings,false).key).toBe('visual1');
    expect(reportItem('B',firstTask('B','sound',settings,false),true).domain).toBe('Gv');
  });
  it('gives each form distinguishable options and one correct answer',()=>{
    for(const form of cogForms)for(const key of ['rule1','rule2','space1','space2','number1','number2','sound1','sound2','visual1','visual2'] as const){
      const task=heldOutTask(form,key);
      if(task.kind!=='choice')throw Error('expected choices');
      const visible=task.choices.map(a=>typeof a==='string'?a:JSON.stringify('cells' in a?a.cells:a.stacks));
      expect(new Set(visible).size,form+'.'+key).toBe(visible.length);
    }
  });
});
