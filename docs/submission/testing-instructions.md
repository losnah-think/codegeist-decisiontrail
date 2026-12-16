# Testing instructions for judges (draft)

Status: draft. Fill `[TODO]` after the installation link exists.

## Requirements
- A Confluence and Jira Cloud site where you are an admin
- Rovo enabled on the site for the Trail Guide agent and MCP tools (Forge demo sites include Rovo)

## Install
1. Open the installation link: [TODO]
2. Install into Confluence first (required app), then add Jira when prompted (optional app). Both share one installation.
3. Approve the requested scopes: app storage, read Confluence pages, read Jira work.

## Try it in 5 minutes
1. Create a Confluence page with meeting notes that contain at least one decision, for example a `/decision` item: "We will keep every order and payment record in PostgreSQL." Add a paragraph saying MongoDB was considered and set aside.
2. On that page open ••• > **Find decisions**. Review the candidate, then **Save as accepted**.
3. Open **Apps > DecisionTrail** in Confluence to see the register.
4. In Jira, create a work item "Move order storage to MongoDB for faster writes". Open it and expand the **DecisionTrail** panel. Within a few seconds it shows the conflict with the pinned sentence. (The background check runs on create; the panel also checks on open.)
5. Open Rovo chat, choose **Trail Guide**, ask "Why did we choose PostgreSQL?"
6. Optional, MCP: an org admin enables external MCP exposure for DecisionTrail (Atlassian Administration > Apps > Sites > your site > Connected apps), then add `https://mcp.atlassian.com/forge/[TODO app UUID]` to an MCP client. See docs/mcp-setup.md.

## Sample data
[TODO: link to a page export or the seed script instructions]

## Known limits
[TODO: fill after deployment testing]
