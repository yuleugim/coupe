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
        It can find the cocktails you can make, say what you're missing for others, suggest what to
        get next, and walk you through any recipe you name. It can also find a drink by taste, without
        something you don't want in it, or like one you name. It's free, and you don't need a Coupe account. If you
        have one, Claude can also use your bar, your shopping list, and the cocktails you marked.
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
      <blockquote>How do I make a Last Word?</blockquote>
      <blockquote>Find me a smoky sour without egg white.</blockquote>
      <blockquote>I have bourbon, Campari, and sweet vermouth. Can I make something like a Negroni?</blockquote>
      <blockquote>Which one ingredient should I get next to make more cocktails?</blockquote>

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
        <li>
          Paste the address. If Claude asks about sign-in, choose to sign in when it's needed. With{" "}
          <strong>No sign-in</strong>, it can find cocktails but can't use your Coupe account.
        </li>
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

      <h2>Use your Coupe account</h2>
      <p>With a Coupe account, you don't have to tell Claude what you have. It can:</p>
      <ul>
        <li>See your bar, add what you bought, and remove what ran out.</li>
        <li>See your shopping list, add to it, and check things off, which moves them to your bar.</li>
        <li>See which cocktails you tried and which are your favorites, and mark them for you.</li>
        <li>
          Read your ratings and notes, to suggest what you might like, and save new ones when you
          tell it how a drink was.
        </li>
      </ul>
      <blockquote>
        What can I make from my Coupe bar? And add Campari, I just bought some.
      </blockquote>
      <blockquote>I made the Mosquito, 4 stars, less ginger next time. Save that in Coupe.</blockquote>
      <blockquote>
        Look at my favorites in Coupe and suggest something similar that I haven't tried. Put what
        I'm missing on my shopping list.
      </blockquote>
      <ol>
        <li>
          Ask Claude about your Coupe bar, then select <strong>Connect</strong> when it offers that.
          In Claude Code, run <code>/mcp</code> and sign in to Coupe there.
        </li>
        <li>Sign in to Coupe, check what Claude will be able to do, and select <strong>Allow</strong>.</li>
        <li>Go back to Claude and ask again.</li>
      </ol>
      <p>
        <Link to="/connected-agents">Connected agents</Link> shows what Claude changed in
        the last 30 days. You can undo each change there, or disconnect Claude.
      </p>
      <p>
        Coupe gets new tools now and then, and a chat that is already open can keep the old ones. If
        Claude can't find something that's listed here, ask in a new chat. If that doesn't help,
        disconnect Coupe in Claude and connect it again.
      </p>
      <p>Coupe accounts haven't been tried with ChatGPT yet.</p>

      <h2>If signing in doesn't work</h2>
      <ul>
        <li>
          <strong>Claude says you need to sign in again, but shows no button:</strong> remove Coupe
          under Connectors, add it again, and ask in a new chat. What you saved stays as it is.
        </li>
        <li>
          <strong>Coupe says the request has expired:</strong> go back to Claude and connect again.
          Each request works only for a short time.
        </li>
        <li>
          <strong>Claude shows a different bar than you expect:</strong> check that you signed in with
          the same account. A bar you made without an account stays in your browser, so Claude
          can't see it.
        </li>
      </ul>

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
          Your agent sees what you saved in Coupe only if you allow it. Otherwise, tell it what you
          have.
        </li>
        <li>
          Everyday words are fine: "rum" covers the common types. Your agent can tell you when a
          recipe calls for a specific one.
        </li>
        <li>
          Coupe doesn't store the ingredients your agent searches with. See the{" "}
          <Link to="/privacy">privacy policy</Link>.
        </li>
      </ul>
    </article>
  );
}
