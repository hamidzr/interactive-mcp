import path from 'path';
import { fileURLToPath } from 'url';
import { afterEach, describe, expect, it } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const entry = path.join(root, 'node_modules/.cache/test-dist/index.js');

const clients: Client[] = [];

async function connect(args: string[] = []): Promise<Client> {
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [entry, ...args],
    stderr: 'ignore',
  });
  const client = new Client({ name: 'test', version: '0.0.0' });
  await client.connect(transport);
  clients.push(client);
  return client;
}

async function toolNames(client: Client): Promise<string[]> {
  return (await client.listTools()).tools.map((t) => t.name).sort();
}

function text(result: unknown): string {
  const content = (result as { content: { type: string; text: string }[] })
    .content;
  return content.map((c) => c.text).join('');
}

afterEach(async () => {
  await Promise.all(clients.splice(0).map((c) => c.close()));
});

// tools that open a real window or OS notification are never called here
describe('mcp server over stdio', () => {
  it('registers all five tools by default', async () => {
    const client = await connect();
    expect(await toolNames(client)).toEqual([
      'ask_intensive_chat',
      'message_complete_notification',
      'request_user_input',
      'start_intensive_chat',
      'stop_intensive_chat',
    ]);
  });

  it('--disable-tools drops a single tool', async () => {
    const client = await connect(['--disable-tools', 'request_user_input']);
    expect(await toolNames(client)).not.toContain('request_user_input');
    expect(await toolNames(client)).toHaveLength(4);
  });

  it('--disable-tools intensive_chat drops the whole group, tolerating spaces', async () => {
    const client = await connect([
      '-d',
      'intensive_chat, message_complete_notification',
    ]);
    expect(await toolNames(client)).toEqual(['request_user_input']);
  });

  it('embeds --timeout in the request_user_input description', async () => {
    const client = await connect(['--timeout', '777']);
    const tool = (await client.listTools()).tools.find(
      (t) => t.name === 'request_user_input',
    );
    expect(tool?.description).toContain('777 seconds');
  });

  it('ask_intensive_chat rejects an unknown session without opening a window', async () => {
    const client = await connect();
    const res = await client.callTool({
      name: 'ask_intensive_chat',
      arguments: { sessionId: 'nope', question: 'hi' },
    });
    expect(text(res)).toBe('Error: Invalid or expired session ID.');
  });

  it('stop_intensive_chat rejects an unknown session', async () => {
    const client = await connect();
    const res = await client.callTool({
      name: 'stop_intensive_chat',
      arguments: { sessionId: 'nope' },
    });
    expect(text(res)).toBe('Error: Invalid or expired session ID.');
  });

  it('returns a validation error for malformed arguments', async () => {
    const client = await connect();
    const res = await client.callTool({
      name: 'request_user_input',
      arguments: { projectName: 'p' },
    });
    expect(res.isError).toBe(true);
    expect(text(res)).toMatch(/message/);
  });
});
