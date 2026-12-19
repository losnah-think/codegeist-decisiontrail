# DecisionTrail privacy policy

DecisionTrail is a Forge app for Confluence and Jira, built by an independent developer for Atlassian Codegeist 2026.

## Where your data lives

- DecisionTrail runs entirely on Atlassian Forge. It has no external servers, no third-party services and no analytics.
- Everything it stores stays in Forge hosted storage for the site where it is installed. Atlassian keeps that storage in the same location as your Confluence and Jira data.
- AI features use Forge LLM, which Atlassian operates. Page and work item text is sent to the model only to find decisions and check conflicts. The model's answer is not stored until a person confirms it.

## What the app reads

- Confluence pages in the spaces a Confluence admin chooses to watch, and any page where a user runs **Find decisions**
- The summary and description of Jira work items in the projects an admin chooses
- Confluence user and space details needed to check who can view or edit a source page

## What the app stores

- Decisions that a person confirmed: the decision, why, the alternatives set aside, topics, the exact sentence it came from and the page it is on, and the name and date written on that page
- Atlassian account IDs of the people who confirmed or changed a decision or responded to a conflict warning, with the time and an optional note
- Decision candidates waiting in the inbox, conflict results for Jira work items, admin settings, and a daily usage counter

## Who can see it

- A decision is shown only to people who can view its source Confluence page. Only people who can edit that page can change the decision.
- The developer cannot read the data stored on your site. App logs record error types only, not page or work item text.

## Keeping and deleting data

- Confirmed decisions, their history and conflict results stay until the app is uninstalled. A decision can be marked Rejected or Superseded, but it is not deleted, so the trail stays complete.
- A candidate that a person dismisses in the inbox is deleted right away.
- Once a week the app reports the Atlassian account IDs it stores to Atlassian's personal data reporting API. When Atlassian reports an account closed, the app replaces that account ID with "unknown" and deletes the notes that person typed.
- Names copied from a page (who decided) are page content and are not linked to an account. They change when the decision is edited in the app.
- When the app is uninstalled, Atlassian deletes its stored data according to the [Forge hosted storage data lifecycle](https://developer.atlassian.com/platform/forge/storage-reference/hosted-storage-data-lifecycle/).

## Contact

Questions about this policy: https://devpost.com/losnah-think
