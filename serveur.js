
'use strict';

const express = require('express');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 10000;
const API_BASE = 'https://api.football-data.org/v4';
const FOOTBALL_DATA_TOKEN = process.env.FOOTBALL_DATA_TOKEN;

app.use(cors());
app.use(express.json({ limit: '100kb' }));
app.use(express.static(path.join(__dirname, 'public')));

const cache = new Map();
const CACHE_MATCHS_MS = 5 * 60 * 1000;
const CACHE_FORME_MS = 15 * 60 * 1000;

function cacheLire(cle) {
  const entree = cache.get(cle);

  if (!entree || Date.now() - entree.date > entree.duree) {
    cache.delete(cle);
    return null;
  }

  return entree.valeur;
}

function cacheEcrire(cle, valeur, duree) {
  cache.set(cle, { valeur, date: Date.now(), duree });
  return valeur;
}

async function footballData(route) {
  if (!FOOTBALL_DATA_TOKEN) {
    const erreur = new Error(
      'La variable FOOTBALL_DATA_TOKEN manque dans Render.'
    );
    erreur.status = 503;
    throw erreur;
  }

  const response = await fetch(API_BASE + route, {
    headers: { 'X-Auth-Token': FOOTBALL_DATA_TOKEN }
  });

  if (!response.ok) {
    let message = `Erreur du fournisseur football (${response.status}).`;

    if (response.status === 400) message = 'Requête football invalide.';
    if (response.status === 403) message = 'Accès refusé. Vérifie ta clé API.';
    if (response.status === 404) message = 'Données football introuvables.';
    if (response.status === 429) message = 'Limite de requêtes API atteinte.';

    const erreur = new Error(message);
    erreur.status = response.status;
    throw erreur;
  }

  return response.json();
}

function dateISO(date) {
  return date.toISOString().slice(0, 10);
}

function normaliserMatch(m) {
  return {
    id: m.id,
    domicile: m.homeTeam?.name || 'Équipe domicile',
    exterieur: m.awayTeam?.name || 'Équipe extérieure',
    id_domicile: m.homeTeam?.id || null,
    id_exterieur: m.awayTeam?.id || null,
    logo_domicile: m.homeTeam?.crest || null,
    logo_exterieur: m.awayTeam?.crest || null,
    competition: m.competition?.name || 'Football',
    date: m.utcDate || null,
    statut: m.status || 'SCHEDULED',
    score_domicile: m.score?.fullTime?.home ?? null,
    score_exterieur: m.score?.fullTime?.away ?? null
  };
}

async function obtenirMatchs() {
  const cached = cacheLire('matchs');
  if (cached) return cached;

  const debut = new Date();
  const fin = new Date(debut.getTime() + 7 * 24 * 60 * 60 * 1000);

  const debutISO = dateISO(debut);
  const finISO = dateISO(fin);

  const data = await footballData(
    `/matches?dateFrom=${debutISO}&dateTo=${finISO}`
  );

  const matchs = (data.matches || [])
    .filter(m => m.homeTeam?.id && m.awayTeam?.id)
    .sort((a, b) => new Date(a.utcDate) - new Date(b.utcDate))
    .map(normaliserMatch);

  return cacheEcrire('matchs', {
    periode: { debut: debutISO, fin: finISO },
    matchs
  }, CACHE_MATCHS_MS);
}

async function obtenirForme(teamId) {
  const cle = `forme-${teamId}`;
  const cached = cacheLire(cle);

  if (cached) return cached;

  const data = await footballData(
    `/teams/${teamId}/matches?status=FINISHED&limit=10`
  );

  const termines = (data.matches || [])
    .filter(m =>
      m.status === 'FINISHED' &&
      m.score?.fullTime?.home != null &&
      m.score?.fullTime?.away != null
    )
    .sort((a, b) => new Date(b.utcDate) - new Date(a.utcDate))
    .slice(0, 5);

  const resultats = termines.map(m => {
    const estDomicile = m.homeTeam.id === Number(teamId);

    const butsMarques = estDomicile
      ? m.score.fullTime.home
      : m.score.fullTime.away;

    const butsEncaisses = estDomicile
      ? m.score.fullTime.away
      : m.score.fullTime.home;

    let resultat = 'N';

    if (butsMarques > butsEncaisses) resultat = 'V';
    if (butsMarques < butsEncaisses) resultat = 'D';

    return { resultat, butsMarques, butsEncaisses };
  });

  const forme = {
    matchs_joues: resultats.length,
    victoires: resultats.filter(m => m.resultat === 'V').length,
    nuls: resultats.filter(m => m.resultat === 'N').length,
    defaites: resultats.filter(m => m.resultat === 'D').length,
    buts_marques: resultats.reduce((s, m) => s + m.butsMarques, 0),
    buts_encaisses: resultats.reduce((s, m) => s + m.butsEncaisses, 0)
  };

  forme.moyenne_buts_marques = forme.matchs_joues
    ? forme.buts_marques / forme.matchs_joues
    : 0;

  forme.moyenne_buts_encaisses = forme.matchs_joues
    ? forme.buts_encaisses / forme.matchs_joues
    : 0;

  return cacheEcrire(cle, forme, CACHE_FORME_MS);
}

// Modèle statistique de Poisson

function factorielle(n) {
  let resultat = 1;

  for (let i = 2; i <= n; i++) {
    resultat *= i;
  }

  return resultat;
}

function poisson(k, moyenne) {
  if (moyenne <= 0) return k === 0 ? 1 : 0;

  return Math.exp(-moyenne) *
    Math.pow(moyenne, k) /
    factorielle(k);
}

function pourcentage(valeur) {
  return Math.round(
    Math.max(0, Math.min(1, valeur)) * 100
  );
}

function calculerEstimation(formeD, formeE) {
  const moyenneD = Math.max(
    0.15,
    (formeD.moyenne_buts_marques +
      formeE.moyenne_buts_encaisses) / 2 + 0.20
  );

  const moyenneE = Math.max(
    0.15,
    (formeE.moyenne_buts_marques +
      formeD.moyenne_buts_encaisses) / 2
  );

  const scores = [];

  let total = 0;

  for (let butsD = 0; butsD <= 10; butsD++) {
    for (let butsE = 0; butsE <= 10; butsE++) {
      const proba =
        poisson(butsD, moyenneD) *
        poisson(butsE, moyenneE);

      scores.push({ butsD, butsE, proba });
      total += proba;
    }
  }

  let domicile = 0;
  let nul = 0;
  let exterieur = 0;
  let plus15 = 0;
  let plus25 = 0;
  let bttsOui = 0;
  let meilleurScore = { score: '0-0', probabilite: 0 };

  for (const item of scores) {
    const p = item.proba / total;
    const butsD = item.butsD;
    const butsE = item.butsE;
    const totalButs = butsD + butsE;

    if (butsD > butsE) domicile += p;
    else if (butsD === butsE) nul += p;
    else exterieur += p;

    if (totalButs >= 2) plus15 += p;
    if (totalButs >= 3) plus25 += p;
    if (butsD > 0 && butsE > 0) bttsOui += p;

    if (p > meilleurScore.probabilite) {
      meilleurScore = {
        score: `${butsD}-${butsE}`,
        probabilite: p
      };
    }
  }

  const probabilites = {
    domicile: pourcentage(domicile),
    nul: pourcentage(nul),
    exterieur: pourcentage(exterieur)
  };

  let tendance = 'Match équilibré';

  if (
    probabilites.domicile >= probabilites.nul &&
    probabilites.domicile >= probabilites.exterieur
  ) {
    tendance = 'Avantage domicile';
  } else if (
    probabilites.exterieur >= probabilites.nul &&
    probabilites.exterieur >= probabilites.domicile
  ) {
    tendance = 'Avantage extérieur';
  }

  const marches = {
    plus_de_1_5: pourcentage(plus15),
    plus_de_2_5: pourcentage(plus25),
    moins_de_2_5: pourcentage(1 - plus25),
    btts_oui: pourcentage(bttsOui),
    btts_non: pourcentage(1 - bttsOui),
    double_chance_1x: pourcentage(domicile + nul),
    double_chance_x2: pourcentage(exterieur + nul),
    double_chance_12: pourcentage(domicile + exterieur)
  };

  return {
    probabilites,
    marches,
    score_indicatif: meilleurScore.score,
    tendance,
    moyennes_buts: {
      domicile: Number(moyenneD.toFixed(2)),
      exterieur: Number(moyenneE.toFixed(2))
    }
  };
}

function reponseErreur(res, erreur) {
  console.error('Erreur serveur :', erreur.message);

  res.status(erreur.status || 500).json({
    succes: false,
    erreur: erreur.message || 'Une erreur est survenue.'
  });
}

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.get('/sante', (req, res) => {
  res.json({
    succes: true,
    message: 'ROSSO PRONO V2 fonctionne.',
    version: '2.0',
    api_configuree: Boolean(FOOTBALL_DATA_TOKEN)
  });
});

app.get('/api/matchs', async (req, res) => {
  try {
    const donnees = await obtenirMatchs();

    res.json({
      succes: true,
      periode: donnees.periode,
      matchs: donnees.matchs
    });
  } catch (erreur) {
    reponseErreur(res, erreur);
  }
});

app.post('/api/analyse', async (req, res) => {
  try {
    const {
      id_domicile,
      id_exterieur,
      domicile,
      exterieur
    } = req.body || {};

    if (!id_domicile || !id_exterieur) {
      return res.status(400).json({
        succes: false,
        erreur: 'Les identifiants des deux équipes sont nécessaires.'
      });
    }

    const [formeD, formeE] = await Promise.all([
      obtenirForme(id_domicile),
      obtenirForme(id_exterieur)
    ]);

    if (formeD.matchs_joues < 3 || formeE.matchs_joues < 3) {
      return res.status(422).json({
        succes: false,
        erreur: 'Pas assez de résultats récents pour réaliser une analyse fiable.'
      });
    }

    const estimation = calculerEstimation(formeD, formeE);

    res.json({
      succes: true,
      match: {
        domicile: domicile || 'Équipe domicile',
        exterieur: exterieur || 'Équipe extérieure'
      },
      forme: {
        domicile: formeD,
        exterieur: formeE
      },
      estimation,
      avertissement:
        'Estimations statistiques basées sur les derniers résultats disponibles. Elles ne garantissent aucun résultat.'
    });
  } catch (erreur) {
    reponseErreur(res, erreur);
  }
});

// Génération automatique V2

app.get('/api/pronostics-auto', async (req, res) => {
  try {
    const donnees = await obtenirMatchs();

    const prochains = donnees.matchs
      .filter(m =>
        m.statut === 'SCHEDULED' ||
        m.statut === 'TIMED'
      )
      .slice(0, 15);

    const pronostics = [];

    for (const match of prochains) {
      try {
        const [formeD, formeE] = await Promise.all([
          obtenirForme(match.id_domicile),
          obtenirForme(match.id_exterieur)
        ]);

        if (
          formeD.matchs_joues < 3 ||
          formeE.matchs_joues < 3
        ) {
          continue;
        }

        const estimation = calculerEstimation(formeD, formeE);
        const p = estimation.probabilites;
        const m = estimation.marches;

        const choix = [
          {
            selection: 'Plus de 1,5 but',
            marche: 'PLUS_1_5',
            probabilite: m.plus_de_1_5
          },
          {
            selection: 'Plus de 2,5 buts',
            marche: 'PLUS_2_5',
            probabilite: m.plus_de_2_5
          },
          {
            selection: 'Moins de 2,5 buts',
            marche: 'MOINS_2_5',
            probabilite: m.moins_de_2_5
          },
          {
            selection: 'BTTS Oui',
            marche: 'BTTS_OUI',
            probabilite: m.btts_oui
          },
          {
            selection: 'BTTS Non',
            marche: 'BTTS_NON',
            probabilite: m.btts_non
          },
          {
            selection: 'Double chance 1X',
            marche: 'DOUBLE_CHANCE_1X',
            probabilite: m.double_chance_1x
          },
          {
            selection: 'Double chance X2',
            marche: 'DOUBLE_CHANCE_X2',
            probabilite: m.double_chance_x2
          },
          {
            selection: 'Double chance 12',
            marche: 'DOUBLE_CHANCE_12',
            probabilite: m.double_chance_12
          },
          {
            selection: 'Victoire domicile',
            marche: 'VICTOIRE_1',
            probabilite: p.domicile
          },
          {
            selection: 'Match nul',
            marche: 'NUL',
            probabilite: p.nul
          },
          {
            selection: 'Victoire extérieur',
            marche: 'VICTOIRE_2',
            probabilite: p.exterieur
          }
        ];

        choix.sort((a, b) =>
          b.probabilite - a.probabilite
        );

        const meilleur = choix[0];

        // Seuil minimum de sélection
        if (!meilleur || meilleur.probabilite < 70) {
          continue;
        }

        pronostics.push({
          competition: match.competition,
          match: `${match.domicile} - ${match.exterieur}`,
          date: match.date,
          selection: meilleur.selection,
          marche: meilleur.marche,
          probabilite: meilleur.probabilite,
          score_indicatif: estimation.score_indicatif,
          tendance: estimation.tendance
        });

      } catch (erreurMatch) {
        console.error(
          `Analyse ignorée pour ${match.domicile} - ${match.exterieur}:`,
          erreurMatch.message
        );
      }
    }

    pronostics.sort((a, b) =>
      b.probabilite - a.probabilite
    );

    res.json({
      succes: true,
      version: '2.0',
      pronostics: pronostics.slice(0, 10),
      nombre_pronostics: Math.min(pronostics.length, 10),
      matchs_examines: prochains.length,
      seuil_minimum: 70,
      avertissement:
        'Probabilités statistiques indicatives. Ce ne sont pas des cotes de bookmaker. Les résultats ne sont jamais garantis.'
    });

  } catch (erreur) {
    reponseErreur(res, erreur);
  }
});

app.use((req, res) => {
  res.status(404).json({
    succes: false,
    erreur: 'Route introuvable.'
  });
});

app.listen(PORT, () => {
  console.log(`ROSSO PRONO V2 démarré sur le port ${PORT}`);
});
    
