# ✦ Orion

Ta **garde-robe personnelle** : les vêtements que tu possèdes, ceux que tu hésites à acheter, ceux que tu as achetés, avec leurs photos, leurs prix et leurs détails. Tout reste **en local** sur ton PC.

Même famille visuelle que Constellation, Astra, Atlas et Zenith (fond très sombre teinté, une seule couleur d'accent), déclinée en **rose poudré**. Le logo est la constellation d'Orion.

## Fonctionnalités (v1)

- **Garde-robe** : une grille de photos avec recherche, filtres (catégorie, saison) et tri (récents, prix, plus ou moins portés). Une pièce par fiche : marque, couleur, taille, matière, saisons, prix payé, date d'achat, magasin, lien, notes.
- **Photos** : jusqu'à 12 par vêtement, importées par **sélection de fichiers, glisser-déposer ou copier-coller** (Ctrl+V depuis une page web ou une capture d'écran). Elles sont redimensionnées automatiquement (JPEG 1600 px + miniature) et la première sert de couverture.
- **Envies** : les pièces que tu hésites à acheter, avec photo, prix vu, lien, priorité (prioritaire / moyenne / basse) et notes (« pourquoi j'hésite »). Le budget total est calculé. Un clic sur **« Je l'ai acheté »** la fait passer dans la garde-robe, avec le prix réellement payé.
- **Tenues** : associe plusieurs pièces de ta garde-robe (un haut, un bas, des chaussures…) et **porte-les d'un seul clic** : chaque pièce reçoit son port du jour (une seule fois par jour et par pièce). Les pièces sorties de la garde-robe sont ignorées et signalées. La fiche d'une pièce indique dans quelles tenues elle apparaît.
- **Que mettre aujourd'hui ?** Choisis ta ville : Orion lit la météo du jour (service gratuit Open-Meteo, sans clé) et propose une tenue adaptée dans **ta** garde-robe : haut, bas, pull et manteau s'il fait froid, veste imperméable et parapluie s'il pleut, short et casquette s'il fait très chaud. Il tient compte des **saisons** de tes vêtements et évite ce que tu viens de porter ; « 🔄 Autre suggestion » propose une variante, « ✅ Je porte ça » enregistre les ports, et tes **tenues enregistrées** qui conviennent sont proposées.
- **Tailles par marque** : pour chaque marque, les tailles que tu prends par catégorie (« Zara : hauts M, pantalons 38 »), ta taille habituelle par catégorie, et un avis sur la coupe (taille petit / normal / grand) avec une note. Quand tu ajoutes un vêtement, Orion te rappelle ce que tu prends d'habitude chez cette marque.
- **Portés** : bouton « Porté aujourd'hui » sur chaque fiche, historique des portés et **coût par port** (prix ÷ nombre de portés).
- **Sortis** : donné, vendu (avec prix de vente), usé ou perdu. La pièce reste consultable et peut être remise dans la garde-robe.
- **Tableau de bord** : nombre de pièces, valeur de la garde-robe, achats de l'année, budget des envies, derniers ajouts, pièces les plus portées, pièces **jamais portées depuis 2 mois** (candidates au tri), envies prioritaires.
- **Statistiques** : par catégorie, par année, par marque, rentabilité (coût par port).
- **Export CSV** (compatible Excel), **Sauvegarder / Restaurer** (un fichier `.zip` avec la base **et toutes les photos**), icône de notification, mises à jour automatiques via GitHub.

## Utilisation

1. *Garde-robe → ＋ Vêtement* : ajoute une photo, un nom, une catégorie. Le prix et la date sont facultatifs pour les pièces que tu as depuis longtemps.
2. Tu hésites devant une pièce en ligne ? *Envies → ＋ Envie*, colle la photo avec Ctrl+V, ajoute le lien et le prix.
3. Tu l'as achetée ? Ouvre sa fiche, puis **Je l'ai acheté**.
4. Chaque fois que tu portes une pièce : **Porté aujourd'hui**. Au bout de quelques semaines, le tableau de bord te montre ce que tu portes vraiment.

## Installation (développement)

Prérequis : [Node.js 22+](https://nodejs.org).

```bash
npm install
npm start
```

## Données

Stockées dans `%APPDATA%/Orion/` :

| Élément | Contenu |
|---|---|
| `orion.db` (SQLite) | vêtements, catégories, ports, tenues, notes sur les marques, références des photos |
| `photos/` | les photos (JPEG) et leurs miniatures |
| `config.json` | `theme`, `currency`, `windowWidth`, `windowHeight`, `closeToTray`, `city` (ville de la météo) |

Ne copie pas ces fichiers à la main : utilise **Sauvegarder**, qui regroupe la base et les photos dans un seul `.zip`. Une photo retirée d'une fiche (ou une fiche supprimée) est effacée du disque automatiquement.

## Publier une version

Rien à modifier dans `package.json` : **la version est déduite du tag**.

```bash
git tag v1.0.0
git push origin v1.0.0
```

(ou crée une release depuis l'interface GitHub). Le workflow `.github/workflows/release.yml` construit Windows, macOS et Linux en parallèle.

| Système | Fichiers |
|---|---|
| Windows | `.exe` (installeur, x64) et `.msi` (x64) |
| macOS | `.dmg` (Intel x64 et Apple Silicon arm64) |
| Linux | `.AppImage`, `.deb` et `.rpm` (x64) |

Les `*.blockmap` permettent des mises à jour différentielles et les `latest*.yml` indiquent la dernière version : ne pas les supprimer.

- **macOS** : application non signée. Premier lancement : clic droit, Ouvrir ; si macOS affiche « endommagée » : `xattr -cr /Applications/Orion.app`. Pas de mise à jour automatique : Orion ouvre la page de la release.
- **Windows** : les `.msi` ne gèrent pas les mises à jour automatiques ; l'exécutable n'est pas signé (avertissement SmartScreen possible).
- **Linux** : la fermeture en arrière-plan est désactivée par défaut.

## Personnaliser les couleurs

Toute la palette est dans `src/renderer/styles/theme.css` (sombre et clair). Les catégories par défaut sont dans `src/main/db.js`.

## Idées pour la suite

Valise pour un voyage, suivi des tailles par marque, rappel de saison (sortir les manteaux), import de photos HEIC, historique des prix d'une envie.

## Licence

MIT
