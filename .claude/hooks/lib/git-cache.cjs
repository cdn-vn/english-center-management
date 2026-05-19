'use strict';

const { execSync } = require('child_process');

/**
 * Run a git command in the given repo directory.
 * Returns stdout as trimmed string, or null on error.
 * @param {string} repoPath
 * @param {string} args
 * @returns {string|null}
 */
function git(repoPath, args) {
  try {
    return execSync(`git ${args}`, {
      cwd: repoPath,
      stdio: ['ignore', 'pipe', 'ignore'],
      encoding: 'utf8',
    }).trim();
  } catch {
    return null;
  }
}

/**
 * Get recent commits as oneline strings.
 * @param {string} repoPath
 * @param {number} count
 * @returns {string[]}
 */
function getRecentCommits(repoPath, count = 10) {
  const output = git(repoPath, `log --oneline -${count}`);
  return output ? output.split('\n').filter(Boolean) : [];
}

/**
 * Get the current branch name.
 * @param {string} repoPath
 * @returns {string|null}
 */
function getCurrentBranch(repoPath) {
  return git(repoPath, 'branch --show-current');
}

/**
 * Get commits since a given commit hash (exclusive).
 * @param {string} repoPath
 * @param {string} commitHash
 * @returns {string[]}
 */
function getCommitsSince(repoPath, commitHash) {
  const output = git(repoPath, `log --oneline ${commitHash}..HEAD`);
  return output ? output.split('\n').filter(Boolean) : [];
}

module.exports = { getRecentCommits, getCurrentBranch, getCommitsSince };
