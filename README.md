# SafeStart Personal Safety Agent

Built for **Fly.io Hack-mas 2026** by **Jubayer Hossain**.

SafeStart is a personal safety agent that lives on a Fly Sprite. It helps its owner slow down before a scam works:

- Checks suspicious links, DMs, airdrop claims and support messages
- Explains the exact scam signals and the safe next steps
- Remembers profile facts and notes on the Sprite filesystem
- Saves safety reminders and tasks
- Answers wallet safety questions about seed phrases, approvals, NFT mints, airdrops, passwords and OTPs
- Reads GitHub profile, notifications and assigned issues through the **Sprites GitHub connector**

The GitHub token never enters the Sprite or this code. Fly stores the OAuth credential in the organization and the connector gateway attaches it server side.

## Hack-mas requirements

- Personal agent: yes, memory, reminders, tasks and safety coaching for one owner
- Runs on a Sprite: Node server on `0.0.0.0:8080`, registered as a Sprite HTTP service
- Uses at least one Sprites connector: GitHub OAuth connector through the Sprites gateway
- Built during Hack-mas: this repository was created for Hack-mas 2026
- AI tools allowed: AI assistance helped build the code and docs, disclosed here
- Demo: Sprite public URL after deployment
- Code link: public GitHub repository after publishing

## How the connector works

Official docs: https://docs.fly.io/sprites/concepts/connectors

Discovery order in `src/connector.js`:

1. `SAFESTART_GITHUB_GATEWAY_BASE_URL` override, only if manually set
2. `sprite-env connectors find github` inside the Sprite
3. Gateway list fallback:
   - Sprites 2: `http://sprite.internal/v1/gateway/list?provider=github`
   - Sprites 1: `https://api.sprites.dev/v1/gateway/list?provider=github`

Then the agent calls GitHub REST paths through the discovered gateway base URL:

```text
GET <gateway_base_url>/user
GET <gateway_base_url>/notifications?per_page=20
GET <gateway_base_url>/issues?filter=assigned&state=open&per_page=20
```

No `Authorization` header is sent. The gateway identifies the calling Sprite, checks the connector access policy and attaches the stored GitHub credential.

If the connector is not connected, the UI and API say `not_configured`. SafeStart does not fake GitHub data or connector success.

## Run locally

```bash
npm test
npm start
```

Open http://localhost:8080

Locally, the scam checker, memory, reminders and safety answers work. GitHub connector status will normally show not configured because connector gateway calls must originate inside a Sprite.

## Deploy on a Fly Sprite

Prerequisites:

- Fly.io account
- Sprite created under that account or organization
- GitHub connector added in the Fly dashboard and granted to the Sprite
- Public code repository link for the Hack-mas submission form

The Hack-mas page says hackathon compute is covered by Fly Free plan, but account creation, plan terms and any card request must be checked in the live Fly account flow before continuing. Do not add a card or buy a plan unless the owner explicitly approves the exact cost.

### 1. Create and enter a Sprite

Install and authenticate the Sprite CLI using the official quickstart:

https://docs.fly.io/sprites/sprites-1/quickstart

Typical flow from the docs and Fly blog:

```bash
sprite create safestart-agent
sprite console -s safestart-agent
```

If your account uses Sprites 2 or flyctl naming, follow the dashboard or current docs command shown for your organization. The important parts are: create one Sprite, open its shell, copy this project in, run it on port 8080 and register an HTTP service.

### 2. Copy the project into the Sprite

From your computer, after publishing or packaging this folder, use one of the supported file transfer routes for your Sprite type, such as `scp`, SFTP, `fly sprites file push`, or git clone inside the Sprite.

Example inside the Sprite if the repo is public:

```bash
git clone <PUBLIC_REPO_URL> safestart
cd safestart
npm test
```

### 3. Connect GitHub connector

In the Fly dashboard:

1. Open the organization
2. Open **Connectors**
3. Click **Add connection**
4. Choose **GitHub**
5. Approve the GitHub OAuth consent screen
6. Open the GitHub connector detail page
7. Grant access to the SafeStart Sprite by name prefix, labels or the narrowest available policy
8. Use Gateway Playground if available to confirm the Sprite can call GitHub

GitHub connector uses OAuth, so no GitHub API key needs to be pasted into the Sprite. Use the smallest scopes that allow profile, notifications and assigned issues reading.

Verify inside the Sprite:

```bash
sprite-env connectors find github
```

Expected: JSON containing a connected GitHub connector with `gateway_base_url` similar to:

```text
http://sprite.internal/v1/gateway/github/<connection_id>
```

### 4. Register the HTTP service

Inside the Sprite, from the project directory:

```bash
sprite-env services create http --cmd node --args "src/server.js" --dir "$PWD" --http-port 8080
```

Some Sprite versions use a custom service name instead of `http`. If `http` is rejected, use:

```bash
sprite-env services create safestart --cmd node --args "src/server.js" --dir "$PWD" --http-port 8080
```

Check it:

```bash
sprite-env services list
curl http://localhost:8080/healthz
curl http://localhost:8080/api/connector/status
curl http://localhost:8080/api/github/brief
```

### 5. Make the demo public

Sprite URLs are private by default. Make only the SafeStart HTTP service public using the current CLI or dashboard control for your Sprite type. Examples seen in Fly docs and blog posts include:

```bash
sprite config update --url-auth public -s safestart-agent
```

or the older form:

```bash
sprite url update --auth public -s safestart-agent
```

Use the command your installed CLI accepts. Then open the Sprite URL and confirm:

- Homepage loads
- Scam checker works
- Connector badge says GitHub connector connected
- GitHub safety brief loads real profile data
- Memory and reminder survive a refresh

### 6. Submit Hack-mas entry

Before midnight PST on January 1, 2027:

1. Publish the code repository
2. Post the demo on X, Bluesky, LinkedIn or Reddit and tag `@flydotio`
3. Submit code link, demo link and short description through the official Hack-mas submission form linked from https://fly.io/hackmas/

Do not claim the connector is live in the post or form until the public Sprite demo actually shows connected GitHub data.

## API

- `GET /healthz`
- `GET /api/state`
- `GET /api/connector/status`
- `GET /api/github/brief`
- `POST /api/agent` with `{ "message": "..." }`
- `POST /api/check` with `{ "text": "..." }`
- `POST /api/tasks` with `{ "title": "...", "dueAt": "..." }`
- `POST /api/tasks/:id/done`

## Safety and privacy

- Never enter a seed phrase, private key, password or OTP into SafeStart
- Memory and tasks are stored in `data/state.json` on the Sprite filesystem
- The public demo should not contain private owner memory before judging
- GitHub credential stays in Fly connector storage
- Scam score is guidance, not a guarantee

## License

MIT
