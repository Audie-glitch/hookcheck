#!/bin/sh
set -eu
cd /workspace/builds/hookcheck
echo "=== HookCheck publish (shop untouched, no second repos) ==="
grep -q dist-pages .gitignore || printf '\ndist-pages\ntokens\n.wrangler\n' >> .gitignore
./node_modules/.bin/vite build
cp -f public/favicon.svg dist/favicon.svg
python3 -c 'from pathlib import Path; Path("wrangler.jsonc").write_text("{\n  \"name\": \"hookcheck\",\n  \"account_id\": \"c9ecd43e5e7edfb300f05096b7966e06\",\n  \"compatibility_date\": \"2026-08-26\",\n  \"workers_dev\": true,\n  \"assets\": { \"directory\": \"./dist\", \"not_found_handling\": \"single-page-application\" },\n  \"routes\": [{ \"pattern\": \"hook.premiumrewards.vip/*\", \"zone_name\": \"premiumrewards.vip\" }]\n}\n")'
EMAIL=$(sed -n '1p' /home/box/cf.global.token)
KEY=$(sed -n '2p' /home/box/cf.global.token)
export CLOUDFLARE_EMAIL="$EMAIL"
export CLOUDFLARE_API_KEY="$KEY"
export CLOUDFLARE_ACCOUNT_ID=c9ecd43e5e7edfb300f05096b7966e06
npx --yes wrangler@3.114.15 deploy
echo "=== worker hosts ==="
curl -sS -o /dev/null -w 'worker %{http_code}\n' --max-time 12 -A 'MoneyMaker/1.0' https://hookcheck.audiemedhurstcre.workers.dev/
curl -sS -o /dev/null -w 'wfav %{http_code} %{size_download}\n' --max-time 12 -A 'MoneyMaker/1.0' https://hookcheck.audiemedhurstcre.workers.dev/favicon.svg
curl -sS -4 --resolve hook.premiumrewards.vip:443:104.21.18.200 -o /dev/null -w 'host %{http_code}\n' --max-time 12 -A 'MoneyMaker/1.0' https://hook.premiumrewards.vip/
curl -sS -o /dev/null -w 'api %{http_code}\n' --max-time 10 -A 'MoneyMaker/1.0' https://api.premiumrewards.vip/fx
echo "=== GitHub Pages ==="
./node_modules/.bin/vite build --base /hookcheck/ --outDir dist-pages
cp -f public/favicon.svg dist-pages/favicon.svg
grep -E 'hookcheck/assets|/assets' dist/index.html dist-pages/index.html
wc -c public/favicon.svg dist/favicon.svg dist-pages/favicon.svg
git init -b main
git -c user.name='Audie-glitch' -c user.email='Audie-glitch@users.noreply.github.com' add .
git -c user.name='Audie-glitch' -c user.email='Audie-glitch@users.noreply.github.com' status -sb
git -c user.name='Audie-glitch' -c user.email='Audie-glitch@users.noreply.github.com' commit -m "Initial public source for HookCheck."
export GH_TOKEN="$(sed -n '2p' /home/box/gh)"
gh api repos/Audie-glitch/hookcheck --jq .html_url 2>/dev/null || gh repo create Audie-glitch/hookcheck --public --source=. --remote=origin --description "HookCheck"
git remote remove origin 2>/dev/null || true
git remote add origin https://github.com/Audie-glitch/hookcheck.git
printf '%s\n' '#!/bin/sh' 'case "$1" in' '  *Username*) echo x-access-token ;;' '  *Password*) sed -n "2p" /home/box/gh ;;' 'esac' > /tmp/gh-askpass.sh
chmod 700 /tmp/gh-askpass.sh
export GIT_ASKPASS=/tmp/gh-askpass.sh
export GIT_TERMINAL_PROMPT=0
git -c credential.helper= push -u origin main
rm -rf /tmp/hookcheck-pages
mkdir -p /tmp/hookcheck-pages
cp -a dist-pages/. /tmp/hookcheck-pages/
cd /tmp/hookcheck-pages
git init -b gh-pages
git -c user.name='Audie-glitch' -c user.email='Audie-glitch@users.noreply.github.com' add .
git -c user.name='Audie-glitch' -c user.email='Audie-glitch@users.noreply.github.com' commit -m "HookCheck GitHub Pages"
git remote add origin https://github.com/Audie-glitch/hookcheck.git
git -c credential.helper= push -f origin gh-pages
gh api -X POST repos/Audie-glitch/hookcheck/pages -f 'source[branch]=gh-pages' -f 'source[path]=/' || true
gh api repos/Audie-glitch/hookcheck/pages --jq '{url:.html_url,status:.status}'
rm -f /tmp/gh-askpass.sh
echo DONE
