# Déjà Vu

[![CI](https://github.com/PierreRtec/deja-vu/actions/workflows/ci.yml/badge.svg)](https://github.com/PierreRtec/deja-vu/actions/workflows/ci.yml)
[![Licence : MIT](https://img.shields.io/badge/licence-MIT-blue.svg)](LICENSE)

**Une mémoire cherchable de ce que tu as vu sur Instagram.** Décris un reel, même de façon floue, et un agent le retrouve dans ton historique, au lieu de te renvoyer scroller.

[Application en ligne](https://deja-vu-green.vercel.app) · [Architecture et décisions (anglais)](docs/architecture.md) · [English version](README.md)

<p align="center">
  <img src="docs/images/search.png" alt="Recherche : une requête floue, l'agent répond avec les reels correspondants et leurs liens" width="270" />
  &nbsp;
  <img src="docs/images/onboarding.png" alt="Onboarding : six étapes illustrées pour programmer l'export quotidien d'Instagram vers Google Drive" width="270" />
</p>

<sub>Captures réalisées sur des données de démonstration synthétiques.</sub>

## Pourquoi

On voit passer une info utile sur Instagram (un exercice, une recette, une astuce d'argent), on se dit « intéressant », et elle disparaît. Pour la retrouver, il faut re-scroller, ce qui relance le piège.

Instagram ne conserve l'historique de visionnage que **6 jours** : le passé est irrécupérable. Déjà Vu fait une promesse plus étroite et honnête : **à partir de maintenant, tu ne perds plus un reel vu.**

## Comment ça marche

1. **Connexion avec Google** (lecture seule de ton Drive).
2. **Programmation de l'export quotidien d'Instagram** vers ton Drive. Un écran guidé montre les six étapes du parcours Meta, avec de vraies captures. Environ 3 minutes, une seule fois.
3. **Chaque nuit**, et à l'ouverture de l'app, Déjà Vu lit le dernier export de ton Drive et ajoute à ton historique privé les reels et posts que tu as vus. Un bouton « vérifier mon Drive » le fait à la demande.
4. **Tu demandes avec tes mots.** Un agent (Claude) reformule ta requête, cherche plusieurs fois dans ton historique si besoin, et répond avec les reels correspondants et leurs liens. Il n'invente jamais de lien.
5. **Tu cherches une personne ?** Décris-la (« le gars qui parle de vrai marketing ») ou donne un nom. Si le compte n'est pas dans ton historique, l'agent vérifie s'il existe sur Instagram et te le dit.
6. **Un reel manque ?** L'export de Meta a des trous. Partage le reel depuis Instagram vers Déjà Vu (app installée, Android), ou colle son lien dans la recherche.

La capture repose sur le mécanisme officiel de portabilité de Meta (« Exporter vos informations »), pas sur du scraping. Les reels ajoutés à la main et les comptes cherchés par leur nom sont lus sur les pages d'intégration publiques d'Instagram. Détails, alternatives et compromis : [docs/architecture.md](docs/architecture.md).

## Héberger ta propre instance

Ton historique reste dans ta base, sur ton compte Vercel. Le bouton crée une base Neon, demande cinq valeurs et construit l'app, tables comprises. Suis d'abord le [guide d'auto-hébergement](docs/self-hosting.md) (en anglais) : environ 15 minutes, configuration OAuth Google comprise.

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FPierreRtec%2Fdeja-vu&project-name=deja-vu&repository-name=deja-vu&env=ANTHROPIC_API_KEY%2CAUTH_SECRET%2CAUTH_GOOGLE_ID%2CAUTH_GOOGLE_SECRET%2CCRON_SECRET&envDescription=Anthropic+API+key+for+the+agent%2C+an+Auth.js+secret%2C+your+Google+OAuth+client%2C+and+a+secret+for+the+daily+cron.&envLink=https%3A%2F%2Fgithub.com%2FPierreRtec%2Fdeja-vu%2Fblob%2Fmaster%2Fdocs%2Fself-hosting.md&stores=%5B%7B%22type%22%3A%22integration%22%2C%22integrationSlug%22%3A%22neon%22%2C%22productSlug%22%3A%22neon%22%2C%22protocol%22%3A%22storage%22%7D%5D)

## Ce qui vaut la lecture

- **Mesuré, pas affirmé.** Le succès se définit en `recall@k` : le reel perdu est-il dans les k premières réponses ? La vérité terrain se note au moment où l'on perd un reel, avant de savoir si l'outil le retrouve, et une contrainte en base refuse les cas dont la cible n'a jamais été captée.
- **Simple avant malin.** Recherche plein texte Postgres avec une configuration française sur mesure (accents retirés, racinisation), et un LLM qui apporte la sémantique. Des embeddings seulement si le recall mesuré montre que le plein texte est le goulot.
- **Privé par construction.** Chaque requête est cloisonnée à l'utilisateur connecté, le Drive est en lecture seule, l'endpoint de l'agent est plafonné, et aucune route n'affiche de secret. Le modèle de sécurité et les incidents rencontrés pendant le développement sont documentés.

## Voir aussi

[`instagram-watch-history`](https://github.com/PierreRtec/instagram-watch-history) : le parseur d'export derrière Déjà Vu, en bibliothèque et en commande autonomes. Transforme ton export Instagram en CSV de tout ce que tu as regardé, créateurs et hashtags compris.

## Stack

| | |
|---|---|
| Application | Next.js (App Router), PWA installable, déployée sur Vercel |
| Auth | Auth.js v5 avec Google, sessions en base |
| Données et recherche | Neon Postgres, `tsvector` avec une configuration `fr_unaccent` |
| Agent | Claude via le Vercel AI SDK, trois outils, 8 étapes au plus, secours OpenRouter facultatif |
| Ingestion | Vercel Cron, quotidien, idempotent |

## Développer en local

Prérequis : Node.js 22 ou plus, une base [Neon](https://neon.tech), une clé API Anthropic et un client OAuth Google (procédure dans `.env.local.example`).

```bash
npm install
cp .env.local.example .env.local   # puis renseigner les valeurs
node --env-file=.env.local --import tsx scripts/applySchema.ts
npm run dev
```

Charger un export Instagram local (ZIP) dans l'historique d'un utilisateur (`users.id`) :

```bash
node --env-file=.env.local --import tsx src/ingestion/load.ts --user <id> <chemin-du-zip>
```

Vérifications lancées par la CI à chaque push :

```bash
npm run typecheck && npm test && npm run build
```

## Évaluer l'agent

```bash
# Enregistrer un cas au moment où tu perds un reel : ta requête spontanée et le reel visé
node --env-file=.env.local --import tsx scripts/addCase.ts --user <id> --target <url> "ma requête floue"

# Mesurer recall@1, 3, 5, 10
node --env-file=.env.local --import tsx scripts/evalRecall.ts --user <id>          # baseline plein texte
node --env-file=.env.local --import tsx scripts/evalRecall.ts --user <id> --agent  # avec l'agent
```

Les scores seront publiés ici, y compris s'ils sont faibles, dès qu'il y aura assez de cas réels.

## Statut

Version 1 en ligne : connexion Google, onboarding guidé, ingestion automatique quotidienne et recherche par agent. L'app OAuth Google est en mode Test : seuls les testeurs déclarés peuvent se connecter (`drive.readonly` est un scope restreint, dont l'ouverture au public demande une vérification Google). Pour l'utiliser, [héberge ta propre instance](docs/self-hosting.md). Construit en public, dans le cadre d'un challenge.

## Contribuer

Issues et pull requests bienvenues : voir [CONTRIBUTING.md](CONTRIBUTING.md). Pour signaler une faille en privé : [SECURITY.md](SECURITY.md).

## Licence

[MIT](LICENSE) © Pierre Rondeau
