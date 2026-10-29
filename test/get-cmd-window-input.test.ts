import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { getCmdWindowInput } from '../src/commands/input/index.js';

let dir: string;
const oldTerminal = process.env.TERMINAL;

// fake terminal: `<term> -e sh -c 'node "<ui>" <sessionId> <tempDir>'`.
// copies the options file to $CAPTURE, then writes $REPLY as the response
function fakeTerminal(reply: string): string {
  const script = path.join(dir, 'fake-term.sh');
  fs.writeFileSync(
    script,
    `#!/bin/sh
set -e
cmd="$4"
sid=$(echo "$cmd" | awk '{print $3}' | tr -d '"')
tmp=$(echo "$cmd" | awk '{print $4}' | tr -d '"')
cp "$tmp/cmd-ui-options-$sid.json" "${dir}/options.json"
sleep 1
touch "$tmp/cmd-ui-heartbeat-$sid.txt"
printf '%s' '${reply}' > "$tmp/cmd-ui-response-$sid.txt"
sleep 1
`,
    { mode: 0o755 },
  );
  return script;
}

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'imcp-test-'));
});

afterEach(() => {
  if (oldTerminal === undefined) delete process.env.TERMINAL;
  else process.env.TERMINAL = oldTerminal;
  fs.rmSync(dir, { recursive: true, force: true });
});

describe('getCmdWindowInput', () => {
  it('returns the trimmed response and passes options to the ui', async () => {
    process.env.TERMINAL = fakeTerminal('  yes please \n');
    const answer = await getCmdWindowInput('proj', 'proj: ok?', 30, true, [
      'a',
      'b',
    ]);
    expect(answer).toBe('yes please');
    const options = JSON.parse(
      fs.readFileSync(path.join(dir, 'options.json'), 'utf8'),
    );
    expect(options).toMatchObject({
      projectName: 'proj',
      prompt: 'proj: ok?',
      timeout: 30,
      predefinedOptions: ['a', 'b'],
    });
  });

  it('removes the private session dir after answering', async () => {
    process.env.TERMINAL = fakeTerminal('x');
    await getCmdWindowInput('p', 'm', 30);
    const tmp = JSON.parse(
      fs.readFileSync(path.join(dir, 'options.json'), 'utf8'),
    ).outputFile as string;
    expect(fs.existsSync(path.dirname(tmp))).toBe(false);
  });

  it('resolves empty string when the terminal dies without a heartbeat', async () => {
    process.env.TERMINAL = '/usr/bin/false';
    const answer = await getCmdWindowInput('p', 'm', 30);
    expect(answer).toBe('');
  }, 15000);
});
