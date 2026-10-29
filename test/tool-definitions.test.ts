import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { requestUserInputTool } from '../src/tool-definitions/request-user-input.js';
import { messageCompleteNotificationTool } from '../src/tool-definitions/message-complete-notification.js';
import { intensiveChatTools } from '../src/tool-definitions/intensive-chat.js';
import type { ToolDefinition } from '../src/tool-definitions/types.js';

const all: Record<string, ToolDefinition> = {
  request_user_input: requestUserInputTool,
  message_complete_notification: messageCompleteNotificationTool,
  start_intensive_chat: intensiveChatTools.start,
  ask_intensive_chat: intensiveChatTools.ask,
  stop_intensive_chat: intensiveChatTools.stop,
};

describe.each(Object.entries(all))('%s definition', (_name, tool) => {
  const caps = tool.capability.parameters as {
    properties: Record<string, unknown>;
    required: string[];
  };
  const schema = z.object(tool.schema);

  it('capability properties match schema keys', () => {
    expect(Object.keys(caps.properties).sort()).toEqual(
      Object.keys(tool.schema).sort(),
    );
  });

  it('capability required list matches non-optional schema keys', () => {
    const required = Object.entries(tool.schema)
      .filter(([, v]) => !v.isOptional())
      .map(([k]) => k)
      .sort();
    expect([...caps.required].sort()).toEqual(required);
  });

  it('rejects an empty argument object when anything is required', () => {
    expect(schema.safeParse({}).success).toBe(caps.required.length === 0);
  });

  it('rejects non-string required args', () => {
    const bad = Object.fromEntries(caps.required.map((k) => [k, 42]));
    expect(schema.safeParse(bad).success).toBe(false);
  });
});

describe('request_user_input schema', () => {
  const schema = z.object(requestUserInputTool.schema);

  it('accepts required args with and without options', () => {
    expect(schema.safeParse({ projectName: 'p', message: 'm' }).success).toBe(
      true,
    );
    expect(
      schema.safeParse({
        projectName: 'p',
        message: 'm',
        predefinedOptions: ['a', 'b'],
      }).success,
    ).toBe(true);
  });

  it('rejects non-string option entries', () => {
    expect(
      schema.safeParse({
        projectName: 'p',
        message: 'm',
        predefinedOptions: ['a', 1],
      }).success,
    ).toBe(false);
  });

  it('interpolates the timeout into the description', () => {
    const desc = requestUserInputTool.description;
    expect(typeof desc).toBe('function');
    expect((desc as (n: number) => string)(123)).toContain('123 seconds');
  });
});

describe('intensive chat schemas', () => {
  it('ask requires sessionId and question', () => {
    const schema = z.object(intensiveChatTools.ask.schema);
    expect(schema.safeParse({ sessionId: 's' }).success).toBe(false);
    expect(schema.safeParse({ sessionId: 's', question: 'q' }).success).toBe(
      true,
    );
  });

  it('start requires sessionTitle; stop requires sessionId', () => {
    expect(
      z.object(intensiveChatTools.start.schema).safeParse({}).success,
    ).toBe(false);
    expect(
      z.object(intensiveChatTools.stop.schema).safeParse({ sessionId: 's' })
        .success,
    ).toBe(true);
  });
});
