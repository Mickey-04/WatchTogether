# Setup Guide

This is a short companion to the main [README](../README.md).

1. Install Node.js 20+.
2. Clone the repository and run `npm install`.
3. Copy `.env.example` to `.env`.
4. Generate a fresh secret with:

   ```bash
   node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
   ```

5. Put that value in `.env` as `SESSION_SECRET`.
6. Run `npm run create-users` in an interactive terminal and create exactly two accounts.
7. Run `npm start`.
8. Configure Tailscale Serve to proxy HTTPS to `http://127.0.0.1:3000`.
9. Open the HTTPS Tailscale URL from the two authorized devices.

The server requires `users.json` and a session secret of at least 32 characters. It listens on loopback only. The `Secure` session cookie requires HTTPS access through the reverse proxy.

Install FFmpeg separately if you want the server to convert MKV, AVI, or MOV uploads to MP4.
