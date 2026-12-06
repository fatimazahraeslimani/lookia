# LOOKIA vu par une propriétaire de boutique

*Revue du 7 novembre 2026. Point de vue : la gérante d'une boutique de mode au Maroc (caftans, djellabas, prêt-à-porter) qui se demande si elle achète LOOKIA pour gérer son commerce.*

## En bref

**Ce qui la convainc déjà :** le catalogue avec photos, le stock et ses alertes, les achats fournisseurs, les fiches clientes, un rôle « gestionnaire de stock », le tableau de bord, l'essayage virtuel par IA et le studio de publications Instagram / Facebook / TikTok. Le tout en dirhams, sur ordinateur comme sur téléphone, en clair ou en sombre.

**Ce qui l'aurait fait renoncer :** la caisse. Pas de recherche d'article, pas de remise, pas de moyen de paiement, pas de crédit client (le fameux « je vous paie le reste la semaine prochaine »), pas de retour ni d'échange. **C'est corrigé dans cette version** (section 1).

**Ce qui reste à faire avant qu'elle l'utilise sans réserve :** un vrai ticket et une facture avec ICE, le stock par taille et couleur, les bénéfices, un rôle vendeuse, l'arabe. Chaque point a son plan ci-dessous, avec une taille (S = moins d'une journée, M = 2 à 3 jours, L = une semaine, XL = plus) et un ordre de priorité (section 4).

Légende des statuts : **✅ Fait** dans cette version · **🟡 En partie** · **⏳ Prévu**

---

## 1. Caisse et paiements (le lot de cette version)

| # | Problème constaté | Impact pour la boutique | Ce qui a été fait / prévu | Taille | Statut |
|---|---|---|---|---|---|
| 1.1 | La vente se faisait dans une liste déroulante, sans recherche, limitée aux 100 premiers articles | Au-delà de 100 articles, impossible de vendre le reste ; la vendeuse cherche longtemps pendant que la cliente attend | Nouvelle **caisse** : recherche au fil de la frappe (nom ou référence, avec le stock affiché), touche Entrée ou **douchette code-barres** (recherche exacte de la référence), quantités +/−, prix modifiable | M | ✅ |
| 1.2 | Aucune remise possible, sauf en changeant le prix à la main | Les gestes commerciaux ne laissent aucune trace ; le chiffre d'affaires réel est faux | Remise en **%** ou en **DH** sur le ticket, plafonnée au total, enregistrée et affichée sur la vente | S | ✅ |
| 1.3 | Pas de moyen de paiement, pas de « montant reçu », pas de monnaie rendue | Impossible de faire sa caisse le soir (espèces vs carte) | Espèces, carte, virement, chèque, avoir ; **paiement mixte** ; boutons de billets rapides et **monnaie à rendre** affichée en grand | M | ✅ |
| 1.4 | Pas de paiement partiel ni de crédit client : une vente était « payée » ou « en attente » | L'acompte et le crédit, très courants, se géraient dans un cahier | **Acompte / paiement en plusieurs fois** ; statuts *Payée*, *Partiellement payée*, *En attente*, *Retournée*, *Annulée* ; bouton **Encaisser** sur la vente ; filtre **« À encaisser »** | M | ✅ |
| 1.5 | Impossible de créer une cliente pendant la vente | Il fallait abandonner la vente pour aller créer la fiche | **« + Nouvelle cliente »** directement dans la caisse (nom, téléphone) ; la caisse affiche aussi son avoir et ce qu'elle doit | S | ✅ |
| 1.6 | Une vente pouvait être validée malgré un stock insuffisant (seul un message d'alerte s'affichait) | Stock négatif, ventes impossibles à livrer | La validation est bloquée tant qu'un article manque, avec un message clair | S | ✅ |
| 1.7 | Pas de retour ni d'échange : seulement l'annulation de toute la vente | Cas quotidien en boutique (mauvaise taille, cadeau) impossible à gérer proprement | **Retour article par article** (remise au prorata, remise en stock automatique), remboursement (espèces, carte, virement) ou **avoir** ; **échange** = retour en avoir puis nouvelle vente payée avec cet avoir, enchaînés en un clic | M | ✅ |
| 1.8 | L'annulation ne remboursait rien | Écart entre la caisse et l'application | L'annulation remet en stock ce qui n'a pas été retourné et rembourse ce qui a été payé (moyen au choix, l'avoir revient sur la fiche) | S | ✅ |
| 1.9 | Deux ventes enregistrées au même instant pouvaient recevoir le même numéro (erreur serveur) | Une vente perdue un samedi chargé | Numérotation avec nouvel essai automatique (ventes V-…, retours R-…, achats A-…) | S | ✅ |
| 1.10 | Le coût d'achat n'était pas mémorisé sur chaque ligne vendue | Impossible de calculer le vrai bénéfice passé | Le coût est désormais figé sur chaque ligne au moment de la vente (base des futurs rapports, voir 3.1) | S | ✅ |
| 1.11 | Fermer un formulaire (Échap ou tap à côté) effaçait tout sans prévenir | Une vente de cinq articles perdue d'un geste, surtout sur téléphone | La caisse, l'encaissement et le retour demandent **« Abandonner les modifications ? »** ; sur téléphone, le tap à côté est ignoré | S | 🟡 À étendre aux formulaires produit, achat, mouvement et paramètres (S) |
| 1.12 | Liste des ventes : recherche par numéro seulement, filtres perdus en revenant d'une vente | Retrouver « la vente de Madame Alami » était laborieux | Recherche par **nom ou téléphone** de la cliente, filtres et page gardés dans l'adresse, colonne **Reste à payer**, messages d'aide quand la liste est vide | S | ✅ |
| 1.13 | Fiches clientes sans solde, sans lien WhatsApp | Les relances se faisaient à la main | Colonnes **Total acheté**, **Reste à payer**, **Avoir** ; bouton **WhatsApp** (06… → +212 6…) avec message de relance prérempli ; historique avec « Encaisser » et « Nouvelle vente pour elle » | S | ✅ |
| 1.14 | Supprimer une cliente transformait ses ventes en ventes comptoir | Une dette ou un avoir pouvait disparaître | Suppression **refusée** tant qu'il reste un montant dû ou un avoir | S | ✅ |
| 1.15 | Le chiffre d'affaires ne tenait pas compte des retours | Tableau de bord trop optimiste | Les retours sont déduits du chiffre d'affaires et du total acheté par cliente | S | ✅ |
| 1.16 | Le chiffre d'affaires compte les ventes non encore payées | La gérante ne voit pas d'un coup d'œil l'argent réellement encaissé | Ajouter une carte **« Encaissé »** (somme des paiements) à côté du chiffre d'affaires, et un **« À encaisser »** total | S | ⏳ |
| 1.17 | Une cliente peut être créée deux fois (même téléphone) | Soldes éparpillés sur deux fiches | Avertir si le téléphone existe déjà, proposer de choisir la fiche existante ; outil de fusion | S | ⏳ |
| 1.18 | Une vente ne s'ouvrait plus (chargement sans fin) si elle n'existait pas | Écran bloqué | Message d'erreur avec retour à la liste | S | ✅ (fiche produit et notifications : voir 6.6) |

---

## 2. Ticket, facture et obligations au Maroc

| # | Problème | Impact | Plan | Taille | Statut |
|---|---|---|---|---|---|
| 2.1 | « Imprimer » imprime tout l'écran de l'application (menus compris) | Aucun ticket à remettre à la cliente | Feuille d'impression dédiée : **ticket 80 mm** (imprimante thermique) et **facture A4**, avec QR ou lien vers la vente | M | ⏳ |
| 2.2 | Les paramètres n'ont ni logo, ni adresse, ni téléphone, ni **ICE, RC, IF, Patente, CNSS** | Une facture légale est impossible pour une cliente professionnelle | Nouvelle section « Ma boutique » dans Paramètres, reprise sur tous les documents (le logo du kit de marque du Studio peut servir) | S | ⏳ |
| 2.3 | Pas de TVA | Boutiques assujetties obligées de tout refaire à part | TVA **optionnelle** par boutique (taux par défaut, HT / TTC sur la facture), désactivée par défaut pour les petites boutiques | M | ⏳ |
| 2.4 | Pas de série de factures distincte | Numérotation non conforme si elle facture | Série **F-AAAA-NNNN** générée à la demande depuis une vente ; avoir (note de crédit) lié aux retours | M | ⏳ |
| 2.5 | Le ticket ne peut pas être envoyé | Les clientes demandent souvent le ticket sur WhatsApp | Bouton « Envoyer le ticket » (lien WhatsApp avec PDF ou lien public signé) | S | ⏳ |
| 2.6 | Les achats fournisseurs n'ont pas de bon imprimable | Pas de bon de commande à envoyer | Même gabarit A4 pour les bons de commande | S | ⏳ |

---

## 3. Stock, bénéfices et rapports

| # | Problème | Impact | Plan | Taille | Statut |
|---|---|---|---|---|---|
| 3.1 | Aucun bénéfice ni marge dans les statistiques | Elle ne sait pas ce qu'elle gagne vraiment | Rapport **marge** par période, catégorie et article, à partir du coût figé sur chaque ligne (1.10) | M | ⏳ (base prête) |
| 3.2 | Les quantités par **taille / couleur** ne sont que des étiquettes : une vente ne change que le total du produit | « Il reste des M en noir ? » : impossible de répondre | Vrai stock par variante : `variant_id` sur les lignes de vente, d'achat et les mouvements ; choix de la taille dans la caisse ; alertes par variante ; variantes gardées (non recréées) à l'enregistrement | XL | ⏳ |
| 3.3 | Pas de code-barres | La douchette ne lit que la référence | Champ code-barres (EAN-13 ou Code 128 généré), **impression d'étiquettes** (planche A4 et imprimante d'étiquettes) ; la caisse accepte déjà la douchette | M | ⏳ |
| 3.4 | Pas de **clôture de caisse** | Le soir, elle recompte sans comparaison | Écran « Caisse du jour » : encaissements par moyen, remboursements, fond de caisse, écart constaté, impression | M | ⏳ |
| 3.5 | Périodes fixes (7 / 30 / 90 / 365 jours) | Pas de « aujourd'hui », « ce mois-ci » ni de dates libres | Sélecteur de période avec dates libres et raccourcis | S | ⏳ |
| 3.6 | Pas d'articles « dormants » | Le stock qui ne tourne pas immobilise de l'argent | Liste des articles sans vente depuis N jours, avec valeur immobilisée | S | ⏳ |
| 3.7 | Pas d'export ni d'import (CSV / Excel) | Comptable non servie ; saisie du catalogue article par article | Export CSV/Excel des ventes, paiements, produits, clientes, mouvements ; import de produits depuis un modèle Excel | M | ⏳ |
| 3.8 | Le coût d'achat est écrasé à chaque réception | Valeur de stock approximative | Coût moyen pondéré (CMP) à la réception | S | ⏳ |
| 3.9 | Réception d'achat tout ou rien, pas de dette fournisseur | Livraisons partielles mal suivies | Réception partielle ; paiements fournisseurs et solde dû, comme pour les clientes | M | ⏳ |
| 3.10 | Le formulaire de mouvement de stock est encore limité à 100 articles | Même blocage que l'ancienne caisse | Réutiliser la recherche de la caisse | S | ⏳ |

---

## 4. Équipe, rôles et sécurité

| # | Problème | Impact | Plan | Taille | Statut |
|---|---|---|---|---|---|
| 4.1 | Pas de rôle **vendeuse / caissière** : seule la gérante peut encaisser | Elle doit confier son compte (et tous les chiffres) à son employée | Rôle « Vendeuse » : caisse, encaissements, retours, fiches clientes ; sans achats, coûts, marges ni paramètres. Chaque vente garde le nom de la vendeuse (déjà enregistré) | M | ⏳ |
| 4.2 | Le gestionnaire de stock voit le chiffre d'affaires et les dernières ventes sur son tableau de bord | Fuite d'informations financières | Tableau de bord limité au stock pour ce rôle, filtré aussi côté serveur | S | ⏳ |
| 4.3 | Les comptes de démonstration gardent leurs mots de passe d'origine | Risque réel dès que l'application est en ligne | **À faire avant toute utilisation réelle** : changer les mots de passe des comptes admin, démo et stock, ou supprimer ces comptes | S | ⏳ (action de la gérante) |
| 4.4 | Aucune sauvegarde planifiée | Une panne de disque = toute l'activité perdue | Sauvegarde quotidienne de la base et des photos (compressée, 30 jours gardés, copie hors de la machine) + bouton « Télécharger mes données » | M | ⏳ |
| 4.5 | Journal d'activité en codes techniques (`sale.create`) et incomplet | Difficile de savoir qui a fait quoi | Libellés en français, page dédiée filtrable ; ajout des modifications clientes et des annulations d'achat (paiements, retours et annulations de vente : déjà tracés) | S | 🟡 |

---

## 5. Langue

| # | Problème | Impact | Plan | Taille | Statut |
|---|---|---|---|---|---|
| 5.1 | Interface uniquement en français | Une partie des vendeuses et des gérantes préfèrent l'arabe | Système de traduction (fichiers de textes), **arabe** avec mise en page de droite à gauche, choix de la langue par utilisateur ; l'arabe et la darija existent déjà pour les légendes IA du Studio | XL | ⏳ |
| 5.2 | Deux devises « DH » et « MAD » proposées, fuseaux horaires en codes bruts (« America/New_York ») | Confusion dans les paramètres | Une seule option « Dirham (MAD) », fuseaux en français, Casablanca par défaut | S | ⏳ |

---

## 6. Confort d'utilisation au quotidien

| # | Problème | Impact | Plan | Taille | Statut |
|---|---|---|---|---|---|
| 6.1 | Aucun accompagnement après l'inscription : tableau de bord plein de zéros, bouton « Nouvelle vente » alors qu'il n'y a aucun article | Première impression décourageante | Carte **« Premiers pas »** : infos de la boutique → premier article → première vente → inviter un collaborateur, cochée automatiquement | S | ⏳ |
| 6.2 | Formulaire produit technique : « SKU » obligatoire, prix sans devise, pas d'aperçu des photos, variantes qui débordent sur téléphone | Saisie lente et décourageante | « Référence (code article) » avec génération automatique, « DH » sur les prix et marge en direct, aperçu et retrait des photos, variantes sur plusieurs lignes avec libellés | M | ⏳ |
| 6.3 | Une seule petite croix (12 px) supprime une photo produit, sans confirmation | Photos perdues par erreur | Bouton de 44 px, confirmation, message de réussite | S | ⏳ |
| 6.4 | Erreurs affichées seulement en message éphémère dans certains formulaires (achats, paramètres, équipe), libellés non reliés aux champs | On ne sait pas quel champ corriger | Erreur sous chaque champ, contour rouge, libellés reliés (accessibilité) | S | 🟡 (caisse, encaissement, retour : fait) |
| 6.5 | Recherche différente sur chaque page ; recherche globale limitée aux produits et cachée sur téléphone | On ne retrouve pas une cliente ou une vente depuis la barre du haut | Une recherche commune (300 ms après la frappe) ; recherche globale produits + clientes + ventes, loupe dans la barre sur téléphone | M | 🟡 (ventes : fait) |
| 6.6 | Chargement sans fin si une fiche produit ou les notifications échouent | Écran bloqué | Message d'erreur avec « Réessayer » | S | 🟡 (fiche vente : fait) |
| 6.7 | Filtres perdus sur Achats et Mouvements | Il faut refiltrer à chaque retour | Filtres dans l'adresse, comme Ventes et Produits | S | ⏳ |
| 6.8 | Pas de pagination sur Clientes, Fournisseurs, Catégories, Notifications ; pas de tri | Pages longues dès 200 clientes | Pagination et tri par colonne | S | ⏳ |
| 6.9 | Listes vides sans explication (Achats, Mouvements), « Aucun élément » même après une recherche | On croit que l'application est vide | Distinguer « rien encore » (explication + bouton) et « aucun résultat » (« Effacer les filtres ») | S | 🟡 (Ventes : fait) |
| 6.10 | Formulaire de mouvement : double envoi possible, pas d'indication « Enregistrement… » | Mouvement compté deux fois | État « en cours » et bouton désactivé | S | ⏳ |
| 6.11 | Vocabulaire hésitant : « Nouvel achat » / « Nouvel approvisionnement », « Inventaire » / « Correction d'inventaire », « Comptoir » / « Client comptoir », « Smart Store », « AI Instagram Studio », menus « Pilotage », « Diffusion » | L'application paraît moins professionnelle | Un seul terme par notion, menus en français simple (« Accueil », « Réseaux sociaux », « Entrées / sorties de stock ») | S | ⏳ |
| 6.12 | Clavier téléphone : clavier lettres pour les numéros de téléphone (inscription, profil), pas de pavé décimal pour les prix | Saisie pénible sur mobile | Bons types de champs partout | S | 🟡 (fiches clientes et caisse : fait) |
| 6.13 | Les fenêtres ne gardent pas le focus clavier, la page derrière défile ; boutons de ligne de 34 px sur téléphone | Accessibilité et précision du doigt | Focus piégé dans les fenêtres, défilement bloqué, boutons de 44 px | S | ⏳ |
| 6.14 | Suppression d'une notification sans confirmation, photo de profil sans aperçu | Petits accidents | Annulation possible (« Annuler » dans le message), aperçu de la photo | S | ⏳ |
| 6.15 | Notifications seulement dans l'application | Rupture de stock découverte trop tard | Résumé quotidien par e-mail ou WhatsApp (stock bas, ventes à encaisser) | M | ⏳ |
| 6.16 | Fiches clientes sans ville, ICE ni date d'anniversaire ; pas de fidélité | Pas de relance ciblée | Champs supplémentaires, programme de points simple, relance d'anniversaire WhatsApp | M | ⏳ |

---

## 7. Page d'accueil

| # | Problème | Plan | Statut |
|---|---|---|---|
| 7.1 | Hero en collage de photos, film de défilé non marocain, aucune touche marocaine | **Hero plein écran** : vidéo de mode marocaine (arche mauresque terracotta, souk de Chefchaouen) assombrie, avec par-dessus de **vraies captures de LOOKIA** (tableau de bord, caisse, post Instagram) et une carte en arche ; motif **zellige** discret en terracotta | ✅ |
| 7.2 | Vidéo lourde pour les téléphones | Un fichier par taille d'écran (0,6 Mo sur téléphone, 2 Mo sur grand écran), image d'attente chargée en premier, lecture en pause hors de l'écran, **aucun téléchargement vidéo** si « réduire les animations » ou « économiseur de données » est actif, bouton lecture/pause | ✅ |
| 7.3 | La caisse n'était pas présentée | Carte « Caisse & crédit client » en tête des fonctionnalités, lien « Caisse » dans le menu | ✅ |
| 7.4 | Icône d'onglet encore violette (ancienne charte) | Nouvelle icône charbon et terracotta avec étoile zellige | ✅ |
| 7.5 | Touches marocaines dans le reste de la page | Séparateur zellige, vignettes de catégories en forme d'arche | ✅ |

Les vidéos viennent de Pexels (licence Pexels, crédits dans `frontend/public/assets/videos/CREDITS.md`) ; ce sont des images d'illustration, jamais présentées comme des résultats de l'IA.

---

## 8. Réseaux sociaux : Instagram, Facebook et TikTok (lot du 7 novembre 2026)

Tout se trouve maintenant dans **une seule entrée « Réseaux sociaux »** du menu, avec quatre onglets : **Publications**, **Créer** (le Studio), **Calendrier** et **Comptes**. Le compteur rouge indique les publications qui demandent votre attention.

### 8.1 Ce qui ne fonctionnait pas

| # | Problème constaté | Impact pour la boutique | Correction | Statut |
|---|---|---|---|---|
| 8.1.1 | La première connexion d'un compte (Facebook, Instagram, TikTok) échouait | Impossible de relier ses réseaux | Connexion corrigée. Par sécurité, les comptes ne sont enregistrés qu'après **votre confirmation dans LOOKIA** : un lien envoyé par quelqu'un d'autre ne peut pas rattacher vos Pages à sa boutique | ✅ |
| 8.1.2 | Une « story » partait comme une publication normale, refusée par Instagram ; aucune vidéo possible | Stories et Reels impossibles | Vraies **stories** (photo ou vidéo) sur Instagram et Facebook, **Reels** Instagram et Facebook, vidéos Facebook et **vidéos TikTok**, par les connexions officielles | ✅ |
| 8.1.3 | Un double clic, ou le planificateur au même moment, pouvait publier deux fois | Doublons gênants sur votre Page | Chaque publication est « réservée » avant l'envoi : **jamais deux envois**. L'état de chaque réseau est enregistré dès qu'il est connu, et un nouvel essai ne refait que les réseaux en échec | ✅ |
| 8.1.4 | Une publication pouvait rester bloquée sur « Publication… » pour toujours | Plus aucun bouton, il fallait la supprimer | Après 20 minutes sans nouvelles, elle revient dans « À traiter », en gardant les réseaux déjà en ligne | ✅ |
| 8.1.5 | Un succès partiel (Facebook en ligne, Instagram refusé) s'affichait « Échec » | Statut trompeur | Nouveau statut **« Publiée en partie »**, avec l'état de chaque réseau | ✅ |
| 8.1.6 | Impossible de déprogrammer ; une image importée pouvait être remplacée par une ancienne ; un texte vidé était remplacé par le texte de l'IA | Travail perdu ou faussé | Bouton **« Déprogrammer »** ; vos médias et votre texte sont toujours respectés | ✅ |
| 8.1.7 | TikTok passait en « brouillon » sans le demander ; toutes les images étaient marquées « générées par IA » | Non conforme aux règles TikTok | Le mode TikTok est choisi par vous ; seules les images réellement créées par l'IA sont signalées | ✅ |
| 8.1.8 | Prix et fond IA absents de la plupart des modèles du Studio | Visuels incomplets | Prix sur tous les modèles ; explication et bouton « Détourer maintenant » quand un fond nécessite le produit détouré | ✅ |
| 8.1.9 | Chargements sans fin, suppressions qui échouaient sans rien dire, message « limite quotidienne » remplacé par un message vague | On ne savait pas ce qui se passait | Messages d'erreur clairs avec « Réessayer » ; vos dernières modifications du Studio sont enregistrées même si vous quittez vite la page | ✅ |
| 8.1.10 | Les photos produits (format 2:3) étaient refusées dans le fil Instagram | Impossible de publier ses photos de produits | Elles sont **adaptées au format 4:5** sur fond flou, sans recadrage ; l'original reste utilisé sur Facebook et TikTok | ✅ |

### 8.2 Ce qui est plus simple

- **Un seul éditeur de publication** pour les trois réseaux : type (publication, story, vidéo), médias (vos créations, vos photos produits, vos essayages IA ou vos fichiers, par glisser-déposer), réseaux, texte, date.
- **Compatibilité affichée en direct** pour chaque réseau (« Prêt » ou ce qu'il faut corriger), avant tout envoi.
- **Compteurs** de caractères et de hashtags, **texte différent par réseau** si vous le souhaitez, proposition de texte par l'IA à la demande.
- **Aperçu fidèle** de chaque réseau, avec les **logos officiels** d'Instagram, Facebook et TikTok partout dans LOOKIA.
- Publications rangées en **À traiter / Programmées / Publiées / Brouillons**, avec recherche et filtre par réseau. Chaque réseau a sa ligne : état en clair, lien « Voir sur Instagram », statistiques, et « Je l'ai publiée moi-même ».
- Dates et heures dans le **fuseau de la boutique (heure du Maroc)**, même depuis l'étranger.
- **Calendrier** : un clic sur un jour pour y programmer une publication ; vue en liste sur téléphone ; brouillons sans date sur le côté.
- **Studio** : format **Carré** ajouté, un seul bouton « Télécharger », état de chaque création (prête, programmée, publiée), recherche, textes et noms 100 % en français, plus aucun terme technique.

### 8.3 Ce qui reste à faire de votre côté ou plus tard

| # | Sujet | Pourquoi | Plan |
|---|---|---|---|
| 8.3.1 | Activer les connexions Meta et TikTok | Les applications Meta et TikTok doivent être créées puis validées par ces plateformes (App Review Meta, audit TikTok) ; d'ici là, LOOKIA prépare tout et vous indique quoi publier vous-même | Démarches de l'administrateur (voir README, section Configuration) |
| 8.3.2 | Adresse publique fixe | Instagram et les photos TikTok téléchargent les médias depuis une adresse internet publique ; l'adresse gratuite actuelle change à chaque redémarrage | Nom de domaine + tunnel nommé ou hébergement |
| 8.3.3 | Vues et portée des publications | Demandent des autorisations supplémentaires (statistiques Instagram, TikTok `video.list`) | Lot « Statistiques réseaux » |
| 8.3.4 | Publier sur deux Pages ou deux comptes du même réseau en une fois | Aujourd'hui : un compte par réseau et par publication (dupliquer sinon) | Choix de plusieurs comptes par réseau |
| 8.3.5 | Vidéos très lourdes | Limite de 250 Mo par vidéo (réglable) | Envoi direct vers les plateformes sans passer par LOOKIA |

---

## 9. Ordre recommandé pour la suite

| Ordre | Lot | Contenu | Taille |
|---|---|---|---|
| 0 | **Avant la mise en service** | Changer les mots de passe des comptes de démonstration (4.3), sauvegardes (4.4), connexions Meta et TikTok (8.3.1, 8.3.2) | S + M |
| 1 | **Ticket et facture** | 2.1 à 2.6 | L |
| 2 | **Rôle vendeuse et confidentialité** | 4.1, 4.2 | M |
| 3 | **Rapports** | 1.16, 3.1, 3.4, 3.5, 3.6, 3.7, 8.3.3 | L |
| 4 | **Stock tailles / couleurs et codes-barres** | 3.2, 3.3, 3.8, 3.9, 3.10 | XL |
| 5 | **Confort** | 1.11, 1.17, section 6 | L (par petites livraisons) |
| 6 | **Arabe** | 5.1, 5.2 | XL |

Vérifications de la version caisse : 53 tests serveur (dont 6 dédiés à la caisse), 33 tests d'interface, parcours complet de caisse dans un navigateur sur une base d'essai séparée (remise, acompte, encaissement, retour en avoir, échange), page d'accueil contrôlée sur ordinateur, tablette et téléphone, en clair et en sombre.

Vérifications du lot Réseaux sociaux : **73 tests serveur** (dont 20 dédiés : stories, Reels, vidéos, envoi TikTok par morceaux, confirmation des connexions, absence de double publication, reprise après interruption, règles de chaque réseau) et **43 tests d'interface**. Un parcours complet a été fait dans un navigateur sur une base d'essai séparée (40 contrôles, tous réussis) :
- publication programmée puis déprogrammée ;
- publication sans compte connecté (jamais marquée « publiée ») ;
- confirmation manuelle par réseau ;
- adaptation 4:5 ;
- story, et vidéo avec couverture ;
- calendrier, comptes, Studio ;
- téléphone et thème sombre, sans erreur.

Les envois vers Instagram, Facebook et TikTok sont testés avec les réponses officielles des plateformes **simulées** : aucune connexion réelle n'était disponible, et aucune publication n'a été faite ni simulée dans l'application.
