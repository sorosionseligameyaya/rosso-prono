
<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="theme-color" content="#111111">
<title>ROSSO PRONO</title>

<style>
*{box-sizing:border-box}
body{margin:0;background:#101010;color:#fff;font-family:Arial,sans-serif}
header{background:#191919;padding:18px 16px;border-bottom:2px solid #e32636}
.logo{font-size:25px;font-weight:900;letter-spacing:1px}
.logo span{color:#e32636}
header p{color:#aaa;font-size:12px;margin:5px 0 0}
main{padding:18px 14px 100px;max-width:900px;margin:auto}
h2{font-size:21px;margin:10px 0}
h3{font-size:16px}
p{line-height:1.5}
.muted{color:#999;font-size:13px}
.hero{background:linear-gradient(135deg,#351015,#171717);padding:22px;border-radius:14px;border:1px solid #542027}
.hero h1{font-size:25px;margin:0 0 8px}
.red{color:#ff3548}
.status{display:inline-block;background:#292929;padding:7px 10px;border-radius:20px;color:#ffb3ba;font-size:11px}
.grid{display:grid;grid-template-columns:repeat(2,1fr);gap:12px;margin:18px 0}
.card{background:#1c1c1c;padding:16px;border:1px solid #303030;border-radius:12px}
.card strong{font-size:19px}
.card p{margin:7px 0 0;color:#aaa;font-size:12px}
.section{margin-top:25px}
.panel{background:#1c1c1c;border:1px solid #303030;border-radius:12px;padding:17px;margin-top:12px}
button{background:#e32636;color:white;border:0;padding:12px 16px;border-radius:8px;font-weight:bold;cursor:pointer}
button:active{opacity:.8}
button:disabled{opacity:.55;cursor:not-allowed}
.secondary{background:#292929}
nav{position:fixed;bottom:0;left:0;right:0;background:#191919;border-top:1px solid #383838;display:flex;overflow-x:auto;padding:9px 4px;z-index:10}
nav button{background:transparent;color:#aaa;min-width:75px;padding:9px 5px;font-size:11px}
nav button.active{color:#ff3548;background:#302024}
.page{display:none}
.page.active{display:block}
.empty{text-align:center;padding:25px 12px;color:#aaa}
.empty .symbol{font-size:30px;margin-bottom:8px}
footer{text-align:center;color:#777;font-size:11px;margin:30px 0}
.match-card{background:#1c1c1c;border:1px solid #303030;border-radius:12px;padding:14px;margin-top:12px}
.match-top{display:flex;justify-content:space-between;gap:8px;align-items:center;flex-wrap:wrap}
.competition{color:#ff6876;font-size:12px;font-weight:bold}
.match-date{color:#aaa;font-size:11px}
.teams{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:8px;margin-top:16px}
.team{text-align:center;min-width:0}
.team img{width:38px;height:38px;object-fit:contain;display:block;margin:0 auto 8px}
.team-name{font-size:13px;font-weight:bold;overflow-wrap:anywhere}
.match-score{font-size:20px;font-weight:900;white-space:nowrap}
.match-status{font-size:10px;color:#aaa;text-align:center;margin-top:12px}
.loading{text-align:center;color:#aaa;padding:25px}
.error{color:#ff6876}
.analyse-resultat{margin-top:12px}
.analyse-resultat .panel{margin-top:12px}
.market-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:10px;margin-top:12px}
.market{background:#292020;border:1px solid #493035;border-radius:10px;padding:12px}
.market span{display:block;color:#aaa;font-size:12px;margin-bottom:7px}
.market strong{font-size:21px;color:#ff6876}
.market small{color:#aaa;font-size:11px}
.selection{border-left:3px solid #e32636}
@media(min-width:650px){
.grid{grid-template-columns:repeat(3,1fr)}
.match-card{padding:18px}
.market-grid{grid-template-columns:repeat(3,1fr)}
}
</style>
</head>

<body>

<header>
  <div class="logo">ROSSO <span>PRONO</span></div>
  <p>LA PRÉCISION AVANT LE HASARD.</p>
</header>

<main>

<section id="accueil" class="page active">
  <div class="hero">
    <span class="status" id="etat-plateforme">● CONNEXION EN COURS</span>
    <h1>Bienvenue sur <span class="red">ROSSO PRONO</span></h1>
    <p>Le football analysé avec méthode, données et intelligence.</p>
    <button onclick="ouvrir('analyse')">Découvrir l'analyse IA</button>
  </div>

  <div class="section">
    <h2>Tableau de bord</h2>
    <div class="grid">
      <div class="card"><strong>⚽ Matchs</strong><p id="nombre-accueil">Chargement des matchs...</p></div>
      <div class="card"><strong>🧠 Analyse IA</strong><p>Étude des performances</p></div>
      <div class="card"><strong>🎯 Pronostics</strong><p>Prévisions argumentées</p></div>
      <div class="card"><strong>📊 Statistiques</strong><p>Résultats et performances</p></div>
      <div class="card"><strong>👑 VIP</strong><p>Espace premium à venir</p></div>
    </div>
  </div>

  <div class="panel">
    <h3>État des données football</h3>
    <p class="muted" id="etat-donnees">Vérification de la connexion aux données football...</p>
    <span class="status" id="badge-donnees">Connexion en cours</span>
  </div>

  <div class="panel">
    <h3>Prochains matchs</h3>
    <div id="accueil-matchs" class="loading">Chargement...</div>
    <button class="secondary" onclick="ouvrir('matchs')">Voir tous les matchs</button>
  </div>
</section>

<section id="matchs" class="page">
  <h2>⚽ Matchs</h2>
  <p class="muted">Rencontres récupérées depuis notre fournisseur de données.</p>
  <div class="panel">
    <p id="periode-matchs" class="muted">Chargement de la période...</p>
    <button onclick="chargerMatchs()">↻ Actualiser les matchs</button>
    <div id="liste-matchs">
      <div class="loading">Chargement des matchs...</div>
    </div>
  </div>
</section>

<section id="analyse" class="page">
  <h2>🧠 Analyse IA</h2>
  <p class="muted">Analyse des équipes, de la forme et des statistiques.</p>
  <div class="panel">
    <h3>Moteur d'analyse ROSSO</h3>
    <p class="muted">Les analyses sont réalisées à partir des données récentes disponibles.</p>
    <span class="status">Moteur connecté</span>
  </div>
  <div class="panel">
    <h3>Nos critères d'analyse</h3>
    <p>• Forme des équipes</p>
    <p>• Buts marqués et encaissés</p>
    <p>• Performances récentes</p>
    <p>• Probabilités des marchés</p>
    <p>• Risques et limites des prévisions</p>
  </div>
</section>

<section id="pronostics" class="page">
  <h2>🎯 Pronostics automatiques</h2>
  <p class="muted">Prévisions issues des données et du modèle statistique ROSSO.</p>
  <button onclick="chargerPronosticsAuto()">↻ Actualiser les pronostics</button>
  <div id="pronostics-contenu">
    <div class="panel empty">Ouvre cette page pour charger les pronostics.</div>
  </div>
</section>

<section id="live" class="page">
  <h2>🔴 Scores en direct</h2>
  <div class="panel empty">
    <div class="symbol">🔴</div>
    <strong>Live non connecté</strong>
    <p>Les scores en direct seront disponibles après intégration d'une source fiable.</p>
  </div>
</section>

<section id="stats" class="page">
  <h2>📊 Statistiques</h2>
  <div class="panel">
    <h3>Performances ROSSO PRONO</h3>
    <p class="muted">Les statistiques de réussite seront calculées à partir des pronostics réellement publiés et de leurs résultats vérifiés.</p>
    <span class="status">Historique en attente</span>
  </div>
</section>

<section id="vip" class="page">
  <h2>👑 Espace VIP</h2>
  <div class="panel">
    <h3>ROSSO PRONO VIP</h3>
    <p class="muted">Un espace premium avec analyses approfondies et suivi des performances sera développé ultérieurement.</p>
    <span class="status">Bientôt disponible</span>
  </div>
</section>

<section id="profil" class="page">
  <h2>👤 Mon espace</h2>
  <div class="panel">
    <h3>Profil utilisateur</h3>
    <p class="muted">La création de compte et la gestion du profil seront ajoutées dans une prochaine version.</p>
    <span class="status">En préparation</span>
  </div>
</section>

<footer>ROSSO PRONO © 2026 — La précision avant le hasard.</footer>
</main>

<nav>
  <button class="active" onclick="ouvrir('accueil',this)">⌂<br>Accueil</button>
  <button onclick="ouvrir('matchs',this)">⚽<br>Matchs</button>
  <button onclick="ouvrir('analyse',this)">🧠<br>Analyse</button>
  <button onclick="ouvrir('pronostics',this)">🎯<br>Pronos</button>
  <button onclick="ouvrir('live',this)">🔴<br>Live</button>
  <button onclick="ouvrir('stats',this)">📊<br>Stats</button>
  <button onclick="ouvrir('vip',this)">👑<br>VIP</button>
  <button onclick="ouvrir('profil',this)">👤<br>Profil</button>
</nav>

<script>
let matchs = [];

function ouvrir(id, bouton) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.getElementById(id).classList.add('active');

  document.querySelectorAll('nav button').forEach(b => b.classList.remove('active'));

  if (bouton) {
    bouton.classList.add('active');
  } else {
    document.querySelectorAll('nav button').forEach(b => {
      if (b.getAttribute('onclick').includes("'" + id + "'")) {
        b.classList.add('active');
      }
    });
  }

  window.scrollTo(0,0);

  if (id === 'matchs') chargerMatchs();
  if (id === 'pronostics') chargerPronosticsAuto();
}

function echapper(texte) {
  return String(texte ?? '').replace(/[&<>"']/g, c => ({
    '&':'&amp;',
    '<':'&lt;',
    '>':'&gt;',
    '"':'&quot;',
    "'":'&#039;'
  })[c]);
}

function dateFr(date) {
  const d = new Date(date);
  if (isNaN(d.getTime())) return 'Date inconnue';

  return d.toLocaleString('fr-FR', {
    timeZone: 'Africa/Abidjan',
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function statutFr(statut) {
  const statuts = {
    TIMED: 'À venir',
    SCHEDULED: 'Programmé',
    IN_PLAY: 'En direct',
    PAUSED: 'Mi-temps',
    FINISHED: 'Terminé',
    POSTPONED: 'Reporté',
    CANCELLED: 'Annulé',
    SUSPENDED: 'Suspendu'
  };

  return statuts[statut] || statut || 'Non précisé';
}

function afficherMatch(match) {
  const domicile = echapper(match.domicile || 'Équipe domicile');
  const exterieur = echapper(match.exterieur || 'Équipe extérieure');

  const logoD = match.logo_domicile
    ? `<img src="${echapper(match.logo_domicile)}" alt="" onerror="this.style.display='none'">`
    : '';

  const logoE = match.logo_exterieur
    ? `<img src="${echapper(match.logo_exterieur)}" alt="" onerror="this.style.display='none'">`
    : '';

  const scoreDisponible =
    match.score_domicile !== null &&
    match.score_domicile !== undefined &&
    match.score_exterieur !== null &&
    match.score_exterieur !== undefined;

  const score = scoreDisponible
    ? `${match.score_domicile} - ${match.score_exterieur}`
    : 'VS';

  return `
    <div class="match-card">
      <div class="match-top">
        <span class="competition">${echapper(match.competition || 'Football')}</span>
        <span class="match-date">${dateFr(match.date)}</span>
      </div>

      <div class="teams">
        <div class="team">
          ${logoD}
          <div class="team-name">${domicile}</div>
        </div>

        <div class="match-score">${score}</div>

        <div class="team">
          ${logoE}
          <div class="team-name">${exterieur}</div>
        </div>
      </div>

      <div class="match-status">${statutFr(match.statut)}</div>

      <button
        class="btn-analyser"
        onclick="analyserMatch(${Number(match.id_domicile) || 0}, ${Number(match.id_exterieur) || 0}, this)"
        ${!match.id_domicile || !match.id_exterieur ? 'disabled' : ''}>
        Analyser ce match
      </button>

      <div class="analyse-resultat"></div>
    </div>
  `;
}

async function analyserMatch(idDomicile, idExterieur, bouton) {
  const carte = bouton.closest('.match-card');
  const resultat = carte.querySelector('.analyse-resultat');
  const equipes = carte.querySelectorAll('.team-name');

  if (!idDomicile || !idExterieur) {
    resultat.innerHTML = '<p class="error">Identifiants des équipes indisponibles.</p>';
    return;
  }

  bouton.disabled = true;
  bouton.textContent = 'Analyse en cours...';
  resultat.innerHTML = '<p class="loading">Étude des statistiques récentes...</p>';

  try {
    const response = await fetch('/api/analyse', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        id_domicile: idDomicile,
        id_exterieur: idExterieur,
        domicile: equipes[0]?.textContent || '',
        exterieur: equipes[1]?.textContent || ''
      })
    });

    const data = await response.json();

    if (!response.ok || !data.succes) {
      throw new Error(data.message || data.details || 'Analyse impossible');
    }

    const d = data.forme?.domicile;
    const e = data.forme?.exterieur;
    const p = data.estimation?.probabilites;
    const m = data.estimation?.marches || {};

    if (!d || !e || !p) {
      throw new Error('Les données de cette analyse sont incomplètes.');
    }

    const pct = valeur =>
      valeur !== null && valeur !== undefined && Number.isFinite(Number(valeur))
        ? Number(valeur).toFixed(1) + '%'
        : 'Indisponible';

    resultat.innerHTML = `
      <div class="panel">
        <h3>📊 Résultats de l'analyse</h3>

        <p><strong>${echapper(data.match?.domicile || equipes[0]?.textContent)}</strong></p>
        <p>${d.victoires ?? 0} V • ${d.nuls ?? 0} N • ${d.defaites ?? 0} D</p>
        <p>Buts marqués : ${d.buts_marques ?? 'Indisponible'}</p>
        <p>Buts encaissés : ${d.buts_encaisses ?? 'Indisponible'}</p>

        <hr>

        <p><strong>${echapper(data.match?.exterieur || equipes[1]?.textContent)}</strong></p>
        <p>${e.victoires ?? 0} V • ${e.nuls ?? 0} N • ${e.defaites ?? 0} D</p>
        <p>Buts marqués : ${e.buts_marques ?? 'Indisponible'}</p>
        <p>Buts encaissés : ${e.buts_encaisses ?? 'Indisponible'}</p>

        <hr>

        <h3>🎯 Résultat du match</h3>
        <p>1 — Domicile : <strong>${pct(p.domicile)}</strong></p>
        <p>X — Nul : <strong>${pct(p.nul)}</strong></p>
        <p>2 — Extérieur : <strong>${pct(p.exterieur)}</strong></p>

        <p>Score indicatif :
        <strong>${echapper(data.estimation?.score_indicatif || 'Indisponible')}</strong></p>

        <p>Tendance :
        <strong>${echapper(data.estimation?.tendance || 'Indisponible')}</strong></p>

        <hr>

        <h3>⚽ Marchés de buts</h3>

        <div class="market-grid">
          <div class="market">
            <span>Plus de 1,5 but</span>
            <strong>${pct(m.plus_de_1_5)}</strong>
            <small>2 buts ou plus</small>
          </div>

          <div class="market">
            <span>Plus de 2,5 buts</span>
            <strong>${pct(m.plus_de_2_5)}</strong>
            <small>3 buts ou plus</small>
          </div>

          <div class="market">
            <span>BTTS — Oui</span>
            <strong>${pct(m.btts_oui)}</strong>
            <small>Les deux équipes marquent</small>
          </div>
        </div>

        <p class="muted">${echapper(data.avertissement || 'Estimation statistique, sans garantie.')}</p>
      </div>
    `;

  } catch (error) {
    resultat.innerHTML =
      `<p class="error">${echapper(error.message)}</p>`;
  } finally {
    bouton.disabled = false;
    bouton.textContent = 'Analyser ce match';
  }
}

async function chargerMatchs() {
  const liste = document.getElementById('liste-matchs');

  liste.innerHTML =
    '<div class="loading">Chargement des matchs...</div>';

  try {
    const response = await fetch('/api/matchs');
    const data = await response.json();

    if (!response.ok || !data.succes) {
      throw new Error(data.details || data.message || 'Erreur de récupération');
    }

    matchs = data.matchs || [];

    document.getElementById('periode-matchs').textContent =
      data.periode
        ? `Période : ${data.periode.debut} au ${data.periode.fin} — ${matchs.length} matchs`
        : `${matchs.length} matchs disponibles`;

    document.getElementById('nombre-accueil').textContent =
      `${matchs.length} matchs disponibles`;

    document.getElementById('etat-plateforme').textContent =
      '● DONNÉES FOOTBALL CONNECTÉES';

    document.getElementById('etat-donnees').textContent =
      'La connexion au fournisseur de matchs fonctionne.';

    document.getElementById('badge-donnees').textContent =
      'Données connectées';

    if (!matchs.length) {
      liste.innerHTML = `
        <div class="empty">
          <div class="symbol">⚽</div>
          <strong>Aucun match trouvé</strong>
          <p>Aucune rencontre disponible sur cette période.</p>
        </div>`;

      document.getElementById('accueil-matchs').innerHTML =
        '<p class="muted">Aucun match disponible.</p>';

      return;
    }

    liste.innerHTML = matchs.map(afficherMatch).join('');

    const prochains = matchs.filter(m =>
      m.statut === 'TIMED' || m.statut === 'SCHEDULED'
    ).slice(0, 3);

    const selection = prochains.length
      ? prochains
      : matchs.slice(0, 3);

    document.getElementById('accueil-matchs').innerHTML =
      selection.map(afficherMatch).join('');

  } catch (error) {
    liste.innerHTML = `
      <div class="empty">
        <div class="symbol">⚠️</div>
        <strong class="error">Impossible de charger les matchs</strong>
        <p>${echapper(error.message)}</p>
        <button onclick="chargerMatchs()">Réessayer</button>
      </div>`;

    document.getElementById('nombre-accueil').textContent =
      'Données indisponibles';

    document.getElementById('etat-donnees').textContent =
      'Erreur lors de la récupération des matchs.';

    document.getElementById('badge-donnees').textContent =
      'Erreur de connexion';
  }
}

async function chargerPronosticsAuto() {
  const zone = document.getElementById('pronostics-contenu');

  if (!zone) return;

  zone.innerHTML =
    '<div class="panel loading">Chargement des pronostics...</div>';

  try {
    const response = await fetch('/api/pronostics-auto');
    const data = await response.json();

    if (!response.ok || !data.succes) {
      throw new Error(data.details || data.message || 'Chargement impossible');
    }

    if (!data.pronostics || !data.pronostics.length) {
      zone.innerHTML = `
        <div class="panel empty">
          <div class="symbol">🎯</div>
          <strong>Aucun pronostic retenu</strong>
          <p>Les données disponibles ne permettent pas de retenir une sélection au seuil fixé.</p>
        </div>`;
      return;
    }

    zone.innerHTML = `
      <div class="panel">
        <h3>${data.nombre_pronostics ?? data.pronostics.length} pronostic(s) retenu(s)</h3>
        <p class="muted">${data.matchs_examines ?? '—'} matchs examinés</p>
      </div>

      ${data.pronostics.map(p => `
        <div class="match-card selection">
          <span class="competition">${echapper(p.competition || 'Football')}</span>
          <h3>${echapper(p.match || 'Match')}</h3>
          <p class="match-date">${dateFr(p.date)}</p>
          <p>Sélection : <strong>${echapper(p.selection || 'Indisponible')}</strong></p>
          <p>Estimation du modèle :
          <strong>${echapper(p.probabilite ?? 'Indisponible')}%</strong></p>
          <p>Score indicatif :
          <strong>${echapper(p.score_indicatif || 'Indisponible')}</strong></p>
        </div>
      `).join('')}

      <div class="panel">
        <p class="muted">${echapper(data.avertissement || 'Les pronostics sont des estimations et ne garantissent aucun résultat.')}</p>
      </div>
    `;

  } catch (error) {
    zone.innerHTML = `
      <div class="panel">
        <p class="error">${echapper(error.message)}</p>
        <button onclick="chargerPronosticsAuto()">Réessayer</button>
      </div>`;
  }
}

chargerMatchs();
</script>

</body>
</html>
