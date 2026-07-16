// Versioned backup envelope. Export produces a plain object ready for
// JSON.stringify; import validates and returns the data losslessly.

export function exportBackup({ highlights, kv }, exportedAt = new Date().toISOString()) {
  return { app: 'commonplace', version: 1, exportedAt, highlights, kv };
}

export function importBackup(input) {
  let env = input;
  if (typeof input === 'string') {
    try {
      env = JSON.parse(input);
    } catch {
      throw new Error('Could not parse backup: file is not valid JSON');
    }
  }
  if (!env || typeof env !== 'object') {
    throw new Error('Not a valid backup file');
  }
  if (env.app !== 'commonplace') {
    throw new Error('Not a commonplace backup');
  }
  if (env.version !== 1) {
    throw new Error(`Unsupported backup version: ${env.version}`);
  }
  if (!Array.isArray(env.highlights)) {
    throw new Error('Backup is missing its highlights');
  }
  return { highlights: env.highlights, kv: env.kv ?? {} };
}
