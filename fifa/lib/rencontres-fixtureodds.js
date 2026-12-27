'use strict';
const { identifierFifaEsport } = require('./classifier-fifa-esport');
const diagnostic = require('./diagnostic-fixtureodds');
function normaliserFixture(f, ligue, maintenant = Date.now()) {
  if (!f || !ligue || !f.id || !f.home || !f.away) return null;
  const horodatage = Date.parse(f.startsAt);
  if (!Number.isFinite(horodatage) || horodatage <= maintenant) return null;

  const identification = identifierFifaEsport({ league: ligue.name });
  const categorie = identification.reconnu
    ? identification.categorie
    : (/\\bvolta\\b/i.test(String(ligue.name || '')) ? 'VOLTA' : null);

  // La couverture FixtureOdds contient aussi des sports non FIFA :
  // seuls les championnats explicitement reconnus FIFA/EA FC/VOLTA sont conservés.
  if (!categorie) return null;

  return {
    id: String(f.id),
    domicile: String(f.home),
    exterieur: String(f.away),
    championnat: String(ligue.name || ''),
    categorie,
    format: identification.reconnu ? identification.format : null,
    date: new Date(horodatage).toISOString(),
    source: 'FixtureOdds / 1xBet',
    statut: 'AVANT_MATCH'
  };
}

async function lireRencontres() {
  const couverture = await diagnostic();
  const rencontres = [], erreurs = [];
  const ligues = couverture.ligues.filter(l => l.id && Number(l.upcomingFixtures) > 0);
  const uniques = new Map();
  // Parcourir toutes les ligues annoncées, avec au plus trois requêtes simultanées.
  let index = 0;
  async function travailleur() {
    while (index < ligues.length) {
      const ligue = ligues[index++];
      try {
        const r = await fetch('https://fixtureodds.com/api/coverage/1xbet/leagues/' + encodeURIComponent(ligue.id),
          { signal: AbortSignal.timeout(12000) });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const data = await r.json();
        if (!Array.isArray(data.fixtures)) throw new Error('Format de rencontres non reconnu');
        for (const f of data.fixtures) {
          const rencontre = normaliserFixture(f, ligue);
          if (rencontre) uniques.set(rencontre.id, rencontre);
        }
      } catch (e) { erreurs.push({ ligue: ligue.name, erreur: e.message }); }
    }
  }
  await Promise.all(Array.from({length: Math.min(3, ligues.length)}, travailleur));
  rencontres.push(...uniques.values());
  rencontres.sort((a,b) => Date.parse(a.date) - Date.parse(b.date));
  return { rencontres, erreurs, liguesNonParcourues: 0, liguesInspectees: ligues.length,
    dateSource: couverture.dateSource, remarque: 'Avant-match uniquement ; aucun score final fourni.' };
}
module.exports = lireRencontres;
module.exports.normaliserFixture = normaliserFixture;
