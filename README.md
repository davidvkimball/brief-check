# Brief Check

**Is the brief ready? Then plan the launch.** Brief Check is a Forge app and Rovo agent for marketing and business teams. It reads a campaign or launch brief in Confluence, tells you what is missing before anyone starts work, and turns the finished brief into dated Jira tasks counted back from the launch date.

![Brief Check cover](docs/cover.png)

Built for Codegeist 2026, Apps for Business Teams.

**Demo video:** https://youtu.be/zzhS9ty7ikE

**Install:** [installation link for your Atlassian site](https://developer.atlassian.com/console/install/31c850fb-27db-4977-abef-6efe81fb35dc?signature=AYABeKLEXTcBFCo%2Fg1PMz2%2BxIz4AAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBkN6DW5gvP9g5Xn6h%2BYTuwAAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDGwg3f7Yjc0UD%2BL72QIBEIA7qOw11fcsonRm6Aq%2B%2F%2FNc5nu7NJAIh7zXvNQJSd%2B0abeFERUUdPc1IQGApwPIxDc8Ib7Av9qOhMZK%2FaIAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgH%2FWH0TDpSShd7xb7eWFVJTAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMKNClUxaB0s8oKAXUAgEQgDudrKaupHBYBsvlaCjyyQxOZrqF6TWxpaGXTPxLpG26K6%2FW2Ff2%2FNrFDuA28%2FY9FKx9Ui3kYtRy3ukGvgAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAd2yy1PkTl%2BCCsllR6srJcYAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAxBd9cuad4BoTXyXwECARCAO%2Bu%2FoAQAN92wl8aLeNXu7CA833KAKz%2B7kd2wocN39Sf%2BZP2wE6iW2tkxEIqH6v%2ByezHRGCh%2BE3MGtVOoAgAAAAAMAAAQAAAAAAAAAAAAAAAAANWpz4hI11ViBjrjc3TWDhL%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADLReSboYSJxMPQOboKJJoR4JPBQB7ab1qahgFxTmDYX2aYFNX194Syuv3JBB9HIx3ES2yKPi%2BRTx4UmiQN9L0nsfsY%3D&product=confluence&product=jira)

## Judges: try it in five minutes

1. Install the app on your Confluence and Jira site with the [installation link](https://developer.atlassian.com/console/install/31c850fb-27db-4977-abef-6efe81fb35dc?signature=AYABeKLEXTcBFCo%2Fg1PMz2%2BxIz4AAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBkN6DW5gvP9g5Xn6h%2BYTuwAAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDGwg3f7Yjc0UD%2BL72QIBEIA7qOw11fcsonRm6Aq%2B%2F%2FNc5nu7NJAIh7zXvNQJSd%2B0abeFERUUdPc1IQGApwPIxDc8Ib7Av9qOhMZK%2FaIAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgH%2FWH0TDpSShd7xb7eWFVJTAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMKNClUxaB0s8oKAXUAgEQgDudrKaupHBYBsvlaCjyyQxOZrqF6TWxpaGXTPxLpG26K6%2FW2Ff2%2FNrFDuA28%2FY9FKx9Ui3kYtRy3ukGvgAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAd2yy1PkTl%2BCCsllR6srJcYAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAxBd9cuad4BoTXyXwECARCAO%2Bu%2FoAQAN92wl8aLeNXu7CA833KAKz%2B7kd2wocN39Sf%2BZP2wE6iW2tkxEIqH6v%2ByezHRGCh%2BE3MGtVOoAgAAAAAMAAAQAAAAAAAAAAAAAAAAANWpz4hI11ViBjrjc3TWDhL%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADLReSboYSJxMPQOboKJJoR4JPBQB7ab1qahgFxTmDYX2aYFNX194Syuv3JBB9HIx3ES2yKPi%2BRTx4UmiQN9L0nsfsY%3D&product=confluence&product=jira) (also on the Devpost page). Brief Check lives in Confluence and creates tasks in Jira, so install it on both.
2. Open any Confluence page. Under the title, in the byline, you will see **Brief Check** (pages that already look like a brief show their score instead, like **Brief 71/100**). Click it.
3. Click **Create a sample brief** (near the top on a page that is not a brief yet, or at the bottom of the popup). A new child page appears with a half-finished spring promotion brief for a bike shop. Open it.
4. Its byline now reads **Brief 71/100**. Click it: the goal has no number, the audience is "Everyone", the budget says "TBD", and the success metric has no target. The plan below has 13 tasks for email, social and print (click **Show all 13 tasks**), each with a working-day due date counted back from the launch six weeks out.
5. Type a Jira project key (any project you can create issues in) and click **Create 13 Jira tasks**. Click **See them in Jira** for the list, sorted by due date. Reload the brief: a line at the bottom links to the plan, and the popup now shows **In Jira: On track**. Move one task's due date into the past in Jira and open the popup again: **At risk**, with the task and its owner. Click the button again and Brief Check asks before making a second set.
6. Open Rovo chat on the sample page, pick the **Brief Check** agent, and ask "Help me fill in the weak parts of this brief". It asks you one question per part, drafts the answers, and writes them into the page only after you approve, then tells you the score before and after. "Plan the launch from this brief" previews the tasks; it creates them only after you name the project and agree.
7. On an empty page, click **Add the sections**. Brief Check appends a heading and a one-line prompt for each of the eight parts. The prompts never count toward the score, so the page stays at 0 until someone writes real answers.

![The Brief Check popup next to the sample brief](docs/preview.png)

*A static mock-up: the score, advice and plan in it come from the app's real code run on the sample brief (`pnpm demo`, with a fixed launch date of Mar 15), but the layout is drawn in HTML. Inside Confluence the popup uses Atlassian's UI Kit.*

## Why

Small marketing teams and owner-run businesses lose days to briefs that look done but are not: "everyone" as the audience, no budget, a goal nobody can measure, a launch date with no plan behind it. The work starts, then stalls on questions that should have been answered on page one. Brief Check makes the gaps visible where the brief already lives, and the moment the brief is good enough, it turns it into a schedule the team can actually follow.

## What it checks

| Part | Weight | Good when |
|---|---|---|
| Goal | 15 | It has a target number, like "40 bookings by May 31" (a date, quarter or year alone does not count) |
| Audience | 15 | It names a group you can reach, not "everyone" |
| Key message | 10 | It is written out as a sentence a customer would read |
| Channels | 15 | It names channels the plan understands: email, social, website, paid ads, print, event, text messages |
| Launch date | 15 | It is a real date in the future (Confluence date lozenges work) |
| Budget | 10 | It has an amount, even $0 |
| Owner | 10 | Someone is named (an @mention counts) |
| Success metric | 10 | It has a target number |

Brief Check finds each part under a heading ("Target audience", "KPIs", "Go-live" and other common names), in a two-column table, or on a "Label: value" line. "TBD", "TBC", "?" and similar placeholders count as missing. A weak part earns half its points. 85 and up is **Ready to plan**, 60 to 84 **Almost there**, below 60 **Not ready**.

## The launch plan

Each channel brings its own steps with lead times in working days (print needs the longest: design 20 days out, proof at 15, order at 13). Brief Check adds a brief sign-off before the earliest step, a launch-day check and a results report a week after. If some steps would already be overdue, the plan says so and suggests moving the launch or cutting a channel.

Teams work at different speeds, so a space admin can change when each channel's work starts under **Space settings > Brief Check** (for example, print 30 working days out if your printer is slow). The other steps for that channel stretch or shrink to fit, in order.

Tasks are created in one bulk call as the user (their Jira permissions apply), named "Campaign: step", labelled `brief-<page id>` so one link shows the whole plan, with the due date set and a link back to the brief. The brief gets a line at the bottom linking to the plan, so it works both ways. If a project hides the due date field, Brief Check retries without it and writes the date into the description.

## Is the launch on track?

Once the plan exists, the popup reads its tasks back from Jira every time it opens: **On track**, **At risk** (something is overdue) or **Behind** (three or more overdue, or the launch date has passed with work open), with the first overdue tasks, their owners, and the channel they belong to. Ask the agent "Are we on track for the launch?" for the same answer in chat.

## Rovo agent

| Action | What it does |
|---|---|
| check-brief | Score, verdict, next step, and what was found for each part |
| plan-launch | A preview of the dated plan. Creates nothing |
| add-missing-sections | Writes answers the user approved as sections at the end of the page (the agent drafts them from a short interview; the newest section for a part is the one that counts), adds headings and prompts for the other missing parts, and returns the score before and after. Never edits existing text |
| create-launch-plan | Creates the tasks in a named Jira project after the user agrees, links the plan at the bottom of the brief, and refuses to repeat unless told to |
| check-plan-progress | Reads the plan's tasks back from Jira: on track, at risk or behind, with overdue tasks, owners and what is due in the next three working days |

## Use it from Claude, Cursor or any MCP client

The same five tools are exposed through Atlassian's Rovo MCP server (`rovo:mcp` module, server name **Brief Check**), so an agent outside Atlassian can check a brief, interview the owner and create the plan. Paste a page URL or ID; tools that change anything still need the user's go-ahead. To try it: connect your MCP client to Atlassian's Rovo MCP server for your site (Atlassian's Rovo MCP documentation has the URL and the sign-in steps), check that the Brief Check tools appear in the tool list, then ask something like "Is the brief at <page URL> ready? Help me fix the weak parts." `skills/brief-check/SKILL.md` is an open skill file you can add to a third-party agent so it uses the tools in the right order; the app also ships it as a `rovo:skill`.

## Run it yourself

Requirements: Node 22 or 24, pnpm, the Forge CLI, an Atlassian developer site with Confluence and Jira (Rovo enabled for the agent).

```sh
pnpm install
pnpm check          # typecheck, manifest validation, 42 tests
pnpm demo           # score and plan the sample brief in the terminal
forge register      # once, gives the app your own id
forge deploy
forge install --product confluence --site <your-site>.atlassian.net
forge install --product jira --site <your-site>.atlassian.net
```

## How it is built

- `src/core/brief.ts`: reads Confluence storage format into sections and scores them. Pure functions.
- `src/core/plan.ts`: working-day arithmetic and the per-channel lead times.
- `src/atlassian.ts`: Confluence v2 pages API and Jira REST calls, all as the user.
- `src/index.ts`: the UI resolver, the byline score and the four Rovo actions. Created plans are remembered per page in Forge storage.
- `src/frontend/index.tsx`: the byline popup in UI Kit. `src/frontend/settings.tsx`: the space settings page for lead times.
- `skills/brief-check/SKILL.md`: the skill for Rovo and third-party agents.
- `test/`: unit tests for scoring, dates and plans, plus an integration test that bundles the real backend with esbuild and runs every resolver and action against in-memory Confluence and Jira.

Runs on Atlassian: no outside servers and no AI keys. Nothing leaves Atlassian unless you connect your own MCP client.

## License

MIT
