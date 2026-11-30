
'use strict';

const express = require('express');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 10000;

app.use(cors());
app.use(express.json());
app.use(express.static('public'));

const cacheForme = new Map();
const DUREE_CACHE = 10 * 60 * 1000;

app.get('/', (req, res) => {
  res.sendFile(__dirname + '/public/index.html');
});

app.get('/sante', (req, res) => {
  res.json({
    serveur: 'ROSSO PRONO',
    statut: 'OK',
    date: new Date().toISOString()
  });
});

async function appelFootballData(url) {
  const token = process.env.FOOTBALL_DATA_TOKEN;

  if (!token) {
    throw new Error('Token FOOTBALL_DATA_TOKEN manquant sur Render.');
  }

  const response = await fetch(url, {
    headers: { 'X-Auth-Token': token }
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.message || `Erreur Football-data.org (${response.status})`
    );
  }

  return data;
}

// Test de connexion
app.get('/api/test-connexion', async (req, res) => {
  try {
    const data = await appelFootballData(
      'https://api.football-data.org/v4/competitions'
    );

    res.json({
      succes: true,
      message: 'Connexion Football-data.org réussie !',
      nombre_competitions: data.competitions?.length || 0,
      competitions: (data.competitions || []).map(c => c.name)
    });

  } catch (error) {
    res.status(500).json({
      succes: false,
      message: error.message
    });
  }
});

// Matchs des sept prochains jours
app.get('/api/matchs', async (req, res) => {
  try {
    const aujourdHui = new Date();
    const dateFin = new Date(aujourdHui);
    dateFin.setDate(dateFin.getDate() + 7);

    const formatDate = date => date.toISOString().slice(0, 10);

    const dateFrom = formatDate(aujourdHui);
    const dateTo = formatDate(dateFin);

    const url = new URL(
      'https://api.football-data.org/v4/matches'
    );

    url.searchParams.set('dateFrom', dateFrom);
    url.searchParams.set('dateTo', dateTo);

    const data = await appelFootballData(url);

    const matchs = (data.matches || []).map(match => ({
      id: match.id,
      id_domicile: match.homeTeam?.id,
      id_exterieur: match.awayTeam?.id,
      competition: match.competition?.name,
      date: match.utcDate,
      statut: match.status,
      domicile: match.homeTeam?.name,
      exterieur: match.awayTeam?.name,
      logo_domicile: match.homeTeam?.crest,
      logo_exterieur: match.awayTeam?.crest,
      score_domicile: match.score?.fullTime?.home,
      score_exterieur: match.score?.fullTime?.away
    }));

    res.json({
      succes: true,
      periode: {
        debut: dateFrom,
        fin: dateTo
      },
      nombre: matchs.length,
      matchs
    });

  } catch (error) {
    res.status(500).json({
      succes: false,
      message: 'Impossible de récupérer les matchs.',
      details: error.message
    });
  }
});

// Récupération des cinq derniers matchs terminés d'une équipe
async function recupererForme(teamId) {
  const maintenant = Date.now();
  const cle = String(teamId);

  const cache = cacheForme.get(cle);

  if (cache && maintenant - cache.date < DUREE_CACHE) {
    return cache.donnees;
  }

  const url = new URL(
    `https://api.football-data.org/v4/teams/${teamId}/matches`
  );

  url.searchParams.set('status', 'FINISHED');
  url.searchParams.set('limit', '10');

  const data = await appelFootballData(url);

  const matchs = (data.matches || [])
    .filter(m =>
      m.status === 'FINISHED' &&
      m.score?.fullTime?.home != null &&
      m.score?.fullTime?.away != null
    )
    .sort((a, b) =>
      new Date(b.utcDate) - new Date(a.utcDate)
    )
    .slice(0, 5);

  const resultats = matchs.map(match => {
    const estDomicile = match.homeTeam?.id === Number(teamId);

    const butsPour = estDomicile
      ? match.score.fullTime.home
      : match.score.fullTime.away;

    const butsContre = estDomicile
      ? match.score.fullTime.away
      : match.score.fullTime.home;

    let resultat = 'N';

    if (butsPour > butsContre) resultat = 'V';
    if (butsPour < butsContre) resultat = 'D';

    return {
      date: match.utcDate,
      adversaire: estDomicile
        ? match.awayTeam?.name
        : match.homeTeam?.name,
      domicile: estDomicile,
      buts_pour: butsPour,
      buts_contre: butsContre,
      resultat
    };
  });

  const nombre = resultats.length;

  const stats = {
    nombre_matchs: nombre,
    victoires: resultats.filter(m => m.resultat === 'V').length,
    nuls: resultats.filter(m => m.resultat === 'N').length,
    defaites: resultats.filter(m => m.resultat === 'D').length,
    buts_marques: resultats.reduce((s, m) => s + m.buts_pour, 0),
    buts_encaisses: resultats.reduce((s, m) => s + m.buts_contre, 0),
    matchs_sans_encaisser: resultats.filter(m => m.buts_contre === 0).length,
    points: resultats.reduce((s, m) =>
      s + (m.resultat === 'V' ? 3 : m.resultat === 'N' ? 1 : 0), 0
    ),
    matchs: resultats
  };

  stats.moyenne_buts_marques = nombre
    ? Number((stats.buts_marques / nombre).toFixed(2))
    : null;

  stats.moyenne_buts_encaisses = nombre
    ? Number((stats.buts_encaisses / nombre).toFixed(2))
    : null;

  stats.points_par_match = nombre
    ? Number((stats.points / nombre).toFixed(2))
    : null;

  cacheForme.set(cle, {
    date: maintenant,
    donnees: stats
  });

  return stats;
}

// Calcul de la loi de Poisson
function poisson(lambda, buts) {
  let resultat = Math.exp(-lambda);

  for (let i = 1; i <= buts; i++) {
    resultat *= lambda / i;
  }

  return resultat;
}

// Calcul des probabilités et des marchés
function calculerProbabilites(butsDomicile, butsExterieur) {
  const domicile = Math.max(0.15, Math.min(5, butsDomicile));
  const exterieur = Math.max(0.15, Math.min(5, butsExterieur));

  let p1 = 0;
  let pn = 0;
  let p2 = 0;

  let meilleurScore = {
    domicile: 0,
    exterieur: 0,
    probabilite: -1
  };

  for (let h = 0; h <= 15; h++) {
    for (let a = 0; a <= 15; a++) {
      const p = poisson(domicile, h) * poisson(exterieur, a);

      if (h > a) p1 += p;
      else if (h === a) pn += p;
      else p2 += p;

      if (p > meilleurScore.probabilite) {
        meilleurScore = {
          domicile: h,
          exterieur: a,
          probabilite: p
        };
      }
    }
  }

  const total = p1 + pn + p2;

  // Distribution du nombre total de buts
  const somme = domicile + exterieur;
  const facteur = Math.exp(-somme);

  // Probabilité de 0 ou 1 but
  const pMoinsDeDeuxButs = facteur * (1 + somme);

  // Probabilité de 0, 1 ou 2 buts
  const pMoinsDeTroisButs =
    facteur * (1 + somme + (somme ** 2) / 2);

  // Les deux équipes marquent
  const pBttsOui =
    (1 - Math.exp(-domicile)) *
    (1 - Math.exp(-exterieur));

  return {
    domicile: Number((p1 / total * 100).toFixed(1)),
    nul: Number((pn / total * 100).toFixed(1)),
    exterieur: Number((p2 / total * 100).toFixed(1)),

    marches: {
      plus_de_1_5: Number(
        ((1 - pMoinsDeDeuxButs) * 100).toFixed(1)
      ),
      plus_de_2_5: Number(
        ((1 - pMoinsDeTroisButs) * 100).toFixed(1)
      ),
      btts_oui: Number((pBttsOui * 100).toFixed(1))
    },

    score_le_plus_probable:
      `${meilleurScore.domicile} - ${meilleurScore.exterieur}`
  };
}

// Moteur d'analyse d'un match
app.post('/api/analyse', async (req, res) => {
  try {
    const {
      id_domicile,
      id_exterieur,
      domicile,
      exterieur
    } = req.body || {};

    if (
      !Number.isInteger(Number(id_domicile)) ||
      !Number.isInteger(Number(id_exterieur)) ||
      Number(id_domicile) <= 0 ||
      Number(id_exterieur) <= 0 ||
      Number(id_domicile) === Number(id_exterieur)
    ) {
      return res.status(400).json({
        succes: false,
        message: 'Identifiants des deux équipes invalides.'
      });
    }

    const [formeDomicile, formeExterieur] = await Promise.all([
      recupererForme(Number(id_domicile)),
      recupererForme(Number(id_exterieur))
    ]);

    if (
      formeDomicile.nombre_matchs < 3 ||
      formeExterieur.nombre_matchs < 3
    ) {
      return res.json({
        succes: false,
        message: 'Pas assez de matchs récents pour produire une analyse fiable.',
        minimum_requis: 3,
        matchs_domicile: formeDomicile.nombre_matchs,
        matchs_exterieur: formeExterieur.nombre_matchs
      });
    }

    const butsAttendusDomicile = (
      formeDomicile.moyenne_buts_marques +
      formeExterieur.moyenne_buts_encaisses
    ) / 2;

    const butsAttendusExterieur = (
      formeExterieur.moyenne_buts_marques +
      formeDomicile.moyenne_buts_encaisses
    ) / 2;

    const probabilites = calculerProbabilites(
      butsAttendusDomicile,
      butsAttendusExterieur
    );

    const scoreIndicatif = probabilites.score_le_plus_probable;

    let tendance = 'Match nul';

    if (
      probabilites.domicile > probabilites.nul &&
      probabilites.domicile > probabilites.exterieur
    ) {
      tendance = 'Avantage domicile';
    } else if (
      probabilites.exterieur > probabilites.nul &&
      probabilites.exterieur > probabilites.domicile
    ) {
      tendance = 'Avantage extérieur';
    }

    res.json({
      succes: true,

      match: {
        domicile: domicile || 'Équipe domicile',
        exterieur: exterieur || 'Équipe extérieure'
      },

      forme: {
        domicile: formeDomicile,
        exterieur: formeExterieur
      },

      estimation: {
        buts_attendus_domicile: Number(
          butsAttendusDomicile.toFixed(2)
        ),

        buts_attendus_exterieur: Number(
          butsAttendusExterieur.toFixed(2)
        ),

        score_indicatif: scoreIndicatif,

        probabilites: {
          domicile: probabilites.domicile,
          nul: probabilites.nul,
          exterieur: probabilites.exterieur
        },

        marches: probabilites.marches,

        tendance: tendance
      },

      avertissement:
        'Estimations statistiques basées sur les cinq derniers matchs disponibles et un modèle de Poisson simplifié. Ce ne sont ni des garanties ni des probabilités officiellement calibrées.'
    });

  } catch (error) {
    res.status(500).json({
      succes: false,
      message: 'Erreur pendant l’analyse.',
      details: error.message
    });
  }
});
// ======================================
// PRONOSTICS ET COUPONS AUTOMATIQUES
// ======================================

app.get('/api/pronostics-auto', async (req, res) => {
  try {
    const maintenant = new Date();
    const fin = new Date(maintenant);
    fin.setDate(fin.getDate() + 7);

    const formatDate = d => d.toISOString().slice(0, 10);

    const url = new URL(
      'https://api.football-data.org/v4/matches'
    );

    url.searchParams.set('dateFrom', formatDate(maintenant));
    url.searchParams.set('dateTo', formatDate(fin));

    const data = await appelFootballData(url);

    const matchs = (data.matches || [])
      .filter(m =>
        ['TIMED', 'SCHEDULED'].includes(m.status) &&
        m.homeTeam?.id &&
        m.awayTeam?.id
      )
      .sort((a, b) =>
        new Date(a.utcDate) - new Date(b.utcDate)
      )
      .slice(0, 3);

    const pronostics = [];

    for (const match of matchs) {
      try {
        const [dom, ext] = await Promise.all([
          recupererForme(match.homeTeam.id),
          recupererForme(match.awayTeam.id)
        ]);

        if (
          dom.nombre_matchs < 3 ||
          ext.nombre_matchs < 3
        ) continue;

        const butsDom = (
          dom.moyenne_buts_marques +
          ext.moyenne_buts_encaisses
        ) / 2;

        const butsExt = (
          ext.moyenne_buts_marques +
          dom.moyenne_buts_encaisses
        ) / 2;

        const analyse = calculerProbabilites(
          butsDom,
          butsExt
        );

        const choix = [
          {
            marche: 'Victoire domicile',
            probabilite: analyse.domicile
          },
          {
            marche: 'Match nul',
            probabilite: analyse.nul
          },
          {
            marche: 'Victoire extérieur',
            probabilite: analyse.exterieur
          },
          {
            marche: 'Plus de 1,5 but',
            probabilite: analyse.marches.plus_de_1_5
          },
          {
            marche: 'Plus de 2,5 buts',
            probabilite: analyse.marches.plus_de_2_5
          },
          {
            marche: 'BTTS — Oui',
            probabilite: analyse.marches.btts_oui
          }
        ];

        choix.sort((a, b) =>
          b.probabilite - a.probabilite
        );

        const meilleur = choix[0];

        if (meilleur.probabilite >= 70) {
          pronostics.push({
            match: `${match.homeTeam.name} - ${match.awayTeam.name}`,
            competition: match.competition?.name,
            date: match.utcDate,
            selection: meilleur.marche,
            probabilite: meilleur.probabilite,
            score_indicatif: analyse.score_le_plus_probable
          });
        }

      } catch (erreurMatch) {
        console.error(
          'Analyse impossible :',
          match.homeTeam.name,
          erreurMatch.message
        );
      }
    }

    const coupons = [...pronostics]
      .sort((a, b) =>
        b.probabilite - a.probabilite
      )
      .slice(0, 3);

    res.json({
      succes: true,
      matchs_examines: matchs.length,
      nombre_pronostics: pronostics.length,
      pronostics,
      coupon: {
        nombre_selections: coupons.length,
        selections: coupons,
        avertissement:
          'Coupon statistique sans cotes bookmaker. Les sélections ne garantissent aucun gain.'
      },
      avertissement:
        'Estimations issues des cinq derniers matchs disponibles et d’un modèle de Poisson simplifié. Seuil de sélection : 70 %.'
    });

  } catch (error) {
    res.status(500).json({
      succes: false,
      message: 'Impossible de générer les pronostics automatiques.',
      details: error.message
    });
  }
});
app.listen(PORT, '0.0.0.0', () => {
  console.log(`ROSSO PRONO fonctionne sur le port ${PORT}`);
});
  
