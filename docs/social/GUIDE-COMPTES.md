# Nconnectiw LOOKIA m3a Facebook w Instagram

Les étapes b tertib. Les textes li ghadi tcopier kaynin f [PROFILS.md](PROFILS.md).

**Ma t3ti l 7ta wa7ed** mot de passe, code SMS, wla `META_APP_SECRET`. Dir double authentification (2FA) f kol compte.

## 1. Page Facebook
1. Dkhel b profil dyalek: https://www.facebook.com/pages/create
2. Smiya **LOOKIA**, catégorie **Logiciel**, w présentation mn PROFILS.md.
3. 7et `visuels/profil-1080.jpg` w `visuels/couverture-facebook.jpg`.

## 2. Instagram
1. Créer compte jdid f l'application Instagram, b email li ghadi yb9a dyal LOOKIA.
2. **Paramètres › Type de compte et outils › Passer à un compte professionnel › Entreprise**.
3. Rebto b la Page: **Modifier le profil › Page › LOOKIA**. Bla had l'étape, LOOKIA ma ghadi tchouf ghir Facebook.

## 3. TikTok
Créer compte, 7et tswira w bio. Safi: f lewwel ghadi tnchr nta mn téléphone.

## 4. L'app Meta
Smiyat les menus f Meta kaytbeddlo merra merra. Ila ma l9itich chi 7aja, sift liya capture (**bla secret**).

1. https://developers.facebook.com/apps › **Créer une app**, b nefs profil li admin dyal la Page. Smiya: `LOOKIA Publication`.
2. Khtar l'usage dyal **gestion des Pages** w dyal **Instagram** (API m3a connexion Facebook), type **Entreprise**.
3. Zid had les autorisations:
   `pages_show_list`, `pages_read_engagement`, `pages_manage_posts`, `instagram_basic`, `instagram_content_publish`, `business_management`
4. F **Facebook Login › Paramètres › URI de redirection OAuth valides**:
   `http://localhost:8000/api/social/oauth/facebook/callback`
   Ila Meta ma 9eblatch `localhost`, khelliha khawya daba w jerreb l'étape 5. Ila ma khdmatch, chouf « Ila localhost ma khdamch ».
5. **Paramètres de l'app › Général**: copier l'ID w la clé secrète **nichan** f `backend/.env`:
   ```
   META_APP_ID=...
   META_APP_SECRET=...
   ```
6. Sedd LOOKIA w 3awed 7ello b `start-lookia.bat`.

App Review ma khasshach, 7it l'app ghir l les comptes dyalek nta.

## 5. Boutique LOOKIA w l'connexion
1. F http://localhost:5173/inscription créer boutique smitha **LOOKIA** (machi compte démo), b mot de passe jdid.
2. **Réseaux sociaux › Comptes › Connecter Facebook**. Khtar la Page **w** compte Instagram, w 9bel ga3 les autorisations.
3. Cliqui **Vérifier** f kol compte: khass yban « tout fonctionne ».

### Ila localhost ma khdamch
1. Beddel les mots de passe par défaut lli f README (admin, démo, stock): m3a tunnel complet, LOOKIA katwelli bayna f internet.
2. F `backend/.env` dir `APP_DEBUG=false`.
3. 7ell `start-tunnel.bat --full` w copier l'adresse `https://….trycloudflare.com/api/social/oauth/facebook/callback` f l'étape 4.4.
4. 3awed « Connecter Facebook », mn b3d sedd tunnel. Had l'adresse khassha ghir l login.

## 6. Les brouillons
Ana li ndirha, wla nta mn dossier `backend`:
```
php artisan lookia:import-drafts email-dyal-boutique
```
Ghadi ybano f **Publications › Brouillons**. Walo kaytnchr: kol post khassek tft7o, tqrah w tprogrammih. Les dates li qtara7t f [CALENDRIER.md](CALENDRIER.md).

## Mli ykoun lnchr
- PC cha3el w `start-lookia.bat` khddam.
- L Instagram: `start-tunnel.bat` me7loul (kayban fih ghir les images).
- TikTok: télécharger l'média mn LOOKIA, nchr mn téléphone, w cliqui « Je l'ai publiée moi-même ».

## Ila lpost kayban ghir lik
L'app Meta mazal f mode développement. Khassha trddo **En ligne**, w Meta kaytleb lien tabet dyal confidentialité:
1. 3mmer `editor` w `email` f `frontend/src/features/public/legalTexts.js`.
2. `node docs/social/build-legal.mjs` kaycréer `docs/social/legal/`.
3. N7etto had dossier f GitHub Pages (fabor), w l'adresse f l'app Meta. Lien dyal suppression des données: `…/confidentialite.html#suppression`.
