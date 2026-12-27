import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';

// Load local environment variables only when .env.local exists.
// On Render, use environment variables configured in the dashboard.
const envArgs = existsSync('.env.local')
  ? ['--env-file=.env.local']
  : [];

// Start the FX-Port API internally.
const api = spawn(
  process.execPath,
  [...envArgs, 'server.mjs'],
  { stdio: 'inherit' }
);

// Serve the production build using Render's assigned port.
const web = spawn(
  process.execPath,
  [
    'node_modules/vite/bin/vite.js',
    'preview',
    '--host', '0.0.0.0',
    '--port', process.env.PORT || '10000',
    '--strictPort'
  ],
  { stdio: 'inherit' }
);

let stopping = false;

function stop(code = 0) {
  if (stopping) return;
  stopping = true;

  api.kill();
  web.kill();

  process.exitCode = code;
}

for (const child of [api, web]) {
  child.on('error', (error) => {
    console.error(`Could not start AeroZest: ${error.message}`);
    stop(1);
  });

  child.on('exit', (code) => {
    if (!stopping) stop(code ?? 1);
  });
}

process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));
