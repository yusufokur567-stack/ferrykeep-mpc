import { StdioServerTransport } from "@modelcontextprotocol/server/stdio";
import { createMemoryServer } from "./tools.mjs";

const path = process.argv[2];
if (!path) {
  process.stderr.write("Usage: node mcp/server.mjs /absolute/path/ferrykeep-project.json\n");
  process.exit(1);
}

await createMemoryServer(path).connect(new StdioServerTransport());
