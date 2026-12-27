import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { defineConfig } from '@playwright/test';

/** An older cached browser build, used only when the one this Playwright expects is not installed. */
function cached(rel: string) {
  const path = join(homedir(), 'Library/Caches/ms-playwright', rel);
  return process.env.CASCO_CACHED_BROWSERS !== '0' && existsSync(path) ? { executablePath: path } : {};
}

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 1_500_000,
  // every test opens its own page, so tests in one file can run side by side; CI machines are small
  fullyParallel: true,
  workers: process.env.CI ? 1 : 5,
  use: { baseURL: 'http://localhost:8798/', deviceScaleFactor: 2, isMobile: true, hasTouch: true, actionTimeout: 60_000 },
  webServer: { command: 'npx vite build && npx vite preview --port 8798 --strictPort', url: 'http://localhost:8798/', reuseExistingServer: false, timeout: 120_000 },
  projects: [
    { name: 'webkit-393', use: { browserName: 'webkit', viewport: { width: 393, height: 852 }, launchOptions: cached('webkit-2359/pw_run.sh') } },
    { name: 'chromium-375', use: { browserName: 'chromium', viewport: { width: 375, height: 667 }, launchOptions: cached('chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell') } },
  ],
});
