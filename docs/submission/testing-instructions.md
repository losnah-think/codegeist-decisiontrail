# Testing instructions for judges

## Requirements
- A Confluence and Jira Cloud site where you are an admin
- Rovo enabled on the site for the Trail Guide agent and MCP tools (Forge demo sites include Rovo)

## Install
1. Open the installation link in the Devpost submission (production version, shared with anyone).
2. Install into Confluence first (required app), then add Jira when prompted (optional app). Both share one installation.
3. Approve the requested scopes: app storage, read Confluence pages, spaces and users, read Jira work, and report personal data (a weekly report of stored account IDs to Atlassian, see PRIVACY.md).

## Set up (1 minute, Confluence admin)
1. Open **Confluence settings > Apps > DecisionTrail settings**.
2. Add the space key that holds your meeting notes under **Watched spaces**. Only pages in watched spaces are read automatically.
3. Optional: list Jira project keys to check, and move the warning threshold (default 60%).
4. In Jira, open any work item, add the **DecisionTrail** panel from the apps button, then choose ••• > **Show for all work items** on the panel. From then on every work item shows the conflict check without a click. (Only Jira admins see this option.)

## Try it in 5 minutes
1. In a watched space, create or edit a page with meeting notes that contain a decision, for example a `/decision` item: "We will keep every order and payment record in PostgreSQL." Add a sentence saying MongoDB was considered and set aside.
2. Open **Apps > DecisionTrail**. The **Inbox** tab shows the decision found on that page, pinned to the paragraph it came from. Choose **Accept**.
   - On any page, ••• > **Apps > Find decisions** runs the same check by hand.
3. In the **Decisions** tab, filter by status or topic, edit a decision, or replace it with a newer one.
4. In Jira, create a work item "Move order storage to MongoDB for faster writes". The DecisionTrail panel shows the conflict, the sentence from the work item, the decision, and the alternative that was set aside.
5. Open Rovo chat, choose **Trail Guide**, ask "Why did we choose PostgreSQL?"
6. Optional: in a Confluence page, insert the **Decision card** macro and pick a decision. When the decision is replaced, the card says so.
7. Optional, MCP: an org admin enables external MCP exposure for DecisionTrail (Atlassian Administration > Apps > Sites > your site > Connected apps), then adds `https://mcp.atlassian.com/forge/123c8063-3f87-43e0-8c0c-16e4d9357232` to an MCP client. See docs/mcp-setup.md.

## Sample data
The demo uses six synthetic meeting notes and four Jira work items. To load them into your own site, see `scripts/seed/README.md` (needs a personal API token and Node 22+).

## Known limits
- Measured on English meeting notes only (6 pages, 4 work items: all decisions found, no false findings). See docs/quality.md.
- The Jira panel appears per work item until a Jira admin chooses **Show for all work items**.
- The Jira panel works in the new issue view only.
- Automatic detection reads a page at most once per version and skips pages with fewer than 3 blocks.
