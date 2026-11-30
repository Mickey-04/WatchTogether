# Watch Together

A private, self-hosted watch party for **two people**. Watch locally stored movies in sync, chat in real time, and start a browser-to-browser video call.

> Account data, session secrets, and personal movie files must stay outside Git.

## Features

- Two-account login using bcrypt password hashes
- Session-based authentication with HTTP-only cookies
- Login rate limiting and Helmet security headers
- Synchronized movie loading, play/pause, and seeking over Socket.IO
- Real-time chat and WebRTC audio/video calling
- Local movie uploads with progress feedback
- MP4/WebM playback with range requests for seeking
- Optional FFmpeg conversion for other accepted upload formats
- Designed to run privately behind Tailscale Serve

## Stack

Node.js 20+, Express 5, Socket.IO 4, express-session, bcrypt, Multer, Helmet, express-rate-limit, and browser WebRTC APIs.

## Setup

1. Install Node.js 20+.
2. Clone this repository and run `npm install`.
3. Copy `.env.example` to `.env`.
4. Generate a session secret:

   ```bash
   node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
   ```

5. Put the generated value in `.env` as `SESSION_SECRET`.
6. Create exactly two local accounts with `npm run create-users`. Passwords are entered without echo and stored as bcrypt hashes in the ignored `users.json`.
7. Start the app with `npm start`.

The server listens on `127.0.0.1:3000` by default. The session cookie is marked Secure, so access it through HTTPS. Configure Tailscale Serve to proxy to `http://127.0.0.1:3000` and use the HTTPS URL on your two authorized devices. Keep the tailnet private; do not expose the app using public port forwarding.

Install FFmpeg separately if you want to convert MKV, AVI, or MOV uploads to MP4.

## Useful commands

```bash
npm run check
npm run create-users
npm start
```

## Important limitations

- This is a small private-use application, not a hardened multi-tenant service.
- The default Express session store is in-memory; sessions are lost on server restart.
- Content Security Policy is disabled because the browser client uses inline scripts/styles.
- There is no dedicated CSRF-token workflow. Keep the service restricted to a private tailnet.
- WebRTC uses Google's public STUN server. Some network combinations may require a TURN service.
- Chat is real-time only and is not persisted.
- The app expects exactly two records in `users.json`.

## Security

Read [SECURITY.md](SECURITY.md). Never commit `.env`, `users.json`, personal videos, or backups containing them. Review `git status` before every push.

## Project layout

```text
.
├── docs/
│   └── SETUP.md
├── movies/                 # Local media; contents ignored by Git
├── public/
│   ├── index.html
│   └── login.html
├── scripts/
│   └── create-users.js
├── uploads-tmp/            # Temporary uploads; contents ignored by Git
├── .env.example
├── .gitignore
├── package.json
├── SECURITY.md
└── server.js
```

## License

No license has been selected. Until one is added, default copyright rules apply; do not assume the code is licensed for reuse.
