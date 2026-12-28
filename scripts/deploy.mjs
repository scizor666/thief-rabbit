// Publishes dist/ as the only commit of the gh-pages branch, which GitHub Pages serves.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const git = (args, env = {}) => execFileSync('git', args, { encoding: 'utf8', env: { ...process.env, ...env } }).trim();
writeFileSync('dist/.nojekyll', '');
const tmp = mkdtempSync(join(tmpdir(), 'deploy-')), env = { GIT_INDEX_FILE: join(tmp, 'index') };
try {
  git(['--work-tree=dist', 'add', '-A', '-f', '.'], env);
  const commit = git(['commit-tree', git(['write-tree'], env), '-m', `Deploy ${git(['rev-parse', '--short', 'HEAD'])}`]);
  console.log(git(['push', '--force', 'origin', `${commit}:refs/heads/gh-pages`]) || `published ${commit.slice(0, 7)}`);
} finally { rmSync(tmp, { recursive: true, force: true }); }
