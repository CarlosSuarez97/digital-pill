# AGENTS.md — Digital Pill

## Project Overview

Digital Pill is a mobile-first medication and treatment tracking web application.

The app helps users:
- Create an account and log in securely.
- Add and manage medicines they are currently taking.
- Record dosage information.
- Define when each medicine should be taken.
- Choose a pill organizer layout that matches their treatment routine.
- Manage active treatments.
- View treatment history.

The app is intended to help users stay organized with their medication routines. It should not diagnose, prescribe, recommend medication changes, or replace medical advice from a licensed healthcare professional.

## Tech Stack

### Frontend

Use:
- HTML
- JavaScript ES6
- CSS
- Tailwind CSS
- React.js

### Backend

Use:
- Node.js
- Express.js
- PostgreSQL

Do not introduce new libraries, frameworks, UI kits, ORMs, or major architectural tools unless explicitly requested.

## Product Priorities

When making decisions, prioritize:

1. Mobile-first usability.
2. Clear medication and treatment organization.
3. Simple, readable UI.
4. Accessibility.
5. Data safety.
6. Maintainable code.
7. Clear separation between frontend, backend, and database logic.

The app should feel easy to use on a phone first, while still working well on desktop.

## Medical Safety Rules

This application is a medication tracking tool, not a medical advice tool.

Never add features that:
- Recommend changing a dose.
- Tell users to stop taking medicine.
- Suggest replacing one medication with another.
- Diagnose symptoms.
- Predict medical outcomes.
- Give emergency medical instructions beyond telling users to contact emergency services or a healthcare professional.

When adding user-facing medical text, keep it neutral and organizational.

Good examples:
- "Mark this dose as taken."
- "Add the time you normally take this medicine."
- "Review your treatment history."

Avoid examples like:
- "You should take more of this."
- "This medication is unsafe for you."
- "Skip this dose."

## Frontend Guidelines

Use React functional components.

Prefer:
- `useState`
- `useEffect`
- custom hooks when logic is reused
- React Router if routing is already present in the project

Avoid class-based components.

Keep components small and focused.

Recommended frontend structure:

```txt
src/
  components/
  pages/
  hooks/
  services/
  utils/
  assets/