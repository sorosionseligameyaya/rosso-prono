
'use strict';

const express = require('express');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 10000;

app.use(cors());
app.use(express.json());
app.use(express.static('public'));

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

// Test de connexion à Football-data.org
app.get('/api/test-connexion', async (req, res) => {
  const token = process.env.FOOTBALL_DATA_TOKEN;

  if (!token) {
    return res.status(500).json({
      succes: false,
      message: 'Token API manquant sur Render.'
    });
  }

  try {
    const response = await fetch(
      'https://api.football-data.org/v4/competitions',
      {
        headers: {
          'X-Auth-Token': token
        }
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return res.status(response.status).json({
        succes: false,
        message: 'Connexion refusée par le fournisseur.',
        details: data.message || 'Erreur API'
      });
    }

    res.json({
      succes: true,
      message: 'Connexion Football-data.org réussie !',
      nombre_competitions: data.competitions?.length || 0,
      competitions: (data.competitions || []).map(c => c.name)
    });

  } catch (error) {
    res.status(500).json({
      succes: false,
      message: 'Erreur de connexion au fournisseur.'
    });
  }
});

app.get('/api/matchs', async (req, res) => {
  const token = process.env.FOOTBALL_DATA_TOKEN;

  if (!token) {
    return res.status(500).json({
      succes: false,
      message: 'Token API manquant.'
    });
  }

  try {
    const aujourdHui = new Date();
    const dateFin = new Date(aujourdHui);
    dateFin.setDate(dateFin.getDate() + 7);

    const formatDate = date =>
      date.toISOString().slice(0, 10);

    const dateFrom = formatDate(aujourdHui);
    const dateTo = formatDate(dateFin);

    const url = new URL(
      'https://api.football-data.org/v4/matches'
    );

    url.searchParams.set('dateFrom', dateFrom);
    url.searchParams.set('dateTo', dateTo);

    const response = await fetch(url, {
      headers: {
        'X-Auth-Token': token
      }
    });

    const data = await response.json();

    if (!response.ok) {
      return res.status(response.status).json({
        succes: false,
        message: 'Erreur du fournisseur de matchs.',
        details: data.message || 'Erreur API'
      });
    }

    const matchs = (data.matches || []).map(match => ({
      id: match.id,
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
      message: 'Impossible de récupérer les matchs.'
    });
  }
});


app.get('/api/analyse', (req, res) => {
  res.json({
    succes: true,
    message: 'Moteur d’analyse ROSSO PRONO prêt.',
    analyses: []
  });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`ROSSO PRONO fonctionne sur le port ${PORT}`);
});
