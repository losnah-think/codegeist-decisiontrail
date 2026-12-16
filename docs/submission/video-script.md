# Demo video script (target 3:30, hard limit under 5:00)

Rule from the judging criteria: show the app working end to end, say who it is for and why it matters. First 30 seconds = extraction + evidence pin + conflict, because a rival entry also targets the Rovo and MCP bonuses.

| Time | Screen | Narration (English) |
| --- | --- | --- |
| 0:00 | Jira work item "Move order storage to MongoDB for faster writes", DecisionTrail panel showing the conflict | This ticket looks reasonable. But in November the team decided the opposite, and nobody on this ticket was in that meeting. |
| 0:15 | Panel: clashing words "move order storage to MongoDB" next to the pinned quote "We will keep every order and payment record in PostgreSQL." | DecisionTrail shows the words that clash and the exact sentence the team agreed on, with a link to the meeting notes. |
| 0:30 | Title card: DecisionTrail | Decisions are made in meetings and forgotten in code. DecisionTrail keeps them on the trail. |
| 0:40 | Confluence page "Checkout sync, 15 Dec", ••• > Find decisions | It starts where decisions are made: meeting notes. |
| 0:55 | Modal with candidates, evidence pins, one "Replace DT-001?" suggestion | Each candidate is pinned to a sentence that really is on the page. If the model cannot point to it, it is dropped. Nothing is saved until a person confirms. |
| 1:25 | Save as accepted, footprint stamp, id DT-006 | |
| 1:35 | Register page: trail list, filters, detail with rationale, set-aside alternatives, supersede chain | All decisions live on one trail: what was decided, why, what was set aside, and what replaced what. |
| 2:05 | Jira panel: Acknowledge / Propose a change | People can acknowledge a decision or open a proposal to change it. The decision records both. |
| 2:25 | Rovo chat with Trail Guide: "Why did we choose PostgreSQL?" | Trail Guide answers from the record, with the quote, never from memory. |
| 2:55 | Claude Code terminal: plan "store analytics events in MongoDB" -> MCP tool check-against-decisions | Coding agents use the same check through Atlassian's MCP server, before they write code. |
| 3:20 | Register filtered to Superseded | Decisions can change. The trail keeps the history. |
| 3:30 | End card: built on Forge, Forge LLM, Rovo, Atlassian MCP; data stays in Atlassian | |

Recording notes
- Synthetic Orbit team data only (scripts/seed).
- Record at 1440x900, browser zoom 110%, hide personal account names.
- No copyrighted music. Captions in English.
