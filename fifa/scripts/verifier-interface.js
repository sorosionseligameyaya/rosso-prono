const fs = require('node:fs');
const vm = require('node:vm');

const html = fs.readFileSync('public/fifa.html', 'utf8');
const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)];

if (scripts.length === 0) {
  throw new Error('Aucun script intégré trouvé dans public/fifa.html.');
}

let erreurs = 0;

scripts.forEach((match, index) => {
  const code = match[1].trim();
  if (!code) return;

  try {
    new vm.Script(code, { filename: 'public/fifa.html:inline-script-' + (index + 1) });
    process.stdout.write('OK — script intégré ' + (index + 1) + '\n');
  } catch (error) {
    erreurs++;
    process.stderr.write('ERREUR — script intégré ' + (index + 1) + ' : ' + error.message + '\n');
  }
});

if (erreurs > 0) {
  process.exitCode = 1;
} else {
  process.stdout.write('Vérification syntaxique de l’interface terminée.\n');
}


if (html.includes('href="/api/fifa/diagnostic-oddsrelay-devis"')) {
  throw new Error('Le diagnostic fournisseur protégé ne doit pas rester exposé comme lien public.');
}
if (!html.includes('id="fifa-admin-token"') || !html.includes("'Authorization': 'Bearer '")) {
  throw new Error('Le formulaire administrateur doit transmettre le jeton sans l’exposer dans une URL.');
}


const debutFusion = html.indexOf('  function fusionnerRencontresFifa(');
const finFusion = html.indexOf('\n\n  async function chargerDonnees', debutFusion);
if (debutFusion < 0 || finFusion < 0) {
  throw new Error('Fonction de fusion des rencontres introuvable.');
}
const sourceFusion = html.slice(debutFusion, finFusion);
const exemplesPrincipaux = [{
  id: 'pulse-1', domicile: 'Team A', exterieur: 'Team B',
  categorie: 'FC 26', championnat: 'FC 26 Rush',
  date: '2026-12-28T10:00:00.000Z', source: 'PulseScore'
}];
const exemplesFixture = [
  {
    id: 'fixture-duplicate', domicile: 'Team A', exterieur: 'Team B',
    categorie: 'FC 26', championnat: 'FC 26 Rush',
    date: '2026-12-28T10:00:00.000Z', source: 'FixtureOdds / 1xBet'
  },
  {
    id: 'fixture-2', domicile: 'Team C', exterieur: 'Team D',
    categorie: 'VOLTA', championnat: 'Champions Volta League',
    date: '2026-12-28T11:00:00.000Z', source: 'FixtureOdds / 1xBet'
  },
  { id: 'fixture-invalide', domicile: 'Team E', exterieur: '' }
];
const contexteFusion = {};
vm.runInNewContext(
  sourceFusion + '\nresultatFusion = fusionnerRencontresFifa(' +
  JSON.stringify(exemplesPrincipaux) + ',' + JSON.stringify(exemplesFixture) + ');',
  contexteFusion
);
const rencontresFusionnees = JSON.parse(JSON.stringify(contexteFusion.resultatFusion));
if (rencontresFusionnees.length !== 2 ||
    rencontresFusionnees[0].id !== 'pulse-1' ||
    rencontresFusionnees[1].id !== 'fixture-2' ||
    rencontresFusionnees[1].categorie !== 'VOLTA') {
  throw new Error('La fusion doit conserver les rencontres distinctes et écarter les doublons/entrées invalides.');
}

if (!html.includes("fetch('/api/fifa/rencontres-fixtureodds')") ||
    !html.includes('const matchsFixture =') ||
    !html.includes('const contextesVus = new Set()')) {
  throw new Error('Les rencontres FixtureOdds doivent rejoindre la liste FIFA principale avec dédoublonnage.');
}
if (html.includes('id="fixture-public"')) {
  throw new Error('Une deuxième liste FixtureOdds séparée ne doit pas subsister dans la page.');
}
if (!html.includes('await chargerStatut();\n  await chargerDonnees();')) {
  throw new Error('Le résumé combiné des sources doit rester visible après le chargement initial.');
}
