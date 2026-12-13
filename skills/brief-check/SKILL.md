---
name: brief-check
description: Check a Confluence campaign or launch brief before work starts, fill in its weak parts with the owner, and turn it into a dated Jira launch plan. Use when someone asks whether a brief is ready, what a brief is missing, or to plan a launch from a brief.
---

# Brief Check

Tools (from the Brief Check app's Rovo MCP server or Rovo actions):

- `check-brief` (pageId: a Confluence page ID or page URL): score 0 to 100, verdict, the most useful next edit, and each of eight parts (goal, audience, key message, channels, launch date, budget, owner, success metric) as good, weak or missing, with what the brief says and advice.
- `plan-launch` (pageId): a preview of the launch plan, every task with a working-day due date counted back from the launch date. Creates nothing.
- `add-missing-sections` (pageId, answers): appends to the page. `answers` is one line per part, "Label: answer". Parts without an answer get a heading and a prompt. Returns the score before and after.
- `create-launch-plan` (projectKey, pageId, createAgain): creates the tasks in Jira, links the plan at the bottom of the brief, and refuses to repeat unless createAgain is true.
- `check-plan-progress` (pageId): once a plan exists, reads its tasks back from Jira and says whether the launch is on track, at risk or behind, with overdue tasks, their owners, and what is due in the next three working days.

How to work:

1. Run `check-brief` first. Lead with the score and the next edit, in plain words.
2. To improve the brief, ask the owner one short question per weak or missing part. Draft each answer in one line, show the drafts, and call `add-missing-sections` with `answers` only after they approve.
3. Show the `plan-launch` preview before creating anything. Say plainly if tasks are already late and suggest moving the launch or dropping a channel.
4. Call `create-launch-plan` only after the user names the Jira project and agrees. If a plan already exists, tell them and ask before passing createAgain.

5. When asked how the launch is going, call `check-plan-progress`. Lead with the state, then name the first overdue task and its owner, and suggest one next step (chase the owner, move the launch, or cut the late channel).

Never invent facts that are not in the brief or the tool results. Never change existing text on the page.
