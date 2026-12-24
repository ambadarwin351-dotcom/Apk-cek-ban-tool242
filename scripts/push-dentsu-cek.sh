#!/bin/bash
# Push dentsu_cek sur main via la session GitHub enregistrée dans .auth/gh/
# (aucun code device à retaper tant que la session est valide).
set -e
cd "$(dirname "$0")/.."
export GH_CONFIG_DIR="$PWD/.auth/gh"
GH=".tools/ghdist/bin/gh"
if [ ! -x "$GH" ]; then
  echo "gh introuvable (.tools/ghdist/bin/gh) : relancer l'installation du device code."
  exit 1
fi
if ! "$GH" auth status >/dev/null 2>&1; then
  echo "Session GitHub absente/expirée : relancer le device code (gh auth login --web),"
  echo "saisir le code sur https://github.com/login/device, puis relancer ce script."
  exit 1
fi
"$GH" auth setup-git
git config user.name "Alva'sDev"
git config user.email "ambadarwin351-dotcom@users.noreply.github.com"
git add -A
git commit -m "${1:-V20.7.x : mise à jour dentsu_cek}"
git push origin main
echo "Push OK -> Vercel redéploie automatiquement."
