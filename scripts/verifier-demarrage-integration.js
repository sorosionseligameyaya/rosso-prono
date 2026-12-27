'use strict';
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');

const port = 19000 + (process.pid % 1000);
const base = 'http://127.0.0.1:' + port;
let sortie = '';
const child = spawn(process.execPath, ['serveur.js'], {
  cwd: process.cwd(),
  env: { ...process.env, PORT: String(port), DATABASE_URL: '', FIFA_DATABASE_URL: '', FOOTBALL_DATA_TOKEN: '' },
  stdio: ['ignore', 'pipe', 'pipe']
});
child.stdout.on('data', data => { sortie += data.toString(); });
child.stderr.on('data', data => { sortie += data.toString(); });
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

async function attendreServeur() {
  let derniereErreur;
  for (let i = 0; i < 30; i++) {
    if (child.exitCode !== null) throw new Error('Le serveur ROSSO s’est arrêté au démarrage (code ' + child.exitCode + ').\n' + sortie);
    try {
      const response = await fetch(base + '/sante', { signal: AbortSignal.timeout(1000) });
      if (response.ok) return;
    } catch (error) { derniereErreur = error; }
    await pause(250);
  }
  throw new Error('Délai dépassé au démarrage de ROSSO PRONO.\n' + sortie + (derniereErreur ? '\n' + derniereErreur.message : ''));
}

async function main() {
  try {
    await attendreServeur();
    const sante = await fetch(base + '/sante');
    const santeData = await sante.json();
    assert.equal(sante.status, 200);
    assert.equal(santeData.succes, true);

    const response = await fetch(base + '/api/fifa/categories');
    const data = await response.json();
    assert.equal(response.status, 200);
    assert.equal(data.succes, true);
    assert.ok(data.categories.includes('FC 26'));
    assert.ok(data.categories.includes('VOLTA'));

    console.log('Démarrage ROSSO + route FIFA : endpoints /sante et /api/fifa/categories OK.');
  } finally {
    child.kill('SIGTERM');
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
