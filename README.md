# c2mcore

Tracker de statistiques **Kingshot** : gouverneurs (puissance, héros, équipement),
royaumes, alliances, transferts, comparaisons et **prédictions KvK**.

- **Site** : Next.js 16 (App Router) + Tailwind, rendu serveur.
- **Données** : PostgreSQL via Prisma 7.
- **Source** : API MightPulse (compte Mighty), voir `src/lib/sources/mightpulse.ts`.
- **Worker** : process séparé qui synchronise les données (`src/worker/index.ts`).

## Fraîcheur des données

| Quoi | Quand |
|---|---|
| Tous les royaumes + top 100 puissance de chacun | chaque jour à `DAILY_SYNC_HOUR_UTC` |
| Rosters complets des alliances suivies | chaque jour |
| Autres joueurs connus (les plus anciens d'abord) | chaque jour, avec le quota restant |
| Fiche joueur ouverte ou Governor ID recherché | immédiatement si la fiche a plus de `REFRESH_STALE_HOURS` (24 h) |
| Affiches et scores KvK | toutes les `KVK_SYNC_MINUTES` (15 min) |

La synchro planifiée ne consomme jamais les `ON_DEMAND_RESERVE` dernières
requêtes du jour : elles restent pour les visiteurs. Journal et quota : page `/status`.

## Déploiement (serveur)

```bash
git clone https://github.com/Charlemagne70/c2mcore.git && cd c2mcore
cp .env.example .env      # remplir : mot de passe DB, MIGHTPULSE_API_KEY, ADMIN_TOKEN…
docker compose up -d --build
docker compose logs -f worker
```

Le site écoute sur `127.0.0.1:3000` : mettre un reverse proxy devant pour le
domaine et le HTTPS (ex. Caddy : `ton-domaine.fr { reverse_proxy 127.0.0.1:3000 }`).

## Administration (API, `Authorization: Bearer $ADMIN_TOKEN`)

```bash
# Suivre une alliance (roster complet chaque jour)
curl -X POST https://ton-domaine.fr/api/admin/tracked -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H 'content-type: application/json' -d '{"kingdomId":1234,"allianceTag":"ABC"}'

# Saisir le vainqueur final d'un KvK (alimente l'Elo et la précision du modèle)
curl -X POST https://ton-domaine.fr/api/admin/kvk -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H 'content-type: application/json' -d '{"season":24,"kingdomA":1234,"kingdomB":567,"winner":1234}'

# Ajouter un code cadeau
curl -X POST https://ton-domaine.fr/api/admin/gift-codes -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H 'content-type: application/json' -d '{"code":"ABCD2026","rewards":"…"}'
```

API publique (lecture) : `GET /api/players/{id}`, `GET /api/kvk/predict?a=1234&b=567`.

## Développement local

```bash
npm install
cp .env.example .env   # DATABASE_URL vers un Postgres local
npx prisma migrate dev
npm run db:seed        # données FICTIVES de démo (interdit en production)
npm run dev            # site
npm run worker         # synchro (nécessite MIGHTPULSE_API_KEY)
npm test
```

## Modèle de prédiction KvK

`src/lib/kvk/predict.ts` : puissance (top 100 en priorité) projetée avec la
croissance sur 7 jours → probabilité `A^3 / (A^3 + B^3)`, mélangée avec l'Elo
issu de l'historique KvK (poids croissant jusqu'à 40 %). Le pronostic est figé
à l'annonce de chaque affiche pour mesurer la précision (score de Brier).
