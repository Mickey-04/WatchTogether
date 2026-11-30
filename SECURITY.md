# Security Policy

## Intended deployment

Watch Together is designed for a private two-person setup behind a private Tailscale tailnet. It is not intended to be exposed directly to the public internet.

## Protect local secrets and data

Never commit or share:

- `.env` (contains `SESSION_SECRET`)
- `users.json` (contains password hashes)
- Files in `movies/`
- Files in `uploads-tmp/`
- Backups containing any of the above

The repository `.gitignore` excludes these paths. Verify `git status` before every push.

If a session secret or account password may have been exposed:
1. Generate a new `SESSION_SECRET` and update `.env`.
2. Recreate both account hashes with `npm run create-users`.
3. Restart the server. Existing sessions will be invalidated by the secret change.

## Deployment checklist

- Keep the Tailscale tailnet limited to the intended devices/users.
- Access the app through HTTPS using Tailscale Serve.
- Do not configure public router port forwarding to this app.
- Use unique passwords of at least 12 characters.
- Keep Node.js and dependencies updated.
- Keep the host OS and movie-storage directory access restricted.
- The current app disables Helmet's Content Security Policy because the browser client contains inline scripts/styles, and it does not implement a dedicated CSRF-token workflow. Do not expose it to untrusted networks.
- Back up private account and media data securely, outside the Git repository.

## Reporting a vulnerability

For a private self-hosted instance, do not post credentials, session secrets, private movie URLs, or personal data in a public issue. Contact the repository owner privately with a concise description and reproduction steps.
