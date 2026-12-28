'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');const h=require('../lib/historique-fifa');
const v=h.validerResultat({event_id:'or_evt_test_1',domicile:'Arsenal (Kolesya)',exterieur:'Chelsea (Stasyan)',score_domicile:3,score_exterieur:2,championnat:'Volta Premier League',categorie:'VOLTA',date:'2026-12-16T16:00:00Z'});
assert.equal(v.valide,true);assert.equal(h.validerResultat({...v.resultat,score_domicile:-1}).valide,false);assert.equal(h.validerResultat({...v.resultat,score_domicile:1.5}).valide,false);assert.equal(h.validerResultat({...v.resultat,categorie:'basketball'}).valide,false);assert.equal(h.validerResultat({...v.resultat,exterieur:'arsenal (kolesya)'}).valide,false);
const contexteResultati=[
 {categorie:'FC 26',championnat:'Rush League',domicile:'Equipe A',exterieur:'Equipe B',score_domicile:2,score_exterieur:1,statut:'TERMINE'},
 {categorie:'FC 25',championnat:'Rush League',domicile:'Equipe A',exterieur:'Equipe C',score_domicile:4,score_exterieur:0,statut:'TERMINE'},
 {categorie:'FC 26',championnat:'Autre League',domicile:'Equipe A',exterieur:'Equipe D',score_domicile:3,score_exterieur:0,statut:'TERMINE'},
 {categorie:'FC 26',championnat:'Rush League',domicile:'Equipe A',exterieur:'Equipe E',score_domicile:5,score_exterieur:0,statut:'EN_COURS'}
];
assert.equal(h.filtrerResultatsContexte(contexteResultati,'FC 26','Rush League').length,1);
assert.equal(h.filtrerResultatsContexte(contexteResultati,'FC 25','Rush League').length,1);
assert.equal(h.filtrerResultatsContexte(contexteResultati,'FC 26','Inconnu').length,0);
assert.equal(h.filtrerResultatsContexte(contexteResultati,'inconnu','Rush League').length,0);
const stats=h.calculerStatistiques([{domicile:'Arsenal (Kolesya)',exterieur:'Chelsea (Stasyan)',score_domicile:3,score_exterieur:2,statut:'TERMINE'},{domicile:'Chelsea (Stasyan)',exterieur:'Arsenal (Kolesya)',score_domicile:1,score_exterieur:1,statut:'TERMINE'},{domicile:'Arsenal (Kolesya)',exterieur:'Liverpool (Senya)',score_domicile:2,score_exterieur:0,statut:'TERMINE'}]);
const a=stats.find(x=>x.equipe==='Arsenal (Kolesya)'),b=stats.find(x=>x.equipe==='Chelsea (Stasyan)');assert.equal(a.matchs,3);assert.equal(a.victoires,2);assert.equal(b.matchs,2);assert.equal(b.nuls,1);
assert.equal(h.construireAnalyse(a,b),null);
const routerSource=fs.readFileSync(require.resolve('../router.js'),'utf8');
assert.match(routerSource,/if \(!analyse\) return res\.status\(422\)/);
assert.match(routerSource,/code: 'HISTORIQUE_INSUFFISANT'/);
assert.match(routerSource,/127\.0\.0\.1:' \+ PORT \+ '\/api\/fifa\/statistiques-fifa23/);
assert.match(routerSource,/const PORT = Number\(process\.env\.PORT\) \|\| 10000/);
assert.match(routerSource,/a\.matchs < 10 \|\| b\.matchs < 10/);
assert.match(routerSource,/erreur: 'Analyse indisponible : au moins 10 matchs historiques par équipe sont nécessaires\.'/);
assert.match(routerSource,/ON CONFLICT \(event_id\) DO NOTHING/);
assert.match(routerSource,/code: 'RESULTAT_DEJA_ENREGISTRE'/);
assert.match(routerSource,/return res\.status\(409\)/);
assert.match(routerSource,/ROUTES_DIAGNOSTIC_PROTEGEES/);
assert.match(routerSource,/diagnostic-fixtureodds/);
assert.match(routerSource,/router\.use\(\(req, res, next\) => \{/);
assert.match(routerSource,/const auth = verifierJetonResultats\(req\)/);
assert.match(routerSource,/let derniereActualisationManuelle = 0/);
assert.match(routerSource,/30000 - \(maintenant - derniereActualisationManuelle\)/);
assert.match(routerSource,/code: 'ACTUALISATION_TROP_FREQUENTE'/);
assert.match(routerSource,/res\.set\('Retry-After'/);
assert.doesNotMatch(routerSource,/STATISTIQUES_TROP_FREQUENTES/);
assert.doesNotMatch(routerSource,/let derniereRequeteStatsFifa23 = 0/);
assert.match(routerSource,/Le cache et le verrou de chargement partagé évitent les appels fournisseurs/);
assert.match(routerSource,/analyse-match/);
assert.match(routerSource,/diagnostic-pulsescore/);
assert.match(routerSource,/disponible: false,\s*etat: 'NON_ACTIVE'/);
assert.match(routerSource,/pronostics automatiques ne sont pas encore activés/);
assert.match(routerSource,/suivi des pronostics \(gagnés\/perdus\/en attente\) n’est pas encore activé/);
assert.equal(h.validerResultat({...v.resultat,score_domicile:null}).valide,false);
assert.equal(h.validerResultat({...v.resultat,date:new Date(Date.now()+86400000).toISOString()}).valide,false);
assert.equal(h.validerResultat({...v.resultat,date:''}).valide,false);
assert.equal(h.validerResultat({...v.resultat,date:null}).valide,false);
assert.equal(h.validerResultat({...v.resultat,date:'2026-02-31T16:00:00.000Z'}).valide,false);
assert.equal(h.validerResultat({...v.resultat,date:'not-a-date'}).valide,false);
const analyse=h.construireAnalyse({...a,matchs:10},{...b,matchs:10});assert.equal(analyse.succes,true);assert.equal(analyse.source,'Neon PostgreSQL / résultats enregistrés');assert.ok(analyse.avertissement.includes('ne garantissent'));assert.equal(h.normaliserNom(' Équipe  A '),'equipe a');
const html=fs.readFileSync(require.resolve('../../public/fifa.html'),'utf8');
const scriptStart=html.indexOf('<script>');
const scriptEnd=html.indexOf('</script>',scriptStart);
assert.ok(scriptStart >= 0 && scriptEnd > scriptStart,'script applicatif trouvé');
new vm.Script(html.slice(scriptStart + 8, scriptEnd));
assert.match(html,/id="fifa-save-result"/);
assert.match(html,/id="fifa-admin-token"/);
assert.match(html,/data\.code !== 'HISTORIQUE_INSUFFISANT'.*match\.categorie === 'FIFA 23'/);
process.stdout.write('Archive FIFA : validation, agrégation, analyse et interface vérifiées.\n');

assert.match(routerSource, /CONTEXTE_HISTORIQUE_REQUIS/);
assert.match(routerSource, /historiqueFifa\.CATEGORIES\.includes\(categorie\)/);
assert.match(routerSource, /!championnat \|\| championnat\.length > 180/);

assert.match(routerSource,/historiqueFifa\.filtrerResultatsContexte\(rows, m\.categorie, m\.championnat\)/);
