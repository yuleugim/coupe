export interface KnownAgent {
  name: string;
  // Where the person is sent after they approve.
  address: string;
  // Runs on the person's own computer, so its address doesn't say what it is.
  isLocal: boolean;
}

const webAgents = [
  { name: "Claude", hosts: ["claude.ai", "claude.com"], path: /^\/api\/mcp\/auth_callback$/ },
  {
    name: "ChatGPT",
    hosts: ["chatgpt.com"],
    path: /^\/(connector_platform_oauth_redirect|connector\/oauth\/[\w-]+)$/,
  },
];
const localHosts = ["localhost", "127.0.0.1", "[::1]"];

// Any app can register with Supabase under any name, so Coupe goes by the
// address that receives the login. Returns null for apps it doesn't allow.
export function findAgent(redirectAddress: string): KnownAgent | null {
  let url: URL;
  try {
    url = new URL(redirectAddress);
  } catch {
    return null;
  }
  if (url.username || url.password) return null;
  if (url.protocol === "http:" && localHosts.includes(url.hostname)) {
    return { name: "an app on this computer", address: url.host, isLocal: true };
  }
  if (url.protocol !== "https:" || url.port) return null;
  const agent = webAgents.find(
    ({ hosts, path }) => hosts.includes(url.hostname) && path.test(url.pathname),
  );
  return agent ? { name: agent.name, address: url.hostname, isLocal: false } : null;
}
