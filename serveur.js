'use strict';

const express = require('express');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 10000;

app.use(cors());
app.use(express.json());
app.use(express.static('public'));
app.get('/', (req, res) => {
  res.json({
    nom: 'ROSSO PRONO',
    message: 'Bienvenue sur ROSSO PRONO',
    version: '1.0.0',
    statut: 'En fonctionnement'
  });
});

app.get('/sante', (req, res) => {
  res.json({
    serveur: 'ROSSO PRONO',
    statut: 'OK',
    date: new Date().toISOString()
  });
});

app.get('/api/matchs', (req, res) => {
  res.json({
    succes: true,
    message: 'Module des matchs prêt.',
    matchs: []
  });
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
