import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';

export function injectContinueMCP(apiKey: string, namespaceId: string): { success: boolean; path?: string } {
  const configPath = path.join(os.homedir(), '.continue', 'config.json');

  const provider = {
    name: 'verifiedstate',
    params: {
      apiKey,
      namespaceId,
      apiUrl: 'https://api.verifiedstate.ai',
    },
  };

  try {
    let config: { contextProviders?: Array<Record<string, unknown>> } = {};
    if (fs.existsSync(configPath)) {
      config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
    } else {
      fs.mkdirSync(path.dirname(configPath), { recursive: true });
    }
    if (!config.contextProviders) config.contextProviders = [];
    const existing = config.contextProviders.findIndex(
      (p) => p.name === 'verifiedstate'
    );
    if (existing >= 0) {
      config.contextProviders[existing] = provider;
    } else {
      config.contextProviders.push(provider);
    }
    fs.writeFileSync(configPath, JSON.stringify(config, null, 2));
    return { success: true, path: configPath };
  } catch {
    return { success: false };
  }
}
