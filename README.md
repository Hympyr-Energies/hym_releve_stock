# Relevés de stock · Hympyr Energies

Outil interne qui saisit, archive et analyse les relevés de stock des dépôts Hympyr Energies : « à date du JJ/MM/AAAA, il reste X litres de produit Y dans ma cuve de Z m³ ».
Adresse : https://hympyr-energies.github.io/hym_releve_stock/ · accès par le portail Hympyr (connexion unique).

## Ce que fait l'outil

| Onglet | Contenu |
| --- | --- |
| Relevé | Choix du dépôt et de la date, puis une ligne par cuve, comme sur la fiche papier : stock restant en litres, contrôle en direct de la capacité, taux de remplissage, écart avec le relevé précédent, jauge (Saint-Paul), prix moyen des consommations internes, camions (immatriculation et litres fioul, gasoil, GNR), observation. Brouillon conservé sur l'appareil tant que le relevé n'est pas enregistré. Après enregistrement : fiche PDF remplie. Fiche vierge PDF imprimable à tout moment. |
| Données | État de chaque dépôt (dernier relevé, ancienneté, taux de remplissage, stock par produit). Courbe d'évolution sur 1 mois, 3 mois, 6 mois, 1 an ou tout l'historique, tous dépôts ou un dépôt, par produit, par dépôt ou par cuve. Remplissage de chaque cuve (rouge sous 15 %). Écarts d'un relevé à l'autre. Consommations internes, additif et prix moyen. |
| Archives | Stock de chaque dépôt à une date donnée (dernier relevé fait ce jour-là ou avant). Tous les relevés, par mois, filtrables par dépôt et par année, avec consultation, PDF à l'identique, modification et suppression (administrateurs). Fiches vierges de tous les dépôts en un PDF. |
| Historique | Chaque relevé enregistré, modifié (valeurs avant et après) ou supprimé (copie complète conservée), et chaque changement d'accès, horodaté. |

## Règles

- Un seul relevé par dépôt et par date. Pas de date dans le futur.
- Rythme de relevé réglable par un administrateur (onglet Données, État des dépôts) : **mensuel** (par défaut, fin de mois) ou **hebdomadaire**. Il est enregistré dans `rs_parametres` (SQL 22) et tracé dans l'historique. Il fixe la pastille de fraîcheur (mensuel : un relevé du 26 au 5 du mois suivant compte pour la clôture du mois, orange avec un mois de retard, rouge au-delà ; hebdomadaire : vert jusqu'à 7 jours, orange jusqu'à 14), les périodes proposées et l'objectif annuel des archives (12 ou 52 relevés par dépôt).
- Litres : nombre positif, 2 décimales au plus, jamais au-delà de la capacité de la cuve. Les 2 cuves GNR de 60 m³ de Saint-Sulpice, reliées à une jauge commune, se relèvent en un seul total (120 m³ au plus).
- Prix moyen : 4 décimales au plus. Immatriculation en majuscules.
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
| `supabase/sql/20_releve_stock.sql` | Installation : outil dans le portail, tables, contrôles, droits, historique, accès admin de quentin.d@hympyr.fr |
| `outils/generer_sql.mjs` | Recopie les fiches de `js/config.js` dans le SQL : `node outils/generer_sql.mjs` |
| `tests/` | `node --test tests/*.test.mjs` |

Aucun build. Bibliothèques chargées depuis un CDN : supabase-js 2.45.4, Chart.js 4.4.1, jsPDF 2.5.1 (à la demande), police Poppins.

## Modifier une fiche de dépôt

1. Modifier la fiche dans `js/config.js` (garder les identifiants de ligne existants : ils relient les relevés entre eux dans le temps).
2. `node outils/generer_sql.mjs`, puis `node --test tests/*.test.mjs`.
3. Exécuter de nouveau `20_releve_stock.sql` dans Supabase : il est rejouable et met à jour les fiches sans toucher aux relevés.
