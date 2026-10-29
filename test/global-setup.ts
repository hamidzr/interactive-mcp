import { execFileSync } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const TEST_DIST = path.join(root, 'node_modules/.cache/test-dist');

// build the server to a scratch dir so e2e tests never touch the committed dist
export default function setup(): void {
  const bin = (name: string) => path.join(root, 'node_modules/.bin', name);
  execFileSync(bin('tsc'), ['--outDir', TEST_DIST], { cwd: root });
  execFileSync(bin('tsc-alias'), ['--outDir', TEST_DIST], { cwd: root });
}
