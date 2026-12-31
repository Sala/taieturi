# Tăieturi PAL

Aplicație web în română pentru tăierea panourilor PAL. Rulează pe Cloudflare Workers, cu D1 pentru setări și istoric, pe emailul autentificat.

Unitățile sunt milimetri. Aria este afișată în metri pătrați. Prima versiune ignoră cantul. Lama se scade o dată pe tăietură, fără marginile exterioare ale panoului.

Domeniul de producție este `https://timmobimar.salagean.dev`. Configurația din `wrangler.jsonc` atașează acest hostname ca Custom Domain.

## Rulare locală

```bash
npm install
cp .dev.vars.example .dev.vars
npm run db:migrate:local
npm run build
npx wrangler dev
```

Pe rulare locală, dacă lipsește JWT-ul Cloudflare Access, Worker-ul folosește emailul din `LOCAL_DEV_EMAIL` (implicit `local@taieturi.test`). Wrangler poate rescrie hostname-ul local la Custom Domain-ul din `wrangler.jsonc`; identitatea de probă rămâne activă doar pentru cererile locale. Această identitate nu se activează pe un hostname public.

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
   - Deploy command: `npx wrangler deploy`
   - Root directory: lasă gol (rădăcina repo-ului)
8. Salvează. Un push ulterior pe `main` pornește un build nou și publică versiunea.

Comanda de deploy citește `wrangler.jsonc`, inclusiv Custom Domain-ul `timmobimar.salagean.dev`. Zona `salagean.dev` trebuie să fie activă pe același cont Cloudflare. Pentru Custom Domain, Cloudflare creează DNS-ul și certificatul; nu adăuga manual un CNAME pe acest hostname.

### Unde apare versiunea live

După un build reușit: **Workers & Pages** → **taieturi** → **Deployments**. Acolo vezi istoricul build-urilor, logurile și versiunea activă de producție. URL-ul public este `https://timmobimar.salagean.dev` după ce domeniul este atașat. Până atunci, Worker-ul poate răspunde și pe subdomeniul `*.workers.dev`.

## Ce trebuie să facă proprietarul o singură dată

Contul Cloudflare nu a fost configurat din mediul de lucru. Proprietarul trebuie să:

1. Autentifice Wrangler, dacă nu este deja autentificat:

```bash
npx wrangler login
```

2. Creeze baza D1 și să înlocuiască placeholder-ul `database_id` din `wrangler.jsonc` cu ID-ul întors de comandă:

```bash
npx wrangler d1 create taieturi
```

3. Aplice migrările pe baza remote, după ce `database_id` este cel real:

```bash
npx wrangler d1 migrations apply taieturi --remote
```

4. Activeze Cloudflare Access pe Worker: **Workers & Pages** → `taieturi` → **Access** → **Protect this Worker behind Access**, cu politica de email dorită. Protecția pe Worker acoperă Custom Domain-ul, rutele, `workers.dev` și preview-urile.

5. Copieze Application Audience (AUD) și domeniul echipei, apoi să seteze variabilele Worker-ului:

- `TEAM_DOMAIN` = `https://<echipa>.cloudflareaccess.com`
- `POLICY_AUD` = tag-ul AUD al aplicației Access

Locul durabil pentru aceste valori este blocul `vars` din `wrangler.jsonc`. După ce le completezi, fă commit și push pe `main`, ca Workers Builds să le publice.

6. Conecteze repo-ul GitHub `Sala/taieturi` la Worker, după pașii din secțiunea **Publicare automată cu Workers Builds**.

Worker-ul cu Static Assets nu primește `ctx.access`. Identitatea se citește din JWT-ul `Cf-Access-Jwt-Assertion`, validat cu `TEAM_DOMAIN` și `POLICY_AUD`. Emailul din JWT este chiriașul pentru setări și istoric. Fotografia utilizatorului vine din `/cdn-cgi/access/get-identity`, când furnizorul de identitate o trimite. Ieșirea din aplicație folosește `/cdn-cgi/access/logout`.

Nu pune `LOCAL_DEV_EMAIL` în producție.

### Variabilele din dashboard sunt rescrise la deploy

Dacă `TEAM_DOMAIN` și `POLICY_AUD` sunt setate doar în dashboard, un deploy ulterior le rescrie cu valorile din `wrangler.jsonc`. Acum acele valori sunt `""`. Wrangler șterge variabilele existente înainte să aplice config-ul, exceptând cazul în care folosești `--keep-vars` sau `keep_vars = true`. Pune valorile reale în `wrangler.jsonc`, sau folosește `--keep-vars` la deploy dacă vrei să păstrezi ce ai setat doar în dashboard. Secretele Worker nu sunt șterse la deploy, dar aplicația nu folosește secrete.
