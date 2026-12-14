import { test, expect } from '@playwright/test';
import { build } from 'esbuild';

// Exercise each recipe alone so background music cannot hide a silent effect.
test('all effect recipes produce finite audio in Chromium', async ({ page }, info) => {
  test.skip(info.project.name !== 'chromium-390x844');
  const bundle = await build({
    stdin: {
      contents: `
        import { createSynth } from './src/audio/instruments';
        import { recipes } from './src/audio/sfx';
        window.renderEffects = async () => {
          function setup() {
            const ctx = new OfflineAudioContext(2, 96000, 48000);
            const synth = createSynth(ctx);
            const sfx = synth.G();
            const revIn = synth.G(.3);
            revIn.connect(sfx);
            sfx.connect(ctx.destination);
            return { ctx, fx: recipes(synth, { SX: {reg:new Set()}, sfx, revIn }) };
          }
          const levels = {};
          for (const key of Object.keys(setup().fx)) {
            const { ctx, fx } = setup();
            if (['chargeUp','coreOn','weapon'].includes(key)) fx[key](0,1);
            else fx[key](0);
            const data = await ctx.startRendering();
            let sum = 0;
            for (let c = 0; c < data.numberOfChannels; c++)
              for (const x of data.getChannelData(c)) sum += x*x;
            levels[key] = Math.sqrt(sum/(data.length*data.numberOfChannels));
          }
          return levels;
        };
      `,
      resolveDir: process.cwd(),
    },
    bundle:true, write:false,
  });
  await page.addScriptTag({ content:bundle.outputFiles[0].text });
  const levels: Record<string,number> = await page.evaluate(() => Reflect.get(window,'renderEffects')());
  console.log('Rendered effect recipes', Object.keys(levels).length, 'minimum RMS', Math.min(...Object.values(levels)));
  expect(Object.keys(levels).length).toBeGreaterThanOrEqual(39);
  for (const [name,rms] of Object.entries(levels)) {
    expect(Number.isFinite(rms),name).toBe(true);
    expect(rms,name).toBeGreaterThan(0.00001);
  }
});
