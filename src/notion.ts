import { Client } from '@notionhq/client';
import type {
  PageObjectResponse,
  DatabaseObjectResponse,
  BlockObjectResponse,
  PartialBlockObjectResponse,
} from '@notionhq/client/build/src/api-endpoints.js';

// ── Account management ────────────────────────────────────────────────────────
//
// Notion accounts are configured via numbered env vars:
//   NOTION_TOKEN_1=secret_xxx   (first/default account)
//   NOTION_TOKEN_2=secret_xxx   (second account)
//   NOTION_TOKEN_3=secret_xxx   (third account, etc.)
//
// Pass notion_account="2" to any Notion tool to target the second account.

function getNotionClient(account: string = '1'): Client {
  const token = process.env[`NOTION_TOKEN_${account}`];
  if (!token) {
    throw new Error(
      `Notion account "${account}" is not configured. ` +
      `Set NOTION_TOKEN_${account} in your environment.`
    );
  }
  return new Client({ auth: token });
}

/** Returns the list of configured Notion account numbers (e.g. ["1", "2"]). */
export function getNotionAccounts(): { accounts: string[] } {
  const accounts: string[] = [];
  for (let i = 1; i <= 20; i++) {
    if (process.env[`NOTION_TOKEN_${i}`]) {
      accounts.push(String(i));
    }
  }
  return { accounts };
}

// ── Helper: extract plain-text title from a page or database ─────────────────

function extractTitle(obj: PageObjectResponse | DatabaseObjectResponse): string {
  if (obj.object === 'database') {
    return obj.title?.[0]?.plain_text ?? '(untitled database)';
  }
  // Page: title is a property — try common property names
  const props = obj.properties ?? {};
  for (const key of ['title', 'Title', 'Name', 'name']) {
    const prop = props[key];
    if (prop?.type === 'title') {
      return prop.title?.[0]?.plain_text ?? '(untitled)';
    }
  }
  // Fallback: first title-type property found
  for (const prop of Object.values(props)) {
    if (prop.type === 'title') {
      return prop.title?.[0]?.plain_text ?? '(untitled)';
    }
  }
  return '(untitled)';
}

// ── Helper: render a block to plain text ─────────────────────────────────────

function blockToText(block: BlockObjectResponse | PartialBlockObjectResponse): string {
  if (!('type' in block)) return '';
  const b = block as BlockObjectResponse;
  const richText = (rt: Array<{ plain_text: string }>) => rt.map((t) => t.plain_text).join('');

  switch (b.type) {
    case 'paragraph':
      return richText(b.paragraph.rich_text);
    case 'heading_1':
      return `# ${richText(b.heading_1.rich_text)}`;
    case 'heading_2':
      return `## ${richText(b.heading_2.rich_text)}`;
    case 'heading_3':
      return `### ${richText(b.heading_3.rich_text)}`;
    case 'bulleted_list_item':
      return `• ${richText(b.bulleted_list_item.rich_text)}`;
    case 'numbered_list_item':
      return `- ${richText(b.numbered_list_item.rich_text)}`;
    case 'to_do':
      return `[${b.to_do.checked ? 'x' : ' '}] ${richText(b.to_do.rich_text)}`;
    case 'quote':
      return `> ${richText(b.quote.rich_text)}`;
    case 'code':
      return `\`\`\`${b.code.language}\n${richText(b.code.rich_text)}\n\`\`\``;
    case 'callout':
      return richText(b.callout.rich_text);
    case 'divider':
      return '---';
    default:
      return '';
  }
}

// ── Public API ────────────────────────────────────────────────────────────────

export interface NotionSearchResult {
  id: string;
  type: string;
  title: string;
  url: string;
  last_edited: string;
}

export async function notionSearch(
  query: string,
  account: string = '1',
  filter?: 'page' | 'database',
): Promise<NotionSearchResult[]> {
  const client = getNotionClient(account);
  const response = await client.search({
    query,
    filter: filter ? { value: filter, property: 'object' } : undefined,
    page_size: 25,
  });

  return response.results
    .filter((r): r is PageObjectResponse | DatabaseObjectResponse =>
      r.object === 'page' || r.object === 'database'
    )
    .map((r) => ({
      id: r.id,
      type: r.object,
      title: extractTitle(r),
      url: r.url,
      last_edited: r.last_edited_time,
    }));
}

export interface NotionPage {
  id: string;
  title: string;
  url: string;
  last_edited: string;
  content: string;
}

export async function notionGetPage(pageId: string, account: string = '1'): Promise<NotionPage> {
  const client = getNotionClient(account);

  const [page, blocksResponse] = await Promise.all([
    client.pages.retrieve({ page_id: pageId }),
    client.blocks.children.list({ block_id: pageId, page_size: 100 }),
  ]);

  if (!('url' in page)) {
    throw new Error(`Could not retrieve page ${pageId}`);
  }

  const fullPage = page as PageObjectResponse;
  const title = extractTitle(fullPage);
  const content = blocksResponse.results
    .map(blockToText)
    .filter(Boolean)
    .join('\n');

  return {
    id: fullPage.id,
    title,
    url: fullPage.url,
    last_edited: fullPage.last_edited_time,
    content,
  };
}

export interface NotionCreatedPage {
  id: string;
  url: string;
}

export async function notionCreatePage(
  parentId: string,
  title: string,
  content: string = '',
  account: string = '1',
  parentType: 'page' | 'database' = 'page',
): Promise<NotionCreatedPage> {
  const client = getNotionClient(account);

  const parent =
    parentType === 'database'
      ? { database_id: parentId }
      : { page_id: parentId };

  const children = content
    ? [
        {
          object: 'block' as const,
          type: 'paragraph' as const,
          paragraph: {
            rich_text: [{ type: 'text' as const, text: { content } }],
          },
        },
      ]
    : [];

  const response = await client.pages.create({
    parent,
    properties: {
      title: {
        title: [{ text: { content: title } }],
      },
    },
    children,
  });

  return {
    id: response.id,
    url: (response as PageObjectResponse).url,
  };
}

export interface NotionDatabaseRow {
  id: string;
  url: string;
  properties: Record<string, unknown>;
}

export async function notionQueryDatabase(
  databaseId: string,
  account: string = '1',
): Promise<NotionDatabaseRow[]> {
  const client = getNotionClient(account);
  const response = await client.databases.query({
    database_id: databaseId,
    page_size: 50,
  });

  return response.results
    .filter((r): r is PageObjectResponse => r.object === 'page' && 'properties' in r)
    .map((r) => ({
      id: r.id,
      url: r.url,
      // Flatten each property to its plain-text / value representation
      properties: Object.fromEntries(
        Object.entries(r.properties).map(([key, prop]) => {
          let value: unknown = prop;
          switch (prop.type) {
            case 'title':
              value = prop.title.map((t) => t.plain_text).join('');
              break;
            case 'rich_text':
              value = prop.rich_text.map((t) => t.plain_text).join('');
              break;
            case 'number':
              value = prop.number;
              break;
            case 'select':
              value = prop.select?.name ?? null;
              break;
            case 'multi_select':
              value = prop.multi_select.map((s) => s.name);
              break;
            case 'date':
              value = prop.date?.start ?? null;
              break;
            case 'checkbox':
              value = prop.checkbox;
              break;
            case 'url':
              value = prop.url;
              break;
            case 'email':
              value = prop.email;
              break;
            case 'phone_number':
              value = prop.phone_number;
              break;
            case 'status':
              value = prop.status?.name ?? null;
              break;
          }
          return [key, value];
        })
      ),
    }));
}
