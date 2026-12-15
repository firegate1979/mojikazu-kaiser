import { defineConfig, devices } from '@playwright/test';

const layouts = [
  { name: '390x844', viewport: { width: 390, height: 844 }, device: devices['iPhone 13'] },
  { name: '375x667', viewport: { width: 375, height: 667 }, device: devices['iPhone SE'] },
  { name: '375x560', viewport: { width: 375, height: 560 }, device: devices['iPhone SE'] },
  { name: '844x390', viewport: { width: 844, height: 390 }, device: devices['iPhone 13 landscape'] },
  { name: '667x375', viewport: { width: 667, height: 375 }, device: devices['iPhone SE landscape'] },
  { name: '844x320', viewport: { width: 844, height: 320 }, device: devices['iPhone 13 landscape'] },
  { name: '1024x768', viewport: { width: 1024, height: 768 }, device: devices['iPad Mini landscape'] },
] as const;
export default defineConfig({
  testDir: './browser-tests',
  workers: 1,
  timeout: 65000,
  use: { baseURL: 'http://127.0.0.1:4173/', screenshot: 'only-on-failure', actionTimeout: 10000 },
  projects: (['chromium','webkit'] as const).flatMap(browserName =>
    layouts.map(({ name, viewport, device }) => ({
      name: `${browserName}-${name}`,
      use: {
        ...device, browserName, viewport, screen: viewport,
        ...(browserName === 'chromium' && !process.env.CI && process.platform === 'win32'
          ? { launchOptions: { args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] } }
          : {}),
      },
    }))),
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --strictPort',
    url: 'http://127.0.0.1:4173/',
    reuseExistingServer: !process.env.CI,
  },
});
