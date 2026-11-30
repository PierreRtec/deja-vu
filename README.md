# Déjà Vu

Une mémoire cherchable de ce que tu as vu sur Instagram. Tu décris un reel ou un post, même de façon floue, et un agent le retrouve dans ton historique au lieu de te renvoyer scroller.

**Démo en ligne :** https://deja-vu-green.vercel.app

## Le problème

Scroller Instagram engloutit du temps. On y voit des infos utiles (sport, travail, finances, idées), on se dit « intéressant », et on oublie. Pour retrouver une vidéo vue il y a quelques jours, il faut retourner dans l'app et re-scroller, ce qui relance le piège. Aucune solution simple n'existe.

Contrainte mesurée : Instagram ne conserve l'historique de visionnage que **6 jours**, même avec un export « depuis le début ». L'historique profond est irrécupérable. Déjà Vu ne peut donc qu'**accumuler à partir de son installation**. La promesse honnête est : « à partir de maintenant, tu ne perds plus une vidéo vue », pas « retrouve tout ton passé ».

## Comment ça marche

```
Connexion Google (lecture seule du Drive)
  -> onboarding guidé : l'utilisateur programme « Exporter vos informations »
     vers son Google Drive, tous les jours (captures du vrai parcours Meta)
    -> Meta dépose chaque jour un dossier daté avec videos_watched.json et posts_viewed.json
      -> un cron quotidien (ou le bouton « vérifier mon Drive ») lit les derniers dépôts
        -> parse (URL, titre, légende, date) puis upsert dédoublonné par utilisateur et URL
          -> recherche plein texte + agent -> tu retrouves
```

La capture repose sur le mécanisme officiel de portabilité de Meta (« Exporter vos informations »), programmé tous les jours vers le Drive de l'utilisateur, au format JSON. Les envois programmés sont incrémentaux. La fréquence de capture (quotidienne) reste sous la rétention (6 jours), donc aucune fenêtre n'est perdue tant que l'export tourne. L'export récurrent expire au bout de 1 à 3 ans selon le réglage choisi.

## Fonctionnalités (V1)

- Multi-utilisateur : chaque compte Google ne voit que son propre historique.
- Onboarding du nouvel utilisateur : six étapes illustrées pour programmer l'export Meta vers son Drive.
- Ingestion quotidienne depuis Google Drive, plus un bouton « vérifier mon Drive » pour importer sans attendre.
- Stockage dédoublonné par utilisateur et URL (titre, légende, première et dernière vue, nombre de vues).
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

- `src/ingestion/` : `parseExport` (JSON de l'export, en clair depuis le Drive ou dans un ZIP), `dedupe` (dédoublonnage par URL), `load` (upsert par lots, scopé à un utilisateur), `ingestFromDrive` (lecture des derniers dépôts Meta sur le Drive).
- `src/drive/` : client Google Drive minimal en REST.
- `src/agent/` : `searchItems` (recherche plein texte pure, sans LLM, filtrée par utilisateur) et `dejaVu` (l'agent et son outil).
- `src/eval/` : `recall` (harness `recall@k` pur, retriever injecté) et `retrievers` (baseline plein texte et agent).
- `app/` : l'UI PWA (connexion, onboarding, recherche) et les routes API (`/api/ask`, `/api/sync`, `/api/auth`, `/api/cron/ingest`).
- `db/schema.sql` : schéma Postgres (items, cas d'éval, tables Auth.js). `scripts/migrate*.ts` : migrations d'une base existante.
- `tests/` : tests des fonctions pures (`npm test`), sans base ni réseau.

## Démarrage local

```bash
npm install
cp .env.local.example .env.local   # puis remplir les valeurs
node --env-file=.env.local --import tsx scripts/applySchema.ts
npm run dev
```

Variables d'environnement : voir `.env.local.example` (base Neon, clé du modèle, OAuth Google, secret du cron).

Charger un export Instagram local (ZIP) dans l'historique d'un utilisateur (`users.id`) :

```bash
node --env-file=.env.local --import tsx src/ingestion/load.ts --user <id> <chemin-du-zip>
```

Vérifier avant de pousser :

```bash
npm run typecheck && npm test && npm run build
```

## Évaluation (recall@k)

La question n'est pas « est-ce que ça compile » mais « est-ce que l'agent retrouve vraiment ». On mesure donc `recall@k` : sur N requêtes réelles, le reel cible est-il dans les k premiers résultats renvoyés ?

- La vérité terrain se note **au moment où l'utilisateur perd un reel** (sa requête spontanée et le reel cible), avant de savoir si l'outil le retrouve.
- Le chiffre final se mesure sur un jeu de requêtes jamais utilisé pour régler l'agent.
- Une contrainte en base (`(eval_cases.user_id, target_url)` référence `items(user_id, url)`) empêche d'enregistrer un cas dont la cible n'a pas été réellement captée pour cet utilisateur : le KPI reste honnête.

```bash
node --env-file=.env.local --import tsx scripts/addCase.ts --user <id> --target <url> "ma requête floue"
node --env-file=.env.local --import tsx scripts/evalRecall.ts --user <id>          # baseline plein texte
node --env-file=.env.local --import tsx scripts/evalRecall.ts --user <id> --agent  # avec l'agent
```

Les scores seront publiés ici, y compris s'ils sont faibles, dès que le jeu de cas réels sera constitué.

## Vie privée

L'historique de visionnage est une donnée intime :

- l'app exige une connexion, et chaque recherche est cloisonnée à l'historique de son propriétaire ;
- le Drive est lu en lecture seule, rien d'inutile n'est stocké ;
- les scripts de diagnostic n'affichent que des compteurs, jamais le contenu ;
- les captures de l'onboarding sont anonymisées.

## Statut

V1 en ligne : connexion Google, onboarding, ingestion automatique quotidienne et recherche par agent. L'app OAuth Google est en mode Test : seuls les testeurs déclarés peuvent se connecter (`drive.readonly` est un scope restreint, dont l'ouverture au public demande une vérification Google). Projet construit dans le cadre d'un challenge, développé en public.

## Licence

MIT.
