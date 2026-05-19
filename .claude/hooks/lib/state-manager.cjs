'use strict';

const fs = require('fs');
const path = require('path');

const STATE_FILE = '.pms/session-state.json';

/**
 * Load PMS session state from repo's .pms/session-state.json.
 * Returns null if file does not exist or is unreadable.
 * @param {string} repoPath - absolute path to repo root
 * @returns {object|null}
 */
function loadState(repoPath) {
  const filePath = path.join(repoPath, STATE_FILE);
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/**
 * Save PMS session state to repo's .pms/session-state.json.
 * Creates .pms/ directory if it does not exist.
 * @param {string} repoPath - absolute path to repo root
 * @param {object} state - state object to persist
 */
function saveState(repoPath, state) {
  const dir = path.join(repoPath, '.pms');
  const filePath = path.join(dir, 'session-state.json');

  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  fs.writeFileSync(filePath, JSON.stringify(state, null, 2), 'utf8');
}

module.exports = { loadState, saveState };
