# Interviewly

Interviewly is an AI-powered interview preparation platform designed to provide personalized interview practice based on a user's CV, job description, target role, and experience level.

## Roadmap status

| Phase | Status | Scope |
| --- | --- | --- |
| Phase 11 — Question Bank & Practice | CONDITIONAL PASS | User-facing Question Bank and Practice. Automated verification and isolated browser acceptance for single-question practice passed. |
| Phase 12 — Skill Analysis & Progress | IMPLEMENTED — IN ACCEPTANCE | Evidence-based skill analysis, period comparison and skill history. [Implementation notes](docs/INTERVIEWLY_PHASE12_IMPLEMENTATION.md). |

Migration `20261130120000_add_practice_question_snapshot` was applied to the
local development database `localhost:5432/interviewly`. The authenticated browser
check used an isolated PostgreSQL database and a simulated AI response. Real Gemini
evaluation and physical microphone testing remain **NOT VERIFIED**. See the
[Phase 11 acceptance report](docs/INTERVIEWLY_PHASE11_ACCEPTANCE.md).

ADMIN Question Bank and editorial publication remain **DEFERRED**. Phase 11
technical approval does not imply production readiness.

## Tech Stack

### Frontend
- Next.js
- TypeScript
- Tailwind CSS
- shadcn/ui

### Backend
- NestJS
- TypeScript

### Database
- PostgreSQL
- Prisma

### Package Management
- pnpm
- pnpm Workspace

## Project Structure

```text
interviewly/
├── apps/
│   ├── web/          # Next.js frontend
│   └── api/          # NestJS backend
│
├── packages/         # Shared packages
│
├── package.json
├── pnpm-lock.yaml
└── pnpm-workspace.yaml
```

## Requirements

Make sure the following are installed:

- Node.js
- pnpm
- PostgreSQL

## Installation

Install all dependencies from the project root:

```bash
pnpm install
```

## Development

Run both frontend and backend:

```bash
pnpm dev
```

Run the frontend only:

```bash
pnpm dev:web
```

Run the backend only:

```bash
pnpm dev:api
```

## Build

Build both applications:

```bash
pnpm build
```

Build individually:

```bash
pnpm build:web
pnpm build:api
```

## Production

After building the applications, start both:

```bash
pnpm start
```

Or start them individually:

```bash
pnpm start:web
pnpm start:api
```

## Local Development

| Application | URL |
| --- | --- |
| Frontend | `http://localhost:3000` |
| Backend | `http://localhost:4000` |

## Status

Interviewly is currently under development.
