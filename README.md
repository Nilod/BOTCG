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

## Déployer gratuitement sur GitHub Pages, Netlify ou Cloudflare Pages

### Option 1 : GitHub Pages (automatique à chaque `git push`)

Le workflow GitHub Actions [`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml) est déjà configuré pour compiler et publier l'application automatiquement (même avec `dist/` et `node_modules/` ignorés dans `.gitignore`) :

1. Pousse le dépôt sur GitHub (`git commit` puis `git push -u origin main`).
2. Sur GitHub, ouvre **Settings → Pages**.
3. Dans **Build and deployment → Source**, sélectionne **GitHub Actions**.

À chaque push sur `main`, GitHub compile `dist/` et déploie automatiquement la PWA sur `https://<ton-pseudo>.github.io/<nom-du-repo>/`.

### Option 2 : Dépôt manuel du dossier `dist/` (Netlify Drop, Cloudflare Pages)

```bash
npm run build
```

Le dossier `dist/` généré sur ton disque contient tous les fichiers statiques avec chemins relatifs (`base: './'`) et peut être glissé-déposé tel quel.

---

## Application Android Conteur — Mode 100 % Hors-Ligne (sans Internet)

Le dossier [`android-host/`](./android-host) contient une application Android native dédiée au **Conteur (hôte)** qui embarque le build statique `dist/` ainsi qu'un serveur HTTP + WebSocket local (`0.0.0.0:8080`) maintenu actif par un service Android de premier plan (*Foreground Service* + *WakeLock Wi-Fi*).

### Comment jouer 100 % hors-ligne (sans données mobiles ni Internet)
1. **Seul le Conteur** installe l'APK `grimoire-conteur-offline.apk` sur son téléphone Android.
2. Le Conteur active son **Point d'accès Wi-Fi / Partage de connexion** (même en mode sans données mobiles / zone blanche) ou se connecte à un routeur Wi-Fi local.
3. Les joueurs **n'installent rien** : ils se connectent au Wi-Fi du Conteur et scannent le **QR code** affiché sur l'écran du Conteur (`http://<IP_HOTE>:8080/?join=<CODE>`). Leur navigateur (iOS ou Android) charge instantanément toute l'interface web depuis le téléphone du Conteur.

### Recompiler l'APK Android après une modification web
```bash
npm run build:android
```
Cette commande recompile `dist/`, synchronise automatiquement `dist/` dans `android-host/app/src/main/assets/web/`, et génère l'APK installable `grimoire-conteur-offline.apk` à la racine du projet.

---

## Ajouter un nouveau scénario plus tard (ex. *Bad Moon Rising*, *Sects & Violets*)

L'application est structurée autour d'un registre de scénarios découplé de l'interface :

1. Ajoutez les icônes `.webp` des nouveaux rôles dans `public/icons/roles/`.
2. Créez un fichier dans `src/scenarios/` (en prenant modèle sur `src/scenarios/troubleBrewing.ts`) exportant un objet conforme à `ScenarioDefinition` (`src/types/scenario.ts`).
3. Enregistrez-le dans `BUILT_IN_SCENARIOS` à l'intérieur de `src/scenarios/registry.ts`.

Le sélecteur de scénario, le Grimoire, la feuille de nuit, les jetons de rappel et les fiches joueurs se mettront automatiquement à jour.
