import chokidar from 'chokidar';
import path from 'path';

export type FileEvent = 'add' | 'change' | 'unlink';

export function watchVault(
  vaultPath: string,
  onChange: (filePath: string, event: FileEvent) => void,
): chokidar.FSWatcher {
  const watcher = chokidar.watch(path.join(vaultPath, '**/*.md'), {
    ignored: [
      '**/node_modules/**',
      '**/.obsidian/**',
      '**/.trash/**',
      '**/.git/**',
    ],
    persistent: true,
    ignoreInitial: false,
    awaitWriteFinish: {
      stabilityThreshold: 1000,
      pollInterval: 200,
    },
  });

  watcher
    .on('add', (filePath) => onChange(filePath, 'add'))
    .on('change', (filePath) => onChange(filePath, 'change'))
    .on('unlink', (filePath) => onChange(filePath, 'unlink'));

  return watcher;
}
