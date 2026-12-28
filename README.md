# ROSSO PRONO

Application d'analyse et de pronostics football réel avec module FIFA / EA FC intégré.

## Architecture de la fusion

- Le football réel conserve ses routes et sa table PostgreSQL `pronostics`.
- FIFA / EA FC est servi dans la même application via `/fifa.html` et `/api/fifa/*`.
- Les données FIFA utilisent des tables dédiées préfixées `fifa_` ; elles ne remplacent pas les données du football réel.
- La page FIFA rassemble les matchs du moteur principal et les rencontres FixtureOdds. Les doublons sont écartés.
- Une rencontre FixtureOdds n'est pas une cote vérifiée. Aucun score ou pronostic n'est inventé.
- Une analyse FIFA exige au moins 10 matchs historiques par équipe dans la même catégorie et le même championnat.

## Configuration Render

Le service existant utilise `npm install` puis `npm start`.

Variables :
- `DATABASE_URL` : nécessaire à ROSSO et utilisé comme base FIFA de secours.
- `FOOTBALL_DATA_TOKEN` : fournisseur du football réel.
- `PULSESCORE_API_KEY` : nécessaire au flux FIFA PulseScore.
- `ODDSRELAY_API_KEY` : facultative, pour activer la source OddsRelay lorsqu'elle est disponible.
- `FIFA_RESULTATS_TOKEN` : nécessaire pour autoriser la saisie protégée des résultats FIFA.
- `FIFA_DATABASE_URL` : facultative ; si définie, pointe vers une base FIFA dédiée/ancienne. Sinon FIFA partage `DATABASE_URL` avec des tables préfixées.

Les secrets doivent être saisis directement dans Render. Ne jamais les committer dans Git ni les envoyer dans un chat.

## Base de données — point d'attention

La base Render `rosso-prono-db` est actuellement sur le plan Free et Render indique une expiration au **30 décembre 2026**. Avant cette date, il faut soit la conserver via une option de base durable dans Render, soit sauvegarder puis migrer les données vers une base pérenne. Ne pas supprimer l'ancienne base et ne pas déployer une migration destructive. Vérifier que la sauvegarde contient les pronostics ROSSO avant toute opération.

L'archive FIFA de l'ancienne application n'est pas automatiquement copiée. Si elle doit être conservée, fournir `FIFA_DATABASE_URL` pointant vers l'ancienne base ou planifier une migration contrôlée séparée.

## Vérifications

```bash
npm install
npm test
npm start
```

Les tests automatisés vérifient la syntaxe, l'isolation des routes, le démarrage sans secrets, la classification FIFA, les analyses historiques, le cache et le dédoublonnage des rencontres. Ils ne prouvent pas qu'un fournisseur externe renvoie des événements en direct au moment du déploiement.

## Préproduction — état au 28 décembre 2026

- PR #1 : branche `feature/fifa-integration-v1`, ouverte en brouillon.
- Dernier commit contrôlé : `239c66aa914f41cc9fbda1942aedc788529df1ed`.
- Les deux exécutions GitHub Actions de ce commit sont réussies.
- Le service Render de production suit toujours `main` ; aucune modification de production n'a été déployée par cette branche.
- Audit des variables Render : `DATABASE_URL` et `FOOTBALL_DATA_TOKEN` sont présentes. `PULSESCORE_API_KEY`, `ODDSRELAY_API_KEY` et `FIFA_RESULTATS_TOKEN` ne figurent pas dans les variables propres au service au moment du contrôle (les groupes d'environnement ne sont pas inclus dans cette liste).
- Audit PostgreSQL : la table football `pronostics` existe ; les tables FIFA n'existent pas encore sur la base de production, car la branche d'intégration n'y a pas été déployée.

## Mise en production

Ne fusionner et ne déployer qu'après :
1. décision sur la conservation de la base Render avant son expiration ;
2. configuration des clés nécessaires aux fonctions réellement activées ;
3. choix explicite de conserver l'archive FIFA ancienne ou de repartir avec une archive FIFA vide ;
4. validation des tests HTTP et de l'interface sur le service Render.
