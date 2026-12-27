'use strict';

const express = require('express');
const cors = require('cors');
const path = require('path');
const { Pool } = require('pg');

const app = express();
const fifaRouter = require('./fifa/router');
const PORT = process.env.PORT || 10000;
const API_BASE = 'https://api.football-data.org/v4';
const TOKEN = process.env.FOOTBALL_DATA_TOKEN;

app.use(cors());
app.use(express.json({ limit: '100kb' }));
app.use(express.static(path.join(__dirname, 'public')));

const cache = new Map();
const historiqueMemoire = new Map();

// Limite les appels API pour éviter les erreurs 429.
let derniereRequeteAPI = 0;
let fileRequetesAPI = Promise.resolve();

function attendre(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

const pool = process.env.DATABASE_URL
  ? new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: { rejectUnauthorized: false }
    })
  : null;

let basePrete = false;

async function initialiserBase() {
  if (!pool) return;

  await pool.query(`
    CREATE TABLE IF NOT EXISTS pronostics (
      match_id BIGINT NOT NULL,
      match_name TEXT NOT NULL,
      competition TEXT,
      match_date TIMESTAMPTZ,
      selection TEXT NOT NULL,
      marche TEXT NOT NULL,
      probabilite INTEGER NOT NULL,
      score_indicatif TEXT,
      statut TEXT DEFAULT 'EN_ATTENTE',
      score_reel TEXT,
      cree_le TIMESTAMPTZ DEFAULT NOW(),
      PRIMARY KEY (match_id, marche)
    )
  `);

  basePrete = true;
}

function cacheLire(key) {
  const item = cache.get(key);

  if (!item || Date.now() - item.date > item.duree) {
    cache.delete(key);
    return null;
  }

  return item.valeur;
}

function cacheEcrire(key, value, duree) {
  cache.set(key, {
    valeur: value,
    date: Date.now(),
    duree
  });

  return value;
}

async function footballData(route) {
  if (!TOKEN) {
    const error = new Error(
      'FOOTBALL_DATA_TOKEN manque dans Render.'
    );
    error.status = 503;
    throw error;
  }

  const operation = fileRequetesAPI.then(async () => {
    const delai = Math.max(
      0,
      6500 - (Date.now() - derniereRequeteAPI)
    );

    if (delai > 0) await attendre(delai);

    derniereRequeteAPI = Date.now();

    let response = await fetch(API_BASE + route, {
      headers: {
        'X-Auth-Token': TOKEN
      }
    });

    if (response.status === 429) {
      const retryAfter =
        Number(response.headers.get('Retry-After')) || 60;

      console.warn(
        `Limite API atteinte. Nouvelle tentative dans ${retryAfter}s.`
      );

      await attendre(Math.max(10, retryAfter) * 1000);

      derniereRequeteAPI = Date.now();

      response = await fetch(API_BASE + route, {
        headers: {
          'X-Auth-Token': TOKEN
        }
      });
    }

    if (!response.ok) {
      const detail = await response.text().catch(() => '');

      const error = new Error(
        `Erreur fournisseur football : ${response.status}` +
        (detail ? ' - ' + detail.slice(0, 180) : '')
      );

      error.status = response.status;
      throw error;
    }

    return response.json();
  });

  fileRequetesAPI = operation.catch(() => {});

  return operation;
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
  const fin = new Date(
    debut.getTime() + 7 * 86400000
  );

  const debutISO = dateISO(debut);
  const finISO = dateISO(fin);

  const data = await footballData(
    `/matches?dateFrom=${debutISO}&dateTo=${finISO}`
  );

  const matchs = (data.matches || [])
    .filter(m => m.homeTeam?.id && m.awayTeam?.id)
    .sort(
      (a, b) => new Date(a.utcDate) - new Date(b.utcDate)
    )
    .map(normaliserMatch);

  return cacheEcrire(
    'matchs',
    {
      periode: {
        debut: debutISO,
        fin: finISO
      },
      matchs
    },
    10 * 60 * 1000
  );
}

function moyennePonderee(values) {
  if (!values.length) return 0;

  let somme = 0;
  let poidsTotal = 0;

  values.forEach((value, index) => {
    const poids = Math.max(0.5, 1 - index * 0.06);
    somme += value * poids;
    poidsTotal += poids;
  });

  return somme / poidsTotal;
}

function statistiques(matchs, teamId) {
  const lignes = matchs
    .filter(m =>
      m.status === 'FINISHED' &&
      m.score?.fullTime?.home != null &&
      m.score?.fullTime?.away != null
    )
    .sort(
      (a, b) => new Date(b.utcDate) - new Date(a.utcDate)
    )
    .slice(0, 10);

  const resultats = lignes.map(m => {
    const home =
      Number(m.homeTeam.id) === Number(teamId);

    const marque = home
      ? m.score.fullTime.home
      : m.score.fullTime.away;

    const encaisse = home
      ? m.score.fullTime.away
      : m.score.fullTime.home;

    return {
      marque,
      encaisse,
      domicile: home,
      resultat:
        marque > encaisse
          ? 'V'
          : marque < encaisse
            ? 'D'
            : 'N'
    };
  });

  const home = resultats.filter(m => m.domicile);
  const away = resultats.filter(m => !m.domicile);

  function moyenne(liste, cle) {
    return liste.length
      ? moyennePonderee(liste.map(m => m[cle]))
      : null;
  }

  return {
    matchs_joues: resultats.length,
    victoires: resultats.filter(
      m => m.resultat === 'V'
    ).length,
    nuls: resultats.filter(
      m => m.resultat === 'N'
    ).length,
    defaites: resultats.filter(
      m => m.resultat === 'D'
    ).length,
    buts_marques: resultats.reduce(
      (s, m) => s + m.marque,
      0
    ),
    buts_encaisses: resultats.reduce(
      (s, m) => s + m.encaisse,
      0
    ),
    attaque: moyenne(resultats, 'marque'),
    defense: moyenne(resultats, 'encaisse'),
    domicile: {
      matchs: home.length,
      attaque: moyenne(home, 'marque'),
      defense: moyenne(home, 'encaisse')
    },
    exterieur: {
      matchs: away.length,
      attaque: moyenne(away, 'marque'),
      defense: moyenne(away, 'encaisse')
    }
  };
}

async function obtenirForme(teamId) {
  const key = `forme-${teamId}`;
  const cached = cacheLire(key);

  if (cached) return cached;

  const data = await footballData(
    `/teams/${teamId}/matches?status=FINISHED&limit=30`
  );

  const forme = statistiques(
    data.matches || [],
    teamId
  );

  return cacheEcrire(
    key,
    forme,
    6 * 60 * 60 * 1000
  );
    }
function melanger(speciale, generale) {
  if (speciale == null) return generale;

  const poids = Math.min(
    0.65,
    speciale.matchs / (speciale.matchs + 5)
  );

  return speciale.valeur * poids +
    generale * (1 - poids);
}

function moyenneLieu(lieu, cle, generale) {
  if (lieu.matchs === 0 || lieu[cle] == null) {
    return generale;
  }

  return melanger({
    matchs: lieu.matchs,
    valeur: lieu[cle]
  }, generale);
}

function factorielle(n) {
  let r = 1;

  for (let i = 2; i <= n; i++) {
    r *= i;
  }

  return r;
}

function poisson(k, moyenne) {
  if (moyenne <= 0) {
    return k === 0 ? 1 : 0;
  }

  return Math.exp(-moyenne) *
    Math.pow(moyenne, k) /
    factorielle(k);
}

function pct(value) {
  return Math.round(
    Math.max(0, Math.min(1, value)) * 100
  );
}

function calculerEstimation(fd, fe) {
  if (
    fd.matchs_joues < 3 ||
    fe.matchs_joues < 3 ||
    fd.attaque == null ||
    fe.attaque == null
  ) {
    throw new Error(
      'Échantillon statistique insuffisant.'
    );
  }

  const attaqueD = moyenneLieu(
    fd.domicile,
    'attaque',
    fd.attaque
  );

  const defenseD = moyenneLieu(
    fd.domicile,
    'defense',
    fd.defense
  );

  const attaqueE = moyenneLieu(
    fe.exterieur,
    'attaque',
    fe.attaque
  );

  const defenseE = moyenneLieu(
    fe.exterieur,
    'defense',
    fe.defense
  );

  const moyenneD = Math.max(
    0.15,
    Math.min(4.5, (attaqueD + defenseE) / 2 + 0.12)
  );

  const moyenneE = Math.max(
    0.15,
    Math.min(4.5, (attaqueE + defenseD) / 2)
  );

  const scores = [];
  let total = 0;

  for (let d = 0; d <= 10; d++) {
    for (let e = 0; e <= 10; e++) {
      const proba =
        poisson(d, moyenneD) *
        poisson(e, moyenneE);

      scores.push({ d, e, proba });
      total += proba;
    }
  }

  let domicile = 0;
  let nul = 0;
  let exterieur = 0;
  let plus15 = 0;
  let plus25 = 0;
  let moins25 = 0;
  let bttsOui = 0;

  let meilleurScore = {
    score: '0-0',
    proba: 0
  };

  for (const s of scores) {
    const p = s.proba / total;
    const buts = s.d + s.e;

    if (s.d > s.e) domicile += p;
    else if (s.d === s.e) nul += p;
    else exterieur += p;

    if (buts >= 2) plus15 += p;
    if (buts >= 3) plus25 += p;
    if (buts <= 2) moins25 += p;

    if (s.d > 0 && s.e > 0) {
      bttsOui += p;
    }

    if (p > meilleurScore.proba) {
      meilleurScore = {
        score: `${s.d}-${s.e}`,
        proba: p
      };
    }
  }

  const p1 = pct(domicile);
  const px = pct(nul);
  const p2 = pct(exterieur);

  return {
    probabilites: {
      domicile: p1,
      nul: px,
      exterieur: p2
    },

    marches: {
      plus_de_1_5: pct(plus15),
      plus_de_2_5: pct(plus25),
      moins_de_2_5: pct(moins25),
      btts_oui: pct(bttsOui),
      btts_non: pct(1 - bttsOui),
      double_chance_1x: pct(domicile + nul),
      double_chance_x2: pct(exterieur + nul),
      double_chance_12: pct(domicile + exterieur)
    },

    score_indicatif: meilleurScore.score,

    moyennes_buts: {
      domicile: Number(moyenneD.toFixed(2)),
      exterieur: Number(moyenneE.toFixed(2))
    },

    tendance:
      p1 >= px && p1 >= p2
        ? 'Avantage domicile'
        : p2 >= px && p2 >= p1
          ? 'Avantage extérieur'
          : 'Match équilibré'
  };
}

function construireChoix(estimation) {
  const m = estimation.marches;
  const p = estimation.probabilites;

  return [
    ['Plus de 1,5 but', 'PLUS_1_5', m.plus_de_1_5],
    ['Plus de 2,5 buts', 'PLUS_2_5', m.plus_de_2_5],
    ['Moins de 2,5 buts', 'MOINS_2_5', m.moins_de_2_5],
    ['BTTS Oui', 'BTTS_OUI', m.btts_oui],
    ['BTTS Non', 'BTTS_NON', m.btts_non],
    ['Double chance 1X', 'DOUBLE_CHANCE_1X', m.double_chance_1x],
    ['Double chance X2', 'DOUBLE_CHANCE_X2', m.double_chance_x2],
    ['Double chance 12', 'DOUBLE_CHANCE_12', m.double_chance_12],
    ['Victoire domicile', 'VICTOIRE_1', p.domicile],
    ['Match nul', 'NUL', p.nul],
    ['Victoire extérieur', 'VICTOIRE_2', p.exterieur]
  ].map(([selection, marche, probabilite]) => ({
    selection,
    marche,
    probabilite
  }));
}

async function enregistrerPronostic(item) {
  const row = {
    match_id: item.match_id,
    match_name: item.match,
    competition: item.competition,
    match_date: item.date,
    selection: item.selection,
    marche: item.marche,
    probabilite: item.probabilite,
    score_indicatif: item.score_indicatif
  };

  if (pool && basePrete) {
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      await client.query(
        'SELECT pg_advisory_xact_lock($1::bigint)',
        [row.match_id]
      );

      const existant = await client.query(
        'SELECT 1 FROM pronostics WHERE match_id=$1 LIMIT 1',
        [row.match_id]
      );

      if (existant.rows.length > 0) {
        await client.query('COMMIT');
        return false;
      }

      await client.query(`
        INSERT INTO pronostics
        (match_id, match_name, competition, match_date,
         selection, marche, probabilite, score_indicatif)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
      `, [
        row.match_id,
        row.match_name,
        row.competition,
        row.match_date,
        row.selection,
        row.marche,
        row.probabilite,
        row.score_indicatif
      ]);

      await client.query('COMMIT');
      return true;

    } catch (error) {
      await client.query('ROLLBACK');
      throw error;

    } finally {
      client.release();
    }
  }

  const existe = Array.from(historiqueMemoire.values())
    .some(x => Number(x.match_id) === Number(row.match_id));

  if (existe) return false;

  historiqueMemoire.set(
    `${row.match_id}-${row.marche}`,
    {
      ...row,
      statut: 'EN_ATTENTE',
      score_reel: null
    }
  );

  return true;
}

function resultatMarche(marche, d, e) {
  const total = d + e;

  switch (marche) {
    case 'PLUS_1_5':
      return total >= 2;

    case 'PLUS_2_5':
      return total >= 3;

    case 'MOINS_2_5':
      return total <= 2;

    case 'BTTS_OUI':
      return d > 0 && e > 0;

    case 'BTTS_NON':
      return d === 0 || e === 0;

    case 'DOUBLE_CHANCE_1X':
      return d >= e;

    case 'DOUBLE_CHANCE_X2':
      return e >= d;

    case 'DOUBLE_CHANCE_12':
      return d !== e;

    case 'VICTOIRE_1':
      return d > e;

    case 'NUL':
      return d === e;

    case 'VICTOIRE_2':
      return e > d;

    default:
      return null;
  }
}

async function actualiserHistorique(matchs) {
  for (const match of matchs) {
    if (
      match.statut !== 'FINISHED' ||
      match.score_domicile == null ||
      match.score_exterieur == null
    ) {
      continue;
    }

    const d = Number(match.score_domicile);
    const e = Number(match.score_exterieur);

    if (
      !Number.isInteger(d) ||
      !Number.isInteger(e) ||
      d < 0 ||
      e < 0
    ) {
      continue;
    }

    const score = `${d}-${e}`;

    if (pool && basePrete) {
      const rows = await pool.query(
        'SELECT marche FROM pronostics WHERE match_id=$1 AND statut=$2',
        [match.id, 'EN_ATTENTE']
      );

      for (const row of rows.rows) {
        const gagne = resultatMarche(row.marche, d, e);

        if (gagne === null) continue;

        await pool.query(
          'UPDATE pronostics SET statut=$1, score_reel=$2 WHERE match_id=$3 AND marche=$4',
          [
            gagne ? 'GAGNE' : 'PERDU',
            score,
            match.id,
            row.marche
          ]
        );
      }
    } else {
      for (const item of historiqueMemoire.values()) {
        if (
          Number(item.match_id) !== Number(match.id) ||
          item.statut !== 'EN_ATTENTE'
        ) {
          continue;
        }

        const gagne = resultatMarche(item.marche, d, e);

        if (gagne === null) continue;

        item.statut = gagne ? 'GAGNE' : 'PERDU';
        item.score_reel = score;
      }
    }
  }
}
async function obtenirMatchsTerminesEnAttente() {
  const aujourdHui = dateISO(new Date());
  let ids = [];

  if (pool && basePrete) {
    const resultat = await pool.query(`
      SELECT match_id
      FROM pronostics
      WHERE statut = 'EN_ATTENTE'
      AND match_date < ($1::date + INTERVAL '1 day')
      GROUP BY match_id
      ORDER BY MIN(match_date) ASC
      LIMIT 10
    `, [aujourdHui]);

    ids = resultat.rows.map(row => row.match_id);

  } else {
    ids = Array.from(historiqueMemoire.values())
      .filter(item =>
        item.statut === 'EN_ATTENTE' &&
        item.match_date &&
        dateISO(new Date(item.match_date)) < aujourdHui
      )
      .map(item => item.match_id)
      .filter((id, index, liste) =>
        liste.indexOf(id) === index
      )
      .slice(0, 10);
  }

  const matchsTermines = [];

  for (const id of ids) {
    try {
      const data = await footballData(`/matches/${id}`);
      const match = normaliserMatch(data);

      if (
        match.statut === 'FINISHED' &&
        match.score_domicile != null &&
        match.score_exterieur != null
      ) {
        matchsTermines.push(match);
      }

    } catch (error) {
      console.warn(
        `Vérification du match ${id} impossible :`,
        error.message
      );
    }
  }

  return matchsTermines;
}
async function lireHistorique() {
  if (pool && basePrete) {
    const r = await pool.query(
      'SELECT * FROM pronostics ORDER BY cree_le DESC LIMIT 200'
    );

    return r.rows;
  }

  return Array.from(historiqueMemoire.values())
    .sort(
      (a, b) =>
        new Date(b.match_date) - new Date(a.match_date)
    )
    .slice(0, 200);
}

function resumeHistorique(items) {
  const gagnes = items.filter(
    x => x.statut === 'GAGNE'
  ).length;

  const perdus = items.filter(
    x => x.statut === 'PERDU'
  ).length;

  const enAttente = items.filter(
    x => x.statut === 'EN_ATTENTE'
  ).length;

  const termines = gagnes + perdus;

  return {
    total: items.length,
    gagnes,
    perdus,
    en_attente: enAttente,
    taux_reussite: termines
      ? Number((gagnes / termines * 100).toFixed(1))
      : null
  };
}

function calculerEvaluation(items) {
  const resolus = items.filter(item =>
    ['GAGNE', 'PERDU'].includes(item.statut) &&
    Number.isFinite(Number(item.probabilite)) &&
    Number(item.probabilite) >= 0 &&
    Number(item.probabilite) <= 100
  );

  const marches = {};

  for (const item of resolus) {
    const nom = item.marche;
    const proba = Number(item.probabilite) / 100;
    const resultat = item.statut === 'GAGNE' ? 1 : 0;

    if (!marches[nom]) {
      marches[nom] = {
        marche: nom,
        total: 0,
        gagnes: 0,
        perdus: 0,
        somme_probabilites: 0,
        somme_brier: 0
      };
    }

    const m = marches[nom];

    m.total++;
    m.gagnes += resultat;
    m.perdus += 1 - resultat;
    m.somme_probabilites += proba;
    m.somme_brier += Math.pow(proba - resultat, 2);
  }

  const evaluationMarches = Object.values(marches).map(m => {
    const moyenne = m.somme_probabilites / m.total;
    const taux = m.gagnes / m.total;

    return {
      marche: m.marche,
      total: m.total,
      gagnes: m.gagnes,
      perdus: m.perdus,
      taux_reussite: Number((taux * 100).toFixed(1)),
      probabilite_moyenne: Number((moyenne * 100).toFixed(1)),
      ecart_calibration_points: Number(
        ((taux - moyenne) * 100).toFixed(1)
      ),
      score_brier: Number(
        (m.somme_brier / m.total).toFixed(4)
      )
    };
  }).sort((a, b) => b.total - a.total);

  const tranches = [
    { nom: '0-49%', min: 0, max: 49 },
    { nom: '50-59%', min: 50, max: 59 },
    { nom: '60-69%', min: 60, max: 69 },
    { nom: '70-79%', min: 70, max: 79 },
    { nom: '80-89%', min: 80, max: 89 },
    { nom: '90-100%', min: 90, max: 100 }
  ];

  const evaluationTranches = tranches.map(t => {
    const groupe = resolus.filter(item => {
      const p = Number(item.probabilite);
      return p >= t.min && p <= t.max;
    });

    const gagnes = groupe.filter(
      item => item.statut === 'GAGNE'
    ).length;

    return {
      tranche: t.nom,
      total: groupe.length,
      gagnes,
      perdus: groupe.length - gagnes,
      taux_reussite: groupe.length
        ? Number((gagnes / groupe.length * 100).toFixed(1))
        : null
    };
  });

  const gagnes = resolus.filter(
    item => item.statut === 'GAGNE'
  ).length;

  const sommeBrier = resolus.reduce((somme, item) => {
    const p = Number(item.probabilite) / 100;
    const resultat = item.statut === 'GAGNE' ? 1 : 0;

    return somme + Math.pow(p - resultat, 2);
  }, 0);

  const probabiliteMoyenne = resolus.length
    ? resolus.reduce(
        (s, item) => s + Number(item.probabilite),
        0
      ) / resolus.length
    : null;

  return {
    nombre_evalue: resolus.length,
    nombre_non_evalue: items.length - resolus.length,

    taux_reussite: resolus.length
      ? Number((gagnes / resolus.length * 100).toFixed(1))
      : null,

    probabilite_moyenne: probabiliteMoyenne === null
      ? null
      : Number(probabiliteMoyenne.toFixed(1)),

    score_brier: resolus.length
      ? Number((sommeBrier / resolus.length).toFixed(4))
      : null,

    niveau_echantillon:
      resolus.length < 20
        ? 'INSUFFISANT'
        : resolus.length < 100
          ? 'EN_CONSTRUCTION'
          : 'PLUS_LARGE',

    evaluation_marches: evaluationMarches,
    evaluation_tranches: evaluationTranches,

    avertissement:
      'Les résultats sont descriptifs. Un échantillon réduit ne permet pas de conclure à une fiabilité durable.'
  };
}

function analyserErreurs(items) {
  const resolus = items.filter(item =>
    ['GAGNE', 'PERDU'].includes(item.statut) &&
    Number.isFinite(Number(item.probabilite)) &&
    Number(item.probabilite) >= 0 &&
    Number(item.probabilite) <= 100
  );

  const perdus = resolus.filter(
    item => item.statut === 'PERDU'
  );

  // 1. Analyse des performances par marché.
  const groupes = {};

  for (const item of resolus) {
    const marche = item.marche;

    if (!groupes[marche]) {
      groupes[marche] = {
        marche,
        total: 0,
        gagnes: 0,
        perdus: 0,
        somme_probabilites: 0,
        probabilites_perdues: 0,
        pertes_80_plus: 0
      };
    }

    const g = groupes[marche];
    const p = Number(item.probabilite);

    g.total++;
    g.somme_probabilites += p;

    if (item.statut === 'GAGNE') {
      g.gagnes++;
    } else {
      g.perdus++;
      g.probabilites_perdues += p;

      if (p >= 80) {
        g.pertes_80_plus++;
      }
    }
  }

  const performances = Object.values(groupes)
    .map(g => ({
      marche: g.marche,
      total: g.total,
      gagnes: g.gagnes,
      perdus: g.perdus,
      taux_reussite: Number(
        (g.gagnes / g.total * 100).toFixed(1)
      ),
      taux_echec: Number(
        (g.perdus / g.total * 100).toFixed(1)
      ),
      probabilite_moyenne: Number(
        (g.somme_probabilites / g.total).toFixed(1)
      ),
      probabilite_moyenne_des_perdus: g.perdus
        ? Number(
            (g.probabilites_perdues / g.perdus).toFixed(1)
          )
        : null,
      pertes_80_plus: g.pertes_80_plus
    }))
    .sort((a, b) => b.perdus - a.perdus);

  // 2. Comparaison des scores prévus et réels.
  const scoresAnalysables = resolus
    .map(item => {
      const prevu = String(
        item.score_indicatif || ''
      ).match(/^\s*(\d+)\s*[-:]\s*(\d+)\s*$/);

      const reel = String(
        item.score_reel || ''
      ).match(/^\s*(\d+)\s*[-:]\s*(\d+)\s*$/);

      if (!prevu || !reel) return null;

      const pd = Number(prevu[1]);
      const pe = Number(prevu[2]);
      const rd = Number(reel[1]);
      const re = Number(reel[2]);

      return {
        match: item.match_name,
        marche: item.marche,
        statut: item.statut,
        score_indicatif: `${pd}-${pe}`,
        score_reel: `${rd}-${re}`,
        score_exact: pd === rd && pe === re,
        ecart_buts_domicile: Math.abs(pd - rd),
        ecart_buts_exterieur: Math.abs(pe - re),
        ecart_total_buts: Math.abs(
          (pd + pe) - (rd + re)
        ),
        distance_score:
          Math.abs(pd - rd) + Math.abs(pe - re)
      };
    })
    .filter(Boolean);

  const scoresExacts = scoresAnalysables.filter(
    x => x.score_exact
  ).length;

  const distanceTotale = scoresAnalysables.reduce(
    (s, x) => s + x.distance_score,
    0
  );

  const ecartTotalButs = scoresAnalysables.reduce(
    (s, x) => s + x.ecart_total_buts,
    0
  );

  const erreursScores = scoresAnalysables
    .filter(x => x.statut === 'PERDU')
    .sort(
      (a, b) => b.distance_score - a.distance_score
    );

  // 3. Principales erreurs de pronostics.
  const exemples = perdus
    .slice()
    .sort(
      (a, b) =>
        Number(b.probabilite) - Number(a.probabilite)
    )
    .slice(0, 20)
    .map(item => {
      const p = Number(item.probabilite);

      return {
        match: item.match_name,
        marche: item.marche,
        probabilite: p,
        score_indicatif: item.score_indicatif,
        score_reel: item.score_reel,
        niveau_alerte:
          p >= 85
            ? 'SURESTIMATION_POTENTIELLE_FORTE'
            : p >= 70
              ? 'PROBABILITE_ELEVEE_NON_REALISEE'
              : 'ECHEC'
      };
    });

  // 4. Recommandations prudentes par marché.
  const recommandations = performances.map(m => {
    if (m.total < 5) {
      return {
        marche: m.marche,
        niveau: 'DONNEES_INSUFFISANTES',
        recommandation:
          'Continuer la collecte avant de modifier ce marché.'
      };
    }

    if (m.taux_echec >= 40) {
      return {
        marche: m.marche,
        niveau: 'VIGILANCE_ELEVEE',
        recommandation:
          'Étudier ce marché et vérifier sa calibration avant toute utilisation.'
      };
    }

    if (m.taux_echec >= 25) {
      return {
        marche: m.marche,
        niveau: 'A_SURVEILLER',
        recommandation:
          'Surveiller les prochains résultats de ce marché.'
      };
    }

    return {
      marche: m.marche,
      niveau: 'OBSERVATION',
      recommandation:
        'Résultats observés encourageants, mais à confirmer sur davantage de matchs.'
    };
  });

  // 5. Diagnostic général.
  let diagnostic = 'ECHANTILLON_INSUFFISANT';

  if (resolus.length >= 30) {
    diagnostic = 'ANALYSE_EN_CONSTRUCTION';
  }

  if (resolus.length >= 100) {
    diagnostic = 'ECHANTILLON_PLUS_LARGE';
  }

  return {
    nombre_evalue: resolus.length,
    nombre_perdus: perdus.length,

    taux_echec: resolus.length
      ? Number(
          (perdus.length / resolus.length * 100).toFixed(1)
        )
      : null,

    pertes_avec_probabilite_80_plus:
      perdus.filter(
        item => Number(item.probabilite) >= 80
      ).length,

    performances_par_marche: performances,

    analyse_scores: {
      nombre_scores_comparables: scoresAnalysables.length,
      scores_exacts: scoresExacts,
      taux_scores_exacts: scoresAnalysables.length
        ? Number(
            (scoresExacts / scoresAnalysables.length * 100).toFixed(1)
          )
        : null,
      distance_moyenne_score: scoresAnalysables.length
        ? Number(
            (distanceTotale / scoresAnalysables.length).toFixed(2)
          )
        : null,
      ecart_moyen_total_buts: scoresAnalysables.length
        ? Number(
            (ecartTotalButs / scoresAnalysables.length).toFixed(2)
          )
        : null,
      scores_des_pronostics_perdus: erreursScores.slice(0, 20)
    },

    principales_erreurs: exemples,

    recommandations,

    diagnostic_general: diagnostic,

    avertissement:
      resolus.length < 30
        ? 'Échantillon insuffisant pour identifier des causes fiables. Les recommandations sont provisoires et ne modifient pas automatiquement le modèle.'
        : 'Analyse descriptive. Les tendances observées ne prouvent pas une relation de cause à effet et ne modifient pas automatiquement le modèle.'
  };
}
      
  
function reponseErreur(res, error) {
  console.error(error);

  res.status(error.status || 500).json({
    succes: false,
    erreur: error.message || 'Erreur serveur.'
  });
    }
app.get('/', (req, res) => {
  res.sendFile(
    path.join(__dirname, 'public', 'index.html')
  );
});

app.get('/sante', (req, res) => {
  res.json({
    succes: true,
    message: 'ROSSO PRONO V3 fonctionne.',
    version: '3.0',
    api_configuree: Boolean(TOKEN),
    stockage_historique: pool && basePrete
      ? 'POSTGRESQL'
      : 'MEMOIRE_TEMPORAIRE'
  });
});

app.get('/api/matchs', async (req, res) => {
  try {
    const data = await obtenirMatchs();

    res.json({
      succes: true,
      periode: data.periode,
      matchs: data.matchs
    });
  } catch (error) {
    reponseErreur(res, error);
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

    const [fd, fe] = await Promise.all([
      obtenirForme(id_domicile),
      obtenirForme(id_exterieur)
    ]);

    const estimation = calculerEstimation(fd, fe);

    res.json({
      succes: true,
      version: '3.0',

      match: {
        domicile: domicile || 'Équipe domicile',
        exterieur: exterieur || 'Équipe extérieure'
      },

      forme: {
        domicile: fd,
        exterieur: fe
      },

      estimation,

      avertissement:
        'Modèle statistique expérimental. Probabilités non validées par un backtest.'
    });
  } catch (error) {
    reponseErreur(res, error);
  }
});

app.get('/api/pronostics-auto', async (req, res) => {
  try {
    const data = await obtenirMatchs();

// Limitation à 10 matchs pour maîtriser les appels API.
const prochains = data.matchs.filter(m =>
  m.statut === 'SCHEDULED' ||
  m.statut === 'TIMED'
).slice(0, 3);

const pronostics = [];

const historiques = await lireHistorique();

for (const item of historiques) {
  if (
    item.statut === 'EN_ATTENTE' &&
    item.match_date &&
    new Date(item.match_date) >= new Date()
  ) {
    pronostics.push({
      match_id: Number(item.match_id),
      competition: item.competition,
      match: item.match_name,
      date: item.match_date,
      selection: item.selection,
      marche: item.marche,
      probabilite: Number(item.probabilite),
      score_indicatif: item.score_indicatif
    });
  }
}

for (const match of prochains) {
  
        const fd = await obtenirForme(
          match.id_domicile
        );

        const fe = await obtenirForme(
          match.id_exterieur
        );
       if (
  fd.matchs_joues < 8 ||
  fe.matchs_joues < 8
) {
  continue;
       }

        const estimation = calculerEstimation(fd, fe);
        // Seuils de filtrage prudents par marché.
        // Ces seuils ne sont pas encore validés par un historique statistique.
        const seuilsMarches = {
          PLUS_1_5: 78,
          PLUS_2_5: 72,
          MOINS_2_5: 72,
          BTTS_OUI: 72,
          BTTS_NON: 72,
          DOUBLE_CHANCE_1X: 80,
          DOUBLE_CHANCE_X2: 80,
          DOUBLE_CHANCE_12: 75,
          VICTOIRE_1: 65,
          VICTOIRE_2: 65,
          NUL: 40
        };

        const choix = construireChoix(estimation)
          .filter(x =>
            Number.isFinite(x.probabilite) &&
            x.probabilite >= (seuilsMarches[x.marche] ?? 101)
          )
          .sort(
            (a, b) => b.probabilite - a.probabilite
          );
        if (!choix.length) continue;

        const meilleur = choix[0];

        const item = {
          match_id: match.id,
          competition: match.competition,
          match: `${match.domicile} - ${match.exterieur}`,
          date: match.date,
          selection: meilleur.selection,
          marche: meilleur.marche,
          probabilite: meilleur.probabilite,
          score_indicatif: estimation.score_indicatif,
          tendance: estimation.tendance,
          moyennes_buts: estimation.moyennes_buts,
          matchs_forme_domicile: fd.matchs_joues,
          matchs_forme_exterieur: fe.matchs_joues
        };

        const enregistre = await enregistrerPronostic(item);

if (!enregistre) continue;

pronostics.push(item);
}
      pronostics.sort(
      (a, b) => b.probabilite - a.probabilite
    );

    res.json({
      succes: true,
      version: '3.0',
      pronostics: pronostics.slice(0, 10),
      nombre_pronostics: Math.min(
        pronostics.length,
        10
      ),
      matchs_examines: prochains.length,
            seuil_minimum: 65,
      matchs_minimum_par_equipe: 8,
      seuils_marches: {
        plus_de_1_5: 78,
        plus_de_2_5: 72,
        moins_de_2_5: 72,
        btts: 72,
        double_chance_1x_x2: 80,
        double_chance_12: 75,
        victoire_domicile_exterieur: 65,
        match_nul: 40
      },
      avertissement:
        'Estimations expérimentales. Elles ne sont ni des cotes ni des garanties.'
    });

  } catch (error) {
    reponseErreur(res, error);
  }
});

app.get('/api/historique', async (req, res) => {
  try {
    const data = await obtenirMatchs();
await actualiserHistorique(data.matchs);

const anciensMatchs = await obtenirMatchsTerminesEnAttente();
await actualiserHistorique(anciensMatchs);
const items = await lireHistorique();
    res.json({
      succes: true,
      version: '3.0',

      stockage: pool && basePrete
        ? 'POSTGRESQL'
        : 'MEMOIRE_TEMPORAIRE',

      bilan: resumeHistorique(items),
      historique: items
    });

  } catch (error) {
    reponseErreur(res, error);
  }
});

app.get('/api/evaluation', async (req, res) => {
  try {
    const items = await lireHistorique();
    const evaluation = calculerEvaluation(items);

    res.json({
      succes: true,
      version: '1.0',
      source: pool && basePrete
        ? 'POSTGRESQL'
        : 'MEMOIRE_TEMPORAIRE',
      evaluation
    });

  } catch (error) {
    reponseErreur(res, error);
  }
});
app.get('/api/analyse-erreurs', async (req, res) => {
  try {
    const items = await lireHistorique();
    const analyse = analyserErreurs(items);

    res.json({
      succes: true,
      version: '1.0',
      source: pool && basePrete
        ? 'POSTGRESQL'
        : 'MEMOIRE_TEMPORAIRE',
      analyse
    });

  } catch (error) {
    reponseErreur(res, error);
  }
});
app.use('/api/fifa', fifaRouter);

app.use((req, res) => {
  res.status(404).json({
    succes: false,
    erreur: 'Route introuvable.'
  });
});

async function demarrer() {
  if (pool) {
    try {
      await initialiserBase();

      console.log('Historique PostgreSQL prêt.');

    } catch (error) {
      console.error(
        'PostgreSQL indisponible :',
        error.message
      );

      basePrete = false;
    }
  }

  app.listen(PORT, () => {
    console.log(
      `ROSSO PRONO V3 démarré sur le port ${PORT}`
    );

    let surveillanceEnCours = false;

    const surveillerResultats = async () => {
      if (surveillanceEnCours) return;

      surveillanceEnCours = true;

      try {
      const data = await obtenirMatchs();

await actualiserHistorique(data.matchs);

const anciensMatchs = await obtenirMatchsTerminesEnAttente();
await actualiserHistorique(anciensMatchs);

console.log(
  'Résultats et historique vérifiés.'
);

      } catch (error) {
        console.error(
          'Surveillance des résultats :',
          error.message
        );

      } finally {
        surveillanceEnCours = false;
      }
    };

    // Première vérification au démarrage.
    surveillerResultats();

    // Vérification toutes les 30 minutes.
    setInterval(
      surveillerResultats,
      30 * 60 * 1000
    );
  });
}

demarrer();
