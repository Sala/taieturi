# Tăieturi PAL

Aplicație web în română pentru tăierea panourilor PAL. Rulează pe Cloudflare Workers, cu D1 pentru setări și istoric, pe emailul autentificat.

Unitățile sunt milimetri. Aria este afișată în metri pătrați. Prima versiune ignoră cantul. Lama se scade o dată pe tăietură, fără marginile exterioare ale panoului.

## Rulare locală

```bash
npm install
cp .dev.vars.example .dev.vars
npm run db:migrate:local
npm run build
npx wrangler dev
```

Pe `localhost`, dacă lipsește JWT-ul Cloudflare Access, Worker-ul folosește emailul din `LOCAL_DEV_EMAIL` (implicit `local@taieturi.test`). Această identitate de probă nu se activează pe un hostname public.

Testele pentru lama și rotirea blocată:

```bash
npm test
```

## Ce trebuie configurat în Cloudflare

Contul Cloudflare nu a putut fi configurat din acest mediu. Proprietarul trebuie să:

1. Creeze baza D1 și să înlocuiască `database_id` din `wrangler.jsonc`:

```bash
npx wrangler d1 create taieturi
npx wrangler d1 migrations apply taieturi --remote
```

2. Publice Worker-ul:

```bash
npm run deploy
```

3. Activeze Cloudflare Access pe Worker: Workers & Pages → `taieturi` → Access → Protect this Worker behind Access, cu politica de email dorită.

4. Copieze Application Audience (AUD) și domeniul echipei, apoi să seteze variabilele Worker-ului:

- `TEAM_DOMAIN` = `https://<echipa>.cloudflareaccess.com`
- `POLICY_AUD` = tag-ul AUD al aplicației Access

Worker-ul cu Static Assets nu primește `ctx.access`. Identitatea se citește din JWT-ul `Cf-Access-Jwt-Assertion`, validat cu `TEAM_DOMAIN` și `POLICY_AUD`. Emailul din JWT este chiriașul pentru setări și istoric. Fotografia utilizatorului vine din `/cdn-cgi/access/get-identity`, când furnizorul de identitate o trimite. Ieșirea din aplicație folosește `/cdn-cgi/access/logout`.

Nu pune `LOCAL_DEV_EMAIL` în producție.
