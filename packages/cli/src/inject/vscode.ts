import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';

export function injectVSCodeMCP(apiKey: string, namespaceId: string): { success: boolean; path?: string } {
  const configPaths = [
    path.join(os.homedir(), '.vscode', 'settings.json'),
    path.join(os.homedir(), '.config', 'Code', 'User', 'settings.json'),
  ];

  const mcpEntry = {
    'verifiedstate-memory': {
      url: 'https://mcp.verifiedstate.ai/mcp',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'X-Namespace-ID': namespaceId,
      },
    },
  };

  for (const configPath of configPaths) {
    try {
      let config: { 'mcp.servers'?: Record<string, unknown> } = {};
      if (fs.existsSync(configPath)) {
        config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
      } else {
        fs.mkdirSync(path.dirname(configPath), { recursive: true });
      }
      if (!config['mcp.servers']) config['mcp.servers'] = {};
      config['mcp.servers'] = { ...config['mcp.servers'], ...mcpEntry };
      fs.writeFileSync(configPath, JSON.stringify(config, null, 2));
      return { success: true, path: configPath };
    } catch {
      continue;
    }
  }
  return { success: false };
}
