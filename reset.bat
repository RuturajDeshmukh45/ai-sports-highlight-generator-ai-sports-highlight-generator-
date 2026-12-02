@echo off
rem AI Sports Highlight Generator - empty the database and restart (Windows).
rem Put this file next to README.md. Options: -y  --no-backup  --keep-modules  --no-start
where node >nul 2>nul || (echo Node.js is not installed. Get the LTS version from https://nodejs.org & pause & exit /b 1)
node -e "const s=require('fs').readFileSync(process.argv[1],'utf8');eval(s.slice(s.lastIndexOf('//NODE')))" "%~f0" %*
set "code=%errorlevel%"
pause
exit /b %code%

//NODE
const fs = require('fs');
const path = require('path');
const { execSync, spawn } = require('child_process');
const { createRequire } = require('module');

const root = path.dirname(process.argv[1]);
const args = process.argv.slice(2);
const backend = path.join(root, 'backend');
const frontend = path.join(root, 'frontend');
const dbDir = path.join(backend, 'database');
const dbFile = path.join(dbDir, 'sports_highlights.db');
const step = (t) => console.log('\n==> ' + t);
const run = (cmd, cwd) => execSync(cmd, { cwd, stdio: 'inherit' });
const read = (cmd) => { try { return execSync(cmd, { encoding: 'utf8' }); } catch { return ''; } };
const remove = (p) => fs.rmSync(p, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });

function stopServers() {
  if (process.platform !== 'win32') return;
  const pids = new Set();
  for (const line of read('netstat -ano -p TCP').split('\n').concat(read('netstat -ano -p TCPv6').split('\n'))) {
    const c = line.trim().split(/\s+/);
    // listening sockets have a remote address ending in :0
    if (c.length === 5 && /:(5000|3000)$/.test(c[1]) && /:0$/.test(c[2])) pids.add(c[4]);
  }
  for (const pid of pids) {
    if (/node\.exe/i.test(read(`tasklist /FI "PID eq ${pid}" /NH`))) {
      console.log('  Stopping Node process ' + pid);
      read(`taskkill /F /T /PID ${pid}`);
    } else {
      console.log(`  Process ${pid} is using port 5000 or 3000 but is not Node; leaving it alone.`);
    }
  }
}

async function emptyDatabase() {
  const sqlite3 = createRequire(path.join(backend, 'package.json'))('sqlite3');
  const db = new sqlite3.Database(dbFile);
  const all = (sql) => new Promise((ok, no) => db.all(sql, (e, r) => (e ? no(e) : ok(r))));
  await all('PRAGMA busy_timeout = 5000');
  await all('PRAGMA foreign_keys = OFF');
  const tables = await all("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'");
  await all('BEGIN');
  for (const { name } of tables) {
    await all(`DELETE FROM "${name.replace(/"/g, '""')}"`);
    console.log('  Emptied table: ' + name);
  }
  if ((await all("SELECT 1 FROM sqlite_master WHERE name='sqlite_sequence'")).length) {
    await all('DELETE FROM sqlite_sequence');
  }
  await all('COMMIT');
  await all('VACUUM');
  await new Promise((ok, no) => db.close((e) => (e ? no(e) : ok())));
}

async function main() {
  for (const d of [backend, frontend]) {
    if (!fs.existsSync(path.join(d, 'package.json'))) {
      throw new Error('Put reset.bat in the project root (the folder containing backend and frontend).');
    }
  }
  console.log('This will PERMANENTLY EMPTY the database (all videos and highlights).');
  if (!args.includes('-y')) {
    const rl = require('readline').createInterface({ input: process.stdin, output: process.stdout });
    const answer = await new Promise((ok) => rl.question("Type 'yes' to continue: ", ok));
    rl.close();
    if (answer.trim().toLowerCase() !== 'yes') return console.log('Cancelled. Nothing was changed.');
  }

  step('1/6 Stopping running servers');
  stopServers();

  step('2/6 Backing up the database');
  if (!args.includes('--no-backup') && fs.existsSync(dbFile)) {
    const dest = path.join(root, 'db-backups', new Date().toISOString().replace(/[:.]/g, '-'));
    fs.mkdirSync(dest, { recursive: true });
    for (const f of fs.readdirSync(dbDir).filter((n) => n.startsWith('sports_highlights.db'))) {
      fs.copyFileSync(path.join(dbDir, f), path.join(dest, f));
    }
    console.log('  Saved to ' + dest);
  } else console.log('  Skipped.');

  step('3/6 Removing build output and caches');
  remove(path.join(frontend, 'dist'));
  remove(path.join(frontend, 'node_modules', '.vite'));
  const clearPyCache = (dir) => {
    if (!fs.existsSync(dir)) return;
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!e.isDirectory()) continue;
      const p = path.join(dir, e.name);
      if (e.name === '__pycache__') remove(p); else clearPyCache(p);
    }
  };
  clearPyCache(path.join(root, 'ai-engine'));
  if (!args.includes('--keep-modules')) {
    remove(path.join(backend, 'node_modules'));
    remove(path.join(frontend, 'node_modules'));
  }

  step('4/6 Installing dependencies');
  const env = path.join(backend, '.env');
  if (!fs.existsSync(env) && fs.existsSync(env + '.example')) fs.copyFileSync(env + '.example', env);
  run('npm install', backend);
  run('npm install', frontend);

  step('5/6 Emptying the database');
  if (fs.existsSync(dbFile)) await emptyDatabase();
  run(`node -e "require('./database/db').dbReady.then(()=>process.exit(0)).catch((e)=>{console.error(e);process.exit(1)})"`, backend);
  console.log('  Database ready.');

  if (args.includes('--no-start')) return step('Done (servers not started)');

  step('6/6 Starting the application');
  if (process.platform !== 'win32') return console.log('  Automatic start works on Windows only.');
  for (const [title, cwd] of [['Backend', backend], ['Frontend', frontend]]) {
    spawn(`start "${title}" cmd /k npm run dev`, { cwd, shell: true, stdio: 'ignore' });
  }
  console.log('Two new windows opened. Then visit http://localhost:3000');
}

main().catch((e) => { console.error('\nFAILED: ' + e.message); process.exitCode = 1; });
