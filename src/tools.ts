import { Tool } from '@modelcontextprotocol/sdk/types.js';
import { searchMessages, readMessage, getProfile, listFolders, type Account } from './imap.js';
import { sendEmail, createDraft } from './smtp.js';
import {
  notionSearch,
  notionGetPage,
  notionCreatePage,
  notionQueryDatabase,
  getNotionAccounts,
} from './notion.js';

const ACCOUNT_PARAM = {
  account: {
    type: 'string',
    enum: ['yahoo', 'custom'],
    description: 'Which email account to use: "yahoo" (YAHOO_EMAIL) or "custom" (CUSTOM_EMAIL). Defaults to "yahoo".',
  },
};

const NOTION_ACCOUNT_PARAM = {
  notion_account: {
    type: 'string',
    description: 'Which Notion account to use. "1" uses NOTION_TOKEN_1, "2" uses NOTION_TOKEN_2, etc. Defaults to "1".',
  },
};

export const tools: Tool[] = [
  // ── Email tools ────────────────────────────────────────────────────────────
  {
    name: 'get_profile',
    description: 'Get the email account profile (email address and name)',
    inputSchema: {
      type: 'object',
      properties: { ...ACCOUNT_PARAM },
    },
  },
  {
    name: 'search_messages',
    description: 'Search email messages by keyword, sender, or subject',
    inputSchema: {
      type: 'object',
      properties: {
        q: { type: 'string', description: 'Search query (keyword, from:email, subject:text)' },
        maxResults: { type: 'number', description: 'Max messages to return (default 20)' },
        ...ACCOUNT_PARAM,
      },
      required: ['q'],
    },
  },
  {
    name: 'read_message',
    description: 'Read a full email message by UID',
    inputSchema: {
      type: 'object',
      properties: {
        uid: { type: 'number', description: 'Message UID from search results' },
        ...ACCOUNT_PARAM,
      },
      required: ['uid'],
    },
  },
  {
    name: 'list_folders',
    description: 'List all email folders/mailboxes',
    inputSchema: {
      type: 'object',
      properties: { ...ACCOUNT_PARAM },
    },
  },
  {
    name: 'create_draft',
    description: 'Create a draft email',
    inputSchema: {
      type: 'object',
      properties: {
        to: { type: 'string', description: 'Recipient email address' },
        subject: { type: 'string', description: 'Email subject' },
        body: { type: 'string', description: 'Email body (plain text)' },
        ...ACCOUNT_PARAM,
      },
      required: ['to', 'subject', 'body'],
    },
  },
  {
    name: 'send_email',
    description: 'Send an email',
    inputSchema: {
      type: 'object',
      properties: {
        to: { type: 'string', description: 'Recipient email address' },
        subject: { type: 'string', description: 'Email subject' },
        body: { type: 'string', description: 'Email body (plain text)' },
        ...ACCOUNT_PARAM,
      },
      required: ['to', 'subject', 'body'],
    },
  },

  // ── Notion tools ───────────────────────────────────────────────────────────
  {
    name: 'notion_search',
    description: 'Search Notion pages and databases',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search query' },
        filter: {
          type: 'string',
          enum: ['page', 'database'],
          description: 'Optionally filter results to only pages or only databases',
        },
        ...NOTION_ACCOUNT_PARAM,
      },
      required: ['query'],
    },
  },
  {
    name: 'notion_get_page',
    description: 'Get a Notion page and its content blocks',
    inputSchema: {
      type: 'object',
      properties: {
        page_id: { type: 'string', description: 'Notion page ID (UUID with or without dashes)' },
        ...NOTION_ACCOUNT_PARAM,
      },
      required: ['page_id'],
    },
  },
  {
    name: 'notion_create_page',
    description: 'Create a new Notion page inside a parent page or database',
    inputSchema: {
      type: 'object',
      properties: {
        parent_id: { type: 'string', description: 'Parent page or database ID' },
        parent_type: {
          type: 'string',
          enum: ['page', 'database'],
          description: 'Whether the parent is a page or a database (default: "page")',
        },
        title: { type: 'string', description: 'Page title' },
        content: { type: 'string', description: 'Initial page content (plain text)' },
        ...NOTION_ACCOUNT_PARAM,
      },
      required: ['parent_id', 'title'],
    },
  },
  {
    name: 'notion_query_database',
    description: 'Query all items in a Notion database',
    inputSchema: {
      type: 'object',
      properties: {
        database_id: { type: 'string', description: 'Notion database ID' },
        ...NOTION_ACCOUNT_PARAM,
      },
      required: ['database_id'],
    },
  },
  {
    name: 'notion_list_accounts',
    description: 'List all configured Notion accounts',
    inputSchema: {
      type: 'object',
      properties: {},
    },
  },
];

function acct(args: Record<string, unknown>): Account {
  return (args.account as Account) ?? 'yahoo';
}

function notionAcct(args: Record<string, unknown>): string {
  return (args.notion_account as string) ?? '1';
}

export async function handleToolCall(
  name: string,
  args: Record<string, unknown>
): Promise<{ content: Array<{ type: string; text: string }> }> {
  console.log(`[tool] ${name}`, JSON.stringify(args));
  const t0 = Date.now();
  try {
    let result: unknown;

    switch (name) {
      // Email tools
      case 'get_profile':
        result = await getProfile(acct(args));
        break;

      case 'search_messages':
        result = await searchMessages(args.q as string, (args.maxResults as number) ?? 20, acct(args));
        break;

      case 'read_message':
        result = await readMessage(args.uid as number, acct(args));
        break;

      case 'list_folders':
        result = await listFolders(acct(args));
        break;

      case 'create_draft':
        result = await createDraft(args.to as string, args.subject as string, args.body as string, acct(args));
        break;

      case 'send_email':
        result = await sendEmail(args.to as string, args.subject as string, args.body as string, acct(args));
        break;

      // Legacy Yahoo-prefixed names — keep working for any cached Claude sessions
      case 'yahoo_get_profile':
        result = await getProfile('yahoo');
        break;
      case 'yahoo_search_messages':
        result = await searchMessages(args.q as string, (args.maxResults as number) ?? 20, 'yahoo');
        break;
      case 'yahoo_read_message':
        result = await readMessage(args.uid as number, 'yahoo');
        break;
      case 'yahoo_list_folders':
        result = await listFolders('yahoo');
        break;
      case 'yahoo_create_draft':
        result = await createDraft(args.to as string, args.subject as string, args.body as string, 'yahoo');
        break;
      case 'yahoo_send_email':
        result = await sendEmail(args.to as string, args.subject as string, args.body as string, 'yahoo');
        break;

      // Notion tools
      case 'notion_search':
        result = await notionSearch(
          args.query as string,
          notionAcct(args),
          args.filter as 'page' | 'database' | undefined,
        );
        break;

      case 'notion_get_page':
        result = await notionGetPage(args.page_id as string, notionAcct(args));
        break;

      case 'notion_create_page':
        result = await notionCreatePage(
          args.parent_id as string,
          args.title as string,
          (args.content as string) ?? '',
          notionAcct(args),
          (args.parent_type as 'page' | 'database') ?? 'page',
        );
        break;

      case 'notion_query_database':
        result = await notionQueryDatabase(args.database_id as string, notionAcct(args));
        break;

      case 'notion_list_accounts':
        result = getNotionAccounts();
        break;

      default:
        throw new Error(`Unknown tool: ${name}`);
    }

    console.log(`[tool] ${name} OK (${Date.now() - t0}ms)`);
    return {
      content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
    };
  } catch (error) {
    const msg = (error as Error).message;
    const stack = (error as Error).stack ?? '';
    console.error(`[tool] ${name} ERROR (${Date.now() - t0}ms):`, msg);
    console.error(stack);
    return {
      content: [{ type: 'text', text: `Error: ${msg}` }],
    };
  }
}
