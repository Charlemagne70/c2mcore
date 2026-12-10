# c2mcore

Tracker de statistiques **Kingshot** : gouverneurs (puissance, héros, équipement),
royaumes, alliances, transferts, comparaisons et **prédictions KvK**.

- **Site** : Next.js 16 (App Router) + Tailwind, rendu serveur.
- **Données** : PostgreSQL via Prisma 7.
- **Sources** : deux API regroupées dans une seule base, servies par l'API C2MCore :
  - **MightPulse** (compte Mighty) : fiches détaillées (héros, équipement), top 100 des royaumes, KvK en direct — `src/lib/sources/mightpulse.ts` ;
  - **Jeabslist** (MCP) : alliances avec puissance officielle et liste des membres, vainqueurs réels des KvK, secours quand MightPulse ne trouve pas un joueur ou n'a plus de quota — `src/lib/sources/jeabslist.ts`.
  Chaque source est facultative : le site et le worker utilisent celles qui ont une clé.
- **Worker** : process séparé qui synchronise les données (`src/worker/index.ts`).

## Fraîcheur des données

| Quoi | Quand |
|---|---|
| Tous les royaumes + top 100 puissance de chacun | chaque jour à `DAILY_SYNC_HOUR_UTC` |
| Rosters complets des alliances suivies | chaque jour |
| Autres joueurs connus (les plus anciens d'abord) | chaque jour, avec le quota restant |
| Fiche joueur ouverte ou Governor ID recherché | immédiatement si la fiche a plus de `REFRESH_STALE_HOURS` (24 h) |
| Affiches KvK | toutes les `KVK_SYNC_MINUTES` (15 min) |
| Scores KvK (1 requête par match) | toutes les `KVK_SCORES_HOURS` (6 h) |

| Royaumes Jeabslist (alliances, membres, top joueurs), les plus anciens d'abord | chaque jour, dans le quota Jeabslist |
| Vainqueurs des KvK terminés (Elo et précision du modèle) | chaque jour, via Jeabslist |

### Comment les deux sources se complètent

- **Fiche joueur** : MightPulse d'abord ; si le joueur est introuvable, la source
  en panne ou le quota épuisé, Jeabslist prend le relais.
- **Découverte** : Jeabslist donne les Governor ID de tous les membres des
  alliances ; ils sont mis en attente (`PlayerLead`) et la synchro MightPulse les
  récupère par lots de 50.
- **Royaumes** : MightPulse donne la puissance totale, Jeabslist seulement celle
  du top 100. Jeabslist n'écrit une photo du royaume que si MightPulse n'en a
  pas fait depuis 48 h, pour ne pas mélanger deux mesures dans une même courbe.
- **Alliances** : la puissance officielle Jeabslist, si récente, prime sur la
  somme des membres connus.
- **KvK** : MightPulse donne les affiches et les scores ; Jeabslist le vainqueur
  final, sans saisie manuelle.

Le quota Jeabslist du jour est compté en base (`ApiUsage`), partagé entre le
site et le worker. La synchro de fond s'arrête à `JEABSLIST_PER_DAY -
JEABSLIST_ON_DEMAND_RESERVE`.

La synchro planifiée ne consomme jamais les `ON_DEMAND_RESERVE` dernières
requêtes du jour : elles restent pour les visiteurs. Journal et quota : page `/status`.

## Déploiement (serveur)

```bash
git clone https://github.com/Charlemagne70/c2mcore.git && cd c2mcore
cp .env.example .env      # remplir : mot de passe DB, MIGHTPULSE_API_KEY et/ou JEABSLIST_API_KEY, ADMIN_TOKEN…
docker compose up -d --build
docker compose logs -f worker
```

Lancer une synchro à la main : `docker compose exec worker npm run worker -- --once jeabslist`
(ou `daily`, `kvk`).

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

## Comptes et Premium

Connexion par Discord (`/account`). Deux niveaux :

| | Gratuit | Premium |
|---|---|---|
| Site, fiches, classements, KvK | ✔ | ✔ |
| Simulateur KvK détaillé, comparaison de royaumes, `/api/kvk/predict` | — | ✔ |
| Export CSV des rosters | — | ✔ |
| API publique | sans clé : `API_ANON_PER_MIN` / `API_ANON_PER_DAY` par IP | clé personnelle : `API_PREMIUM_PER_MIN` / `API_PREMIUM_PER_DAY` |

En attendant le paiement en ligne, le Premium s'active à la main : page `/admin`
(comptes dont l'ID Discord est dans `ADMIN_DISCORD_IDS`), ou

```bash
curl -X POST https://…/api/admin/users -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H 'content-type: application/json' -d '{"user":"<pseudo ou ID Discord>","tier":"PREMIUM","days":30}'
```

Sécurité : sessions et clés API stockées sous forme d'empreinte SHA-256 ;
cookies httpOnly ; « state » anti-CSRF pour Discord ; déconnexion en POST.

## API C2MCore (lecture, JSON, CORS ouvert)

Clé API Premium : `Authorization: Bearer c2m_…` (ou `X-API-Key`, ou `?key=`).
Chaque réponse indique le quota restant (`X-RateLimit-Remaining-Day`).

| Route | Contenu |
|---|---|
| `GET /api/v1/players/{id}` | fiche fusionnée (héros, équipement, historique, sources) ; rafraîchie si > 24 h, `?refresh=0` pour l'éviter |
| `GET /api/v1/kingdoms?limit=100` | classement des royaumes |
| `GET /api/v1/kingdoms/{id}` | dernière photo, historique, alliances, top 100, KvK |
| `GET /api/v1/alliances/{id}` | membres connus et historique de puissance |
| `GET /api/v1/search?q=…` | pseudo, Governor ID (demandé aux sources s'il est inconnu), royaume, alliance |
| `GET /api/v1/status` | volumes en base, quotas des deux sources, dernières synchros |
| `GET /api/kvk/predict?a=1234&b=567` | prédiction KvK |

Les montants (puissance, kills) sont des chaînes : ils dépassent la précision
des nombres JSON.

## Développement local

```bash
npm install
cp .env.example .env   # DATABASE_URL vers un Postgres local
npx prisma migrate dev
npm run db:seed        # données FICTIVES de démo (interdit en production)
npm run dev            # site
npm run worker         # synchro (MIGHTPULSE_API_KEY et/ou JEABSLIST_API_KEY)
npm test
```

## Modèle de prédiction KvK

`src/lib/kvk/predict.ts` : puissance (top 100 en priorité) projetée avec la
croissance sur 7 jours → probabilité `A^3 / (A^3 + B^3)`, mélangée avec l'Elo
issu de l'historique KvK (poids croissant jusqu'à 40 %). Le pronostic est figé
à l'annonce de chaque affiche pour mesurer la précision (score de Brier).
