# Connect a coding agent to DecisionTrail (MCP)

DecisionTrail exposes three tools over the Model Context Protocol (MCP, an open standard that lets AI clients call external tools). A coding agent such as Claude Code or Cursor can then check a plan against your team's accepted decisions before it writes code. It uses the same conflict engine as the warning on Jira work items.

| Tool | What it returns |
| --- | --- |
| `search-decisions` | Up to 10 decisions that match a keyword or status, with the source quote |
| `get-decision` | One decision by id (for example DT-007), with rationale, rejected alternatives and what replaced it |
| `check-against-decisions` | Each accepted decision a plan would break, with the clashing words, confidence and source quote |

Tools act as the signed-in user. A decision is returned only if that user can view the Confluence page it came from.

External MCP access for Forge apps is in Preview at Atlassian.

## 1. Site admin: turn on external access

External MCP exposure is off by default and is set per site.

1. Open Atlassian Administration.
2. Go to **Apps > Sites > _your site_ > Connected apps**.
3. Select **DecisionTrail** and open its app details.
4. Under **Tools**, turn on the tools you want coding agents to use.

## 2. Find the endpoint

The endpoint is:

```text
https://mcp.atlassian.com/forge/<appId>
```

`<appId>` is the UUID part of `app.id` in `manifest.yml`, the text after `ari:cloud:ecosystem::app/`.

## 3. Add the server to your client

### Claude Code

```shell
claude mcp add --transport http decisiontrail https://mcp.atlassian.com/forge/<appId>
```

Then run `/mcp` in a Claude Code session to connect and sign in.

### Cursor

Add a remote server entry to Cursor's MCP configuration:

```json
{
  "mcpServers": {
    "decisiontrail": {
      "url": "https://mcp.atlassian.com/forge/<appId>"
    }
  }
}
```

File locations and the settings screen change between Cursor versions. Check Cursor's MCP documentation for where this file goes.

### Other clients

Add `https://mcp.atlassian.com/forge/<appId>` as a remote (HTTP) MCP server. Check your client's docs for the exact syntax.

## 4. Approve access (OAuth)

The first time the client connects, it opens a browser window with an OAuth 2.1 consent screen.

1. Pick the site. Only sites where DecisionTrail is installed and external access is on are listed.
2. Sign in with your Atlassian account.
3. Review the scopes and tools, then approve.

## 5. If a tool returns no decisions with an access message

The tools check page access as you. If that check cannot run, they return no decisions instead of guessing. Open DecisionTrail once in Confluence (for example **DecisionTrail** in the apps menu) and allow access when asked, then call the tool again.

## 6. Teach the agent when to call it

Copy `skills/decisiontrail/SKILL.md` into your agent's skills folder (for Claude Code, `.claude/skills/decisiontrail/SKILL.md` in your repository). It tells the agent to check a plan before it changes architecture, data storage, APIs, payments or the release process.

## References

- Rovo MCP module: https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-mcp/
- Build a Rovo MCP hello world app (third-party client steps): https://developer.atlassian.com/platform/forge/build-a-hello-world-rovo-mcp/
