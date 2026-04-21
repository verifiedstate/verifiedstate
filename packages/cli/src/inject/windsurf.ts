import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';

export function injectWindsurfMCP(apiKey: string, namespaceId: string): { success: boolean; path?: string } {
  const configPaths = [
    path.join(os.homedir(), '.windsurf', 'mcp.json'),
    path.join(os.homedir(), '.config', 'windsurf', 'mcp.json'),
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
      let config: { mcpServers?: Record<string, unknown> } = { mcpServers: {} };
      if (fs.existsSync(configPath)) {
        config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
        if (!config.mcpServers) config.mcpServers = {};
      } else {
        fs.mkdirSync(path.dirname(configPath), { recursive: true });
      }
      config.mcpServers = { ...config.mcpServers, ...mcpEntry };
      fs.writeFileSync(configPath, JSON.stringify(config, null, 2));
      return { success: true, path: configPath };
    } catch {
      continue;
    }
  }
  return { success: false };
}
