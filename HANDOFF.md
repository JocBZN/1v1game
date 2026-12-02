# HANDOFF: unde am rămas (30 nov 2026)

> **Pentru Claude pe celălalt PC:** citește întâi fișierul ăsta, apoi `README.md` și `seo/PATCHES.md`. Utilizatorul vorbește română.
> **Reguli de lucru cu utilizatorul:** **push automat pe `main` când termini** (fără să mai întrebi; din 26 nov), dar numai după ce `npm test` și `npm run build` trec. Verifică mereu output-ul push-ului, fără bucle lungi de așteptare, fără emoji în UI.

## Proiectul pe scurt
- **1v1game.net** („Duel”): duel 1v1 în browser, 3 runde pe jocuri alese la întâmplare din **12**: trivia, steaguri, șah, cub Rubik, Split the shape, Guess the color, One-shot golf, Timeline, Opinion, Release year, The right price, Followers. Câștigi 2 din 3.

## 2 dec: paginile traduse sunt înapoi (SEO)
- Commit-ul `9fabf14` (28 nov, „English only”) a fost anulat: `/es/ /pt/ /fr/ /de/ /it/ /ro/ /pl/ /tr/` răspund din nou 200, cu hreflang reciproc în pagini și în `sitemap-i18n.xml` (189 URL-uri × 9 limbi). Motiv: în Search Console tocmai paginile traduse erau pe pozițiile 2–10, iar redirectul în masă spre `/` le scotea din index.
- Homepage-ul are din nou în HTML linkuri spre toate paginile de joc (`nav aria-label="Games"`) și spre limbi, ca Google să le găsească și fără sitemap.
- URL-urile necunoscute dau acum **404 + `X-Robots-Tag: noindex`** (tot cu aplicația în pagină), nu 200 cu homepage-ul (soft 404).
- De făcut în Search Console după deploy: retrimite `sitemap_index.xml` și cere indexarea pentru `/ro/`, `/es/`.

## 30 nov, seara: statistici live la /admin + căutare 15 s

- `https://1v1game.net/admin` (orice user, parola = `ADMIN_TOKEN` din Railway Variables, setat pe 30 nov). Se reîncarcă singură la 10 s.
- Arată: cine e online acum și ce face (meci / caută / cameră / pe site), dueluri în curs pe tip, grafic online pe 24 h (în memorie, se resetează la deploy), azi (vizitatori noi/reveniți din `users.last_seen`, jucători, dueluri, conturi, Premium vândut, cine a atins limita), dueluri pe oră, jocuri azi, top jucători azi, retenție, 30 de zile (inclusiv venit). JSON la `/admin/stats.json`.
- Matchmaking: caută un om 15 s înainte de bot (`searchTimeMs` în `server/src/game.ts`); fereastra de rating crește repede (250 + 400/s), deci oricine caută se întâlnește cu oricine în ~4 s.

## 30 nov: Premium ($6.99 o singură dată) + limită zilnică + reclame (cod gata, conturile le face utilizatorul)
- **Limită:** conturile free au **5 dueluri ranked pe zi** (UTC, reset la 02:00 ora României). Duelurile cu prietenii și „Practice a game” nu se numără. Contorul e în tabelul `daily_duels`, verificarea e în `server/src/game.ts` → `joinQueue` (evenimentul `queue:limit`, clientul arată `LimitSheet`).
- **Premium** (`server/src/premium.ts`, `server/src/payments.ts`): plată unică prin **Stripe Managed Payments** (merchant of record: Stripe încasează și plătește TVA-ul UE). **Lemon Squeezy a închis înscrierile noi** (30 nov), de aceea Stripe.
  - Ce primești: dueluri nelimitate, **12 caractere** (`client/src/components/Characters.tsx`, tier `premium` în `server/src/icons.ts`), **10 bordere** (2 gratis, 8 Premium; `client/src/components/Frame.tsx`), nume colorat + insigna PRO, efecte la victorie, VS auriu, statistici detaliate în profil, fără reclame.
  - Webhook: `POST /api/webhooks/stripe` (semnătura `Stripe-Signature` verificată, max 5 min veche; `checkout.session.completed` / `async_payment_succeeded` pornește Premium, `charge.refunded` complet îl oprește). Payment Link-ul primește `client_reference_id=u<id>`. Tabelul `purchases`, coloanele `users.premium`, `premium_at`, `avatar_frame`.
  - Doar conturile înregistrate pot cumpăra (guest → signup întâi).
- **Reclame:** Google AdSense, bannere responsive, **doar pe Home și pe ecranul de rezultat**, niciodată în duel, niciodată pentru Premium (`client/src/components/AdSlot.tsx`). CSP-ul permite Google doar când `ADSENSE_CLIENT` e setat. `/ads.txt` se generează din `ADSENSE_CLIENT`.
- **Politica de confidențialitate** (`/privacy`) are acum secțiunile „Premium and payments” și „Advertising”.

### Ce trebuie să facă utilizatorul (fără asta, Premium arată „Coming very soon” și nu apar reclame)
1. **Stripe: făcut pe 30 nov** (contul, produsul, linkul și webhook-ul le-a făcut utilizatorul; sesiunea lui Stripe nu ajungea în browserele pe care le folosește Claude).
   - Payment Link: `https://buy.stripe.com/8x2dRb6P75T09TWdzbfIs00` (după plată → `https://1v1game.net/?premium=thanks#/premium`).
   - Webhook `https://1v1game.net/api/webhooks/stripe` cu `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `charge.refunded`.
   - Railway: `STRIPE_PAYMENT_LINK` (setat de Claude) și `STRIPE_WEBHOOK_SECRET` (setat de utilizator, secret).
   - Verificat live: linkul răspunde 200; webhook-ul respinge cererile nesemnate cu 400 `bad_signature` (deci secretul e activ).
   - De verificat: dacă produsul are **Managed Payments** pornit (altfel TVA-ul nu e gestionat de Stripe). Utilizatorul nu are firmă: contul e de persoană fizică; veniturile se declară în Declarația unică (de întrebat un contabil).
2. **AdSense: făcut pe 30 nov (de Claude, în Chrome)**
   - Contul AdMob existent (aplicația Daily History, `pub-2338557822432313`) a fost extins la AdSense pentru site-uri.
   - Site-ul 1v1game.net: **verificat prin ads.txt**, **examinarea a fost cerută** (status „Se pregătește”; durează câteva zile până la 2 săptămâni).
   - 2 unități *Display, responsive*: „Home banner” `1080244303` și „Results banner” `7454080967`.
   - Railway: `ADSENSE_CLIENT=ca-pub-2338557822432313`, `ADSENSE_SLOT_HOME=1080244303`, `ADSENSE_SLOT_RESULT=7454080967` (setate). Live: scriptul se încarcă, CSP-ul nu blochează nimic, unitățile sunt „unfilled” până la aprobare (normal).
   - **De făcut după aprobare:** AdSense → Confidențialitate și mesaje → Reglementări europene → mesajul de consimțământ pentru 1v1game.net (numele site-ului, linkul `https://1v1game.net/privacy` și sigla sunt deja salvate). Butonul „Publicați” era blocat cât timp site-ul nu era aprobat.
   - Rețeaua de la birou a utilizatorului (Zscaler) arată o pagină de confirmare pentru 1v1game.net (domeniu nou, necategorizat); nu e o problemă a site-ului.
3. Pentru un test fără bani: Stripe *Test mode* (card 4242 4242 4242 4242), cu un Payment Link și un webhook de test.

## 27 nov: golf cu crosă și teren de minigolf real (`client/src/modes/GolfRound.tsx`)
- **Crosa:** cât tragi (de oriunde), un putter văzut de sus apare în spatele mingii, pe direcția loviturii, și se îndepărtează cu cât tragi mai tare (avânt maxim 11 unități, `BACKSWING`). La eliberare, crosa vine în minge (110 ms), lovitura se trimite la contact, odată cu sunetul `putt`, apoi crosa trece puțin de minge și dispare (170 ms). Cu „reduced motion”, lovitura pleacă imediat.
- **Terenul:** gazon artificial verde cu dungi de tuns, bordură și obstacole din lemn cu umbră, gaură albă cu cupa închisă la culoare, steag roșu, minge cu umbră. Totul e SVG, fără imagini; id-urile din `<defs>` sunt unice prin `useId`.

## 26 nov, după-amiaza: SEO terminat pe partea de cod
- **Audit cu crawler pe toate cele 217 URL-uri din sitemap-uri:** toate răspund 200, canonical corect, hreflang reciproc, JSON-LD valid, `alt` la toate imaginile. Problemele au scăzut de la 139 la ~30, iar cele rămase sunt minore: pagini-unealtă cu 200–240 de cuvinte și câteva titluri traduse de 61–68 de caractere.
- **Paginile englezești ale jocurilor** (`server/src/seo.ts`):
  - textele învechite au fost scoase: „Math”, „five games”, „friend invites coming soon”;
  - punctajele sunt cele reale (trivia pe stele, cub 2.000 + 1.500);
  - fiecare pagină are acum secțiunile „About”, „Tips to win” și 4–5 întrebări frecvente (și în JSON-LD FAQ), cu ~500–750 de cuvinte în loc de ~220;
  - lista celor 12 jocuri e într-o singură constantă, `GAMES_SENTENCE`;
  - brandul „ | 1v1game” se adaugă în titlu doar dacă titlul rămâne sub 60 de caractere;
  - paleta e cea nouă.
- **Paginile cu steaguri** (EN și cele 9 limbi): secțiunile „Flags that are easy to mix up” (grupurile din `LOOKALIKES`, cu nume traduse prin `Intl.DisplayNames`) și „How to learn the flags faster”. Textele traduse sunt în `seo/data/extras-i18n.mjs` → `FLAG_STUDY`.
- **Pachetul `seo/`:**
  - footer-ul nu mai trimite la `/mental-math`;
  - `llms.txt` conține cele 12 jocuri;
  - 7 descrieri au fost scurtate, iar `check.mjs` acceptă acum maximum 165 de caractere;
  - paleta e cea nouă, inclusiv în widget-ul pentru alte site-uri.
- **Homepage:** titlul e acum „1v1game – Free 1v1 Games Online: Trivia, Flags & Chess”.
- **Rămas intenționat:** paginile englezești existente apar și în `sitemap.xml`, și în `sitemap-i18n.xml`. E necesar pentru hreflang, iar Google acceptă.

## Ce s-a făcut pe 25–26 nov (totul e live, commit `1d44196` + cel de după)
1. **Redesign minimalist:** paleta „curiosities” (`#46425e` slate, `#15788c` teal, `#00b9be` cyan, `#ffeecc` cream, `#ffb0a3` peach, `#ff6973` coral), butoane și carduri plate, fără emoji nicăieri (iconițe lucide, steaguri SVG). Play e un buton lat teal, rating-ul e o linie simplă.
2. **Calcul mental scos de tot.** `/mental-math` face 301 spre `/1v1-games`. Textele SEO (toate cele 9 limbi) nu-l mai menționează.
3. **Cubul:** 3 minute, scopul e **o față întreagă sau o cruce** de o culoare dată (`server/src/cube/model.ts` → `goalProgress`). Când ții apăsat pe cub, rândul prins se luminează și se rotește odată cu degetul; dacă dai drumul sub o treime de rotire, revine.
4. **Jocuri noi:**
   - `split` (forme pop-culture, o tăietură cât mai aproape de 50/50; `modes/shapes.ts`);
   - `color` (RGB, 15 s, ΔE perceptual);
   - `golf` (fizică deterministă pe server în `server/src/golf/physics.ts`, clientul doar animă traseul);
   - `timeline` (4 evenimente, drag-and-drop cu `Reorder` din motion);
   - **estimare** (`modes/estimate.ts` + `modes/estimate-data.ts`, ecran comun `client/src/modes/EstimateRound.tsx`): `opinion` (388 de întrebări: 76 de fapte + 312 „câte încap”, calculate din dimensiuni reale), `year` (118 titluri, 1980–2023), `price` (48 de obiecte, USD), `followers` (27; cifrele sunt aproximative pentru 2025 și trebuie actualizate din când în când).
5. **Stele de dificultate 1–5** pe fiecare întrebare (`stars` în `server/data/questions.json`; steagurile 1/3/5). Punctele cresc cu stelele (★ 350–525 … ★★★★★ 950–1425). Stelele se recalibrează singure din rata reală de răspunsuri corecte (tabelul `question_stats`, după 15 răspunsuri, reîmprospătat la 10 min).
6. **Rating:** Glicko-2, apoi trei multiplicatori (`server/src/duel/results.ts` → `ratingFactors`): streak +10%/rezultat la rând (max +50%), marja de scor ×0.8…×1.4, istoricul (win rate) ×0.85…×1.15. Ecranul de rezultat arată motivele ca etichete.
7. **Pagini SEO noi:** `/split-the-shape`, `/color-game`, `/mini-golf`, `/timeline-game`, `/estimation-game`, `/guess-the-year`, `/price-guessing-game`, `/followers-game`. IndexNow trimis pe 26 nov (213 URL-uri).
8. **Atenție la build:** `seo/scripts/check.mjs` pică dacă o descriere depășește limita (ex. RO 172 de caractere). Dacă build-ul pică, Railway nu face deploy și site-ul rămâne pe versiunea veche. Rulează `npm run build` înainte de push.
9. Teste: 110/110 (`npm test`).

## Istoric: ce s-a făcut pe 25 nov (SEO)
- Cum funcționează potrivirea: Play caută un adversar live timp de 5 secunde. Dacă nu găsește, primești un **ghost** (reluarea unui meci al unui jucător real) sau un **bot**. Ratinguri Glicko-2, ligi Bronze → Legend, clasament doar pentru conturile înregistrate. Guest automat, cu buton de login/register.
- Monorepo: `server/` (Node, TypeScript, Express, Socket.io, better-sqlite3) și `client/` (React, Vite, Tailwind v4). `seo/` conține pachetul de pagini multilingve.
- **GitHub:** https://github.com/JocBZN/1v1game (privat), branch `main`.
- **Railway:** proiectul **duel**, serviciul **duel**, cu volum `/data` (baza de date SQLite) și domeniile 1v1game.net și www. **De azi, serviciul e conectat la repo:** fiecare push pe `main` face deploy automat. Build: `Dockerfile` (`npm run build`, care rulează și `build:seo`).

## Ce s-a făcut azi (totul e live și verificat)
1. **P1, homepage-ul gol pentru Google:**
   - Textul homepage-ului (H1, linkuri) e acum **în afara `#root`** în `client/index.html`, deci nu mai depinde de `/api/guest`. Se vede sub joc și e ascuns în timpul unui duel (clasa `body.in-duel`).
   - `robots.txt`: `Allow: /api/guest` înainte de `Disallow: /api/`, plus ambele sitemap-uri.
   - Guest-ii care n-au jucat niciodată se șterg automat după 48 h (`pruneIdleGuests` în `server/src/db.ts`, rulează la pornire și la fiecare 6 h).
2. **P2, texte oneste:** titluri, descrieri, H1-uri și JSON-LD descriu potrivirea reală (adversar live, apoi ghost sau calculator). Handoff-ul de la birou presupunea greșit că se joacă doar contra unui bot. În `seo/data/i18n.mjs`: `FEATURES = { friend: false, ranked: true }`.
3. **P3, pachetul SEO în `seo/`:**
   - 177 de pagini: `/es/ /pt/ /fr/ /de/ /it/ /ro/ /pl/ /tr/`, hub-uri, categorii, categorii englezești noi (`/quiz/world-capitals/ space/ music/ art-literature/`), `/quiz-of-the-day/`, `/general-knowledge-questions/`, steaguri pe continente, `/quiz-widget/`, `/embed/<lang>.html`, `/flags/*.svg`, `sitemap-i18n.xml` (189 URL-uri), `llms.txt`.
   - Se regenerează la fiecare build (`npm run build:seo` = build + check). `seo/public` e în `.gitignore`.
   - Servit de `server/src/seo-pack.ts`, înainte de rutele jocului: CSP cu hash pentru scripturile inline, iar `/embed/` e singura cale care poate fi pusă în iframe.
   - Paginile englezești existente au acum hreflang (citit din `sitemap-i18n.xml`). Footer-ul, hub-ul `/quiz`, `/trivia` și `/flag-quiz` au linkuri spre paginile noi.
   - Steagurile englezești pentru Europa, Asia, Africa și Oceania rămân la URL-urile vechi `/flag-quiz/<regiune>`. North America și South America sunt pagini noi.
4. **P4, www → apex:** exista deja în `server/src/security.ts` (redirect 308).
5. **Teste (atunci):** 93/93. Teste noi: `server/test/seo-pack.test.ts` și `server/test/guest-prune.test.ts`.
6. **Deploy:** commit `7be11ab`, deploy din GitHub reușit. Verificat live: toate paginile noi răspund 200, H1-ul e pe `/`, hreflang e prezent, robots e corect, embed-ul poate fi pus în iframe.
7. **IndexNow:** trimis pentru 204 URL-uri (`npm run indexnow -w server`). Scriptul citește acum ambele sitemap-uri.
8. Pe Railway, proiectul creat din greșeală la deploy („overflowing-magic”) a fost redenumit **1v1game**. **Trebuie șters** (vezi mai jos).
9. **Search Console (25 nov):**
   - `sitemap-i18n.xml` a fost trimis. Imediat după trimitere statusul era „Nu s-a putut prelua”; e normal, la fel a fost și primul sitemap, care a trecut apoi pe „Succes”.
   - Request indexing făcut pe 10 URL-uri: `/`, `/es/`, `/ro/`, `/pt/`, `/fr/`, `/de/`, `/it/`, `/quiz-of-the-day/`, `/general-knowledge-questions/`, `/quiz/world-capitals/`.
   - Homepage-ul era deja indexat. Paginile noi apăreau „Descoperită – nu este indexată” sau „Google nu cunoaște adresa”. E normal: indexarea ia de la câteva zile la 2–3 săptămâni pentru un domeniu nou.
10. **Bing:** contul Microsoft nu e logat în Chrome, așa că `sitemap-i18n.xml` NU a fost adăugat manual. Bing a primit oricum toate cele 204 URL-uri prin IndexNow și găsește sitemap-ul în `robots.txt`.

## Ce mai e de făcut, în ordine
1. ~~Șterge proiectul Railway „1v1game”~~ **Făcut pe 26 nov** (`projectDelete: true`). Rămâne doar proiectul **duel**.
2. **Google Search Console, în fiecare zi câteva minute** (limita e de ~10 cereri pe zi; pe 26 nov dimineața cota era încă depășită, deci nimic nou cerut). Request indexing, în ordinea asta:
   - **întâi** paginile jocurilor noi: `/split-the-shape`, `/color-game`, `/mini-golf`, `/timeline-game`, `/estimation-game`, `/guess-the-year`, `/price-guessing-game`, `/followers-game`;
   - apoi paginile pentru căutări generale, adăugate pe 25 nov seara (commit `72723f5`, live, trimise deja prin IndexNow, 210 URL-uri): `/1v1-games`, `/quiz-games`, `/trivia-games`, `/brain-games`, `/2-player-games`, `/geography-games`;
   - `/pl/`, `/tr/`, `/quiz/space/`, `/quiz/music/`, `/quiz/art-literature/`, `/quiz-widget/`;
   - hub-urile pe limbi: `/es/quiz/`, `/ro/quiz/` etc.;
   - paginile cu steaguri: `/flag-quiz/north-america/`, `/es/quiz-banderas/` etc.;
   - categoriile pe limbi.

   Lista completă e în `https://1v1game.net/sitemap-i18n.xml`. Verifică în Sitemaps că `sitemap-i18n.xml` a trecut pe „Succes”. Urmărește raportul Indexare → Pagini: numărul de pagini indexate ar trebui să crească în 1–3 săptămâni.
3. **Bing Webmaster Tools:** loghează-te cu contul Microsoft și adaugă `https://1v1game.net/sitemap-i18n.xml` (`sitemap.xml` e deja trimis).
3b. **Ce mai aduce pagini indexate mai repede:** backlinkuri. Postările din `seo/LAUNCH.md`, listarea pe AlternativeTo, itch.io, CrazyGames/Poki și directoare de quiz-uri, plus widget-ul pus pe bloguri. Fără linkuri externe, Google indexează un domeniu nou încet.
4. **Peste 2–4 săptămâni:** GSC → Performance, filtrat după țară și query. Extinzi paginile care prind afișări.
5. **Features** (detalii în `seo/FEATURE-SPEC.md`):
   - **vs Friend asincron:** link `/c/<cod>`, `noindex`, imagine OG dinamică, share pe WhatsApp/Messenger/Discord. După lansare: `FEATURES.friend = true` în `seo/data/i18n.mjs`, apoi push (build-ul regenerează tot).
   - Opțional: botul să fie marcat clar ca bot în UI (acum are nume uman și doar eticheta „async”).
   - UI-ul jocului în limba vizitatorului (`?lang=`): paginile noi trimit deja `/?lang=es` etc.
6. **Promovare:** după ce Google reindexează homepage-ul, postările din `seo/LAUNCH.md` (Reddit, Product Hunt, HN, AlternativeTo). Le postează utilizatorul.
7. Opțional, din handoff-ul vechi:
   - Railway Variables: `ADMIN_TOKEN` (statistici la `/admin`), `GA4_ID`, `CLARITY_ID`, `CONTACT_EMAIL`;
   - Search Console: verifică că statusul `sitemap.xml` e „Succes”.

## Cum lucrezi pe alt PC
- `git clone https://github.com/JocBZN/1v1game.git`, apoi `npm ci`, apoi `npm run dev` (server pe 3001, client pe 5173).
- Build complet: `npm run build`. Teste: `npm test`.
- Deploy = `git push` pe `main` (Railway face deploy automat). După deploy, dacă s-au schimbat pagini: `npm run indexnow -w server`.
- Railway CLI: `npm i -g @railway/cli`, `railway login`, apoi `railway link` și alegi proiectul **duel**.
- Contul GitHub conectat la Railway are acces la repo (a fost acordat azi).
