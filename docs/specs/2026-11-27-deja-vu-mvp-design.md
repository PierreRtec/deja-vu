# Déjà Vu : design V1 (MVP)

- Date : 2026-11-27
- Auteur : Pierre Rondeau (co-pilote : challenge et rédaction)
- Statut : design validé, en attente de relecture avant plan d'implémentation
- Cadre : projet construit en public, dans le cadre d'un challenge

> Document de cadrage historique, figé au 27/11/2026. L'état à jour (multi-utilisateur, onboarding guidé, dépôt Meta en JSON et non en ZIP) est décrit dans [docs/architecture.md](../architecture.md).

## 1. Problème

Scroller Instagram engloutit du temps. On y voit des infos utiles (sport, travail, finances, idées), on se dit « intéressant », on met de côté, on rescrolle, on oublie. Pour retrouver une vidéo vue il y a quelques jours, on est obligé de retourner sur Instagram et de re-scroller, ce qui relance le piège (notifications, messages, autres reels). Aucune solution simple n'existe : quand c'est trop compliqué, les gens abandonnent et continuent de scroller.

Contrainte dure mesurée le 27/11 : Instagram ne conserve l'historique de visionnage que **6 jours** (export « Depuis le début » testé deux fois). L'historique profond est irrécupérable. Le produit ne peut donc qu'**accumuler à partir de son installation**.

## 2. Utilisateurs

- Pierre : usage réel quotidien, source du premier dataset.
- Un deuxième profil (coloc, iPhone) : indispensable pour l'éval, afin de ne pas sur-ajuster sur la façon de chercher et d'oublier de Pierre.
- Cible large : tout « brain-rot » qui veut rentabiliser son temps passé sur Instagram.

## 3. Proposition de valeur

Une mémoire cherchable de ce qu'on a vu sur Instagram. On retrouve une info via un agent, au lieu de re-scroller. La donnée vue devient disponible, exploitable, interrogeable.

Promesse honnête (vu la rétention de 6 jours) : « à partir de maintenant, tu ne perds plus une vidéo vue ». Pas « retrouve tout ton passé ».

## 4. Scope V1

**Dans la V1 :**
1. Onboarding ultra simple : un bouton génère le deep-link EYI qui configure, chez Instagram, un transfert récurrent **quotidien** vers le Google Drive de l'utilisateur.
2. Ingestion quotidienne : lire le dernier export déposé dans le Drive, parser `videos_watched` et `posts_viewed`.
3. Stockage dédoublonné par URL (titre, légende, date).
4. Recherche full-text (titre + légende).
5. Un agent qui prend une requête floue et retrouve le bon reel, réponse sourcée avec les liens.
6. Protocole d'éval (recall@k) et déploiement PWA sur Vercel.

**Repoussé en v2+ :** favoris et envoi manuel d'un reel, export vers ChatGPT/cloud, connexion MCP, RAG et embeddings, notifications push, enrichissement par créateur (l'export n'a pas de champ auteur).

**v1.5 (juste après que « retrouver » marche et soit mesuré) :** debunk, c'est-à-dire étendre l'agent pour vérifier une affirmation d'un reel via recherche web.

## 5. Architecture

| Brique | Choix | Raison |
|---|---|---|
| Framework | Next.js (App Router) + PWA | Installable mobile, un seul lien, déjà fait (« Reprise de Run ») |
| Hébergement | Vercel | Cadre du challenge |
| Auth + Drive | Auth.js + Google, scope `drive.readonly` | Lire le Drive où Instagram dépose l'export |
| Base | Postgres (Neon) | Gratuit, serverless, s'intègre à Vercel |
| Recherche | Full-text Postgres (`tsvector`) d'abord | Petit volume, pas d'embeddings tant que le recall n'est pas mesuré |
| Agent | Claude via Vercel AI SDK (eve à évaluer en phase 0) | Écosystème Anthropic et Vercel |
| Ingestion | Vercel Cron quotidien | Pull le dernier export, upsert dédoublonné |

Flux :

```
Bouton onboarding → deep-link EYI (une URL)
  → Instagram configure l'export quotidien vers le Drive de l'utilisateur
    → Vercel Cron (quotidien) lit le dernier ZIP du Drive
      → parse videos_watched + posts_viewed
        → upsert dédoublonné par URL dans Postgres
          → recherche full-text + agent → l'utilisateur retrouve
```

## 6. Flux d'ingestion (détail)

- Le deep-link impose les bons réglages (section `IG_IMPRESSIONS_HISTORY`, format JSON, fréquence `ONCE_A_DAY_FOR_ONE_YEAR`), champs verrouillés pour que l'utilisateur ne se trompe pas.
- Invariant critique : **fréquence de capture ≤ rétention (6 jours)**. Le quotidien laisse une marge. Un trou de plus de 6 jours perd des vues définitivement. Le cron doit donc être fiable et alerter en cas d'échec.
- Dédoublonnage par URL : l'historique contient des doublons (même reel vu plusieurs fois).

## 7. Modèle de données (esquisse)

- `items` : `url` (clé), `type` (reel/post), `watched_at`, `title`, `caption`, `first_seen`, `last_seen`, `search_vector`.
- `eval_cases` : `id`, `user_id`, `query_text`, `target_url`, `created_at`, `found_rank` (nullable, rempli à la mesure).
- `users` : identité Google, état de l'onboarding Drive.

## 8. L'agent de recherche

Requête floue (« le truc sport où on comprime un membre pour arriver au RPE 8 plus vite ») → l'agent (Claude via AI SDK) reformule en termes de recherche → full-text Postgres → top-k → l'agent répond avec les reels candidats et leurs liens. Le LLM compense l'absence de sémantique : on mesure le recall avant d'envisager des embeddings.

## 9. Protocole d'éval

- Métrique : **recall@k**. Sur N requêtes réelles, le reel cible est-il dans les k premiers résultats ? Binaire par requête.
- Ground truth noté **en amont** : au moment où l'utilisateur perd un reel, il saisit sa requête spontanée **et** le reel cible, avant de savoir si l'outil le retrouve.
- Jeu de requêtes **figé**. Le chiffre final se mesure sur des requêtes **jamais utilisées pour régler l'agent**.
- **Multi-user** (Pierre + coloc) pour éviter le sur-ajustement sur Pierre ; généralisation à élargir plus tard.
- Seuil de succès : recall@k ≥ 80 %.
- **Bench de modèles** : Sonnet 5.5 d'abord, puis Haiku 5.5 en comparaison (recall@k atteint vs coût par requête). Ce comparatif est en soi un résultat d'éval à publier.

## 10. Écosystème Vercel à exploiter

AI SDK, Vercel Cron, Postgres/Neon, observabilité, et les plugins, skills et ressources Vercel.

### Décisions de cadrage (27/11, docs officielles via subagents)

- **eve : ÉCARTÉ pour la V1.** eve (framework d'agents durables Vercel, v1.5.0) est overkill ici : il impose Node 24, un service agent séparé, une structure monorepo `apps/web`, et le recall@k n'y est pas natif. Pour un agent à un seul outil + une éval recall@k, on reste sur l'**AI SDK seul + un script d'éval recall@k maison déterministe** (jeu figé, hit = cible dans le top-k, sans LLM). Réévaluer eve si le besoin grossit (plusieurs canaux, agents durables).
- **Agent AI SDK** : `generateText` avec `tools` (`{description, inputSchema: z.object, execute}`), multi-step via `stopWhen` (vérifier l'export exact `stepCountIs`/`isStepCount` avec `npm ls ai` avant de coder, l'API a bougé entre versions). Provider `@ai-sdk/anthropic`, `ANTHROPIC_API_KEY`. Modèle Claude = choix de Pierre.
- **Auth Drive** : Auth.js + Google, scope `drive.readonly` + `access_type: offline` + `prompt: consent`. Lecture du Drive via `files.list` (`orderBy: modifiedTime desc`) puis `files.get?alt=media`.
- **Cron** : Vercel Cron quotidien (Hobby OK, UTC, précision horaire ±1 h, sans importance ici), protégé par `CRON_SECRET` ; pas de retry auto donc upsert idempotent par URL ; durée max 300 s donc **parser par lots**.
- **Base** : Neon (`@neondatabase/serverless`), `url` en clé primaire, `INSERT ... ON CONFLICT (url) DO UPDATE`, `search_vector` en colonne générée `tsvector` + index GIN, recherche via `websearch_to_tsquery`. Config `simple` vs `french` à tester (légendes mixtes FR/EN).

## 11. Risques et inconnues

- Récurrence de l'export : confirmer que le dépôt du 28/11 arrive, sans ré-authentification, puis les suivants.
- Fiabilité du cron : un échec silencieux de plus de 6 jours perd des vues.
- Destination Drive pour d'autres utilisateurs : re-confirmer que chacun route vers son propre Drive sans agrément DTI, et que l'app lit ce Drive via OAuth.
- eve : maturité et adéquation à vérifier.
- Généralisation : dataset V1 limité (Pierre + coloc).
- Pas de champ auteur dans l'export : filtrer par créateur = enrichissement v2.
- Données sensibles : l'historique de visionnage est intime. Lecture seule du Drive, rien de superflu stocké, et cadre RGPD à poser avant le premier utilisateur externe.
- **Refresh token à persister en base (piège de cadrage).** Le cron quotidien tourne **sans l'utilisateur connecté** ; la stratégie JWT d'Auth.js ne suffit pas. Il faut un **adapter base de données** (tables Auth.js dans Neon) qui stocke le `refresh_token`, et le cron rafraîchit l'access token Google (durée ~1 h) depuis la base. Sans ça, l'ingestion automatique ne peut pas lire le Drive.
- **Scope `drive.readonly` = scope « restricted » chez Google (piège de cadrage).** En mode test (moins de ~100 utilisateurs), ça marche sans vérification Google : suffisant pour le MVP (Pierre + coloc). Pour un SaaS public, Google exige une **vérification de l'app** (audit sécurité, plusieurs semaines). Risque SaaS à planifier tôt, non bloquant pour la V1.

## 12. Plan par incréments (chaque étape vérifiée)

0. Cadrage technique : lire la doc d'eve, de l'AI SDK, de Vercel Cron, d'Auth.js + Google Drive (context7 / sources officielles).
1. Pipeline d'ingestion : Auth Google Drive + Cron + parse + base dédoublonnée. Vérifier sur le dépôt réel du 28/11.
2. Recherche full-text + PWA minimale (barre + résultats cliquables).
3. Agent (reformulation + réponse sourcée).
4. Éval recall@k + jeu de cas (Pierre + coloc).
5. Déploiement Vercel, usage réel, accumulation jusqu'au 17/12.

## 13. KPI de succès

recall@k au-dessus d'un seuil fixé par Pierre, sur un jeu figé multi-user, mesuré en usage réel avant le 17/12. C'est l'indicateur qui prouve que l'agent retrouve vraiment, et le résultat à publier.
