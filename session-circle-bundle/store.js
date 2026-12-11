import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { homedir } from 'node:os';

export function fileStore(file) {
  return {
    load() {
      try { return JSON.parse(readFileSync(file, 'utf8')); } catch (error) {
        if (error?.code === 'ENOENT') return undefined;
        throw error;
      }
    },
    save(value) {
      mkdirSync(dirname(file), { recursive: true });
      const next = `${file}.tmp`;
      writeFileSync(next, JSON.stringify(value));
      renameSync(next, file);
    },
  };
}

/**
 * Resolve the directory that owns durable plugin state.
 * The Desktop Host does not export DSH_PROFILE_DIR to plugin processes, so the
 * Cordis base URL of the profile tree is the primary source; the environment
 * and the default profile location only act as fallbacks.
 */
export function profileDirFrom(ctx = {}) {
  const base = ctx.baseUrl ?? ctx.root?.baseUrl ?? ctx.fiber?.entry?.parent?.tree?.ctx?.baseUrl;
  if (typeof base === 'string' && base.startsWith('file:')) {
    try { return resolve(fileURLToPath(base)); } catch { /* fall through */ }
  }
  const env = process.env.DSH_PROFILE_DIR;
  if (typeof env === 'string' && env !== '') return env;
  const name = process.env.DSH_PROFILE;
  return join(homedir(), '.dsh', 'profiles', typeof name === 'string' && name !== '' ? name : 'desktop');
}

/** State file location inside one profile directory. */
export function stateFile(profileDir) {
  return join(profileDir, 'session-circle', 'state.json');
}
