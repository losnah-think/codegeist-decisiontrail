# Devpost submission draft (English)

Status: submitted on Devpost (https://devpost.com/software/decisiontrail-01qhwa). Editable until the deadline.

## Project name
DecisionTrail

## Tagline (max 200 chars)
Decisions are made in meetings and forgotten in code. DecisionTrail pins every team decision to the paragraph it came from and warns people and AI agents before they step off it.

## Category
Apps for Software Teams

## Bonus prize (one per submission)
Submitted to: **Best app with Atlassian MCP**

What else the app qualifies for:
- Best Agents (Rovo/Assignable agents): `rovo:agent` Trail Guide with three `action` modules
- Best app with Atlassian MCP: the same three actions exposed through `rovo:mcp`, plus an open-source `SKILL.md` for coding agents

## Inspiration
Every team we have worked with has the same moment: someone opens a ticket to do the exact thing the team rejected three months ago, and nobody remembers why it was rejected. The reasoning is somewhere in a Confluence meeting note, a Jira comment or a chat thread. Now AI coding agents write a growing share of the code, and they have never read those notes at all.

## What it does
- **Decision inbox**: an admin picks the spaces that hold meeting notes. When a page there is created or edited, DecisionTrail reads it in the background and drops decision candidates into an inbox in the register. Nobody has to remember to run anything.
- **Find decisions**: on any Confluence page, the "Find decisions" action reads the page and proposes decision candidates: the decision, why, what was set aside and why, who decided and when. Confluence `/decision` items are picked up first.
- **Evidence pin**: every candidate carries the verbatim sentence it came from. If the model cannot point to words that are actually on the page, the candidate is dropped. Nothing is saved until a person confirms it.
- **Decision register**: one page lists every decision as a trail, with status (Proposed, Accepted, Superseded, Rejected), the replacement chain, and the Jira work that acknowledged it.
- **Conflict warning in Jira**: when a work item is created or edited, DecisionTrail checks its text against accepted decisions. The issue panel shows the clashing words from the ticket next to the pinned paragraph of the decision, with "Acknowledge" or "Propose a change".
- **Trail Guide (Rovo agent)**: ask "Why did we choose PostgreSQL?" and get the decision, the rejected alternatives and the quote, never an invented answer.
- **MCP tools for coding agents**: `search-decisions`, `get-decision` and `check-against-decisions` are exposed through Atlassian's MCP server, so Claude Code, Cursor or any MCP client can check a plan against team decisions before writing code. The same conflict engine serves the Jira panel and the agents.
- **Supersession suggestions**: when a new decision looks like it replaces an old one, DecisionTrail suggests the link with the reason from the page, and a person confirms it. Replaced decisions stop triggering warnings.
- **Decision card macro**: drop a decision into any Confluence page. The card shows status and the source quote, and says so when the decision is replaced.
- **Settings**: Confluence admins choose watched spaces, the Jira projects to check and the warning threshold.

## How we built it
- Forge app compatible with Confluence (required) and Jira (optional) so both share one installation and one storage.
- Custom UI (React) for the register page, the Find decisions modal and the Jira issue panel; follows the Atlassian light and dark theme.
- Forge LLM (Claude) for extraction and conflict checks; Forge KVS for storage. No external servers. Forge reported the deployed version as eligible for the Runs on Atlassian program.
- Model output is treated as untrusted: page and ticket text is fenced as data, every quote is verified against the source text on the server, unknown decision ids are discarded.
- Every surface (page, panel, Rovo, MCP) only shows a decision to people who can open its source page.

## Challenges
- Rovo is not available on free developer sites, so the agent and MCP tools were built and tested on a Forge demo site.
- Models fill gaps. On a note titled "1 Dec" the model once returned a decision date with an invented year. The server now keeps a date only when its year is written on the page, the same way it keeps a candidate only when its quote is on the page.
- One installation spans Confluence and Jira, so the Jira panel has to respect Confluence page permissions. It checks, as the current user, which source pages they can open before it shows a decision.

## Accomplishments
- On the synthetic demo set (6 meeting notes, 4 Jira work items) DecisionTrail found all 6 decisions with verbatim quotes, raised no false decisions on a retro that only contained a proposal, suggested the one real supersession, and got all 4 conflict verdicts right (2 conflicts at 97%, 2 clear). Details in docs/quality.md.
- The same conflict engine answers the Jira panel, the Rovo agent and MCP clients, so people and coding agents get one verdict.
- No external servers: Forge reported the app as eligible for Runs on Atlassian.

## What we learned
- Asking a model for a quote, and then checking that quote on the server, turns AI output into something a reviewer can confirm in seconds.
- Background detection only works if it is cheap and quiet: one read per page version, a cool-down, and an admin-chosen list of spaces.

## What's next
- Read decisions from Loom meeting notes and Rovo Decision Director (DACI) pages
- Measure extraction on real team documents and on languages other than English

## How it meets the technology requirement
Built on Forge with `confluence:globalPage`, `confluence:contentAction`, `confluence:globalSettings`, `macro`, `jira:issuePanel`, `trigger` (Confluence page created/updated, Jira work item created/updated), `rovo:agent`, `action`, `rovo:mcp` and `llm` modules; integrates Confluence, Jira and Rovo.

## Built with
forge, rovo, atlassian-mcp, confluence, jira, react, typescript, forge-llm, forge-kvs

## Links
- Demo video (YouTube, public, 2:06): https://youtu.be/023z-qyELZE
- Installation link: entered in the Devpost form (production, shared with anyone)
- Repository: https://github.com/losnah-think/codegeist-decisiontrail (public)
- Privacy policy: https://github.com/losnah-think/codegeist-decisiontrail/blob/main/PRIVACY.md
- Testing instructions: see testing-instructions.md
