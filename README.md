<div align="center">

<img src="docs/images/logo.svg" width="72" alt="" />

# AlgoViz

**Regardez vos algorithmes travailler.**<br/>
Écrivez ou importez du code en Python, C++, Go, Rust ou JavaScript : il s'exécute dans un conteneur Docker isolé et l'interface anime en direct ce qu'il fait.

[![CI](https://github.com/lioncedric/algoViz/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/lioncedric/algoViz/actions/workflows/ci.yml)
![Python](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)
![C++](https://img.shields.io/badge/C%2B%2B-20-00599C?logo=cplusplus&logoColor=white)
![Go](https://img.shields.io/badge/Go-1.23-00ADD8?logo=go&logoColor=white)
![Rust](https://img.shields.io/badge/Rust-1.82-000000?logo=rust&logoColor=white)
![JavaScript](https://img.shields.io/badge/Node.js-22-5FA04E?logo=nodedotjs&logoColor=white)
<br/>
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)
![Docker](https://img.shields.io/badge/Docker-isolé-2496ED?logo=docker&logoColor=white)
![Claude](https://img.shields.io/badge/Claude_Code-adaptation_auto-D97757?logo=anthropic&logoColor=white)
![Licence MIT](https://img.shields.io/badge/licence-MIT-green)

</div>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/hero-dark.png" />
  <img src="docs/images/hero-light.png" alt="AlgoViz : l'éditeur à gauche, le tri rapide animé à droite avec le pivot, les pointeurs i et j et les cases déjà triées" />
</picture>

## Pourquoi AlgoViz

- 🎞️ **Tout est relisible.** Chaque événement est enregistré : relecture au ralenti, pas à pas, retour en arrière avec la frise, ou suivi en direct.
- 🧩 **Cinq vues prêtes à l'emploi.** Tableaux en barres, grilles, graphes, courbes de convergence et variables, avec une légende des états (comparé, échangé, trié, visité…).
- 🌍 **Cinq langages, un seul protocole.** Une ligne `@@VIZ@@{…}` sur stdout suffit ; une petite bibliothèque `viz` par langage s'en charge.
- 🔍 **Auto-trace en Python.** Aucune modification du code : les listes deviennent des barres, les matrices des grilles, la ligne courante est surlignée.
- ✨ **N'importe quel repo, adapté par Claude.** Collez une URL git ou déposez un `.zip` : Claude Code réécrit le projet pour AlgoViz, le teste et le corrige tout seul.
- 🔒 **Exécution isolée.** Conteneurs jetables sans réseau, sans privilèges, avec limites de mémoire, de CPU et de temps.

<div align="center">
  <img src="docs/images/quicksort.gif" width="720" alt="Animation du tri rapide : partitions successives autour du pivot jusqu'au tableau trié" />
</div>

## Galerie

<table>
  <tr>
    <td width="50%"><img src="docs/images/view-bfs.png" alt="Parcours en largeur dans un labyrinthe" /><br/><sub><b>Grille</b> · BFS dans un labyrinthe : distance au départ de chaque case visitée.</sub></td>
    <td width="50%"><img src="docs/images/view-dijkstra.png" alt="Algorithme de Dijkstra sur un graphe pondéré" /><br/><sub><b>Graphe</b> · Dijkstra : nœuds fixés, nœud actif et distances provisoires.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/images/view-newton.png" alt="Courbes de convergence de Newton et de la dichotomie" /><br/><sub><b>Courbes</b> · Newton contre dichotomie : log de l'erreur à chaque itération.</sub></td>
    <td><img src="docs/images/view-levenshtein.png" alt="Table de programmation dynamique de la distance d'édition" /><br/><sub><b>Programmation dynamique</b> · distance d'édition, la table se remplit case par case.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/images/view-life.png" alt="Jeu de la vie de Conway en C++" /><br/><sub><b>C++</b> · le jeu de la vie, génération après génération.</sub></td>
    <td><img src="docs/images/view-square.png" alt="Pavage optimal d'une grille par 17 carrés" /><br/><sub><b>Projet importé et adapté par Claude</b> · pavage d'une grille par le moins de carrés possible (borne inférieure, glouton, branch &amp; bound).</sub></td>
  </tr>
</table>

## Instrumenter son code

Le programme garde sa logique et signale simplement ce qui compte. Ce tri par insertion s'anime tel quel :

```python
import viz

a = [5, 2, 9, 1, 7, 3]
viz.array("a", a, label="Tri par insertion")
for i in range(1, len(a)):
    j = i
    while j > 0 and a[j - 1] > a[j]:
        viz.compare("a", j - 1, j)
        a[j - 1], a[j] = a[j], a[j - 1]
        viz.swap("a", j - 1, j)
        j -= 1
    viz.mark("a", list(range(i + 1)), "sorted")
```

L'onglet **API viz** de l'interface liste toutes les fonctions, dans les cinq langages.

## Démarrage

Prérequis : Node.js ≥ 20 et Docker (Docker Desktop lancé).

```bash
npm install
npm run build:runners   # optionnel : pré-construit les 5 images (sinon construites au 1er lancement)
npm run dev             # backend :3001 + frontend :5173
```

Ouvrir http://localhost:5173. `Ctrl/⌘ + Entrée` lance l'exécution.

En production : `npm run build && npm start`. Le backend sert alors aussi le frontend sur :3001.

## Principe

```mermaid
flowchart LR
    UI["Navigateur (React)<br/>éditeur, lecteur d'événements, vues"]
    API["Backend (Node / TypeScript)<br/>build des images, relais des événements,<br/>pause / arrêt, instantanés"]
    RUN["Conteneur du langage + lib viz<br/>compile et exécute le code,<br/>émet des lignes @@VIZ@@{json}"]
    AD["Conteneur Claude Code<br/>adapte un repo importé"]
    UI <-- WebSocket --> API
    API -- "docker run -i (sans réseau)" --> RUN
    API -. "✨ Adapter un projet" .-> AD
```

Le point clé, c'est **le protocole**. Le programme écrit sur stdout des lignes `@@VIZ@@{"t":"swap","id":"a","i":0,"j":3}`. Tout le reste de stdout s'affiche dans la console. Une petite bibliothèque `viz` par langage (`runners/<lang>/`) émet ces lignes. Ajouter un langage revient donc à écrire un Dockerfile et ~100 lignes de bibliothèque.

Deux façons de visualiser :

- **Instrumenté** (tous les langages) : le code appelle `viz.array`, `viz.swap`, `viz.compare`, `viz.graph`, `viz.point`… C'est la voie la plus expressive : le mathématicien choisit ce qui est intéressant à montrer. L'onglet « API viz » de l'interface liste toutes les fonctions.
- **Auto-trace** (Python) : aucune modification du code. `sys.settrace` inspecte les variables à chaque ligne. Les listes de nombres deviennent des barres, les listes de listes des grilles, les scalaires des variables, et la ligne courante est surlignée.

## Adapter un projet avec Claude

<p align="center"><img src="docs/images/adapt-dialog.png" width="560" alt="Dialogue d'adaptation : URL du repo, choix du modèle et de l'effort" /></p>

Le bouton **✨ Adapter un projet** importe un repo git (`https://…`, `git@hôte:chemin` ou `owner/repo`) ou une archive `.zip`, et Claude le réécrit automatiquement en programme AlgoViz : un seul fichier, une entrée d'exemple intégrée, des appels `viz` sur les étapes intéressantes. Déposer un `.zip` sur l'éditeur ouvre aussi ce dialogue.

Configuration : copier `.env.example` en `.env` et renseigner **`CLAUDE_CODE_OAUTH_TOKEN`** (abonnement Claude Pro/Max, obtenu avec `claude setup-token`) ou `ANTHROPIC_API_KEY`. Le dialogue liste les modèles disponibles pour le compte et leurs niveaux d'effort ; le choix est mémorisé dans le navigateur.

Déroulement :

1. **Récupération.** Un repo git est cloné sur la machine du backend (`--depth 1`, sans sous-modules ni hooks) : les repos privés passent par les identifiants git déjà configurés. Un zip est extrait dans le conteneur de l'adaptateur.
2. **Adaptation.** Claude Code (`claude -p`, image `adapter/`) lit le projet et les consignes [`adapter/GUIDE.md`](adapter/GUIDE.md), les bibliothèques `viz` et les exemples, puis écrit `main.<ext>` et un titre/résumé.
3. **Test.** AlgoViz exécute le programme dans le runner isolé du langage (60 s max) : il doit compiler, se terminer avec le code 0 et émettre des événements viz.
4. **Correction.** Sinon, l'erreur (compilation, plantage, durée, aucun événement…) est renvoyée dans la même session Claude, jusqu'à 3 essais. Le code est ensuite ouvert dans l'éditeur, testé ou non.

Sécurité : l'agent n'a que des outils de fichiers (`Read`, `Glob`, `Grep`, `Write`, `Edit`), sans shell ni accès web. Un repo piégé ne peut donc pas lui faire lire le token puis l'envoyer ailleurs. Le token est transmis au conteneur par l'environnement (jamais sur la ligne de commande) et le conteneur est supprimé à la fin. Le code produit, lui, ne s'exécute que dans les runners sans réseau.

Chaque adaptation est **enregistrée automatiquement** dans *Mes projets* (en tête de la liste des exemples), réussie ou non.

Limites : les projets qui reposent sur des dépendances externes (numpy, crates, paquets npm) sont réécrits en bibliothèque standard, et les très gros projets sont résumés à leur algorithme central.

## Mes projets

**💾 Enregistrer** (ou `Ctrl/⌘ + S`) garde le code de l'éditeur dans *Mes projets* : la première fois, l'app demande un nom, ensuite elle met à jour le projet ouvert. Le bouton affiche « ✓ Enregistré » quand il n'y a rien de neuf, et l'app prévient avant d'abandonner des modifications non enregistrées. 🗑 supprime le projet ouvert.

Les projets sont des fichiers JSON dans `projects/`, versionnés avec le reste du dépôt (emplacement modifiable avec `ALGOVIZ_PROJECTS_DIR`).

## Contrôles

| Contrôle | Effet |
|---|---|
| **Suspendre / Reprendre** | `docker pause` : le processus est réellement gelé (cgroup freezer). |
| **Arrêter** | `docker kill`. |
| **Masquer / Afficher la visu** | Le backend cesse d'envoyer les événements, mais l'algorithme continue. À la réactivation, il envoie un instantané de l'état courant. |
| **Lecture ⏮ ◀ ⏸ ▶︎\| / Vitesse / Direct** | Tous les événements sont enregistrés : on peut relire au ralenti (1 à 5000 év./s), pas à pas, revenir en arrière avec la frise, ou suivre en direct. |

### Performances

- La plupart des algorithmes finissent en quelques millisecondes. L'interface les **relit** donc au ralenti par défaut (20 év./s) plutôt que de ralentir le programme.
- Débit mesuré : ~55 000 événements/s transmis en direct depuis Python.
- Au-delà de 300 000 événements par exécution, ou si le navigateur ne suit plus, le backend passe en **instantanés périodiques** (4/s). Il maintient lui-même l'état grâce au reducer partagé (`shared/`).
- Le coût d'instrumentation est d'une écriture sur stdout par événement (mise en tampon en C++ et en Python).

## Isolation

Chaque exécution tourne dans un conteneur jetable :
- `--network none`, 1 Go de RAM, 1 CPU, 256 processus max ;
- `--cap-drop ALL`, `no-new-privileges`, utilisateur non-root, `/tmp` en tmpfs ;
- 10 min max par défaut.

Le code est transmis par stdin (pas de montage de fichiers). Les limites se règlent par variables d'environnement : `ALGOVIZ_MEMORY`, `ALGOVIZ_CPUS`, `ALGOVIZ_PIDS`, `ALGOVIZ_TIMEOUT_MS`, `ALGOVIZ_MAX_EVENTS`.

> Pour un service public multi-utilisateurs, ajouter un runtime renforcé (gVisor `--runtime=runsc`, Kata, Firecracker), une file d'attente, de l'authentification et des quotas.

Les images sont étiquetées par un hash du dossier `runners/<lang>/` : modifier une bibliothèque `viz` ou un Dockerfile reconstruit l'image automatiquement au lancement suivant.

## Arborescence

```
shared/    protocole (types des événements) + reducer, utilisés par le backend ET le frontend
backend/   serveur Express + WebSocket, pilotage de Docker (src/session.ts, src/docker.ts),
           adaptation par IA (src/adapt.ts, src/claude.ts)
adapter/   image Claude Code de l'adaptateur + consignes données à l'agent (GUIDE.md)
frontend/  React + Vite + CodeMirror ; player.ts (relecture), components/ (vues)
runners/   un dossier par langage : Dockerfile, run.sh, bibliothèque viz
```

## Pistes d'évolution

- Auto-trace pour les autres langages via les débogueurs (DAP : gdb/lldb pour C++/Rust, delve pour Go). C'est plus lourd mais ça évite toute instrumentation.
- Nouvelles vues : arbres (tas, ABR), piles d'appels récursifs, nuages de points 2D (k-means), matrices creuses.
- Entrées utilisateur (stdin), plusieurs fichiers, dépendances (pip/cargo) dans des images dédiées.
- Partage d'une exécution par lien (les événements sont déjà sérialisables).

## Licence

[MIT](LICENSE) : utilisation, modification et redistribution libres, y compris commerciales, à condition de conserver la notice de copyright.
