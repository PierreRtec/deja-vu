# Déjà Vu, notes pour les agents

Seulement ce que le code ne dit pas.

- Chaque item appartient à un utilisateur (`items.user_id`, PK `(user_id, url)`). Toute requête sur `items` ou `eval_cases` filtre par `user_id` : sans ce filtre, un compte voit l'historique d'un autre.
- Meta ne dépose pas de ZIP sur le Drive : un dossier daté par transfert quotidien, avec `videos_watched.json` et `posts_viewed.json` en clair. Les exports programmés sont incrémentaux. Le récurrent expire au bout de 1 à 3 ans selon le réglage de l'utilisateur.
- L'app OAuth Google est en mode Test : seuls les testeurs déclarés peuvent se connecter. `drive.readonly` est un scope restreint ; une ouverture au public demande une vérification Google.
- Aucune route ni aucun log ne renvoie une variable d'environnement, même partiellement. Un diagnostic n'expose que des compteurs ou des classes d'erreur. (Incident du 29/11/2026 : une route de debug a renvoyé des secrets.)
- Avant de toucher à la recherche pour un contenu introuvable : vérifier qu'il est dans `items`, puis dans les JSON du Drive. L'export de Meta a des trous ; l'ajout manuel (`/partage`, lien collé) est là pour ça.
- Un `git push` ne déploie pas : la prod se met à jour par `vercel --prod`.
- Le chiffre `recall@k` publié se mesure sur des cas jamais utilisés pour régler l'agent. Ne pas ajuster le prompt sur le jeu de test.
- Interface en français : accents, espace avant `:`, `;`, `!`, `?`, pas de tiret long.
- Vérifier : `npm run typecheck`, `npm test`, `npm run build` (le build ne doit dépendre d'aucun secret).
