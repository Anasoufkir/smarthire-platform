# SMARTHIRE

<p align="center">
  Plateforme de recrutement intelligente pour centraliser sourcing, analyse CV, matching, collaboration et pilotage RH.
</p>

<p align="center">
  <strong>Product:</strong> SMARTHIRE |
  <strong>Developer:</strong> ANAS OUFKIR |
  <strong>Contact:</strong> anasoufkir94@gmail.com
</p>

---

## Table des matieres

- [Vision](#vision)
- [Valeur metier](#valeur-metier)
- [Fonctionnalites](#fonctionnalites)
- [Stack technique](#stack-technique)
- [Architecture](#architecture)
- [Demarrage rapide](#demarrage-rapide)
- [Configuration](#configuration)
- [API principale](#api-principale)
- [Qualite et verification](#qualite-et-verification)
- [Deployment Public (Free)](#deployment-public-free)
- [Versioning](#versioning)
- [Roadmap](#roadmap)
- [Licence](#licence)

---

## Vision

**SMARTHIRE** aide les equipes RH et recrutement a:
- structurer leurs offres,
- importer et analyser des CV rapidement,
- comparer objectivement les profils,
- decider plus vite avec des indicateurs clairs.

Objectif: transformer le recrutement en pipeline mesurable, collaboratif et scalable.

---

## Valeur metier

| Enjeu RH | Ce que fait SMARTHIRE | Impact |
|---|---|---|
| Volume eleve de candidatures | Extraction structuree des CV + prequalification | Reduction du temps de tri |
| Evaluation heterogene | Matching standardise (skills, experience, education, certifications) | Decisions plus coherentes |
| Manque de visibilite | Dashboard analytics et KPI | Pilotage plus fiable |
| Travail equipe | Gestion entreprise, roles, membres, logo | Collaboration unifiee |

---

## Fonctionnalites

### 1) Authentification et comptes
- Register / Login / Refresh / Logout / Me
- Mise a jour profil utilisateur
- Changement de mot de passe

### 2) Jobs
- CRUD complet des offres
- Etats: `draft`, `active`, `closed`
- Publication / fermeture
- Preparation des criteres de matching

### 3) CV et candidats
- Upload CV (`.pdf`, `.docx`)
- Parsing avance + fallback robuste
- Extraction de:
  - identite et contacts,
  - experiences (dates, durees),
  - competences + annees d'experience par skill,
  - certifications (nom, autorite/emetteur),
  - formation.
- Creation automatique du candidat

### 4) Matching
- Calcul de score candidat/poste
- Analyse skills requis vs skills candidat
- Prise en compte des certifications pour renforcer le profil
- Workflow de statut: `pending`, `shortlisted`, `hired`, `rejected`

### 5) Analytics
- Vue d'ensemble des KPI recrutement
- Statistiques exploitables pour suivi de performance
- Base prete pour dashboards decisionnels avances

### 6) Entreprise, equipe et branding
- Informations entreprise
- Upload logo entreprise
- Gestion des membres et roles

### 7) Billing
- Abonnements et usage
- Donnees basees sur compteurs reels en base de donnees

---

## Stack technique

### Backend
- FastAPI
- SQLAlchemy 2.0 async
- Alembic
- PostgreSQL / SQLite (selon environnement)
- Redis + Celery
- JWT (auth securisee)

### Frontend
- Next.js 14 (App Router)
- TypeScript
- TanStack Query
- Architecture de composants reutilisables

### Infra et services
- Docker / Docker Compose
- S3/MinIO (stockage objet selon environnement)
- Monitoring et logs

---

## Architecture

```text
smarthire-platform/
  backend/
    app/
      api/           # Endpoints FastAPI
      core/          # Config, securite, utilitaires
      db/            # Session, migrations
      models/        # SQLAlchemy models
      repositories/  # Acces donnees
      schemas/       # Pydantic schemas
      services/      # Parsing, matching, logique metier
  frontend/
    src/
      app/           # Pages Next.js
      components/    # UI composants
      services/      # API clients
      types/         # Types TypeScript
```

---

## Demarrage rapide

### Option A - Docker (recommande)

```bash
docker compose up -d --build
```

- Backend: `http://localhost:8000`
- Frontend: `http://localhost:3001`

### Option B - Execution locale

#### Backend

```bash
cd backend
python -m venv venv
# Windows
venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

#### Frontend

```bash
cd frontend
npm install
npm run dev
```

---

## Configuration

Exemple minimal (`backend/.env`):

```env
ENVIRONMENT=development
DEBUG=true
DATABASE_URL=sqlite+aiosqlite:///./smarthire_dev.db
JWT_SECRET_KEY=change-me
JWT_REFRESH_SECRET_KEY=change-me-too
CORS_ORIGINS=["http://localhost:3000","http://localhost:3001","http://localhost:8000"]
```

---

## API principale

### Auth
- `POST /api/v1/auth/register`
- `POST /api/v1/auth/login`
- `POST /api/v1/auth/refresh`
- `POST /api/v1/auth/logout`
- `GET /api/v1/auth/me`

### Jobs
- `GET /api/v1/jobs`
- `POST /api/v1/jobs`
- `GET /api/v1/jobs/{job_id}`
- `PATCH /api/v1/jobs/{job_id}`
- `POST /api/v1/jobs/{job_id}/publish`
- `POST /api/v1/jobs/{job_id}/close`

### CV / Candidates
- `POST /api/v1/cvs/upload`
- `GET /api/v1/cvs`
- `GET /api/v1/candidates`
- `GET /api/v1/candidates/{candidate_id}`

### Matching
- `POST /api/v1/jobs/{job_id}/run-matching`
- `GET /api/v1/jobs/{job_id}/matches`
- `PATCH /api/v1/matches/{match_id}`

---

## Qualite et verification

### Frontend

```bash
npm run type-check
```

### Backend

```bash
python -m py_compile backend/app/services/cv_parser.py
python -m py_compile backend/app/repositories/cv_repository.py
```

---

## Deployment Public (Free)

Architecture recommandee:
- Frontend: Vercel (Hobby)
- Backend API: Render (Free Web Service)
- PostgreSQL: Neon (Free)
- Redis: Upstash (Free)

### 1) Backend (Render)

Ce repo inclut `render.yaml` a la racine.

Etapes:
1. Connecter le repo sur Render.
2. Verifier le service `smarthire-backend`.
3. Renseigner les variables marquees `sync: false`:
   - `DATABASE_URL` (Neon en asyncpg)
   - `REDIS_URL`
   - `CELERY_BROKER_URL`
   - `CELERY_RESULT_BACKEND`
   - `SECRET_KEY`
   - `JWT_SECRET_KEY`
   - `CORS_ORIGINS` (inclure l'URL Vercel)
   - `ALLOWED_HOSTS` (inclure `<service>.onrender.com`)
   - `FRONTEND_BASE_URL`
   - `ANTHROPIC_API_KEY` / `GROQ_API_KEY` (optionnel)

### 2) Frontend (Vercel)

Le dossier `frontend/` inclut `vercel.json`.

Variables requises:
- `NEXT_PUBLIC_API_URL=https://<backend>.onrender.com/api/v1`

### 3) Validation post-deploiement

Checklist:
1. `GET https://<backend>.onrender.com/health` => `healthy`
2. Login/Register OK
3. Upload CV OK
4. Job create/publish OK
5. Matching execute/list OK

### 4) Notes importantes

- Les plans free ont des limitations (cold start / sommeil du service).
- Ne jamais commiter les secrets dans le repo.
- Regenerer immediatement toute cle exposee (DB/API/JWT).

---

## Versioning

SMARTHIRE suit **Semantic Versioning**: `MAJOR.MINOR.PATCH`

- `MAJOR`: changements incompatibles
- `MINOR`: nouvelles fonctionnalites retro-compatibles
- `PATCH`: correctifs et ameliorations sans rupture

### Historique des versions

| Version | Date | Description |
|---|---|---|
| `1.0.0` | 2026-02-18 | Base produit stable: Auth, Jobs, CV Parsing, Matching, Analytics, Billing, Team |

---

## Roadmap

- Matching avec ponderations configurables par offre
- Connecteurs externes (ATS / job boards)
- Workflows d'entretien collaboratifs
- Reporting executive multi-entreprises
- Automations recrutement basees evenements

---

## Licence

**SMARTHIRE Proprietary Commercial License**

Copyright (c) 2026 ANAS OUFKIR. Tous droits reserves.

Cette solution est un logiciel proprietaire. Sauf accord ecrit explicite:
- aucune copie, redistribution ou sous-licence n'est autorisee,
- aucune exploitation commerciale externe n'est autorisee,
- aucune reutilisation de la marque, du code source ou des actifs n'est autorisee.

Pour toute demande de licence entreprise, partenariat ou usage commercial: **anasoufkir94@gmail.com**
