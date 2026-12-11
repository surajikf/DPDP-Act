import { chromium } from 'playwright-core';
import { startProxy } from './netguard.js';

// One browser is shared by all scans and reports, because starting and stopping
// it can be very slow. Each job gets its own isolated context.
let shared;

// Serverless hosts (Vercel, AWS Lambda) have no Chrome installed, so a compact build
// that ships inside the function is used there.
export const serverless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) && !process.env.BROWSER_PATH;

async function launchServerless(options) {
  const { default: compact } = await import('@sparticuz/chromium');
  compact.setGraphicsMode = false; // no GPU work needed; starts faster
  return chromium.launch({
    ...options,
    executablePath: await compact.executablePath(),
    args: [...compact.args, ...(options.args || [])],
    headless: true,
  });
}

// Uses an installed Chrome or Edge. Set BROWSER_PATH on a server to point elsewhere.
async function launch(options) {
  if (serverless) return launchServerless(options);
  const attempts = process.env.BROWSER_PATH
    ? [{ executablePath: process.env.BROWSER_PATH }]
    : [{ channel: 'chrome' }, { channel: 'msedge' }, {}];
  let lastError;
  for (const attempt of attempts) {
    try {
      return await chromium.launch({ ...options, ...attempt });
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}

async function start() {
  const proxy = await startProxy();
  try {
    const browser = await launch({
      proxy: { server: proxy.url, bypass: '<-loopback>' },
      args: ['--disable-quic', '--force-webrtc-ip-handling-policy=disable_non_proxied_udp'],
    });
    return { browser, proxy };
  } catch (error) {
    await proxy.close();
    throw error;
  }
}

export async function newContext(options) {
  let current = shared;
  if (!current) {
    current = shared = start();
    current.catch(() => { if (shared === current) shared = undefined; });
  }
  const { browser, proxy } = await current;
  if (browser.isConnected()) return browser.newContext(options);
  if (shared === current) {
    shared = undefined;
    await proxy.close();
  }
  return newContext(options);
}

// Only needed by scripts and tests that must exit.
export async function closeBrowser() {
  const current = shared;
  shared = undefined;
  if (!current) return;
  const { browser, proxy } = await current;
  await browser.close();
  await proxy.close();
}
