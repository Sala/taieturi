# Tăieturi PAL

Aplicație web în română pentru tăierea panourilor PAL. Rulează pe Cloudflare Workers, cu D1 pentru setări și istoric, pe emailul autentificat.

Unitatea de măsură este o setare pe email: milimetri, centimetri sau metri. Implicit rămân milimetrii. Numele pieselor este tot o setare pe email și este ascuns implicit; rândul unei piese arată atunci doar lățimea, înălțimea, cantitatea, rotirea și ștergerea. Numele panourilor rămân vizibile. Pe planul de tăiere, o piesă fără nume afișat folosește lățime × înălțime dacă încape. Afișarea, introducerea cotelor, planul de tăiere, istoricul și printul folosesc unitatea aleasă. Calculele interne rămân în milimetri. Aria este afișată în unitatea pătratică corespunzătoare: mm², cm² sau m². Prima versiune ignoră cantul. Lama se scade o dată pe tăietură, fără marginile exterioare ale panoului.

Domeniul de producție este `https://timmobimar.salagean.dev`. Hostname-ul rămâne atașat în dashboard; `wrangler.jsonc` nu definește rute.

## Rulare locală

```bash
npm install
cp .dev.vars.example .dev.vars
npm run db:migrate:local
npm run build
npx wrangler dev
```

Pe rulare locală, dacă lipsește JWT-ul Cloudflare Access, Worker-ul folosește emailul din `LOCAL_DEV_EMAIL` (implicit `local@taieturi.test`). Identitatea de probă rămâne activă doar pentru cererile locale. Această identitate nu se activează pe un hostname public.

Testele pentru lama și rotirea blocată:

```bash
npm test
```

## Publicare automată cu Workers Builds

Fiecare push pe `main` trebuie să construiască și să publice Worker-ul prin **Cloudflare Workers Builds**, nu prin GitHub Actions. Repo-ul nu are workflow GitHub și nu folosește secrete GitHub.

Numele Worker-ului din dashboard trebuie să fie `taieturi`, la fel ca `name` din `wrangler.jsonc`. Altfel build-ul eșuează.

### Conectarea repo-ului `Sala/taieturi`

1. Autentifică-te în [dashboard-ul Cloudflare](https://dash.cloudflare.com/) pe contul care deține zona `salagean.dev`.
2. Deschide **Workers & Pages**.
3. Dacă Worker-ul `taieturi` există deja: selectează-l → **Settings** → **Builds** → **Connect**.
4. Dacă Worker-ul nu există: **Create application** → **GitHub**.
5. Instalează și autorizează aplicația GitHub **Cloudflare Workers & Pages** pe contul sau organizația care deține repo-ul, dacă ți se cere.
6. Alege repo-ul **Sala/taieturi**.
7. Configurează build-ul:
   - Production branch: `main`
   - Build command: `npm run build`
   - Deploy command: `npm run deploy`
   - Root directory: lasă gol (rădăcina repo-ului)
   - API token: păstrează tokenul de build și adaugă permisiunea **D1 Edit**. Tokenul implicit Workers Builds nu poate aplica migrări D1.
8. Salvează. Un push ulterior pe `main` pornește un build nou și publică versiunea.

Zona `salagean.dev` trebuie să fie activă pe același cont Cloudflare. Custom Domain-ul de producție rămâne configurat în dashboard.

### Unde apare versiunea live

După un build reușit: **Workers & Pages** → **taieturi** → **Deployments**. Acolo vezi istoricul build-urilor, logurile și versiunea activă de producție. URL-ul public este `https://timmobimar.salagean.dev`.

## Configurare Cloudflare

Valorile de producție stau în dashboard, nu în git.

1. Leagă baza D1 `taieturi` la binding-ul `DB` din Workers & Pages → `taieturi` → Settings → Bindings. `wrangler.jsonc` păstrează doar numele bazei, fără `database_id`.
2. Păstrează domeniul custom în dashboard. Repo-ul nu definește rute; `workers_dev` rămâne `false`.
3. Lasă Workers Builds să aplice migrările remote la fiecare deploy. `npm run deploy` rulează `npm run build`, apoi `wrangler d1 migrations apply DB --remote`, apoi `wrangler deploy`. Migrările deja aplicate sunt sărite. Dacă o migrare eșuează, deploy-ul se oprește. Comanda de deploy din dashboard trebuie să fie `npm run deploy`, nu `npx wrangler deploy`.
4. Activează Cloudflare Access pe Worker, apoi setează variabilele Worker-ului în dashboard:

- `TEAM_DOMAIN` = `https://<echipa>.cloudflareaccess.com`
- `POLICY_AUD` = tag-ul AUD al aplicației Access

`keep_vars` lasă variabilele din dashboard neschimbate la deploy.

Worker-ul cu Static Assets nu primește `ctx.access`. Identitatea se citește din JWT-ul `Cf-Access-Jwt-Assertion`, validat cu `TEAM_DOMAIN` și `POLICY_AUD`. Emailul din JWT este chiriașul pentru setări și istoric. Fotografia utilizatorului vine din `/cdn-cgi/access/get-identity`, când furnizorul de identitate o trimite. Ieșirea din aplicație folosește `/cdn-cgi/access/logout`.

Nu pune `LOCAL_DEV_EMAIL` în producție.
