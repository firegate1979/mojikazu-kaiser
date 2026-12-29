import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {expect,test,type TestInfo} from '@playwright/test';
import {quantityLines} from '../src/audio/lines';
import {voiceIds} from '../src/audio/voice';
import {newSpatialExercise,spatialQuestionFor} from '../src/game/spatialPractice';
import {newFoundation} from '../src/learning/foundation';
import {kanaStart} from '../src/learning/kanaFoundation';
import {readLearningEngine} from '../src/learning/learningEngine';
import {empty,home,prepare,screen,stored} from './tier1';

const screenshot=(name:string,info:TestInfo)=>process.env.MOJIKAZU_V126_SCREENSHOTS
  ? join(process.env.MOJIKAZU_V126_SCREENSHOTS,'mojikazu-v126-'+name+'.png')
  : info.outputPath('mojikazu-v126-'+name+'.png');

test('kana foundation keeps a saved R2 at R1 and starts listening at L1',async({page},info)=>{
  const reading={stage:1,count:0,window:[]};
  const errors=await prepare(page,{...empty('ao'),
    foundationV1:{...newFoundation('ao'),kanaProgress:{...kanaStart,letters:{あ:{level:8},お:{level:8},い:{level:2}}}},
    learningEngineV1:readLearningEngine({v:1,owner:'ao',skills:{word:{recommended:4,autoInitialized:true}}}),
    kotobaV1:{v:1,domains:{reading}},
  },false);
  await home(page).locator('.menu-grid .tap').filter({hasText:/もじ$/u}).tap();
  const letters=screen(page,'letters');
  await letters.getByText(/ことばよみ/).tap();
  const panel=page.locator('[data-kotoba-stage=R1]');
  await expect(panel).toBeInViewport({ratio:.95});
  const pictures=panel.locator('[data-picture]');
  await expect(pictures).toHaveCount(3);
  await expect(pictures.first()).toBeDisabled();
  const tiles=panel.locator('[data-letter-index]');
  const word=(await tiles.allTextContents()).join('');
  const words=['いぬ','いす','いし','かさ','かめ','かに','くま','ねこ','つき','きつね','さかな','くるま'];
  const answer=panel.locator(`[data-picture="${words.indexOf(word)}"]`);
  for(const tile of await tiles.all())await tile.tap();
  await expect(answer).toBeEnabled();
  await page.screenshot({path:screenshot('ao-r1-clamp',info),scale:'css'});
  await answer.tap();
  await expect(screen(page,'kotoba-practice').getByRole('img',{name:'2 / 5'})).toBeVisible();
  expect((await stored(page))?.kotobaV1?.domains.reading).toEqual(reading);
  await page.locator('.topbar .back').tap();
  await letters.getByText(/カイザーつうしん/).tap();
  await expect(page.locator('[data-kotoba-stage=L1]')).toBeVisible();
  expect(errors).toEqual([]);
});

test('cargo plays the correct number and then the praise clip with the 3D renderer active',async({page},info)=>{
  test.skip(info.project.name!=='chromium-390x844','D3D11 Chromium screenshot layout');
  const cargo=newSpatialExercise('cargo',undefined,4,4,()=>0);
  const q=spatialQuestionFor('cargo',cargo);
  if(q.kind!=='cargo')throw Error('Missing cargo fixture');
  const count=q.choices[q.answer];
  const files=[quantityLines.name(count),q.win].map(text=>
    readFileSync('public/voices/'+voiceIds(text)![0]+'.mp3').toString('base64'));
  await page.addInitScript(files=>{
    const decoded=new WeakMap<AudioBuffer,number>();
    const clips:{id:number;at:number;duration:number;ended:boolean}[]=[];
    Object.assign(window,{cargoClips:clips});
    const decode=BaseAudioContext.prototype.decodeAudioData;
    BaseAudioContext.prototype.decodeAudioData=function(this:BaseAudioContext,bytes:ArrayBuffer,...args:unknown[]){
      const id=bytes.byteLength<100000 ? files.indexOf(btoa(String.fromCharCode(...new Uint8Array(bytes)))) : -1;
      const result=Reflect.apply(decode,this,[bytes,...args]) as Promise<AudioBuffer>;
      if(id>=0)void result.then(buffer=>decoded.set(buffer,id));
      return result;
    } as typeof decode;
    const start=AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start=function(this:AudioBufferSourceNode,...args:number[]){
      const id=this.buffer && decoded.get(this.buffer);
      if(id!=null){
        const clip={id,at:args[0],duration:args[2],ended:false};
        clips.push(clip);
        this.addEventListener('ended',()=>{clip.ended=this.context.currentTime>=clip.at+clip.duration;},{once:true});
      }
      return Reflect.apply(start,this,args);
    } as typeof start;
  },files);
  const errors=await prepare(page,{...empty('ao'),sound:true,voice:true,
    progressSettings:{preset:'auto',perTheme:{cargo:4}},spatialExercises:{cargo}},false);
  await home(page).locator('.brain-link').tap();
  await screen(page,'brain').locator('[data-spatial-launch=cargo]').tap();
  const panel=page.locator('[data-spatial-kind=cargo]');
  const art=panel.locator('[data-spatial-presentation]');
  await expect(page.locator('[data-answer-scaffold]')).toHaveAttribute('data-phase','ready');
  await expect(art).toHaveAttribute('data-spatial-renderer','3d',{timeout:24000});
  await expect(art).toBeInViewport({ratio:.95});
  if(process.platform==='win32'){
    const renderer=await art.locator('canvas').evaluate((canvas:HTMLCanvasElement)=>{
      const gl=canvas.getContext('webgl2')!;
      return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')!.UNMASKED_RENDERER_WEBGL);
    });
    expect(renderer).toMatch(/D3D11|Direct3D11/i);
    console.log('Active WebGL2 renderer:',renderer);
  }
  const option=panel.locator(`[data-cargo-count="${count}"]`);
  await expect(option).toBeInViewport();
  await option.tap();
  await expect(panel.locator('.spatial-feedback')).toContainText(count+' こ！');
  await page.screenshot({path:screenshot('cargo-voice',info),scale:'css'});
  const clips=()=>page.evaluate(()=>Reflect.get(window,'cargoClips') as {id:number;at:number;duration:number;ended:boolean}[]);
  await expect.poll(async()=>(await clips()).filter(c=>c.ended).map(c=>c.id)).toEqual([0,1]);
  const [name,praise]=await clips();
  expect(praise.at).toBeGreaterThanOrEqual(name.at+name.duration);
  expect(errors).toEqual([]);
});
