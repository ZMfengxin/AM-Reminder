import { spawn } from 'node:child_process';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

function run(cmd, args, extraEnv = {}) {
  return spawn(cmd, args, {
    cwd: rootDir,
    stdio: 'inherit',
    shell: process.platform === 'win32',
    env: { ...process.env, ...extraEnv },
  });
}

function waitForPort(port, host = '127.0.0.1', timeoutMs = 20000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const attempt = () => {
      const socket = net.createConnection({ port, host });
      socket.once('connect', () => {
        socket.destroy();
        resolve();
      });
      socket.once('error', () => {
        socket.destroy();
        if (Date.now() - start > timeoutMs) {
          reject(new Error(`Timed out waiting for port ${port}`));
        } else {
          setTimeout(attempt, 200);
        }
      });
    };
    attempt();
  });
}

async function main() {
  const tsc = run('npx', ['tsc', '-p', 'tsconfig.electron.json']);
  await new Promise((resolve, reject) => {
    tsc.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`tsc exited ${code}`))));
  });

  const viteProc = run('npx', ['vite', '--port', '5173', '--strictPort']);
  await waitForPort(5173);

  const electronProc = run('npx', ['electron', '.'], {
    VITE_DEV_SERVER_URL: 'http://127.0.0.1:5173',
  });

  const shutdown = () => {
    viteProc.kill();
    electronProc.kill();
    process.exit(0);
  };

  electronProc.on('exit', () => {
    viteProc.kill();
    process.exit(0);
  });

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
