# AP Toolkit

AP Toolkit is a mod for Claude Code on Windows, Mac, and Linux. It adds:

- A two-line strip above the prompt with this session's tokens, cost at API prices, context, and your 5-hour and weekly limits.
- A live view while Claude works: its steps, a finish estimate, what it's doing now, its shell commands, and its helper agents.
- A controls box (press **▴** on the strip) for model, effort, Clean View, helper agent models, and launch buttons.
- Today's report, with time, tokens, and cost by type of work for today, this week, this month, this year, and all time.
- A color for each project folder, shown in the strip and on tabs or windows that **New tab** opens.
- "Needs you" alerts when Claude asks you something or finishes a long request.

Press **?** in the controls box for in-app Help.

## Where it works

| System | What's different | Tested |
| --- | --- | --- |
| Windows 10 or 11 with Windows Terminal | Nothing: everything works | Yes |
| Windows without Windows Terminal | **New tab** tells you it can't find Windows Terminal, and there are no tab colors | Not yet |
| Mac | No **Terminal menu**. **New tab** opens a tab in iTerm2 and a window in Terminal, where it reads **New window**; your Mac may ask whether your terminal can control that app. In other terminals, it copies a command to paste into a new tab. In Terminal and other apps that can't show alerts themselves, your Mac shows them under the name Script Editor, which needs permission to send notifications (**?** has steps to try). macOS can hide the pop-ups while you share or mirror your screen; the alerts still reach Notification Center. | Yes, in Terminal on macOS 26, including **New window**, the report, and the alert pop-ups. Not yet: a project folder, earlier days in the report, iTerm2, and other terminals |
| Linux, and Linux inside Windows (WSL) | No **New tab**, **Open project folder**, or **Terminal menu**. Alerts show in Ghostty and Kitty. Without Perl, the report starts the day you install. | Not yet |

Clock times and report days follow your computer's time zone.

A folder counts as a project when it, or a folder above it, has its own `CLAUDE.md`. Without one, a Git folder counts. The strip names the project, and a session that starts outside one gets a short warning.

## Settings

Open `/config` in Claude Code to change these:

| Setting | Default | What it does |
| --- | --- | --- |
| Clock | 12-hour | Shows times as 3:10 PM, or as 15:10 with **24-hour** |
| Start session message | Read the project map, or the README and recent Git history | What the **Start session** button asks Claude |
| Wrap-up line | Memory updated. | **New tab** blinks after a reply with a line that starts with these words (Windows and Mac only for now). Clear it to turn the blink off. |
| Hourly rate for Today's report | 120 | What an hour of Claude's work is worth to you, in US dollars |
| "Needs you" alerts | On | A notification when Claude asks something or finishes a long request |

To get the wrap-up line, add a rule to your `CLAUDE.md`, such as: When I say "wrap up," save your notes, then end with a line that reads Memory updated.

## What you need

- Claude Code 2.1.310 or later
- On Windows, Git for Windows
- On a Mac, Apple's Command Line Tools, which include Git. If your Mac doesn't have them, it offers to install them the first time Claude Code uses Git, and the download can take a while.

## Install

In Claude Code, run these two commands, then restart Claude Code:

```
/plugin marketplace add adamperr/ap-toolkit
/plugin install ap-toolkit@ap-toolkit
```

## Your data stays on your computer

Today's report reads Claude Code's own session files on your computer. The toolkit makes no network calls and sends nothing anywhere.

On Windows, **New tab**, the alerts, and the report's first fill run small PowerShell scripts from the `scripts` folder. If your PC's security policy blocks them, everything else still works.

On a Mac or Linux, the report fills in earlier days with a small Perl script from the same folder. macOS and most Linux systems include Perl. On a Mac, the button that opens a window or tab, and alerts your terminal can't show itself, use the system's own `osascript`.
