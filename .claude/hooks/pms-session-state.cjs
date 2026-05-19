'use strict';

const path = require('path');
const { getCurrentBranch } = require('./lib/git-cache.cjs');
const { saveState } = require('./lib/state-manager.cjs');

/**
 * PMS session state hook — fires on Claude Code Stop event.
 * Reads current git HEAD + branch, saves to .pms/session-state.json.
 *
 * Register in .claude/settings.json:
 * { "hooks": { "Stop": [{ "command": "node .claude/hooks/pms-session-state.cjs" }] } }
 */

const repoPath = process.cwd();

function getHeadCommit(repoPath) {
  const { execSync } = require('child_process');
  try {
    return execSync('git rev-parse --short HEAD', {
      cwd: repoPath,
      stdio: ['ignore', 'pipe', 'ignore'],
      encoding: 'utf8',
    }).trim();
  } catch {
    return null;
  }
}

const lastCommit = getHeadCommit(repoPath);
const branch = getCurrentBranch(repoPath);
const timestamp = new Date().toISOString();

saveState(repoPath, { lastCommit, branch, timestamp });
