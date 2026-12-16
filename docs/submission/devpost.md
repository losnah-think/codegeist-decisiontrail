# Devpost submission draft (English)

Status: draft. Replace every `[TODO]` before submitting.

## Project name
DecisionTrail

## Tagline (max 200 chars)
Decisions are made in meetings and forgotten in code. DecisionTrail pins every team decision to the paragraph it came from and warns people and AI agents before they step off it.

## Category
Apps for Software Teams

## Bonus prizes (pick one to emphasise; a submission can win one bonus)
- Best Agents (Rovo/Assignable agents): `rovo:agent` Trail Guide with three `action` modules
- Best app with Atlassian MCP: the same three actions exposed through `rovo:mcp`, plus an open-source `SKILL.md` for coding agents
- Best Marketplace published app: [TODO: listing link or Marketplace review ticket]

## Inspiration
Every team we have worked with has the same moment: someone opens a ticket to do the exact thing the team rejected three months ago, and nobody remembers why it was rejected. The reasoning is somewhere in a Confluence meeting note, a Jira comment or a chat thread. Now AI coding agents write a growing share of the code, and they have never read those notes at all.

## What it does
- **Find decisions**: on any Confluence page, the "Find decisions" action reads the page and proposes decision candidates: the decision, why, what was set aside and why, who decided and when. Confluence `/decision` items are picked up first.
- **Evidence pin**: every candidate carries the verbatim sentence it came from. If the model cannot point to words that are actually on the page, the candidate is dropped. Nothing is saved until a person confirms it.
- **Decision register**: one page lists every decision as a trail, with status (Proposed, Accepted, Superseded, Rejected), the replacement chain, and the Jira work that acknowledged it.
- **Conflict warning in Jira**: when a work item is created or edited, DecisionTrail checks its text against accepted decisions. The issue panel shows the clashing words from the ticket next to the pinned paragraph of the decision, with "Acknowledge" or "Propose a change".
- **Trail Guide (Rovo agent)**: ask "Why did we choose PostgreSQL?" and get the decision, the rejected alternatives and the quote, never an invented answer.
- **MCP tools for coding agents**: `search-decisions`, `get-decision` and `check-against-decisions` are exposed through Atlassian's MCP server, so Claude Code, Cursor or any MCP client can check a plan against team decisions before writing code. The same conflict engine serves the Jira panel and the agents.
- **Supersession suggestions**: when a new decision looks like it replaces an old one, DecisionTrail suggests the link and a person confirms it.

## How we built it
- Forge app compatible with Confluence (required) and Jira (optional) so both share one installation and one storage.
- Custom UI (React) for the register page, the Find decisions modal and the Jira issue panel; follows the Atlassian light and dark theme.
- Forge LLM (Claude) for extraction and conflict checks; Forge KVS for storage. No external servers. Forge reported the deployed version as eligible for the Runs on Atlassian program.
- Model output is treated as untrusted: page and ticket text is fenced as data, every quote is verified against the source text on the server, unknown decision ids are discarded.
- Every surface (page, panel, Rovo, MCP) only shows a decision to people who can open its source page.

## Challenges
[TODO: fill after deployment, e.g. Rovo availability on free developer sites, cross-product calls]

## Accomplishments
[TODO: fill with verified results only]

## What we learned
[TODO]

## What's next
- Read decisions from Loom meeting notes and Rovo Decision Director (DACI) pages
- Decision card macro that updates when a decision is superseded
- Space and project scoping settings

## How it meets the technology requirement
Built on Forge with `confluence:globalPage`, `confluence:contentAction`, `jira:issuePanel`, `trigger` (Jira issue created/updated), `rovo:agent`, `action`, `rovo:mcp` and `llm` modules; integrates Confluence, Jira and Rovo.

## Built with
forge, rovo, atlassian-mcp, confluence, jira, react, typescript, forge-llm, forge-kvs

## Links
- Demo video (YouTube, public, under 5 minutes): [TODO]
- Installation link: [TODO]
- Repository: [TODO: decide public or private]
- Testing instructions: see testing-instructions.md
