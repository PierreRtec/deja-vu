#!/bin/sh
# Envoie la clé OpenRouter de .env.local à Vercel (sans l'afficher), puis déploie.
set -e
cd "$(dirname "$0")/.."
key=$(sed -n 's/^OPENROUTER_API_KEY=//p' .env.local | tr -d "\"' \r\n")
[ -n "$key" ] || { echo "OPENROUTER_API_KEY absente de .env.local"; exit 1; }
printf '%s' "$key" | vercel env add OPENROUTER_API_KEY production
vercel --prod
