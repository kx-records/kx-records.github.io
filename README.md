# KX Records portal

A server-backed label portal with accounts, sessions, role-based demo reviews, team promotion, and private demo uploads.

This tutorial hosts two parts separately:

- **GitHub Pages:** the public website and browser interface.
- **Dedicated dashboard:** authenticated users are redirected to `/dashboard.html`, keeping account controls separate from the public site.
- **Paid Node host:** the private Node.js API, account database, sessions, and uploaded demos.

There is no reliably free provider that currently offers all of these requirements without a card or trade-off: always-on Node.js, HTTPS, persistent account/demo storage, and private uploads. Northflank no longer allows this deployment through its previous no-card Sandbox route. Render's free tier still accepts account creation without a card, but its filesystem is erased whenever the service restarts or spins down after inactivity. The database and upload files in this app would therefore disappear. Use a paid host for durable data.

## Account roles

- **Artist:** registers, submits demos, and sees their own submissions.
- **A&R:** reviews every submission and can approve, reject, or reset it.
- **Manager:** reviews every submission and can promote users to A&R.
- **Owner:** reviews every submission and can promote users to A&R or Manager.
- **Developer:** has the same permissions as Owner.

Role permissions are enforced by the Node server. The dashboard only hides controls that the signed-in role is not allowed to use.

## What to prepare

You need:

1. A GitHub account and this repository.
2. A durable paid Node host with persistent disk, HTTPS, secrets, and Docker deployment.
3. A custom API domain such as `api.example.com`, or the host-generated HTTPS hostname.
4. Access to the domain's DNS settings if using a custom domain.

A custom domain is recommended. GitHub Pages hosts a user or organization repository at `https://username.github.io` and a project repository at `https://username.github.io/repository-name/`. The API domain receives HTTPS directly from the Node host.

## Part 1: run locally

1. Copy `.env.example` to `.env`.

2. Set a strong session secret:

   ```dotenv
   PORT=3000
   NODE_ENV=production
   KX_SESSION_SECRET=generate-a-long-random-string-here
   KX_OWNER_EMAIL=owner@example.com
   KX_OWNER_PASSWORD=use-a-different-long-password
   KX_DEVELOPER_EMAIL=developer@example.com
   KX_DEVELOPER_PASSWORD=use-another-different-long-password
   KX_FRONTEND_ORIGIN=http://localhost:3000
   KX_API_BASE_URL=http://localhost:3000
   ```

   To generate a secret locally, run:

   ```sh
   node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
   ```

   Copy the output into `KX_SESSION_SECRET`. Do not commit `.env`.

3. Install dependencies and start the API:

   ```sh
   npm install
   npm start
   ```

4. Open `http://localhost:3000`. Sign in as the owner or developer, then use **Dashboard** to inspect demos and roles.

Local and hosted modes behave differently:

- Local mode serves the frontend and API from the same origin.
- Hosted mode serves the frontend from GitHub Pages and calls the API from `api.example.com`.
- Cross-origin hosted sessions require HTTPS and `SameSite=None` cookies.

## Part 2: choose the API host

Use one of these paths:

| Host choice | Account card? | Persistent data? | Best use |
|---|---|---|---|
| Local PC or VPS | No provider card for local PC | Yes | Development or a server you control |
| Render free web service | Often no card to start | No, filesystem resets | Temporary UI testing only |
| Northflank paid service | Yes | Yes, with a volume | Managed container deployment |
| Other VPS/PaaS | Depends on provider | Yes, if configured | Durable production deployment |

Do not use Render free storage for accounts or demos. It is only suitable for testing this code because uploaded files and `portal.json` are lost on restart or redeploy. For the reliable setup, choose a VPS or PaaS that offers a persistent volume and attach it to `/app/data`.

Northflank can no longer provide the old no-card free route described earlier. If you chose a paid container host, create a Dockerfile service from this repository and use the generated HTTPS URL.

## Part 3: configure host secrets

1. Open the new service and choose **Configure → Variables and secrets**.
2. Add runtime variables for the API:

```dotenv
PORT=3000
NODE_ENV=production
KX_FRONTEND_ORIGIN=https://YOUR_USER.github.io
KX_API_BASE_URL=https://YOUR_NODE_HOSTNAME
KX_SESSION_SECRET=paste-the-output-from-node-crypto
KX_OWNER_EMAIL=owner@example.com
KX_OWNER_PASSWORD=use-a-different-long-password
KX_DEVELOPER_EMAIL=developer@example.com
KX_DEVELOPER_PASSWORD=use-another-different-long-password
```

Generate a session secret locally:

```sh
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```

Set `KX_FRONTEND_ORIGIN` to the exact GitHub Pages origin:

- `https://username.github.io` for a user or organization Pages repository.
- `https://username.github.io/repository-name` is the public page URL for a project repository, but the CORS origin setting still uses `https://username.github.io`.

Do not include a trailing slash. Do not include `/api` or the repository path in `KX_FRONTEND_ORIGIN`.

Local `npm start` loads `.env` automatically. The hosted platform stores these values in its variables or secrets interface rather than in Git or a local `.env` file.

## Part 4: publish the API

1. Configure the service to listen on container port `3000`.
2. Expose that port using the host's public HTTP/HTTPS networking settings.
3. Copy the generated HTTPS hostname.
4. Set `KX_API_BASE_URL` to that HTTPS hostname.
5. Attach persistent storage to `/app/data`.
6. Deploy or restart the service.
7. Open `https://YOUR_NODE_HOSTNAME/api/me`.

The response should be JSON containing `{"user":null}` before login. The host terminates TLS and manages certificate renewal.

To use `api.example.com` instead:

1. Open the host's custom-domain settings.
2. Add `api.example.com`.
3. Create the DNS record the host requests.
4. Set `KX_API_BASE_URL=https://api.example.com`.
5. Restart or redeploy the service.

## Part 5: verify persistent storage and deployment

1. Submit a test demo.
2. Restart the Node service.
3. Sign in and verify the test account and demo remain present.
4. If they disappear, confirm durable storage is mounted at `/app/data` and attached to the service.
5. Inspect logs from the service dashboard.

GitHub pushes to the connected branch rebuild and redeploy automatically when CI/CD is enabled.

## Part 6: configure GitHub Pages

1. Open [config.js](config.js) in the repository.
2. Set `window.KX_API_BASE_URL` to `https://api.example.com`.
3. Commit and push the frontend.
4. Open the repository **Settings → Pages**.
5. Select the repository branch and `/ (root)` folder.
6. Save and wait for GitHub Pages to publish.

Do not commit the real `.env` file. [config.js](config.js) only contains public API configuration, not passwords or session secrets.

If GitHub Pages uses a project URL, test both possibilities before continuing:

- `https://username.github.io/repository-name/`
- `https://username.github.io/repository-name/index.html`

Set `KX_FRONTEND_ORIGIN` to the exact GitHub Pages origin. For a project repository, include the full origin and repository path only in the browser URL, not in the origin setting; origins consist of scheme and host, not the repository path.

After changing a deployment environment variable, use the host's **Deploy / Restart** control.

## Part 7: test the complete flow

Open the public GitHub Pages URL in a normal browser window.

1. Open the Account dialog.
2. Create a normal artist account.
3. Submit a demo with an HTTPS link or an allowed audio file.
4. Confirm that `pending` appears in your dashboard.
5. Sign out.
6. Sign in with the owner credentials.
7. Open **Team** and promote an account to A&R or Manager.
8. Review the demo as approved or rejected.
9. Sign in as the promoted user and confirm the role and permissions.
10. Repeat the manager test by promoting an artist to A&R. A manager must not be able to assign Manager.

Test directly in Developer Tools if needed:

```js
fetch("https://api.example.com/api/me", { credentials: "include" })
  .then((response) => response.json())
  .then(console.log);
```

The response should contain a user after sign-in. A `403` response usually means `KX_FRONTEND_ORIGIN` does not exactly match the GitHub Pages origin.

## Persistence and backups

The server stores account data in `data/portal.json` and uploaded audio in `data/uploads/`.

Use the host's web shell or persistent-volume tooling to export `portal.json` and `uploads/` into encrypted storage outside the host. Schedule off-platform backups and test restoring them before relying on the data.

Never expose `/data`, `portal.json`, or uploaded demos through a public port or GitHub Pages.

The persistent volume must remain attached to the service. Deleting or replacing the volume can delete every account and demo. Export backups regularly and test restoring them outside the live service.

## Security checks

- Keep `.env`, private API keys, and private SSH keys out of Git.
- Remove or regenerate the old Discord webhook from [config.js](config.js); it is no longer used and was exposed in the previous public configuration.
- Use unique, long owner and developer passwords.
- Keep the host runtime and repository dependencies updated.
- Expose container port `3000` through the host; do not add a second public Node server.
- Restrict the API CORS origin to one exact GitHub Pages origin.
- Keep demo file storage outside the static frontend.
- Review host variables, volume access, custom domains, and deployment logs periodically.
- Schedule regular backups and test a restore before relying on the site.

## Session behavior

The server uses an HTTP-only signed cookie and a file-backed session store in `data/sessions.json`. Sessions survive Node restarts and remain active until logout or the browser session ends, subject to the configured session expiry. The owner, artist, and team accounts remain in `data/portal.json`. Back up `data/sessions.json` only together with your account and upload data when required.

The file-backed store is suitable for this single-instance deployment. For a load-balanced or frequently redeployed service, replace it with shared storage such as Redis or a database-backed session store.

## Local commands

- `npm start` loads `.env` and starts the API and frontend on `http://localhost:3000`.
- `npm test` checks role and data constraints.
- `npm install --omit=dev` installs production dependencies only.

## Troubleshooting

### `403` from API requests

Confirm:

- `KX_FRONTEND_ORIGIN` exactly matches `https://username.github.io`.
- [config.js](config.js) uses the exact Node-host API origin and HTTPS URL.
- `NODE_ENV=production` is set.
- The host exposes container port `3000` publicly.

### Login succeeds but refresh logs out

Confirm:

- Requests include `credentials: "include"`.
- The API origin is HTTPS.
- The frontend and API origins do not accidentally differ in `http`/`https` or `www` usage.
- Check that `data/sessions.json` is inside the persistent `/app/data` volume and has not been deleted.

### The custom API domain has no HTTPS certificate

Confirm the DNS record matches the host's custom-domain instructions, wait for DNS propagation, and open the domain again from the host networking page.

### Uploaded demos cannot be downloaded

Confirm durable storage is mounted at `/app/data`, inspect the host service logs, and redeploy after fixing the mount or service resource.

### GitHub Pages shows an old frontend

Wait for the Pages deployment to finish, hard-refresh with `Ctrl+Shift+R`, or open DevTools **Network** and confirm [config.js](config.js) returns the expected API URL.


---

# Discord bot integration (shared Render + Neon deployment)

The Discord bot is an additional **Render Background Worker** in this same repository. It uses the existing `DATABASE_URL` (Neon PostgreSQL) and does not create a second database. The existing Render Web Service continues to run `npm start`.

## What the bot shares with the website

- `/submit queue` reads the exact `demos` rows created by the website.
- `/submit review` updates `demos.status` and `demos.reviewer_name`; the website dashboard sees the new status immediately.
- `/artist list` reads the website's existing `users` table and artist accounts.
- `/label stats` reports live website accounts and demo counts.
- Additional bot-only tables (`kx_releases`, `kx_tickets`, `kx_warnings`, `kx_xp`, `kx_jar`, `kx_settings`) are created automatically in the same Neon database.

The bot does not duplicate user accounts or demo uploads. The existing website login and role system remain unchanged. Discord staff permissions are configured separately using Discord role IDs.

## Add the bot as a Render Background Worker

1. Push this merged repository to GitHub.
2. In Render, choose **New → Background Worker**.
3. Connect the same GitHub repository and branch as the existing website.
4. If prompted for runtime, use the same Docker environment or Node 22 runtime as the web service.
5. Set the worker's start command to:

   ```bash
   npm run bot
   ```

6. Add these environment variables to the worker. Reuse the existing Neon `DATABASE_URL` value from the website service:

   ```dotenv
   DATABASE_URL=the_same_Neon_connection_string_as_the_web_service
   DISCORD_TOKEN=your_bot_token
   DISCORD_CLIENT_ID=your_Discord_application_id
   DISCORD_GUILD_ID=your_test_server_id
   KX_DISCORD_STAFF_ROLE_IDS=discord_role_id_1,discord_role_id_2
   ```

   `DISCORD_GUILD_ID` is optional. It is useful during setup because guild slash commands update quickly. Remove it later if you want global commands.

7. Deploy the worker. It does not need a public web port or persistent disk; Neon stores the bot's data.

## Register Discord slash commands

Register commands once after deployment (or locally with the same environment variables):

```bash
npm run register:bot
```

The registration command uses `DISCORD_GUILD_ID` if supplied; otherwise it registers global commands.

## Discord Developer Portal

Enable these Gateway Intents for the bot:

- Server Members Intent
- Message Content Intent

Invite the bot with OAuth2 scopes `bot` and `applications.commands`. Suggested permissions:

- View Channels, Send Messages, Embed Links, Read Message History
- Manage Channels (ticket creation/deletion)
- Manage Roles (autorole)
- Moderate Members, Kick Members, Ban Members (moderation commands)
- Manage Messages (optional; profanity filter)

Place the bot role above roles it needs to assign or moderate. Do not grant Administrator unless needed.

## Configure the bot in Discord

1. `/ticket setup category:<your ticket category> staff_role:<your staff role>`
2. `/ticket panel` in the channel where users should open tickets.
3. `/config welcome-channel channel:<welcome channel>` (optional).
4. `/config autorole role:<member role>` (optional).
5. Set `KX_DISCORD_STAFF_ROLE_IDS` on the Render worker to comma-separated Discord role IDs for label staff commands. Server administrators always have access.

## Commands

- `/label info`, `/label stats`, `/label staff`
- `/artist list`, `/artist find`
- `/release add`, `/release list`, `/release upcoming`, `/release status`
- `/submit queue`, `/submit review`
- `/ticket panel`, `/ticket setup`, `/ticket claim`, `/ticket close`
- `/config welcome-channel`, `/config autorole`
- `/mod warn`, `/mod warnings`, `/mod timeout`, `/mod kick`, `/mod ban`
- `/fun rank`, `/fun leaderboard`, `/fun jar`
- `/help`

## Important deployment notes

- Keep the existing Render Web Service's start command as `npm start`. Only the new Background Worker uses `npm run bot`.
- Both services must use the same Neon `DATABASE_URL`. Prefer Neon's pooled connection string for serverless/app workloads.
- The bot's schema initialization only creates `kx_*` tables; it does not alter or delete the website's `users` or `demos` tables.
- Do not add `DISCORD_TOKEN` to the GitHub repository, frontend `config.js`, or website JavaScript. Set it only as a secret on the Render Background Worker.
- Existing `DISCORD_WEBHOOK_URL` behavior for new demo notifications is preserved. The bot worker's command review operates directly on the shared database.
- The profanity filter is off unless `KX_DISCORD_PROFANITY_WORDS` contains a comma-separated list. Review the list carefully before enabling it.
- `npm test` remains the existing website test command. `npm run bot` starts the separate Discord worker.
