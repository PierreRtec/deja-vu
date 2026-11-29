# Déjà Vu

Une mémoire cherchable de ce que tu as vu sur Instagram. Tu décris un reel ou un post, même de façon floue, et un agent le retrouve dans ton historique au lieu de te renvoyer scroller.

**Démo en ligne :** https://deja-vu-green.vercel.app

## Le problème

Scroller Instagram engloutit du temps. On y voit des infos utiles (sport, travail, finances, idées), on se dit « intéressant », et on oublie. Pour retrouver une vidéo vue il y a quelques jours, il faut retourner dans l'app et re-scroller, ce qui relance le piège. Aucune solution simple n'existe.

Contrainte mesurée : Instagram ne conserve l'historique de visionnage que **6 jours**, même avec un export « depuis le début ». L'historique profond est irrécupérable. Déjà Vu ne peut donc qu'**accumuler à partir de son installation**. La promesse honnête est : « à partir de maintenant, tu ne perds plus une vidéo vue », pas « retrouve tout ton passé ».

## Comment ça marche

```
Bouton d'onboarding -> deep-link EYI (une URL)
  -> Instagram configure un export quotidien vers le Google Drive de l'utilisateur
    -> un cron quotidien lit le dernier export du Drive
      -> parse videos_watched + posts_viewed (URL, légende, date)
        -> upsert dédoublonné par URL dans Postgres
          -> recherche plein texte + agent -> tu retrouves
```

La capture repose sur le mécanisme officiel de portabilité de Meta (Export/Transfer Your Information), programmé en quotidien vers le Drive de l'utilisateur. La fréquence de capture (quotidienne) reste sous la rétention (6 jours), donc aucune fenêtre n'est perdue tant que le cron tourne.

## Fonctionnalités (V1)

- Ingestion quotidienne de l'historique depuis Google Drive.
- Stockage dédoublonné par URL (titre, légende, première et dernière vue, nombre de vues).
- Recherche plein texte française, insensible aux accents et avec racinisation (`unaccent` + `french_stem`).
- Un agent (Claude via l'AI SDK) qui prend une requête floue, la reformule (synonymes, élargissement) et répond avec les reels candidats et leurs liens, sans jamais inventer d'URL.
- Protocole d'évaluation `recall@k` pour mesurer si l'agent retrouve vraiment.

**Repoussé plus tard :** vérification de contenu (debunk) en v1.5 ; favoris, export, embeddings, notifications en v2.

## Stack

| Brique | Choix |
|---|---|
| Framework | Next.js (App Router) + PWA |
| Hébergement | Vercel |
| Base | Postgres (Neon, serverless) |
| Recherche | Plein texte Postgres (`tsvector`, config `fr_unaccent`) |
| Agent | Claude via Vercel AI SDK |
| Auth + Drive | Auth.js + Google (`drive.readonly`) |
| Ingestion | Vercel Cron quotidien |

## Architecture du code

- `src/ingestion/` : `parseExport` (lit les JSON de l'export dans le ZIP, gère l'arborescence imbriquée et les fenêtres fusionnées), `dedupe` (dédoublonnage par URL), `load` (upsert par lots).
- `src/agent/` : `searchItems` (recherche plein texte pure, sans LLM, réutilisable) et `dejaVu` (l'agent et son outil).
- `src/eval/` : `recall` (harness `recall@k` pur, retriever injecté) et `retrievers` (baseline plein texte et agent).
- `app/` : l'UI PWA et les routes API (`/api/ask`, `/api/auth`, `/api/cron/ingest`).
- `db/schema.sql` : schéma Postgres (items, cas d'éval, tables Auth.js).

## Démarrage local

```bash
npm install
cp .env.local.example .env.local   # puis remplir les valeurs
node --env-file=.env.local --import tsx scripts/applySchema.ts
npm run dev
```

Variables d'environnement : voir `.env.local.example` (base Neon, clé du modèle, OAuth Google, secret du cron).

Charger un export Instagram local dans la base :

```bash
node --env-file=.env.local --import tsx src/ingestion/load.ts <chemin-du-zip>
```

## Évaluation (recall@k)

La question n'est pas « est-ce que ça compile » mais « est-ce que l'agent retrouve vraiment ». On mesure donc `recall@k` : sur N requêtes réelles, le reel cible est-il dans les k premiers résultats renvoyés ?

- La vérité terrain se note **au moment où l'utilisateur perd un reel** (sa requête spontanée et le reel cible), avant de savoir si l'outil le retrouve.
- Le chiffre final se mesure sur un jeu de requêtes jamais utilisé pour régler l'agent.
- Un contrainte en base (`eval_cases.target_url` référence `items.url`) empêche d'enregistrer un cas dont la cible n'a pas été réellement captée : le KPI reste honnête.

```bash
node --env-file=.env.local --import tsx scripts/addCase.ts --target <url> "ma requête floue"
node --env-file=.env.local --import tsx scripts/evalRecall.ts          # baseline plein texte
node --env-file=.env.local --import tsx scripts/evalRecall.ts --agent  # avec l'agent
```

## Vie privée

L'historique de visionnage est une donnée intime. Le Drive est lu en lecture seule, rien d'inutile n'est stocké, et les scripts de diagnostic n'affichent que des compteurs, jamais le contenu.

## Statut

V1 : recherche en ligne et fonctionnelle. Ingestion automatique câblée (s'active avec une app OAuth Google). Projet construit dans le cadre d'un challenge, développé en public.

## Licence

MIT.
