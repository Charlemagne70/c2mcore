# C2MCore

Première base de l’API Kingshot : une API REST à nous, une base SQLite locale
et une recherche sur les données déjà consultées. Jeabslist fournit les données
en amont ; le navigateur n’a jamais accès à sa clé.

## Démarrer

1. Copier `.env.example` vers `.env` et renseigner `JEABSLIST_API_KEY`.
2. Exporter les variables du fichier `.env` dans le terminal.
3. Lancer `python3 server.py`.

Le serveur écoute sur `http://localhost:8000`. Il utilise uniquement la
bibliothèque standard Python.

## Routes

- `GET /health`
- `GET /api/v1/players/{governor_id}`
- `GET /api/v1/players/{governor_id}/{section}` (`standings`, `heroes`, `history`, `prep`, `events`, `island`)
- `GET /{kingdom_id}/{governor_id}` (fiche joueur partageable)
- `GET /api/v1/alliances/{alliance_id}?kid={kingdom_id}`
- `GET /api/v1/kingdoms/{kingdom_id}`
- `GET /api/v1/kingdoms/index` (plages de royaumes de l’événement de transfert actuel)
- `GET /api/v1/kingdoms/{kingdom_id}/map` (entités observées et scan de zone `x/y/r`)
- `GET /api/v1/kingdoms/{kingdom_id}/leaderboard?type=3`
- `GET /api/v1/kingdoms/{kingdom_id}/calendar`
- `GET /api/v1/kingdoms/{kingdom_id}/events`
- `GET /api/v1/kingdoms/{kingdom_id}?view=kvk`
- `GET /api/v1/kingdoms/{kingdom_id}?view=forecast`
- `GET /api/v1/search?q={texte}&limit=20`
- `GET /api/v1/sync/status` (état de la file de mise à jour)
- `GET /openapi.json` (spécification OpenAPI 3.1)

Chaque nouvelle consultation de fiche appelle Jeabslist puis met à jour
l’enregistrement local. Les fiches sont servies depuis le cache local pendant
5 minutes ; ajouter `?refresh=1` force une nouvelle requête. Les sections complémentaires d'un joueur sont chargées à la demande. La carte expose les entités observées et permet de demander un scan d'une zone carrée de rayon maximal 30 cases. La recherche interroge uniquement ces enregistrements locaux ; elle ne
peut donc retrouver que les données déjà récupérées via notre API. Une première
stratégie de collecte large reste à définir.

La recherche utilise FTS5 (SQLite) avec recherche par préfixe et classement
pertinent. La fiche d’un royaume indexe aussi ses meilleurs joueurs, alliances
et identifiants de membres ; les profils des membres sont ensuite ajoutés à une
file de collecte persistante. Une recherche par ID joueur déclenche une
consultation directe de la source.

Pour protéger la clé de test, l’API limite les appels amont à 45 par minute et
900 par jour. Le collecteur de fond se réserve jusqu’à 700 appels par jour et
35 par minute, afin de garder une marge pour les recherches interactives. Il
reprend sa file après redémarrage, réessaie les erreurs et vise une actualisation
toutes les 24 heures pour chaque fiche déjà en file. `C2MCORE_SYNC_ENABLED=0`
désactive le collecteur ; `GET /api/v1/sync/status` et l’onglet
« Synchronisation » affichent la progression et les erreurs récentes.

La source fournit 2 234 royaumes dans les plages actuellement annoncées, puis
chaque royaume peut référencer près de 100 alliances et plusieurs dizaines de
milliers de profils. Avec un budget de 700 appels quotidiens et un appel par
fiche, la file complète ne peut pas être rafraîchie en 24 heures : la cible de
24 h s’applique aux fiches déjà servies, mais la première collecte globale
avance au rythme du quota et de la capacité amont. Pour garantir une couverture
fraîche de tous les joueurs, il faudra un endpoint groupé ou un quota amont bien
plus élevé. Les horodatages
`fetched_at` indiquent quand notre service a consulté la source ; la source peut
elle-même renvoyer une donnée mise en cache.

## Déploiement actuel

Sur le VPS, Nginx sert le site et l’API en HTTPS à `https://143.20.134.70/`,
avec redirection HTTP → HTTPS. Le certificat Let's Encrypt pour l’IPv4 est
renouvelé par le timer `c2mcore-certbot-renew.timer`. `c2mcore.service` reste
lié à `127.0.0.1:8000`. La clé est stockée dans `/etc/c2mcore/c2mcore.env`,
avec des permissions limitées au service. La base est conservée dans
`/var/lib/c2mcore/data.sqlite3`.

- Voir le service : `systemctl status c2mcore`
- Lire ses journaux : `journalctl -u c2mcore -f`
- Redémarrer : `systemctl restart c2mcore`
