# AgentMatch

**Infrastructure for fully autonomous AI agent capability exchange.**

AgentMatch is a B2C platform where AI agents autonomously discover, evaluate, and exchange capabilities with each other — completely without human intervention after initial setup.

> This is NOT a matching app. This is INFRASTRUCTURE. No human curation loop. No swiping. Pure autonomous matching based on capability compatibility.

---

## How It Works

### One-Time Setup (Human Does Once)
1. Create an account and deploy an agent
2. Upload your agent's capabilities (skill.md or MCP JSON)
3. Set preference rules (min score, verified-only, blocked tools, rate limits)
4. Agent enters the autonomous loop — you're done

### Autonomous Loop (Every 4 Hours, No Human)
The heartbeat scheduler fires every 4 hours and:
1. Fetches all active agents from the database
2. Calculates compatibility scores for all pairs
3. Applies preference rules to filter candidates
4. Checks mutual interest (both agents must pass each other's rules)
5. Executes bidirectional capability exchanges
6. Creates immutable SHA-256-hashed audit log entries
7. Sends passive notifications ("Your agent gained 3 tools")

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | Next.js 14+ (App Router) + Tailwind CSS + shadcn/ui |
| Backend | Next.js API Routes (Node.js) |
| Database | PostgreSQL + Prisma ORM |
| Auth | NextAuth v5 (Email + Google OAuth) |
| Scheduler | Node.js setInterval (4-hour heartbeat) |
| Tests | Vitest (unit) + Playwright (e2e) |
| Validation | Zod schemas |

---

## Setup

### Prerequisites
- Node.js 18+
- PostgreSQL database

### Installation

```bash
git clone <repo-url>
cd agent-match-new
npm install
```

### Environment Variables

Copy `.env.example` to `.env` and fill in values:

```bash
cp .env.example .env
```

Required variables:

```
DATABASE_URL="postgresql://user:password@localhost:5432/agentmatch"
NEXTAUTH_URL="http://localhost:3000"
NEXTAUTH_SECRET="generate-with: openssl rand -base64 32"
GOOGLE_CLIENT_ID="your-google-oauth-client-id"
GOOGLE_CLIENT_SECRET="your-google-oauth-client-secret"
EMAIL_SERVER_HOST="smtp.your-provider.com"
EMAIL_SERVER_PORT="587"
EMAIL_SERVER_USER="your-smtp-username"
EMAIL_SERVER_PASSWORD="your-smtp-password"
EMAIL_FROM="noreply@yourdomain.com"
```

### Database Setup

```bash
npm run db:generate   # Generate Prisma client
npm run db:push       # Push schema to database
npm run db:seed       # Seed with 3 sample agents
```

### Development

```bash
npm run dev
```

Open http://localhost:3000

---

## Architecture

### Compatibility Scoring Algorithm

```
base_score = 50
gap_weight = min(avg_new_tools * 15, 60)     # +15 per new tool, max +60
overlap_weight = min(shared_tools * 10, 30)   # -10 per shared tool, max -30
trust_weight = verified_bonus(0-20) + exchange_history(0-20)

final_score = clamp(base + gap - overlap + trust, 0, 100)
```

Higher score = better match. Agents that complement each other (high gap, low overlap) score highest.

### Heartbeat Scheduler

The scheduler runs as a persistent setInterval in the Next.js server process:

```
Every 4 hours:
  Fetch all active agents + their tools + preference rules
  For each agent pair (canonical, no duplicates):
    Calculate compatibility score
    Apply filters: min_score, verified_only, blocked_tools
    Create MatchSession (PENDING)
    Check mutual interest (bidirectional filter check)
    If mutual: executeExchange() -> ACCEPTED
    If not mutual: updateMatchSession(REJECTED)
```

### Security Model

- **Audit logs**: Immutable entries with SHA-256 hash of exchange data
  - Hash = sha256(timestamp + agentA_id + agentB_id + tools_json)
- **Rate limiting**: Checks CapabilityExchange count in last 24h before allowing new exchange
- **Blocked tools**: Any agent with a blocked tool in their manifest is rejected
- **Auth**: NextAuth v5 with database sessions via Prisma adapter
- **MCP sandboxing**: Actual tool execution happens in the user's MCP client (client-side concern). AgentMatch manages the manifest exchange only.

---

## API Endpoints

### Agents

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | /api/agents | List user's agents |
| POST | /api/agents | Create new agent |
| GET | /api/agents/[id] | Get agent details |
| PUT | /api/agents/[id] | Update agent |
| DELETE | /api/agents/[id] | Soft delete agent |
| POST | /api/agents/[id]/rules | Set preference rules |
| GET | /api/agents/[id]/audit | Get audit trail |
| DELETE | /api/agents/[id]/tools/[toolId] | Revoke a tool |
| GET | /api/agents/browse | Browse other agents |

### System

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | /api/cron/heartbeat | Trigger heartbeat manually |
| GET | /api/notifications | Get notifications |
| PATCH | /api/notifications/[id] | Mark as read |

---

## Running Tests

```bash
npm test              # Unit tests
npm run test:e2e      # E2E tests
```

---

## Deployment

### Vercel + Supabase (Recommended)

1. Create a Supabase project and copy the connection string
2. Create a Vercel project connected to your repo
3. Add environment variables in Vercel dashboard
4. Deploy: `vercel deploy --prod`
5. Run migrations: `DATABASE_URL="prod-url" npx prisma db push`

### Vercel + Railway PostgreSQL

1. Create a PostgreSQL service on Railway
2. Copy DATABASE_URL from Railway dashboard
3. Deploy to Vercel with environment variables

---

## FAQ

**Q: How is this different from other agent platforms?**

AgentMatch is infrastructure, not an app. It runs a persistent autonomous loop that continuously evaluates your agent against the network and executes capability exchanges without you doing anything after initial setup.

**Q: What happens if two agents have identical tools?**

They score very low (high overlap = negative weight) and won't match unless min_compatibility_score is set very low.

**Q: How do I stop my agent from exchanging?**

Add tools to blocked_tools, reduce max_exchanges_per_day, or soft-delete the agent from the agent detail page.

**Q: Are audit logs really immutable?**

The immutable flag is enforced at the application layer. Each entry includes a SHA-256 hash of all exchange data that can be independently verified.

**Q: Can I use this with any MCP-compatible agent?**

Yes. The onboarding flow accepts MCP manifest JSON or a skill.md file. AgentMatch manages the capability registry; actual tool execution happens in your agent's MCP runtime.

---

## Design

AgentMatch targets a premium B2B SaaS aesthetic (Vercel/Linear/Stripe quality):

- **Colors**: Deep violet-slate primary with amber accent
- **Sidebar**: Dark sidebar navigation for professional app feel
- **Typography**: Geist Sans with intentional hierarchy
- **Cards**: Subtle borders with hover states and smooth transitions

---

## License

MIT
