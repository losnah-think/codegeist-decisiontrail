# Demo video script (target 3:45, hard limit under 5:00)

Rule from the judging criteria: show the app working end to end, say who it is for and why it matters. First 30 seconds = conflict + evidence pin, because a rival entry also targets the Rovo and MCP bonuses.

| Time | Screen | Narration (English) |
| --- | --- | --- |
| 0:00 | Jira work item ORB-1 "Move order storage to MongoDB for faster writes", DecisionTrail panel showing the conflict | This ticket looks reasonable. But in November the team decided the opposite, and nobody on this ticket was in that meeting. |
| 0:15 | Panel: clashing words from the ticket next to the pinned quote "We will keep every order and payment record in PostgreSQL." and "MongoDB was set aside" | DecisionTrail shows the words that clash, the exact sentence the team agreed on, and why MongoDB was set aside. |
| 0:30 | Title card: DecisionTrail | Decisions are made in meetings and forgotten in code. DecisionTrail keeps them on the trail. |
| 0:40 | Confluence: save a meeting note in the watched ORBIT space | It starts where decisions are made: meeting notes. Nobody has to run anything. |
| 0:50 | Register > Inbox: two candidates from that note, each with its evidence pin and the alternative that was set aside | Each candidate is pinned to a sentence that really is on the page. If the model cannot point to it, it is dropped. Nothing counts until a person accepts it. |
| 1:15 | Accept one, save the other as proposed | |
| 1:25 | Page "Partner API sync, 1 Dec", ••• > Find decisions: "Replace DT-004" with the reason quoted from the page | Decisions change. When a new one replaces an old one, DecisionTrail suggests the link and shows why. |
| 1:45 | Register: trail list, status and topic filters, detail with why, set-aside options, history, replaced-by link | All decisions live on one trail: what was decided, why, what was set aside, and what replaced what. |
| 2:05 | Jira ORB-3 "Send a webhook when an order ships": On the trail | The old rule said REST only. It was replaced, so this webhook ticket is fine, and the panel says so. |
| 2:20 | Confluence page with the Decision card macro | Any page can carry a decision card. If the decision is replaced, the card says so. |
| 2:35 | Rovo chat with Trail Guide: "Why did we choose PostgreSQL?" | Trail Guide answers from the record, with the quote, never from memory. |
| 3:00 | Claude Code terminal: plan "store analytics events in MongoDB" -> MCP tool check-against-decisions | Coding agents use the same check through Atlassian's MCP server, before they write code. One engine, one verdict for people and agents. |
| 3:25 | Confluence settings > DecisionTrail settings: watched spaces, Jira projects, threshold | Admins choose which spaces are read and which projects are checked. Everything runs on Atlassian. |
| 3:40 | End card: built on Forge, Forge LLM, Rovo, Atlassian MCP; data stays in Atlassian | |

Recording notes
- Synthetic Orbit team data only (scripts/seed).
- The inbox scene needs a meeting note that has not been read yet: prepare a new note in ORBIT right before recording.
- Ask the Jira admin to set the DecisionTrail panel to **Show for all work items** so it appears without a click.
- Record at 1440x900, browser zoom 110%, hide personal account names.
- No copyrighted music. Captions in English.
