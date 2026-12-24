import { Link } from "react-router-dom";
import { CopyText } from "../components/CopyText";
import { usePageTitle } from "../components/usePageTitle";
import { agentAddress, pages } from "../lib/pages";

export function AgentsPage({ signedIn = false }: { signedIn?: boolean }) {
  usePageTitle(pages["/agents"].title);

  return (
    <article className="card text-page">
      <p className="eyebrow">AI agents</p>
      <h1>Use Coupe with your AI agent</h1>
      <p>
        Connect Claude, ChatGPT, or another AI agent to Coupe, then tell it what you have at home.
        It can find the cocktails you can make, say what you're missing for others, and walk you
        through a recipe. It's free, and you don't need a Coupe account.
      </p>

      {signedIn && (
        <p>
          <Link className="button button-secondary" to="/connected-agents">
            Connected agents
          </Link>
        </p>
      )}

      <h2>Something to ask</h2>
      <blockquote>
        I have rum, limes, sugar, mint, and soda water. Use Coupe to find what I can make.
      </blockquote>

      <h2>Coupe's address for agents</h2>
      <p>Agents connect through MCP, a standard way to give them tools. This is the address:</p>
      <CopyText text={agentAddress} label="Copy the address" />

      <h2>Connect Claude</h2>
      <ol>
        <li>
          Open{" "}
          <a href="https://claude.ai/customize/connectors" target="_blank" rel="noreferrer">
            Connectors
          </a>{" "}
          in Claude.
        </li>
        <li>Select <strong>Add</strong>, then <strong>Add custom connector</strong>.</li>
        <li>Paste the address, and choose <strong>No sign-in</strong> if Claude asks.</li>
        <li>Select <strong>Add</strong>, then ask your question in a new chat.</li>
      </ol>
      <p>
        This works on every plan. The Free plan allows one custom connector, and on Team and
        Enterprise plans an owner has to add it.
      </p>
      <p>In Claude Code, run this instead:</p>
      <CopyText
        text={`claude mcp add --transport http coupe ${agentAddress}`}
        label="Copy the Claude Code command"
      />

      <h2>Connect ChatGPT</h2>
      <ol>
        <li>Open <strong>Plugins</strong> in ChatGPT on the web.</li>
        <li>Select the plus button, then <strong>Add custom MCP server</strong>.</li>
        <li>Paste the address, and choose no authentication.</li>
        <li>Create the plugin and install it, then ask your question.</li>
      </ol>
      <p>
        ChatGPT offers this on the Pro, Business, Enterprise, and Edu plans. On work and school
        plans, an admin may have to add it.
      </p>

      <h2>Other agents</h2>
      <p>
        Any agent that supports remote MCP servers can use the address. Choose{" "}
        <strong>Streamable HTTP</strong> if it asks for a type, and no authentication.
      </p>

      <h2>Good to know</h2>
      <ul>
        <li>
          Your agent can see the bar you saved in Coupe only if you connect it to your account.
          Otherwise, tell it what you have.
        </li>
        <li>
          Everyday words are fine: "rum" covers the common types. Your agent can tell you when a
          recipe calls for a specific one.
        </li>
        <li>
          Coupe doesn't store the ingredients your agent sends. See the{" "}
          <Link to="/privacy">privacy policy</Link>.
        </li>
      </ul>
    </article>
  );
}
