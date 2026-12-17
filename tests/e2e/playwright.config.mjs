// Uçtan uca test ayarı: site, depo kökünden sunulur (../content/ klasörünü okur)
import { defineConfig, devices } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const PORT = 8123; // "npm run dev" ile çakışmasın diye ayrı port

export default defineConfig({
  testDir: '.',
  timeout: 120_000,
  forbidOnly: !!process.env.CI,
  reporter: 'list',
  use: { ...devices['Desktop Chrome'], baseURL: `http://localhost:${PORT}`, trace: 'retain-on-failure' },
  webServer: {
    command: `python3 -m http.server ${PORT}`,
    cwd: fileURLToPath(new URL('../..', import.meta.url)),
    url: `http://localhost:${PORT}/site/`,
    reuseExistingServer: false,
    stderr: 'ignore',
  },
});
