import { mkdirSync, readFileSync, renameSync, writeFileSync, unlinkSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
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
      const data = JSON.stringify(value);
      mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
      // The snapshot includes invite codes. Do not use default umask-dependent
      // permissions or a temp name shared by simultaneous profile processes.
      const next = `${file}.${randomUUID()}.tmp`;
      try {
        writeFileSync(next, data, { flag: 'wx', mode: 0o600 });
        renameSync(next, file);
      } catch (error) {
        if (error.code !== 'EEXIST') { try { unlinkSync(next); } catch { /* first error wins */ } }
        throw error;
      }
    },
  };
}

/**
 * Resolve the directory that owns durable plugin state.
 * Prefer the profile identity supplied by the DSH launcher. Standalone hosts
 * without that service can use their Cordis root or an explicit environment.
 */
export function profileDirFrom(ctx = {}) {
  // DSH's profile launcher supplies this before the plugin tree mounts.
  const dir = ctx.get?.('profileContext')?.dir;
  if (typeof dir === 'string' && dir) return resolve(dir);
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
