# MyDaily AI

An AI-Powered News Aggregation and Summarization Platform.

SENG 461 - Web Programming with Python and Git, term project.

## Tech stack

- Backend: Flask (Python)
- Frontend: HTML, CSS, JavaScript, Bootstrap
- Database: SQLite + Flask-SQLAlchemy

## Project structure

```
app/
  routes/      Flask routes (pages and REST API)
  services/    news fetching, AI, e-mail
  templates/   Jinja2 templates
  static/      css, js
```

## Team

| Member | Responsibility |
|---|---|
| Person 1 | Project lead, backend and database |
| Person 2 | News APIs, RSS and data processing |
| Person 3 | AI and personalization |
| Person 4 | Frontend, UI/UX |

## Git workflow (GitHub Flow)

- `main` is protected and always working. Nobody commits to it directly.
- Every change happens on a short-lived branch created from `main` (`feature/...`, `fix/...`), ideally 1-3 days.
- Changes go back to `main` through a Pull Request with at least 1 approval. Delete the branch after merging.
- Small, focused commits with meaningful messages. Link issues in PRs (`Closes #12`).
- Never commit secrets. Copy `.env.example` to `.env` and put your keys there.
- Releases use semantic versioning tags (`v0.1.0`) and GitHub Releases.

Daily workflow:

```
git checkout main
git pull origin main
git checkout -b feature/my-feature
# work, commit small and often
git fetch origin
git merge origin/main
git push -u origin feature/my-feature
# open a Pull Request on GitHub -> review -> merge
```
