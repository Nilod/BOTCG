# Grimoire Mobile — Blood on the Clocktower (PWA sans backend)

Application mobile web (PWA) pair-à-pair permettant de jouer à **Blood on the Clocktower** en remplaçant intégralement la boîte physique du jeu (Grimoire, jetons de rôles, jetons de rappel, linceuls, jetons de vote fantôme, fiches de personnages, feuille de nuit, cartons d'information et Place du Village).

## Fonctionnalités

- **Architecture 100 % statique sans backend (WebRTC / PeerJS)** :
  - Le téléphone hôte crée la partie et devient le **Conteur (Game Master)**.
  - Un code court à 5 caractères et un **QR Code** permettent aux joueurs (iPhone ou Android) de rejoindre instantanément sans rien installer.
  - Reconnexion automatique au déverrouillage de l'écran et sauvegarde locale de l'état de la partie (`localStorage`).
- **Interface Conteur (Game Master)** :
  - Sélection des rôles avec calcul automatique de la répartition officielle (5 à 15+ joueurs), prise en compte du **Baron (`[+2 Marginaux]`)**, gestion authentique de **l'Ivrogne** (qui reçoit un faux rôle de Villageois hors-jeu sur son téléphone sans savoir qu'il est l'Ivrogne !), choix des **3 bluffs du Démon** et intégration des **5 Voyageurs**.
  - **Grimoire circulaire interactif** (et vue liste) : ordre des sièges modifiable, bascule Vivant/Mort/Exécuté, jeton de vote fantôme, changement de rôle en cours de partie (Star-pass du Diablotin, Femme écarlate), notes privées et **indicateurs / jetons de rappel** (*Empoisonné*, *En sécurité*, *Leurre*, *Maître*, *Mort aujourd'hui*, *Sans capacité*, ou indicateur personnalisé).
  - **Feuille de Nuit interactive** (*1ère Nuit* & *Autres Nuits*) : alertes visuelles si un joueur est *Ivrogne* ou *Empoisonné*, calculs automatiques pour le *Cuisinier* et l'*Empathe*, vérifications *Soldat / Moine / Maire*, et vue Grimoire pour l'*Espionne*.
  - **Cartes d'information nocturnes** : affichables en plein écran silencieux devant un joueur réveillé ou envoyables directement sur son téléphone.
  - **Nominations & Votes** : suivi de la majorité, des égalités, du joueur *sur la sellette*, consommation automatique des votes fantômes et détection de l'*Immaculée*.
- **Interface Joueur** :
  - **Carte de rôle secrète** avec voile anti-regard, description complète et précisions officielles de l'almanach.
  - **Place du Village** en temps réel avec vote interactif et **carnet d'enquête personnel** (pour noter secrètement les rôles revendiqués par les autres joueurs).
  - **Messagerie privée 1-à-1 avec le Conteur** pour poser discrètement des questions sur les règles sans révéler son identité.
  - **Fiche complète des rôles du scénario & Règles de base**.

---

## Lancer en local ou sur votre WiFi

```bash
npm install
npm run dev
```

Vite affiche une adresse réseau locale (`http://192.168.x.x:5173`) accessible depuis tous les téléphones connectés au même WiFi.

## Déployer gratuitement (GitHub Pages, Netlify, Cloudflare Pages)

```bash
npm run build
```

Le dossier `dist/` généré contient uniquement des fichiers statiques avec chemins relatifs (`base: './'`) : déposez-le tel quel sur **Netlify Drop**, **GitHub Pages** ou **Cloudflare Pages**.

---

## Ajouter un nouveau scénario plus tard (ex. *Bad Moon Rising*, *Sects & Violets*)

L'application est structurée autour d'un registre de scénarios découplé de l'interface :

1. Ajoutez les icônes `.webp` des nouveaux rôles dans `public/icons/roles/`.
2. Créez un fichier dans `src/scenarios/` (en prenant modèle sur `src/scenarios/troubleBrewing.ts`) exportant un objet conforme à `ScenarioDefinition` (`src/types/scenario.ts`).
3. Enregistrez-le dans `BUILT_IN_SCENARIOS` à l'intérieur de `src/scenarios/registry.ts`.

Le sélecteur de scénario, le Grimoire, la feuille de nuit, les jetons de rappel et les fiches joueurs se mettront automatiquement à jour.
