# Hermes MCP

A multi-account email and Notion MCP server for [Claude AI](https://claude.ai).
Supports **Yahoo Mail**, any **self-hosted mail server** (IMAP/SMTP), and **multiple Notion accounts**.

---

## Features

- Read, search, and send email from Claude via MCP
- Multi-account email support: Yahoo Mail and any custom IMAP/SMTP server
- Multi-account Notion support: search, read, and create pages across multiple Notion workspaces
- Streamable HTTP transport (MCP 1.x) + legacy SSE endpoint
- Automatic session recovery after server restarts
- Docker and Kubernetes deployment ready

---

## Tools

### Email

| Tool | Description | Key params |
|------|-------------|------------|
| `get_profile` | Get email address for an account | `account` |
| `search_messages` | Search INBOX by keyword / sender / subject | `q`, `maxResults`, `account` |
| `read_message` | Read full message body by UID | `uid`, `account` |
| `list_folders` | List all mailbox folders | `account` |
| `create_draft` | Save a draft to the Drafts folder | `to`, `subject`, `body`, `account` |
| `send_email` | Send an email | `to`, `subject`, `body`, `account` |

`account`: `"yahoo"` (default) or `"custom"`.

### Notion

| Tool | Description | Key params |
|------|-------------|------------|
| `notion_search` | Search pages and databases | `query`, `filter`, `notion_account` |
| `notion_get_page` | Read a page and its content | `page_id`, `notion_account` |
| `notion_create_page` | Create a page in a parent page or database | `parent_id`, `title`, `content`, `parent_type`, `notion_account` |
| `notion_query_database` | Query all rows in a database | `database_id`, `notion_account` |
| `notion_list_accounts` | List configured Notion accounts | — |

`notion_account`: `"1"` (default, uses `NOTION_TOKEN_1`), `"2"` (uses `NOTION_TOKEN_2`), etc.

---

## Quick Start (local dev)

```bash
# 1. Install dependencies
npm install

# 2. Configure credentials
cp .env.example .env
# Edit .env with your credentials

# 3. Run in dev mode
npm run dev

# 4. Verify
curl http://localhost:3456/health
# → {"status":"ok","service":"hermes-mcp"}
```

---

## Configuration

Copy `.env.example` to `.env` and fill in your values:

```env
# Yahoo Mail — generate an App Password at:
# https://myaccount.yahoo.com/security → App passwords
YAHOO_EMAIL=you@yahoo.com
YAHOO_APP_PASSWORD=xxxx xxxx xxxx xxxx

# Optional: second email account (any IMAP/SMTP server)
# CUSTOM_EMAIL=you@yourdomain.com
# CUSTOM_PASSWORD=yourpassword
# CUSTOM_IMAP_HOST=mail.yourdomain.com
# CUSTOM_IMAP_PORT=993
# CUSTOM_SMTP_HOST=mail.yourdomain.com
# CUSTOM_SMTP_PORT=587

# Notion — get integration tokens at https://www.notion.so/my-integrations
# Add as many accounts as you need (NOTION_TOKEN_1, _2, _3, ...)
# NOTION_TOKEN_1=secret_xxxx
# NOTION_TOKEN_2=secret_xxxx

PORT=3456
```

### Setting up Notion Integration Tokens

1. Go to [https://www.notion.so/my-integrations](https://www.notion.so/my-integrations)
2. Click **New integration**, give it a name, and select the workspace
3. Copy the **Internal Integration Token** (`secret_xxx...`)
4. Set it as `NOTION_TOKEN_1` (or `_2`, `_3`, etc. for additional workspaces)
5. In Notion, open any page you want Claude to access and click **Connect → your integration**

For multiple Notion workspaces (e.g. personal and work), create one integration per workspace and set `NOTION_TOKEN_1`, `NOTION_TOKEN_2`, etc.

---

## Connecting to Claude.ai

1. Go to **Claude.ai → Settings → Connectors → Add custom connector**
2. Enter your server URL: `https://your-domain.com/mcp`
3. Click **Connect**

---

## Production Deployment (Kubernetes)

See [`DEPLOY.md`](./DEPLOY.md) for full instructions covering:

- MicroK8s setup with nginx-ingress and cert-manager
- Building and pushing a Docker image to the local registry
- Applying the Kubernetes Deployment / Service / Ingress manifests
- Zero-downtime redeploys after code changes

---

## Architecture

```
Claude.ai  ──POST /mcp──►  StreamableHTTPServerTransport
                                    │
                          ┌─────────▼──────────┐
                          │   MCP Server (SDK)  │
                          │   tools / handlers  │
                          └──┬──────────┬───┬───┘
                             │          │   │
                     imapflow│  nodemailer  │@notionhq/client
                             │          │   │
                    ┌────────▼──┐ ┌─────▼─┐ ┌──────────────┐
                    │ Yahoo /   │ │ SMTP  │ │ Notion API   │
                    │ Custom    │ │       │ │ (1…N accts)  │
                    │ IMAP      │ │       │ │              │
                    └───────────┘ └───────┘ └──────────────┘
```

---

## Tech Stack

- **Runtime:** Node.js + TypeScript
- **MCP SDK:** `@modelcontextprotocol/sdk`
- **IMAP:** `imapflow`
- **SMTP:** `nodemailer`
- **Notion:** `@notionhq/client`
- **HTTP:** `express`
- **Deployment:** Docker + MicroK8s

---

## License

MIT
