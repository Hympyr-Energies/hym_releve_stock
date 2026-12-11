# Relevés de stock · Hympyr Energies

Outil interne qui saisit, archive et analyse les relevés de stock des dépôts Hympyr Energies : « à date du JJ/MM/AAAA, il reste X litres de produit Y dans ma cuve de Z m³ ».
Adresse : https://hympyr-energies.github.io/hym_releve_stock/ · accès par le portail Hympyr (connexion unique).

## Ce que fait l'outil

| Onglet | Contenu |
| --- | --- |
| Relevé | Choix du dépôt et de la date, puis une ligne par cuve, comme sur la fiche papier : stock restant en litres, contrôle en direct de la capacité, taux de remplissage, écart avec le relevé précédent, jauge (Saint-Paul), prix facturé des consommations internes, camions (immatriculation choisie dans une liste déroulante avec recherche, ou personnalisée, et litres fioul, fioul 4S, gasoil, GO XTL, GNR, GNR XTL, AdBlue), observation. Brouillon conservé sur l'appareil tant que le relevé n'est pas enregistré. Après enregistrement : fiche PDF remplie. Fiche vierge PDF imprimable à tout moment. |
| Données | Tableaux de bord pour la direction et la comptabilité, choisis dans une barre latérale d'icônes (titre au survol ; sur mobile, bouton « Changer » qui ouvre un menu en bas d'écran). Un tableau de bord = une question. Voir ci-dessous. |
| Archives | Stock de chaque dépôt à une date donnée (dernier relevé fait ce jour-là ou avant). Tous les relevés, par mois, filtrables par dépôt et par année, avec consultation, PDF à l'identique, modification et suppression (administrateurs). Fiches vierges de tous les dépôts en un PDF. |
| Dépôts | Les dépôts et leurs lignes, avec le n° de cuve ALX de chaque ligne (ou « manuel »). Un administrateur ajoute un dépôt (avec ses premières lignes), modifie son nom et sa colonne jauge, le supprime s'il n'a aucun relevé ou le désactive sinon (réactivable). |
| Historique | Chaque relevé enregistré, modifié (valeurs avant et après) ou supprimé (copie complète conservée), et chaque changement d'accès, horodaté. |

## Onglet Données : un tableau de bord par décision

Consigne de Quentin (05/12/2026) : chaque bloc répond à une décision. Le tableau ouvert est retenu sur l'appareil.

| Groupe | Tableau de bord | Question | Pour qui, quand |
| --- | --- | --- | --- |
| Direction | Livraisons | Où livrer le prochain camion ? | Approvisionnement, après le relevé du 30 : creux de chaque cuve, camions complets possibles, seuil bas, filtre et synthèse par produit |
| Direction | Dépôts | Tous les dépôts ont-ils fait leur relevé ? | Direction, début de mois : fraîcheur, remplissage, stock par produit |
| Direction | Tendances | Comment évoluent nos stocks ? | Direction, achats : courbe sur 3 mois à tout l'historique, écarts d'un relevé à l'autre |
| Comptabilité | Clôture | Quel stock retenir à la clôture du mois ? | Comptabilité, clôture mensuelle : stock par dépôt et par produit (cuves et camions), variation sur le mois précédent, alerte si un dépôt n'a pas de relevé, export CSV pour Excel |
| Comptabilité | Valeur du stock | Quelle valeur de stock retenir à la clôture ? | DAF et comptabilité, clôture : stock Logimatique au prix moyen d'achat HT par dépôt et par produit, rapproché des relevés du même mois (écart = relevé − Logimatique), alerte si le dépôt P (achat-revente) n'est pas à 0 ou si une quantité est négative, export CSV |
| Comptabilité | Conso interne | Combien refacture-t-on en consommation interne ? | Comptabilité : volume facturé × prix facturé au litre des lignes « consommation interne et divers », par période et par dépôt, export CSV |

- Camion « Dépôt P » (case sous « Camion », SQL 54a) : produit acheté et gardé en camion avant livraison (achat-revente). Ses litres restent dans le relevé mais ne comptent plus dans le stock du dépôt ; ils sont rapprochés du dépôt P de Logimatique. La fiche PDF porte la mention « ACHAT-REVENTE (P) ».
- Un relevé fait du 26 au 5 du mois suivant compte pour la clôture du mois (le plus récent s'il y en a plusieurs).
- Les réglages du camion complet et du seuil bas (SQL 30) ne sont plus modifiables dans l'outil (consigne du 07/12/2026) : les valeurs en base restent appliquées (30 m³ et 20 % par défaut). Le seuil propre à une cuve se règle toujours dans l'onglet Dépôts.

## Import de l'export ALX

Bouton « Importer l'export ALX » de l'onglet Relevé (rôles saisie et admin). Fichier CSV (séparateur `;` ou `,`, virgule décimale) ou Excel (lu par SheetJS 0.20.3, chargé à la demande depuis cdn.sheetjs.com).

- Seule la colonne **Stock mesuré** est reprise (consigne du 04/12/2026). Une cuve à 0 ou vide n'est pas préremplie : elle reste à saisir à la main. Le « Stock théorique » n'est jamais repris.
- Une ligne de fiche est préremplie si elle porte le n° de la cuve (propriété `alx`, réglée dans l'onglet Dépôts). Les autres lignes, les camions et les cuves absentes du fichier restent en saisie manuelle ; les cuves du fichier rattachées à aucune ligne sont listées comme ignorées.
- L'import ne touche pas la base : il remplit les brouillons de la date choisie, dépôt par dépôt (pastille verte dans le sélecteur, mention « Export ALX · cuve n » sur la ligne). Un dépôt qui a déjà un relevé à cette date n'est pas prérempli. Chaque relevé s'enregistre ensuite comme d'habitude.
- Alertes sans blocage : capacité dépassée, code « Carburant » de l'export différent du produit de la ligne (codes déduits de l'export du 04/12/2026 : 1 gazole, 5 GNR XTL, 7 GNR, 10 fioul ordinaire, 12 HVO, 13 fioul 4 saisons), cuve en double dans le fichier.

## Import du stock Logimatique

Données › Valeur du stock › « Importer Logimatique » (administrateurs, après le script SQL 52). Un ou plusieurs exports de stock, un CSV par dépôt (Windows-1252, « ; » : Date;Dépôt;Localisation;Code Produit;Désignation Produit;Unité;Quantité;Prix Achat H.T.;Total H.T.).
- La colonne Date est celle du dernier mouvement ; l'arrêté est choisi à l'import (par défaut la date la plus récente).
- Codes : 1 = fioul (ordinaire et 4 saisons confondus), 2 gazole, 2E gazole efficient, 2XTL gazole XTL et HVO (DAF, 11/12/2026), 4 GNR, 4XTL GNR XTL. Les autres codes (conso interne 2C, 2CS…) sont gardés et valorisés, sans rapprochement.
- Réimporter un dépôt pour le même arrêté remplace ses lignes (corrections comprises). Chaque import est tracé dans l'historique.
- Correction dans l'outil (administrateurs, SQL 54b) : le crayon d'une ligne modifie la quantité (m³) et le prix moyen (€/m³), ou retire la ligne ; « Ajouter une ligne » en crée une (transfert entre dépôts, produit manquant). Valeur = m³ × prix, recalculée en base. La valeur importée d'origine reste affichée (« modifiée ») et chaque correction est tracée.
- Dépôt P (achat-revente) : son « relevé » est la somme des camions cochés « Dépôt P » dans les relevés du mois, tous dépôts confondus. Le reste (conso interne 2C, 2CS…) est signalé à justifier.
- Affichage dans les unités de Logimatique, sans arrondi : quantités en m³ à 3 décimales (0,001 m³ reste 0,001), prix moyen en €/m³ à 3 décimales ; les relevés sont convertis en m³ pour la comparaison.
- Un export fait après la saisie de l'inventaire donne des quantités identiques aux relevés : la valeur est juste, les écarts ne sont pas mesurables (l'outil le signale).
- Lecture et rapprochement : js/logimatique.js, testés dans tests/logimatique.test.mjs (quantités fictives : le dépôt est public, aucun export réel n'y est versé).

## Règles

- Un seul relevé par dépôt et par date. Pas de date dans le futur.
- Rythme de relevé réglable par un administrateur (onglet Données, État des dépôts) : **mensuel** (par défaut, fin de mois) ou **hebdomadaire**. Il est enregistré dans `rs_parametres` (SQL 22) et tracé dans l'historique. Il fixe la pastille de fraîcheur (mensuel : un relevé du 26 au 5 du mois suivant compte pour la clôture du mois, orange avec un mois de retard, rouge au-delà ; hebdomadaire : vert jusqu'à 7 jours, orange jusqu'à 14), les périodes proposées et l'objectif annuel des archives (12 ou 52 relevés par dépôt).
- Litres : nombre positif, 2 décimales au plus, jamais au-delà de la capacité de la cuve. Les 2 cuves GNR de 60 m³ de Saint-Sulpice, reliées à une jauge commune, se relèvent en un seul total (120 m³ au plus).
- Prix facturé (consommation interne refacturée ; libellé « prix moyen » sur la fiche papier et le PDF) : saisi en €/m³ (4 décimales au plus), toujours restitué en €/L avec 3 décimales (1 765,00 €/m³ = 1,765 €/L), dans les données, les archives, l'historique et la fiche PDF remplie. Le montant refacturé = volume facturé × prix au litre affiché. Ce prix n'est pas le prix moyen d'achat de Logimatique. Immatriculation en majuscules.
- Chaque relevé conserve une copie des lignes de la fiche du jour : si une fiche change plus tard (cuve ajoutée, capacité corrigée), les anciens relevés et leurs PDF restent identiques.
- Les totaux par produit additionnent cuves et camions ; les lignes « consommation interne et divers » sont à part.
- Le contrôle qui fait foi est celui de la base (`rs_normaliser`). `js/config.js` sert au contrôle en direct ; les deux appliquent les mêmes règles.

## Droits

Rôles de l'outil `releve_stock` dans `portail_acces`, donnés dans le portail (Administration > Collaborateurs) :

| Rôle | Peut |
| --- | --- |
| `lecteur` | Consulter les données, les archives et l'historique, télécharger les PDF |
| `saisie` | En plus, enregistrer un nouveau relevé |
| `admin` | En plus, modifier ou supprimer un relevé |

Masquer un bouton n'est pas une protection : les tables n'acceptent que la lecture (RLS) et toute écriture passe par `rs_enregistrer_releve`, `rs_modifier_releve` ou `rs_supprimer_releve`, qui vérifient le rôle et écrivent dans `rs_journal`.

## Fichiers

| Fichier | Rôle |
| --- | --- |
| `index.html`, `styles.css` | Écrans et charte Hympyr Energies (repris de la grille tarifaire) |
| `js/config.js` | Produits et couleurs, fiches des 6 dépôts, contrôle des saisies, totaux (aucune dépendance) |
| `js/pdf.js` | Fiches PDF A4, vierges ou remplies, une page par dépôt |
| `js/app.js` | Session du portail, données Supabase, onglets |
| `js/alx.js` | Lecture de l'export ALX et rapprochement avec les fiches (aucune dépendance) |
| `js/logimatique.js` | Lecture de l'export de stock Logimatique et rapprochement avec la clôture des relevés (aucune dépendance) |
| `supabase/sql/54a_releve_camion_achat_revente.sql` | Camion rattaché au dépôt P : hors des totaux du dépôt (rs_totaux, rs_normaliser) |
| `supabase/sql/54b_releve_logimatique_modifiable.sql` | Lignes Logimatique corrigées, ajoutées ou retirées par un administrateur, tracées |
| `supabase/sql/52_releve_logimatique.sql` | Stock Logimatique valorisé : table rs_logimatique, import et suppression par un administrateur, tracés |
| `supabase/sql/34_releve_camions_immat.sql` | Liste des immatriculations des camions (liste déroulante, gestion dans l'onglet Dépôts par un administrateur) |
| `supabase/sql/33_releve_adblue.sql` | Produit AdBlue : colonne des camions, cuve possible dans un dépôt, contrôle et totaux en base |
| `supabase/sql/32_releve_camion_fioul_4s.sql` | Colonne Fioul 4S des camions : contrôle et totaux en base |
| `supabase/sql/31_releve_camion_go_xtl.sql` | Colonne GO XTL (Gazole XTL) des camions : contrôle et totaux en base |
| `supabase/sql/30_releve_reappro.sql` | Décision « où livrer le prochain camion » : volume d'un camion, seuil par défaut, seuil par cuve |
| `supabase/sql/28_releve_camion_gnr_xtl.sql` | Colonne GNR XTL des camions : contrôle et totaux en base |
| `supabase/sql/27_releve_depots_alx.sql` | Dépôts gérés dans l'outil (actif / désactivé, ajout, modification, suppression), n° de cuve ALX |
| `supabase/sql/20_releve_stock.sql` | Installation : outil dans le portail, tables, contrôles, droits, historique, accès admin de quentin.d@hympyr.fr |
| `outils/generer_sql.mjs` | Recopie les fiches de `js/config.js` dans le SQL : `node outils/generer_sql.mjs` |
| `tests/` | `node --test tests/*.test.mjs` |

Aucun build. Bibliothèques chargées depuis un CDN : supabase-js 2.45.4, Chart.js 4.4.1, jsPDF 2.5.1 (à la demande), police Poppins.

## Modifier une fiche de dépôt

Depuis le 07/12/2026 (consigne de Quentin), dans l'onglet **Relevé**, pour un administrateur et un nouveau relevé :
- « Ajouter une ligne » sous chaque partie : la ligne (cuve, cuves reliées, conso et divers, ou camion) s'ajoute à la fin de cette partie ;
- « Ajouter une partie à la fiche » : nouvelle partie (ex. AdBlue), placée avant les camions ;
- le crayon de chaque ligne : modifier (partie, produit, repère, capacité, seuil bas, n° de cuve ALX, prix facturé) ou retirer la ligne (deux clics).

Même enregistrement que l'onglet Dépôts (`rs_enregistrer_depot`) : contrôle en base (`rs_valider_lignes`) et trace dans l'historique. Les identifiants des lignes existantes ne changent jamais : le brouillon en cours, les relevés passés et leurs PDF restent rattachés. Un relevé en modification garde la fiche de son jour (pas de bouton).
`js/config.js` ne sert plus qu'à la première installation (le script 20 n'écrase plus une fiche existante) et aux tests.
