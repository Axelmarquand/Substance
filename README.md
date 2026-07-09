# Jarvis — Substance Running (Vercel)

Version hébergée de Jarvis, l'assistant vocal de pilotage de Substance Running :
conversation, idées de contenu calibrées sur la voix de marque, brouillons d'email,
créas Higgsfield (image + vidéo/motion), publication réseaux via Buffer — chaque action
(email, créa, post) est toujours préparée par Jarvis puis **exécutée seulement après
confirmation** dans l'interface.

Ce repo est **public** — le corpus de notes de marque (stratégie, brand book, pricing,
copy Ads) n'y est **jamais committé**. Il vit dans un store **Vercel Blob privé**, alimenté
par `scripts/sync-notes-to-blob.mjs`.

## Installation

```bash
npm install
cp .env.example .env.local   # puis renseigne tes clés — jamais dans un chat
```

Variables nécessaires dans `.env.local` (et dans les variables d'environnement Vercel
pour la prod) :
- `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL`
- `ELEVENLABS_API_KEY`, `ELEVENLABS_VOICE_ID`
- `HIGGSFIELD_API_KEY`, `HIGGSFIELD_IMAGE_APP`, `HIGGSFIELD_VIDEO_APP` (slugs exacts
  depuis cloud.higgsfield.ai — à vérifier toi-même, catalogue propre à ton compte)
- `GMAIL_ADDRESS`, `GMAIL_APP_PASSWORD` (mot de passe d'application Google — sans ça,
  l'envoi d'email tourne en mode simulation/log)
- `BUFFER_API_KEY` (clé API personnelle, générée en tant que propriétaire d'organisation
  sur Buffer — nécessaire pour `publish_post`)
- `BLOB_READ_WRITE_TOKEN` — rempli automatiquement par `vercel link` +
  `vercel blob create-store` dans `.env.local`, à copier aussi dans les env vars Vercel

## Corpus de notes (Vercel Blob privé)

```bash
node scripts/sync-notes-to-blob.mjs
```

Relit `~/Documents/Claude/Projects/SUBSTANCE` (racine `.md`, `seo/`, `skills/*/SKILL.md`,
brandbook `.docx`, `.xlsx` de thèmes/DA) et réuploade `notes.json` en entier dans le store
Blob privé. À relancer à chaque changement de la doc de marque.

## Développement local

```bash
npx vercel dev
```

## Déploiement

```bash
npx vercel deploy --prod
```

Ou connecter le repo GitHub à un projet Vercel pour un déploiement automatique à chaque
push.

## Limites connues (V1)

- Pas de mot de réveil ("Jarvis…") ni d'interruption en cours de phrase — bouton micro
  uniquement.
- Reconnaissance vocale via l'API navigateur (gratuite, Chrome/Edge uniquement) — la voix
  de sortie passe par ElevenLabs.
- État de conversation et action en attente conservés côté client (pas de base de
  données serveur) — recharger la page réinitialise la session.
- Le schéma GraphQL Buffer utilisé (`createPost`, `channels`, `account.organizations`)
  vient de la documentation officielle développeurs mais n'a pas été testé avec un vrai
  compte — à valider via `/api/publish?action=list_channels` avant tout post réel.
