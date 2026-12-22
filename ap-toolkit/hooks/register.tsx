import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, RenderElement, Timer } from 'claude-code'

import type {
  ReportDay,
  ReportTab,
  SessionCostCheck,
  ToolkitAgent,
  ToolkitCheck,
  ToolkitDone,
  ToolkitHelperMode,
  ToolkitLimit,
  ToolkitMacTerminal,
  ToolkitMenuEntry,
  ToolkitNudge,
  ToolkitPending,
  ToolkitProject,
  ToolkitReport,
  ToolkitRun,
  ToolkitShell,
  ToolkitSystem,
  ToolkitTime,
  ToolkitTodo,
} from '../types'

const controlsOpenA = atom({ plugin: 'ap-toolkit', key: 'controlsOpen' } as const, false)
const usageA = atom({ plugin: 'ap-toolkit', key: 'usage' } as const, null)
const sessionTokensA = atom({ plugin: 'ap-toolkit', key: 'sessionTokens' } as const, 0)
const modelA = atom({ plugin: 'ap-toolkit', key: 'model' } as const, null)
const modelNameA = atom({ plugin: 'ap-toolkit', key: 'modelName' } as const, null)
const effortA = atom({ plugin: 'ap-toolkit', key: 'effort' } as const, null)
const pendingA = atom({ plugin: 'ap-toolkit', key: 'pending' } as const, null)
const noEffortA = atom({ plugin: 'ap-toolkit', key: 'noEffort' } as const, [])
const hasEffortA = atom({ plugin: 'ap-toolkit', key: 'hasEffortCommand' } as const, true)
const fiveHourA = atom({ plugin: 'ap-toolkit', key: 'fiveHour' } as const, null)
const contextA = atom({ plugin: 'ap-toolkit', key: 'context' } as const, null)
const helpersA = atom({ plugin: 'ap-toolkit', key: 'helpers' } as const, 0)

const cleanViewA = atom({ plugin: 'ap-toolkit', key: 'cleanView' } as const, true)
const peekA = atom({ plugin: 'ap-toolkit', key: 'peek' } as const, false)
const todosA = atom({ plugin: 'ap-toolkit', key: 'todos' } as const, [])
const runA = atom({ plugin: 'ap-toolkit', key: 'run' } as const, null)
const costSeenA = atom({ plugin: 'ap-toolkit', key: 'costSeen' } as const, null)
const doneA = atom({ plugin: 'ap-toolkit', key: 'done' } as const, null)
const nowA = atom({ plugin: 'ap-toolkit', key: 'now' } as const, 0)
const helperModeA = atom({ plugin: 'ap-toolkit', key: 'helperMode' } as const, 'lowest')
const reportA = atom({ plugin: 'ap-toolkit', key: 'report' } as const, null)
const nudgeA = atom({ plugin: 'ap-toolkit', key: 'nudge' } as const, null)
const nudgeDismissedA = atom({ plugin: 'ap-toolkit', key: 'nudgeDismissed' } as const, [])
// When Claude's last reply finished; null while Claude works and before the first reply.
const lastReplyA = atom({ plugin: 'ap-toolkit', key: 'lastReply' } as const, null)
const folderWarningA = atom({ plugin: 'ap-toolkit', key: 'folderWarning' } as const, null)
const clearArmedA = atom({ plugin: 'ap-toolkit', key: 'clearArmed' } as const, false)
const versionA = atom({ plugin: 'ap-toolkit', key: 'version' } as const, null)
const agentsA = atom({ plugin: 'ap-toolkit', key: 'agents' } as const, [])
const shellsA = atom({ plugin: 'ap-toolkit', key: 'shells' } as const, [])
const stopArmedA = atom({ plugin: 'ap-toolkit', key: 'stopArmed' } as const, null)
const projectA = atom({ plugin: 'ap-toolkit', key: 'project' } as const, null)
const menuA = atom({ plugin: 'ap-toolkit', key: 'menu' } as const, null)
const remoteA = atom({ plugin: 'ap-toolkit', key: 'remote' } as const, null)
const NO_TIME: ToolkitTime = { claudeMs: 0, helperMs: 0, waitMs: 0 }
const timeA = atom({ plugin: 'ap-toolkit', key: 'time' } as const, NO_TIME)
const tabLitA = atom({ plugin: 'ap-toolkit', key: 'tabLit' } as const, false)
const systemA = atom({ plugin: 'ap-toolkit', key: 'system' } as const, 'windows')
const macTerminalA = atom({ plugin: 'ap-toolkit', key: 'macTerminal' } as const, 'other')

// The wrap-up nudge shows once context or the 5-hour limit reaches these, and again after it drops back and returns.
const NUDGE_CONTEXT = 75
const NUDGE_FIVE_HOUR = 85
// The "Welcome back" nudge: Claude Code keeps a conversation cached for an hour after the last reply, so the first
// message after that rereads all of it at full price. It shows for a conversation at least this long.
const AWAY_MS = 60 * 60_000
const AWAY_TOKENS = 50_000

// "Needs you" alerts: a request at least this long gets an alert when it finishes.
const LONG_RUN_MS = 2 * 60_000
const ALERT_TITLE = 'Claude needs you'
// The engine's notifications Claude is waiting on an answer for.
const ASKING_NOTICES = ['permission_prompt', 'elicitation_dialog']
// How the toolkit runs its scripts in scripts\: Windows PowerShell, no profile, this run only.
const POWERSHELL = ['powershell.exe', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File']
// Every Mac has this file, and Linux doesn't.
const MAC_FILE = '/System/Library/CoreServices/SystemVersion.plist'
// The Mac's own tools, at the paths every Mac has them (Batch 64): one opens a folder in Finder, and one shows a
// notification. The alert's title and text go in as arguments, never as part of the script, so their quotes can't run.
// The word before them ends the tool's own options, so a title that starts with a dash isn't read as one.
const MAC_OPEN = '/usr/bin/open'
const MAC_OSASCRIPT = '/usr/bin/osascript'
const MAC_NOTIFY = [
  MAC_OSASCRIPT,
  '-e', 'on run argv',
  '-e', 'display notification (item 3 of argv) with title (item 2 of argv)',
  '-e', 'end run',
  'alert',
]
// New tab on a Mac (Batch 66), by the terminal the session runs in, which names itself in TERM_PROGRAM. Two of them open
// a tab or window from a script in scripts/; in any other, the button copies the command for the person to paste.
const MAC_TERMINALS: Record<string, ToolkitMacTerminal> = { Apple_Terminal: 'terminal', 'iTerm.app': 'iterm' }
const MAC_TAB_SCRIPTS: Partial<Record<ToolkitMacTerminal, string>> = {
  terminal: 'new-tab-terminal.applescript',
  iterm: 'new-tab-iterm.applescript',
}
// Long enough to answer the Mac's one-time question about letting the terminal be controlled.
const MAC_TAB_MS = 60_000
// What runs scripts\backfill.pl (Batch 65). macOS and most Linux systems include it, at this path.
const PERL = '/usr/bin/perl'
const NO_TERMINAL = "New tab couldn't find Windows Terminal, which it opens in. It's free in the Microsoft Store."

// Clear, and Stop on a helper's card, count a second press within this long of the first.
const CLEAR_ARM_MS = 5_000

// Remote Control: Claude Code's own /config row for "Enable Remote Control for all sessions" (a choice of true, false,
// or default), and the command that connects a tab.
const REMOTE_ROW = 'remoteControl'
const REMOTE_COMMAND = 'remote-control'

const REPORT_PANE = 'report'
const MENU_PANE = 'terminal-menu'
// What an hour of Claude's work is worth in Today's report, unless the person set their own rate.
const DEFAULT_RATE = 120
// Raised when the backfill counts differently, so it runs once more and redoes its past-day records. Leave it be
// unless the session files still cover every past day: Claude Code deletes them after a while, and a day that's missing a
// session's file keeps its old record, counted the old way.
const BACKFILL_VERSION = 4
// After a read of past session files fails, it isn't tried again for this long: it can take minutes.
const PAST_RETRY_MS = 86_400_000
// A tab skips splitting past costs by type while another tab started doing it this recently.
const SPLIT_WAIT_MS = 15 * 60_000
// Tools that wait on the person's answer; that wait is left out of Claude's work time.
const WAITING_TOOLS = ['AskUserQuestion', 'ExitPlanMode']
// API prices in $ per million tokens (Anthropic's pricing page, read 2026-12-21): input, output, 5-minute cache writes,
// 1-hour cache writes, cache reads. They estimate the cost of work from past session files, which carry none.
const PRICES: Record<string, readonly [number, number, number, number, number]> = {
  'claude-fable-5-2': [8, 40, 10, 16, 0.2],
  'claude-fable-5-1': [10, 50, 12.5, 20, 0.25],
  'claude-opus-5-6': [4, 20, 5, 8, 0.2],
  'claude-opus-5-5': [4, 20, 5, 8, 0.2],
  'claude-sonnet-5-6': [2, 10, 2.5, 4, 0.1],
  'claude-sonnet-5-5': [2, 10, 2.5, 4, 0.1],
  'claude-sonnet-5': [2, 10, 2.5, 4, 0.2],
  // Haiku 5.5 at its price for prompts of 100K tokens or fewer.
  'claude-haiku-5-5': [0.1, 0.5, 0.125, 0.2, 0.01],
}
// The estimate check keeps this many past sessions.
const CHECKS_KEPT = 20

export const REPORT_TABS: readonly { key: ReportTab; label: string }[] = [
  { key: 'today', label: 'Today' },
  { key: 'week', label: 'Week' },
  { key: 'month', label: 'Month' },
  { key: 'year', label: 'Year' },
  { key: 'all', label: 'All time' },
]

export const WORK_TYPES = [
  { key: 'build', label: 'Building' },
  { key: 'run', label: 'Running commands' },
  { key: 'browser', label: 'Using the browser' },
  { key: 'research', label: 'Reading & research' },
  { key: 'helpers', label: 'Working with helpers' },
  { key: 'talk', label: 'Planning & talk' },
]

// The Launch row, in this order, each with its icon and the icon's color. Open project folder reads "Open folder"
// where the row has no room for the full names.
export const LAUNCHES = [
  { key: 'start', label: 'Start session', short: 'Start', icon: '▶', color: 'claude' },
  { key: 'tab', label: 'New tab', short: 'New tab', icon: '+', color: 'success' },
  { key: 'report', label: "Today's report", short: 'Report', icon: '▤', color: 'warning' },
  { key: 'folder', label: 'Open project folder', mid: 'Open folder', short: 'Folder', icon: '▣', color: 'ide' },
  { key: 'menu', label: 'Terminal menu', short: 'Menu', icon: '▦', color: 'planMode' },
]
type Launch = (typeof LAUNCHES)[number]
// What the box leaves out where the toolkit can't do it: Terminal menu needs Windows Terminal (Batch 62), Open project
// folder knows File Explorer and, since Batch 64, the Mac's Finder, and New tab knows Windows Terminal and, since Batch
// 66, a Mac's terminals.
const LEFT_OUT: Record<ToolkitSystem, readonly string[]> = { windows: [], mac: ['menu'], linux: ['tab', 'folder', 'menu'] }
// New tab's name on a Mac says what it does there (Batch 66).
const MAC_TAB_NAMES: Record<ToolkitMacTerminal, { label: string; short: string }> = {
  terminal: { label: 'New window', short: 'Window' },
  iterm: { label: 'New tab', short: 'New tab' },
  other: { label: 'Copy tab command', short: 'Copy tab' },
}
// The launch buttons for this system. The Claude app has no terminal to paste a command into, so there a Mac leaves out
// the button that would copy one.
function launchesOn(system: ToolkitSystem, macTerminal: ToolkitMacTerminal, isApp: boolean): Launch[] {
  const launches = LAUNCHES.filter(l => !LEFT_OUT[system].includes(l.key))
  if (system !== 'mac') return launches
  if (isApp && macTerminal === 'other') return launches.filter(l => l.key !== 'tab')
  return launches.map(l => (l.key === 'tab' ? { ...l, ...MAC_TAB_NAMES[macTerminal] } : l))
}
// The slot after the Launch list holds these two side by side, for a long conversation.
export const FRESH = [
  { key: 'clear', label: 'Clear', icon: '○', color: 'suggestion' },
  { key: 'compact', label: 'Compact', icon: '≡', color: 'suggestion' },
]

// What Start session asks, unless the person set their own message (Batch 63). plugin.json's default says the same.
export const START_PROMPT =
  'Start the session: read the project map ("Resume here" and "Waiting on you"), or the README and recent Git ' +
  "history if there's no map, and tell me where things stand and the next step."

const HELP_PANE = 'help'
const HELP = `**AP Toolkit** puts the things you'd otherwise type on buttons.

| Row or button | What it does |
| --- | --- |
| **◆ Project name** | The strip's first line, above the prompt. It starts with this project's folder name, bold and in the project's color. Outside a project folder, that's the folder Claude Code started in. Tokens are what Claude read new and wrote this session, helpers included; cache re-reads are left out, and Today's report still shows them. **At API prices** is Claude Code's own \`/cost\` figure: what the session would cost on the API, which your plan doesn't bill. **Context** is how full the conversation is. ◆ beats while Claude works. |
| **Limits** | The strip's second line: how much of the 5-hour and weekly windows is left, and when each resets. When your pace would use up the 5-hour window before it resets, it says when, in amber, and still shows the reset time. Where the line is short of room, the notes get shorter so both windows stay on one line, and during a pace warning the week's reset time steps aside. |
| **While Claude works** | The strip's first line keeps the session's tokens and cost and the model. Its second line holds the three bars together: the context bar (how full it is), then the 5-hour bar with its reset time and the week bar (how much is left). Context's token count and the week's reset time come back when Claude finishes. A pace warning turns the 5-hour figure amber until then. |
| **Request clock** | While Claude works, **this request** on the strip's first line counts from when you pressed Enter. Where that line is short of room, it sits beside the bars (always, in the Claude app). After Claude finishes, **last request** keeps the total where the line has room; the **Done** line always has it. |
| **Bars** | A bar fills as you use it, and its color says how full it is: green under 50%, amber from 50% to 79%, and red from 80%. That's the only color code. |
| **Steps** | Shows above the strip while Claude works. The bar has one segment per step on Claude's to-do list: green when done, orange with a moving shine for the step it's on, and gray for what's left. With no to-do list, it reads **Working**. The step's clock turns amber after 3 minutes. On the right are this turn's tokens so far, as **in** (read new) and **out** (written), then its cost, helpers included. The checklist sits under it. |
| **Time** | When you sent the message, how long Claude has worked, and when it should finish: the average finished step times the steps left. The estimate shows once a step finishes; without a to-do list, there's none. |
| **Now** | What Claude is doing right now. It turns amber after 3 minutes on one thing. |
| **Shells** | Each command Claude runs: ◐ running, ✓ worked, or ✗ failed with its exit code, then the command, the reason Claude gave, and its time. The newest 3 show, plus any that failed, until your next message. One that runs over 2 minutes turns amber. |
| **Helpers** | One line per helper agent: its model, task, what it's doing now, tokens, cost at API prices (estimated from its tokens and model prices), and time. A helper's own helpers sit under it with ↳. **■** stops a working helper; press it twice within 5 seconds. A finished helper keeps its line until your next message. |
| **Done** | After Claude finishes: when the turn started and ended, how long it took by the clock (from Enter to done), how many shells and helpers ran, and the turn's tokens and cost. It stays until your next message, along with any helper still working. |
| **Motion** | While Claude works, a new or changed part lights up briefly, numbers count up, bars fill smoothly, and ◆ beats. |
| **Model** | Switches Claude's model. A pick made while Claude works applies when it finishes. |
| **Effort** | How hard Claude thinks. Grayed out on models that don't use it. |
| **Color** | This project's color, marked ✓, on its name in the strip, on tabs **New tab** opens, and on its entry in Windows Terminal's menu. Those tabs also get a dark background in the color, and text you select there is highlighted in it. Each project gets one of 12 on its own, the one fewest projects have; press a swatch to change it. The project's open tabs that **New tab** or the menu opened change with it, in about a second. A tab you opened by hand keeps its look, and another tab's strip changes when that tab restarts. Outside a project folder, it's the color of the folder Claude Code started in. |
| **Time in the box** | The controls box's **TIME** row: this session's time. **Claude** is your requests from Enter to done, less the time Claude waited on your answers, which shows as **waited on you**. **helpers** adds up each helper's working time; helpers run side by side, so it can pass the clock. /clear starts it over. Today's report keeps helper time too. |
| **Terminal's menu** | Each project folder the toolkit has seen has an entry in the **∨** menu next to Windows Terminal's **+**. It opens a tab in that folder, named for the project and in its color, with Claude running. A new project or color shows after Terminal restarts. **Terminal menu** lists them all, to remove one or add it back. |
| **Terminal menu** | Lists each project in Windows Terminal's **∨** menu, with **Remove** next to it. A removed project stays out of the menu, even when Claude starts there again, until you press **Add back**. Terminal shows a change the next time it starts. A project whose folder is gone leaves the menu by itself. |
| **Helper agents** | Which model helper agents run on. Each press of its pill moves to the next: **Lowest that fits** lets Claude pick per task, **Fast & Cheap** uses Haiku, and **Same as me** uses Claude's own model. |
| **Clean View** | Hides tool output (reads, edits, and commands), so Claude's words stand out. Questions and plans for your OK stay. The work view above the strip shows either way. |
| **Remote Control** | Claude Code's own **Enable Remote Control for all sessions** setting. On, every tab you open from then on connects by itself, so you can pick up any session in the Claude app on your phone or at claude.ai/code, and this tab connects right away. A tab that was already open connects when it restarts. Off stops new tabs from connecting; a connected tab stays connected until you close it. While a session is connected, its conversation is stored on Anthropic's servers. Your PC must stay awake with the tab open. The row hides where Remote Control isn't available or your organization locks it. |
| **On / Off pills** | Each setting sits in the box's right-hand column with its pill. Press the pill to switch it; it's green while on. |
| **Start session** | Asks Claude to read the project map, or the README and recent Git history if there's no map, and tell you where things stand. To ask something else, change **Start session message** in \`/config\`. |
| **New tab** | At the top right of the controls box, left of the version (on the **SESSION** row in a narrow window). Opens a Windows Terminal tab in this folder, named for the project and in its color, and starts a fresh Claude session there, with an empty box. After a wrap-up (a reply with a line that starts **Memory updated.**), its highlight blinks for a minute to point you to the next session; a press or a new message stops it. To get that line, add a rule to your CLAUDE.md, such as: When I say "wrap up," save your notes, then end with a line that reads Memory updated. To use other words, change **Wrap-up line** in \`/config\`; clear it to turn the blink off. Claude Code leaves that tab's name alone. Tabs you open yourself stay plain and read **Claude Code**. |
| **Open project folder** | Opens this session's folder in File Explorer. |
| **Today's report** | Claude's time, type of work, and usage by day, week, month, year, or all time. Also \`/report\`. Days follow this computer's clock. A request that changed files counts as Building. Time Claude waits on your answers isn't counted as work. Work from before the toolkit started counting comes from past session files; its cost is estimated from tokens and model prices. Tokens and cost include helper agents. **API cost** is what the period's work would cost at API prices, which your plan doesn't bill, then the total since the toolkit's first day; each type of work shows its share, and the Year and All time tabs list each month with a running total. The estimate check line compares that estimate with Claude Code's own cost for past sessions. |
| **Clear** | Starts a fresh conversation in this tab, with the same folder and model. Press it twice: the first press asks **Sure?** |
| **Compact** | Claude summarizes the conversation so far and carries on from the summary, which frees up context. It reads the whole conversation once. A toast says when it's done. |
| **▴ ▾** | **▴** at the right of the strip opens the controls box (model, effort, settings, launch buttons, and the session's time), and **▾** closes it. It remembers which. |
| **Controls box** | Five rows: the title with the colors, then **MODEL** with **EFFORT**, **SESSION** with **CLEAN VIEW**, **TOOLS** with **HELPERS**, and **TIME** with **REMOTE**. Actions sit on the left; each setting sits in the right-hand column. In a narrow window or the Claude app, a row's setting wraps under its actions. While a model or effort switch waits, its note takes the Time row's left side. |
| **Status row** | The end of the gray hint line under the prompt: model, effort, and helpers working. |
| **"Needs you" alerts** | A Windows notification when Claude asks a question, wants a plan OK or a permission, or finishes a request that took 2 minutes or more. The title names the project, such as **ClaudeMods needs you**, or reads **Claude needs you** outside a project folder. Turn them off in \`/config\`. |
| **⚠ Folder check** | Warns when a session starts outside a project folder: one with its own CLAUDE.md, or a Git folder. **Got it** hides it for this session. The Claude app's spare sessions, which wait in a folder of their own until you pick one, get no warning, name, or color; the check runs again when the session moves to its folder. |
| **⚠ Wrap-up nudge** | Shows when context reaches 75% or the 5-hour limit reaches 85%, with **Compact** and **Clear**. **Not now** hides it until the reading drops and climbs back. It also shows when you come back after an hour away from a conversation over 50K tokens, since your next message rereads all of it at full price; **Not now** hides that one until your next hour away. |
| **Version** | The dim number at the top right of the controls box, next to **?** and **▾** (at the end of the Tools row in a narrow window), such as v0.1.20: the second number is the major release, and the third is the batch in the project plan. A tab that shows an older number hasn't loaded the latest changes; restart it. |

Times are in this computer's time zone. To switch to a 24-hour clock or change the report's hourly rate, open \`/config\`. Press **Esc** to close this help.`

// Help's rows that read differently on a Mac and on Linux, by their first cell; null leaves the row out (Batch 62).
const HELP_OFF_WINDOWS: Record<string, string | null> = {
  '**Color**':
    "This project's color, marked ✓, on its name in the strip. Each project gets one of 12 on its own, the one fewest projects have; press a swatch to change it. Another tab's strip changes when that tab restarts. Outside a project folder, it's the color of the folder Claude Code started in.",
  "**Terminal's menu**": null,
  '**Terminal menu**': null,
  '**New tab**': null,
  '**Open project folder**': null,
  "**Today's report**":
    "Claude's time, type of work, and usage by day, week, month, year, or all time. Also `/report`. Days follow this computer's clock. A request that changed files counts as Building. Time Claude waits on your answers isn't counted as work. Work from before the toolkit started counting comes from past session files, which takes Perl (macOS and most Linux systems include it); its cost is estimated from tokens and model prices. Tokens and cost include helper agents. **API cost** is what the period's work would cost at API prices, which your plan doesn't bill, then the total since the toolkit's first day; each type of work shows its share, and the Year and All time tabs list each month with a running total. The estimate check line compares that estimate with Claude Code's own cost for past sessions.",
  '**"Needs you" alerts**':
    'A notification when Claude asks a question, wants a plan OK or a permission, or finishes a request that took 2 minutes or more. It comes from your terminal, so it shows in iTerm2, Ghostty, and Kitty; other terminals ring their bell or show nothing for now. The title names the project, or reads **Claude needs you** outside a project folder. Turn them off in `/config`.',
}

// The rows a Mac has of its own (Batch 64).
const HELP_ON_MAC: Record<string, string | null> = {
  ...HELP_OFF_WINDOWS,
  '**Color**':
    "This project's color, marked ✓, on its name in the strip, and as a dark background on the windows and tabs **New tab** opens. Each project gets one of 12 on its own, the one fewest projects have; press a swatch to change it. Another tab's strip changes when that tab restarts, and an open window or tab keeps its background until you close it. Outside a project folder, it's the color of the folder Claude Code started in.",
  '**New tab**':
    'At the top right of the controls box, left of the version (on the **SESSION** row in a narrow window). It starts a fresh Claude session in this folder, with an empty box, and its name says how. In iTerm2, **New tab** opens a tab. In Terminal, **New window** opens a window, since opening a tab there would take permission to control your whole Mac. In other terminals, **Copy tab command** copies the command that starts Claude in this folder: open a new tab, paste it, and press Return. The new window or tab is named for the project, with a dark background in its color where your own background is dark. Your Mac may ask whether your terminal can control Terminal or iTerm; allow it. If you said no, turn it on in **System Settings** > **Privacy & Security** > **Automation**; until then, the button copies the command instead. After a wrap-up (a reply with a line that starts **Memory updated.**), the button\'s highlight blinks for a minute to point you to the next session; a press or a new message stops it. To get that line, add a rule to your CLAUDE.md, such as: When I say "wrap up," save your notes, then end with a line that reads Memory updated. To use other words, change **Wrap-up line** in `/config`; clear it to turn the blink off.',
  '**Open project folder**': "Opens this session's folder in Finder.",
  '**"Needs you" alerts**':
    'A notification when Claude asks a question, wants a plan OK or a permission, or finishes a request that took 2 minutes or more. iTerm2, Ghostty, and Kitty show it themselves. In other terminals, such as Terminal, your Mac shows it under the name **Script Editor**. If none show, open **System Settings** > **Notifications** > **Script Editor** and allow them. If Script Editor isn\'t in that list, open the Script Editor app, run `display notification "Hello"`, and allow notifications when your Mac asks. A Focus, such as Do Not Disturb, can hide them too. The title names the project, or reads **Claude needs you** outside a project folder. Turn them off in `/config`.',
}

// Help as this system shows it. Windows gets HELP as written.
export function helpText(system: ToolkitSystem): string {
  if (system === 'windows') return HELP
  const own = system === 'mac' ? HELP_ON_MAC : HELP_OFF_WINDOWS
  const left =
    system === 'mac'
      ? '**Terminal menu**. The controls box leaves it out on this system.'
      : '**New tab**, **Open project folder**, and **Terminal menu**. The controls box leaves them out on this system.'
  const rows = HELP.split('\n').flatMap(line => {
    const name = /^\| (.+?) \| /.exec(line)?.[1]
    const text = name === undefined ? undefined : own[name]
    if (text === null) return []
    const row = text === undefined ? line : `| ${name} | ${text} |`
    // The last row of the table is followed by one that says what's missing here.
    return name === '**Version**'
      ? [row, `| **Windows only** | ${left} |`]
      : [row]
  })
  return rows.join('\n').replace('Your PC must', 'Your computer must')
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

export const HELPER_MODES: readonly { key: ToolkitHelperMode; label: string; short: string }[] = [
  { key: 'lowest', label: 'Lowest that fits', short: 'Lowest' },
  { key: 'fast', label: 'Fast & Cheap', short: 'Cheap' },
  { key: 'same', label: 'Same as me', short: 'Same' },
]

const LOWEST_THAT_FITS =
  'When you start a helper agent, set its model to the lowest one that fits the task: haiku for mechanical work ' +
  '(searching, listing, simple edits), sonnet for in-between reasoning, and opus only when the task truly needs it.'

// Agent states that count as a helper still working, and how the work view names the ones that ended.
const ACTIVE = ['pending', 'running', 'waiting']
const ENDED: Partial<Record<string, ToolkitAgent['status']>> = { completed: 'done', failed: 'failed', killed: 'stopped' }

// The work view: after this long on one step or action, its clock turns amber; a shell turns amber sooner.
const SLOW_STEP_MS = 3 * 60_000
const SLOW_SHELL_MS = 2 * 60_000
const SPIN = ['◐', '◓', '◑', '◒']
// Helpers' spinner, which each helper turns out of step.
const DOTS = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏']
// A checklist longer than this folds its finished items into one line.
const MAX_ITEMS = 6
// Tool rows Clean View keeps, because they hold something to read or answer.
const KEEP_ROWS = ['AskUserQuestion', 'ExitPlanMode']
// Lively motion: the clock moves this often while Claude or a helper works, a new or changed part keeps its highlight
// this long, and a number counts up to a new value over this long.
const FRAME_MS = 200
const FLASH_MS = 700
const TWEEN_MS = 600
// After a wrap-up (Batch 61), New tab's highlight blinks on and off every TAB_BLINK_MS for TAB_FLASH_MS, to point to
// the next session. A wrap-up's reply has a line that starts with the person's wrap-up line (Batch 63), which is
// "Memory updated." unless they set their own. A blank one turns the blink off.
const TAB_FLASH_MS = 60_000
const TAB_BLINK_MS = 500
const WRAP_LINE = 'Memory updated.'
const wrapDone = (line: string): RegExp | null =>
  line.trim() === '' ? null : new RegExp(`^[*_\\s]*${line.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'im')
// The shine that sweeps the current step: it takes this many frames more than the step's cells to come round, and
// lightens the cell it's on and, less, the cells beside it.
const SHINE_REST = 5
const SHINE_PEAK = '#FFE3D7'
const SHINE_NEAR = '#F0A283'
// The Steps bar: at most this many cells across, and at most 3 cells a step, with a one-cell gap between steps.
const STEPS_BAR = 20
// Shells: the newest this many show, plus up to this many older ones that failed; a command keeps this many
// characters. The command and the helper's task share a column this wide, so the reasons line up.
const SHELLS_SHOWN = 3
const FAILED_KEPT = 3
const COMMAND_KEPT = 200
const WORK_COLUMN = 32
// How a finished helper's line is marked: done, stopped, or failed.
const endMark = (a: ToolkitAgent) =>
  a.status === 'done' ? { mark: '✓', color: 'success' } : a.status === 'stopped' ? { mark: '■', color: 'warning' } : { mark: '✗', color: 'error' }

export const MODELS = [
  { key: 'haiku', label: 'Haiku 5.5', short: 'Haiku', id: 'claude-haiku-5-5' },
  { key: 'sonnet', label: 'Sonnet 5.6', short: 'Sonnet', id: 'claude-sonnet-5-6' },
  { key: 'opus', label: 'Opus 5.6', short: 'Opus', id: 'claude-opus-5-6' },
  { key: 'fable', label: 'Fable 5.2', short: 'Fable', id: 'claude-fable-5-2' },
]

export const EFFORTS = [
  { key: 'low', label: 'Low', short: 'Low' },
  { key: 'medium', label: 'Medium', short: 'Med' },
  { key: 'high', label: 'High', short: 'High' },
  { key: 'xhigh', label: 'xhigh', short: 'XHigh', chip: 'XHigh' },
  { key: 'max', label: 'Max', short: 'Max' },
]

// A project's color, on its name in the strip, on tabs New tab opens, and on its entry in Windows Terminal's menu.
// They skip green, amber, and red, which say how full a bar is; orange, which is Claude's; violet, which is Claude
// Code's "accept edits" and the Effort chip's; and hot pink, which is shell mode's.
// `bg` is the background of a tab the toolkit opens: the color at 22% of its brightness (Batch 60, option B).
export const PROJECT_COLORS = [
  { key: 'teal', label: 'Teal', hex: '#2EC4B6', bg: '#0A2B28' },
  { key: 'sky', label: 'Sky', hex: '#4CB4F0', bg: '#112835' },
  { key: 'ice', label: 'Ice', hex: '#A8EEF5', bg: '#253436' },
  { key: 'blue', label: 'Blue', hex: '#7B93FF', bg: '#1B2038' },
  { key: 'navy', label: 'Navy', hex: '#4A6FE3', bg: '#101832' },
  { key: 'lavender', label: 'Lavender', hex: '#D6C8FF', bg: '#2F2C38' },
  { key: 'magenta', label: 'Magenta', hex: '#E07BE0', bg: '#311B31' },
  { key: 'plum', label: 'Plum', hex: '#B5609A', bg: '#281522' },
  { key: 'rose', label: 'Rose', hex: '#F5A3BF', bg: '#36242A' },
  { key: 'sand', label: 'Sand', hex: '#D9C79C', bg: '#302C22' },
  { key: 'silver', label: 'Silver', hex: '#C9CED6', bg: '#2C2D2F' },
  { key: 'slate', label: 'Slate', hex: '#8A99B0', bg: '#1E2227' },
]
// A color that left the list, and the one its projects move to.
const RETIRED_COLORS: Record<string, string> = { violet: 'lavender' }
// A color's Windows Terminal color scheme, which gives a tab its background.
export const schemeName = (label: string) => `AP Toolkit ${label}`
// The text colors every scheme keeps: Windows Terminal's built-in Dark+. Terminal ignores a scheme that leaves any out.
const SCHEME_TEXT = {
  foreground: '#CCCCCC',
  cursorColor: '#808080',
  black: '#000000',
  red: '#CD3131',
  green: '#0DBC79',
  yellow: '#E5E510',
  blue: '#2472C8',
  purple: '#BC3FBC',
  cyan: '#11A8CD',
  white: '#E5E5E5',
  brightBlack: '#666666',
  brightRed: '#F14C4C',
  brightGreen: '#23D18B',
  brightYellow: '#F5F543',
  brightBlue: '#3B8EEA',
  brightPurple: '#D670D6',
  brightCyan: '#29B8DB',
  brightWhite: '#E5E5E5',
}
// Windows Terminal reads every JSON file in this folder under %LOCALAPPDATA% as a "fragment" that adds profiles to its
// ∨ menu. Deleting the folder removes them.
const FRAGMENT_DIR = 'Microsoft\\Windows Terminal\\Fragments\\AP Toolkit'
const FRAGMENT_FILE = 'projects.json'
// Where Windows Terminal keeps its own settings file under %LOCALAPPDATA%: the Store app, its Preview, and an install
// outside the Store. The toolkit reads it and sets its "last changed" time, and never changes what's in it.
const TERMINAL_SETTINGS = [
  'Packages\\Microsoft.WindowsTerminal_8wekyb3d8bbwe\\LocalState\\settings.json',
  'Packages\\Microsoft.WindowsTerminalPreview_8wekyb3d8bbwe\\LocalState\\settings.json',
  'Microsoft\\Windows Terminal\\settings.json',
]
// The longest project name the strip shows whole; a longer one is cut with "…".
const NAME_MAX = 20

// Below this width the rows use short names so they fit on one line.
const NARROW = 64

// The panel's box: the cells its border and padding take, the Model, Effort, and Color label column, and the fewest
// cells between the groups on a row.
const PANEL_FRAME = 4
const LABEL_WIDTH = 7
const GROUP_GAP = 2
// The box's left labels (MODEL, SESSION, TOOLS, TIME) and the settings column's (EFFORT, CLEAN VIEW, HELPERS, REMOTE),
// each with the space after it (Batch 58).
const ROW_LABEL = 8
const RIGHT_LABEL = 11

// The box's title row: the title, and the cells the ? and ▾ buttons take with the gap between them.
const TITLE = '◆ A P   T O O L K I T'
const TITLE_BUTTONS = 4

// The strip above the prompt: its label column, the cells in each bar, and the eighths a bar's last cell fills by.
const STRIP_LABEL = 11
const METER = 8
// While Claude works, the three bars share the strip's second row (Batch 51 and 53), this many cells wide and this many
// cells apart.
const WORKING_METER = 6
const GAUGE_GAP = 2
const EIGHTHS = ['', '▏', '▎', '▍', '▌', '▋', '▊', '▉']
// The 5-hour window's pace shows once this much of it has gone by, so the first minutes don't cry wolf.
const FIVE_HOURS = 5 * 3_600_000
const PACE_AFTER_MS = 15 * 60_000
// At rest, the strip's reset countdown moves on once a minute.
const STRIP_REFRESH_MS = 60_000

// Which of the four models a name means: "claude-opus-5-6", "Opus 5.6" and "opus" are all Opus.
export function family(name: string | undefined): string | null {
  const n = (name ?? '').toLowerCase()
  return MODELS.find(m => n.includes(m.key))?.key ?? null
}

// The model's name with its own version: "claude-opus-5-5" and "Opus 5.5 (1M context)" both read "Opus 5.5". Null for
// a name with no version, such as "opus".
export function versionName(name: string | undefined): string | null {
  const found = /(haiku|sonnet|opus|fable)[ -](\d{1,2})(?:[.-](\d{1,2}))?(?!\d)/i.exec(name ?? '')
  const short = MODELS.find(m => m.key === family(found?.[1]))?.short
  return found === null || short === undefined ? null : `${short} ${found[2]}${found[3] === undefined ? '' : `.${found[3]}`}`
}

// An effort level the panel shows, or null for anything else ("auto", a number, nothing).
export function effortLevel(value: unknown): string | null {
  const v = typeof value === 'string' ? value.trim().toLowerCase() : ''
  return EFFORTS.some(x => x.key === v) ? v : null
}

export const modelLabel = (key: string | null) => MODELS.find(m => m.key === key)?.label ?? 'Model not known yet'
export const effortLabel = (key: string | null) => EFFORTS.find(x => x.key === key)?.label

function fiveHourOf(limits: readonly { kind: string; percentUsed: number }[]): number | null {
  const l = limits.find(r => r.kind === 'five_hour')
  return l ? Math.round(l.percentUsed) : null
}

const takesEffortOf = (hasEffort: boolean, noEffort: readonly string[], model: string | null) =>
  hasEffort && !(model !== null && noEffort.includes(model))

export function bar(percent: number, width: number): string {
  const full = Math.round((Math.max(0, Math.min(100, percent)) / 100) * width)
  return '█'.repeat(full) + '░'.repeat(width - full)
}

// A block bar: whole cells, then the cell the fill ends in by eighths, then the empty track.
export function meter(percent: number, cells = METER): { full: string; part: string; empty: string } {
  const eighths = Math.round((Math.max(0, Math.min(100, percent)) / 100) * cells * 8)
  const whole = Math.floor(eighths / 8)
  const part = EIGHTHS[eighths % 8] ?? ''
  return { full: '█'.repeat(whole), part, empty: ' '.repeat(cells - whole - (part ? 1 : 0)) }
}

// A bar's color says how full it is, and nothing else: green under 50%, amber to 79%, red from 80%.
export const tone = (percent: number) => (percent >= 80 ? 'error' : percent >= 50 ? 'warning' : 'success')

// Token counts in the strip: 840, 84K, 1.24M; a whole million reads 1M.
export const amount = (n: number) => (n >= 1_000_000 ? `${+(n / 1_000_000).toFixed(2)}M` : short(n))

// Whether times read "15:10" rather than "3:10 PM": the person's Clock setting (Batch 63).
let is24Hour = false

// A moment moved so its UTC fields read as this computer's own local time, daylight saving included.
const asLocal = (ms: number) => new Date(ms - new Date(ms).getTimezoneOffset() * 60_000)

// The time of day in the person's clock style: "3:10 PM" and "9 AM" ("9:00 AM" when `isFull`), or "15:10" and "09:00".
function timeOfDay(local: Date, isFull = false): string {
  const h = local.getUTCHours()
  const m = local.getUTCMinutes()
  const minutes = `:${String(m).padStart(2, '0')}`
  if (is24Hour) return `${String(h).padStart(2, '0')}${minutes}`
  return `${h % 12 || 12}${isFull || m > 0 ? minutes : ''} ${h < 12 ? 'AM' : 'PM'}`
}

// A local time of day as "3:10 PM" or "9 AM", with the weekday ("Thu 9 AM") when it falls on another day.
export function localClock(ms: number, now: number): string {
  const d = asLocal(ms)
  const time = timeOfDay(d)
  return localDay(ms) === localDay(now) ? time : `${WEEKDAYS[d.getUTCDay()]?.slice(0, 3)} ${time}`
}

const hoursMinutes = (ms: number) => {
  const m = Math.max(1, Math.round(ms / 60_000))
  return m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m` : `${m}m`
}

// When a rate-limit window resets: "resets 3:10 PM", with the 5-hour countdown unless short, "reset at" once it has, or
// nothing when the time isn't known.
export function resetText(l: ToolkitLimit, now: number, isShort = false): string {
  const reset = l.resetsAt === undefined ? NaN : Date.parse(l.resetsAt)
  if (!Number.isFinite(reset)) return ''
  if (reset <= now) return `reset at ${localClock(reset, now)}`
  const countdown = l.kind === 'five_hour' && !isShort ? ` (${hoursMinutes(reset - now)})` : ''
  return `resets ${localClock(reset, now)}${countdown}`
}

// A rate-limit window on the Limits line: how much is used (the bar), how much is left, and when it resets. When the
// 5-hour window's pace so far would use it up before then, the note says when instead, and the strip adds the reset
// time after it (Batch 52). The short notes drop "about", "at this pace", and the 5-hour countdown, so both windows stay
// on one row.
export function limitText(
  l: ToolkitLimit,
  now: number,
  isShort = false,
): { used: number; left: string; note: string; isPace: boolean } {
  const reset = l.resetsAt === undefined ? NaN : Date.parse(l.resetsAt)
  if (Number.isFinite(reset) && reset <= now) {
    return { used: 0, left: '100% left', note: resetText(l, now, isShort), isPace: false }
  }
  const used = Math.max(0, l.percentUsed)
  const left = `${Math.max(0, Math.round(100 - used))}% left`
  if (!Number.isFinite(reset)) return { used, left, note: '', isPace: false }
  if (l.kind === 'five_hour' && used > 0 && used < 100) {
    const start = reset - FIVE_HOURS
    const out = start + ((now - start) * 100) / used
    if (now - start >= PACE_AFTER_MS && out < reset) {
      const clock = localClock(out, now)
      return { used, left, note: isShort ? `runs out ${clock}` : `runs out about ${clock} at this pace`, isPace: true }
    }
  }
  return { used, left, note: resetText(l, now, isShort), isPace: false }
}

export type StatusParts = {
  model: string | null
  name?: string | null
  effort: string | null
  takesEffort: boolean
  helpers: number
}

// The status row at the end of the gray hint line under the prompt: model · effort · helpers. The 5h and context bars
// moved to the strip above the prompt. A part not known yet is left out.
export function statusText(s: StatusParts): string {
  return [
    s.name ?? modelLabel(s.model),
    s.takesEffort ? effortLabel(s.effort) : undefined,
    s.helpers === 1 ? '1 helper working' : s.helpers > 1 ? `${s.helpers} helpers working` : undefined,
  ]
    .filter(Boolean)
    .join(' · ')
}

// The strip's figures from the engine's latest reading; one it doesn't have yet keeps the last.
async function noteUsage(
  $: EngineInterface,
  u: { context: { tokens?: number; percent?: number; window: number }; rateLimits: ToolkitLimit[]; cost?: { usd: number } },
) {
  try {
    await update($, usageA, old => ({
      costUsd: u.cost?.usd ?? old?.costUsd ?? null,
      contextTokens: u.context.tokens ?? old?.contextTokens ?? null,
      contextPercent: u.context.percent ?? old?.contextPercent ?? null,
      contextWindow: u.context.window,
      limits: u.rateLimits.map(l => ({ kind: l.kind, percentUsed: l.percentUsed, resetsAt: l.resetsAt })),
    }))
    const now = await $.clock.now()
    await update($, nowA, old => Math.max(old, now))
  } catch {}
}

// This session's tokens as Today's report counts them: new ones in and out, helpers included, cache re-reads left out.
// Work the report hasn't counted yet adds in: the main loop's request in progress (unless it was just counted) and
// helpers still working, so the strip doesn't dip when one finishes. Resolves to the total, or null.
async function countSessionTokens($: EngineInterface, isTurnCounted = false): Promise<number | null> {
  try {
    const id = await $.session.id()
    let tokens = 0
    for (const k of (await $.store.keys()).filter(k => k.startsWith('day:') && k.endsWith(`:${id}`))) {
      const d = (await $.store.get(k)) as Partial<ReportDay> | undefined
      tokens += (d?.tokensIn ?? 0) + (d?.tokensOut ?? 0)
    }
    if (!isTurnCounted) tokens += (await read($, runA))?.mainTokens ?? 0
    tokens += ((await read($, agentsA)) ?? []).filter(isWorking).reduce((n, a) => n + a.tokens, 0)
    await update($, sessionTokensA, () => tokens)
    return tokens
  } catch {
    return null
  }
}

// New tokens from one of Claude's or a helper's requests count into the strip right away; the main loop's also wait
// in the run until the report counts its request. The ones written (`out`) count into this turn's "out".
async function addTokens($: EngineInterface, tokens: number, isMain: boolean, out: number) {
  if (tokens <= 0) return
  try {
    await update($, sessionTokensA, old => (old ?? 0) + tokens)
    await update($, runA, r =>
      r == null
        ? null
        : { ...r, ...(isMain ? { mainTokens: (r.mainTokens ?? 0) + tokens } : {}), outTokens: (r.outTokens ?? 0) + out },
    )
  } catch {}
}

// A helper's run that just started may not be listed yet, and one that just ended may still be.
async function countHelpers($: EngineInterface, change: { started?: string; ended?: string } = {}) {
  try {
    const ids = new Set((await $.agent.list()).filter(a => ACTIVE.includes(a.status)).map(a => a.id))
    if (change.started !== undefined) ids.add(change.started)
    if (change.ended !== undefined) ids.delete(change.ended)
    await update($, helpersA, () => ids.size)
  } catch {}
}

export function duration(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  if (h > 0) return `${h}h ${m}m`
  if (m > 0) return `${m}m ${s % 60}s`
  return `${s}s`
}

// Plain words for what Claude is doing right now, for the "Now:" line.
export function doing(tool: string, input: Record<string, unknown> = {}): string {
  const file = typeof input.file_path === 'string' ? input.file_path.split(/[\\/]/).pop() : undefined
  const about = typeof input.description === 'string' && input.description ? input.description : undefined
  if (tool === 'Bash' || tool === 'PowerShell') return about ? `running a command: ${about}` : 'running a command'
  if (tool === 'Read') return file ? `reading ${file}` : 'reading a file'
  if (tool === 'Edit' || tool === 'Write' || tool === 'NotebookEdit') return file ? `editing ${file}` : 'editing a file'
  if (tool === 'Grep' || tool === 'Glob') return 'searching files'
  if (tool === 'WebSearch' || tool === 'WebFetch') return 'looking on the web'
  if (tool === 'Agent') return about ? `starting a helper: ${about}` : 'starting a helper'
  if (tool === 'AskUserQuestion') return 'waiting for your answer'
  if (tool === 'Skill') return 'loading a skill'
  if (tool === 'TodoWrite' || tool === 'TaskCreate' || tool === 'TaskUpdate') return 'updating the checklist'
  if (tool.startsWith('mcp__')) return `using ${tool.split('__')[1] ?? tool}`
  return `using ${tool}`
}

const isTodoStatus = (s: unknown): s is ToolkitTodo['status'] =>
  s === 'pending' || s === 'in_progress' || s === 'completed'

// An item that turns in progress starts its clock; one already in progress keeps it. One that turns done notes when,
// for the finish estimate; one already done keeps that.
function withClock(t: ToolkitTodo, before: ToolkitTodo | undefined, now: number): ToolkitTodo {
  const { startedAt: _, doneAt: __, ...rest } = t
  if (t.status === 'completed') {
    return { ...rest, doneAt: before?.status === 'completed' && before.doneAt !== undefined ? before.doneAt : now }
  }
  if (t.status !== 'in_progress') return rest
  return { ...rest, startedAt: before?.status === 'in_progress' && before.startedAt !== undefined ? before.startedAt : now }
}

// The checklist after one of Claude's to-do tools ran: TodoWrite sends the whole list, TaskCreate and TaskUpdate one item.
export function nextTodos(
  old: readonly ToolkitTodo[],
  tool: string,
  input: Record<string, unknown>,
  result: unknown,
  now: number,
): ToolkitTodo[] {
  if (tool === 'TodoWrite' && Array.isArray(input.todos)) {
    return input.todos.flatMap((raw: Record<string, unknown>) => {
      if (typeof raw.content !== 'string' || !isTodoStatus(raw.status)) return []
      const activeForm = typeof raw.activeForm === 'string' && raw.activeForm ? raw.activeForm : raw.content
      const item = { content: raw.content, activeForm, status: raw.status }
      return [withClock(item, old.find(o => o.content === raw.content), now)]
    })
  }
  if (tool === 'TaskCreate' && typeof input.subject === 'string') {
    const id = (result as { task?: { id?: unknown } } | undefined)?.task?.id
    if (typeof id !== 'string') return [...old]
    const activeForm = typeof input.activeForm === 'string' && input.activeForm ? input.activeForm : input.subject
    return [...old, { id, content: input.subject, activeForm, status: 'pending' }]
  }
  if (tool === 'TaskUpdate' && typeof input.taskId === 'string') {
    if (input.status === 'deleted') return old.filter(o => o.id !== input.taskId)
    return old.map(o => {
      if (o.id !== input.taskId) return o
      const item = {
        ...o,
        content: typeof input.subject === 'string' ? input.subject : o.content,
        activeForm: typeof input.activeForm === 'string' && input.activeForm ? input.activeForm : o.activeForm,
        status: isTodoStatus(input.status) ? input.status : o.status,
      }
      return withClock(item, o, now)
    })
  }
  return [...old]
}

export function doneText(d: ToolkitDone): string {
  const word = d.isAborted ? '■ Stopped' : d.completed < d.total ? '◆ Waiting on you' : '✓ All done'
  const steps = d.total > 0 ? `${d.completed} of ${d.total} steps` : undefined
  return [word, `took ${duration(d.tookMs)}`, steps].filter(Boolean).join(' · ')
}

// A clock that ticks in the work view, with seconds kept two wide so it doesn't jump: 45s, 4m 05s, 1h 02m.
export function ticking(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000))
  const pad = (n: number) => String(n).padStart(2, '0')
  if (s >= 3600) return `${Math.floor(s / 3600)}h ${pad(Math.floor((s % 3600) / 60))}m`
  if (s >= 60) return `${Math.floor(s / 60)}m ${pad(s % 60)}s`
  return `${s}s`
}

// Minutes and seconds, as a running shell or a helper shows them: 0:41, 12:05.
export const minSec = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

// How long a finished shell took: 0.4s, 18s, 1:05.
export function shellTime(ms: number): string {
  const s = Math.max(0, ms) / 1000
  if (s < 10) return `${s.toFixed(1)}s`
  if (s < 60) return `${Math.round(s)}s`
  return minSec(ms)
}

// The exit code a failed command's error names ("Exit code 2"), if it names one.
export function exitCodeOf(text: string): number | undefined {
  const m = /exit code:?\s*(-?\d+)/i.exec(text)
  return m?.[1] === undefined ? undefined : Number(m[1])
}

// The shells the work view keeps: the newest SHELLS_SHOWN, plus older ones still running and the newest FAILED_KEPT
// older ones that failed, in the order they ran.
export function keptShells(shells: readonly ToolkitShell[]): ToolkitShell[] {
  const older = shells.slice(0, Math.max(0, shells.length - SHELLS_SHOWN))
  const failed = older.filter(s => s.status === 'failed').slice(-FAILED_KEPT)
  return [...older.filter(s => s.status === 'running' || failed.includes(s)), ...shells.slice(older.length)]
}

// How many rows a row of parts takes when each part that doesn't fit after the one before moves to a new line. A part
// wider than the room is cut, so it takes one row.
export function packRows(widths: readonly number[], gap: number, room: number): number {
  const fit = Math.max(1, room)
  let rows = 0
  let x = 0
  for (const w of widths.map(n => Math.min(n, fit))) {
    if (rows === 0 || x + gap + w > fit) {
      rows++
      x = w
    } else x += gap + w
  }
  return Math.max(1, rows)
}

// Which parts of the work view fit in so many rows: parts give way in the order named until the rest fit, then any that
// fit in the rows left over come back, the last to go first, but none without the part it sits under. A part not named
// never gives way.
export function fitParts(
  rows: number,
  parts: readonly { key: string; rows: number; under?: string }[],
  order: readonly string[],
): Set<string> {
  const kept = new Set(parts.map(p => p.key))
  let total = parts.reduce((n, p) => n + p.rows, 0)
  for (const key of order) {
    if (total <= rows) break
    const p = parts.find(x => x.key === key)
    if (p !== undefined && kept.delete(key)) total -= p.rows
  }
  for (const key of [...order].reverse()) {
    const p = parts.find(x => x.key === key)
    if (p === undefined || kept.has(key) || total + p.rows > rows) continue
    if (p.under !== undefined && !kept.has(p.under)) continue
    kept.add(key)
    total += p.rows
  }
  return kept
}

// Cells per step in the Steps bar: 3 each, fewer for a long list, never under 1.
export const stepCells = (steps: number) => Math.max(1, Math.min(3, Math.floor((STEPS_BAR + 1) / Math.max(1, steps)) - 1))

// When Claude should finish: the average step finished this turn, times the steps left, after the last one finished;
// never sooner than 30 seconds from now. Null until a step finishes this turn.
export function finishAt(todos: readonly ToolkitTodo[], startedAt: number, now: number): number | null {
  const finished = todos.filter(t => t.status === 'completed' && t.doneAt !== undefined && t.doneAt >= startedAt)
  if (finished.length === 0) return null
  const last = Math.max(...finished.map(t => t.doneAt ?? startedAt))
  const left = todos.filter(t => t.status !== 'completed').length
  return Math.max(last + ((last - startedAt) / finished.length) * left, now + 30_000)
}

export const leftText = (ms: number) => (ms < 60_000 ? 'under 1m left' : `${hoursMinutes(ms)} left`)

// From one local time to another, as "2:14 to 2:18 PM" when both share AM or PM on the same day.
export function spanText(from: number, to: number, now: number): string {
  const a = localClock(from, now)
  const b = localClock(to, now)
  const isShared = !is24Hour && a.endsWith(b.slice(-3)) && localDay(from) === localDay(to)
  return `${isShared ? a.slice(0, -3) : a} to ${b}`
}

// The work view's Done line: how the turn ended, when, how long it took, and the shells and helpers it folds in.
export function doneLine(d: ToolkitDone, now: number): { mark: string; color: string; text: string } {
  const mark = d.isAborted
    ? { mark: '■', color: 'warning', word: 'Stopped' }
    : d.completed < d.total
      ? { mark: '◆', color: 'claude', word: 'Waiting on you' }
      : { mark: '✓', color: 'success', word: undefined }
  const shells = d.shells ? `${plural(d.shells, 'shell')}${d.failed ? ` (${d.failed} failed)` : ''}` : undefined
  const text = [
    mark.word,
    d.startedAt !== undefined && d.endedAt !== undefined ? spanText(d.startedAt, d.endedAt, now) : undefined,
    `took ${ticking(d.tookMs)}`,
    d.completed < d.total ? `${d.completed} of ${d.total} steps` : undefined,
    shells,
    d.helpers ? plural(d.helpers, 'helper') : undefined,
  ]
    .filter(Boolean)
    .join(' · ')
  return { mark: mark.mark, color: mark.color, text }
}

// What a helper's line says it's doing: the latest action while it works, else how it ended.
export const helperDoing = (a: ToolkitAgent) =>
  isWorking(a) ? a.doing : a.status === 'done' ? 'finished' : a.status === 'stopped' ? 'stopped' : 'failed'

// The work view's order: each helper, then the helpers it started, one level deeper. A helper whose parent isn't in
// the list starts a family of its own.
export function nest(agents: readonly ToolkitAgent[]): { agent: ToolkitAgent; depth: number }[] {
  const out: { agent: ToolkitAgent; depth: number }[] = []
  const seen = new Set<string>()
  const add = (a: ToolkitAgent, depth: number) => {
    if (seen.has(a.id)) return
    seen.add(a.id)
    out.push({ agent: a, depth })
    for (const child of agents) if (child.parentId === a.id) add(child, depth + 1)
  }
  for (const a of agents) if (!agents.some(p => p.id === a.parentId)) add(a, 0)
  // Anything left (a loop of parents, which shouldn't happen) still gets a line.
  for (const a of agents) add(a, 0)
  return out
}

// Ticks once a second while Claude or a helper works, so the clocks move. While the band is being drawn, frames move
// it every FRAME_MS as well, so the shine sweeps and numbers count up; with nothing drawing it, the frames stop.
let ticker: Timer | null = null
let frames: Timer | null = null
let stripTimer: Timer | null = null
let lastDrawn = 0

const moveClock = ($: EngineInterface) =>
  void $.clock
    .now()
    .then(now => update($, nowA, () => now))
    .catch(() => {})

function startTicker($: EngineInterface) {
  if (ticker !== null) return
  ticker = $.clock.every(1000, () => moveClock($))
}

// Called as the band draws while something moves; the frames stop once the band hasn't drawn for a second.
function startFrames($: EngineInterface, now: number) {
  lastDrawn = now
  if (frames !== null) return
  try {
    frames = $.clock.every(FRAME_MS, () => {
      void $.clock
        .now()
        .then(async t => {
          if (t - lastDrawn > 1000) stopFrames()
          else await update($, nowA, () => t)
        })
        .catch(() => {})
    })
  } catch {}
}

function stopFrames() {
  frames?.cancel()
  frames = null
}

// Numbers count up and bars fill smoothly while the clock moves: each shown value eases from where it was toward its
// new one over TWEEN_MS. At rest a value shows as it is.
const tweens = new Map<string, { from: number; to: number; at: number }>()

function tweened(key: string, target: number, now: number, isMoving: boolean): number {
  const t = tweens.get(key)
  const eased = (x: { from: number; to: number; at: number }) => {
    const f = Math.min(1, Math.max(0, (now - x.at) / TWEEN_MS))
    return x.from + (x.to - x.from) * (1 - (1 - f) ** 3)
  }
  if (!isMoving || t === undefined) {
    tweens.set(key, { from: target, to: target, at: now })
    return target
  }
  if (t.to === target) return eased(t)
  const shown = eased(t)
  tweens.set(key, { from: shown, to: target, at: now })
  return shown
}

function stopTicker() {
  ticker?.cancel()
  ticker = null
  stopFrames()
}

async function setDoing($: EngineInterface, words: string) {
  const now = await $.clock.now()
  await update($, runA, r => (r == null ? null : r.doing === words ? r : { ...r, doing: words, doingSince: now }))
}

const isWorking = (a: ToolkitAgent) => a.status === 'working'
// New tokens in and out, without what Claude re-read from cache.
const newTokens = (u: TurnTokens | undefined) => (u ? u.input_tokens + u.cache_creation_input_tokens + u.output_tokens : 0)

// A helper that just started gets a line in the work view, under the helper that started it if one did.
async function startHelper($: EngineInterface, id: string, parentId: string | undefined, task: string, model: string) {
  try {
    const now = await $.clock.now()
    const line: ToolkitAgent = {
      id,
      ...(parentId === undefined ? {} : { parentId }),
      task,
      model: family(model),
      startedAt: now,
      status: 'working',
      doing: 'starting',
      tokens: 0,
      costUsd: 0,
    }
    helperSince.delete(id)
    await update($, agentsA, old => [...(old ?? []).filter(a => a.id !== id), line])
    await update($, nowA, () => now)
    startTicker($)
  } catch {}
}

let shellCount = 0

// A shell Claude starts gets a line in the work view, with the command on one line and the reason Claude gave.
async function startShell($: EngineInterface, input: Record<string, unknown>): Promise<string | null> {
  try {
    const now = await $.clock.now()
    const id = `${now}-${++shellCount}`
    const shell: ToolkitShell = {
      id,
      command: typeof input.command === 'string' ? input.command.replace(/\s+/g, ' ').trim().slice(0, COMMAND_KEPT) : '',
      why: typeof input.description === 'string' ? input.description : '',
      startedAt: now,
      status: 'running',
    }
    await update($, shellsA, old => keptShells([...(old ?? []), shell]))
    await update($, runA, r => (r == null ? null : { ...r, shells: (r.shells ?? 0) + 1 }))
    return id
  } catch {
    return null
  }
}

// A shell's line shows how it ended: worked, failed with the exit code its error names, or moved to the background.
async function endShell($: EngineInterface, id: string, result: { deny?: string; isError?: true; text?: string; result?: unknown }) {
  try {
    const now = await $.clock.now()
    const isFailed = result.deny !== undefined || result.isError === true
    const isBackground =
      !isFailed && typeof (result.result as { backgroundTaskId?: unknown } | undefined)?.backgroundTaskId === 'string'
    const code = isFailed ? exitCodeOf(result.deny ?? result.text ?? '') : undefined
    const status: ToolkitShell['status'] = isFailed ? 'failed' : isBackground ? 'background' : 'done'
    await update($, shellsA, old =>
      keptShells(
        (old ?? []).map(s => (s.id === id ? { ...s, endedAt: now, status, ...(code === undefined ? {} : { exitCode: code }) } : s)),
      ),
    )
    if (isFailed) await update($, runA, r => (r == null ? null : { ...r, failed: (r.failed ?? 0) + 1 }))
  } catch {}
}

async function updateAgent($: EngineInterface, id: string, change: (a: ToolkitAgent) => ToolkitAgent) {
  try {
    await update($, agentsA, old => (old ?? []).map(a => (a.id === id ? change(a) : a)))
  } catch {}
}

// When each helper sent more work after it finished started working again, so its time counts from there. One not
// listed counts from its line's start.
const helperSince = new Map<string, number>()

// A helper's working time, from when it last started to its end, into the session's Time row and today's report.
async function addHelperTime($: EngineInterface, a: ToolkitAgent, now: number) {
  const ms = Math.max(0, now - (helperSince.get(a.id) ?? a.startedAt))
  helperSince.delete(a.id)
  if (ms === 0) return
  try {
    await update($, timeA, t => ({ ...(t ?? NO_TIME), helperMs: (t ?? NO_TIME).helperMs + ms }))
  } catch {}
  await updateDay($, now, d => ({ ...d, helperMs: (d.helperMs ?? 0) + ms }))
}

// A helper's line shows how it ended; the clock stops once neither Claude nor a helper is working.
async function endAgent($: EngineInterface, id: string, reason: string, usage: TurnTokens | undefined) {
  try {
    const now = await $.clock.now()
    const status: ToolkitAgent['status'] = reason === 'answer' ? 'done' : reason === 'aborted' ? 'stopped' : 'failed'
    // A helper's own end and settleAgents can land together, so only the write that ends the line adds its time
    // (Batch 71).
    let ended: ToolkitAgent | undefined
    // A helper the person stopped stays stopped, whatever its own end says.
    await update($, agentsA, old => {
      ended = (old ?? []).find(a => a.id === id && isWorking(a))
      return (old ?? []).map(a =>
        a.id !== id
          ? a
          : {
              ...a,
              status: a.status === 'stopped' ? 'stopped' : status,
              doing: '',
              endedAt: now,
              tokens: Math.max(a.tokens, newTokens(usage)),
            },
      )
    })
    if (ended !== undefined) await addHelperTime($, ended, now)
    if (!((await read($, agentsA)) ?? []).some(isWorking) && (await read($, runA)) == null) stopTicker()
  } catch {}
}

let stopTimer: Timer | null = null

// ■ on a helper's line ends it on a second press within CLEAR_ARM_MS, through Claude Code's own TaskStop tool.
// Claude hears that the helper stopped, as when Claude stops one itself.
async function pressStop($: EngineInterface, id: string) {
  stopTimer?.cancel()
  stopTimer = null
  if ((await read($, stopArmedA)) !== id) {
    await update($, stopArmedA, () => id)
    stopTimer = $.clock.after(CLEAR_ARM_MS, () => void update($, stopArmedA, () => null))
    $.ui.toast('Press Stop again to stop this helper.')
    return
  }
  await update($, stopArmedA, () => null)
  try {
    const r = await $.tool.call({ tool: 'TaskStop', task_id: id })
    if (r.deny !== undefined || r.isError) {
      $.ui.toast(`Couldn't stop that helper: ${r.deny ?? r.text ?? 'Claude Code gave no reason.'}`)
      return
    }
    const task = ((await read($, agentsA)) ?? []).find(a => a.id === id)?.task
    await endAgent($, id, 'aborted', undefined)
    $.ui.toast(task === undefined ? 'Helper stopped.' : `Stopped "${task}".`)
  } catch {
    $.ui.toast("Couldn't stop that helper. Ask Claude to stop it.")
  }
}

// A line still working whose helper the engine lists as ended is marked ended, so a missed end can't keep it spinning.
async function settleAgents($: EngineInterface) {
  try {
    const agents = (await read($, agentsA)) ?? []
    if (!agents.some(isWorking)) return
    const listed = await $.agent.list()
    const now = await $.clock.now()
    const endedOf = (a: ToolkitAgent) => (isWorking(a) ? ENDED[listed.find(l => l.id === a.id)?.status ?? ''] : undefined)
    let ended: ToolkitAgent[] = []
    await update($, agentsA, old => {
      ended = (old ?? []).filter(a => endedOf(a) !== undefined)
      return (old ?? []).map(a => {
        const status = endedOf(a)
        return status !== undefined ? { ...a, status, doing: '', endedAt: now } : a
      })
    })
    for (const a of ended) await addHelperTime($, a, now)
  } catch {}
}

// The person's next message starts the work view over: the shells go, and so do the helpers that finished.
async function clearWork($: EngineInterface) {
  try {
    await settleAgents($)
    await update($, agentsA, old => ((old ?? []).some(a => !isWorking(a)) ? (old ?? []).filter(isWorking) : (old ?? [])))
    await update($, shellsA, old => ((old ?? []).length > 0 ? [] : (old ?? [])))
  } catch {}
}

async function setCleanView($: EngineInterface, value: boolean) {
  await update($, cleanViewA, () => value)
  try {
    await $.store.set('cleanView', value)
  } catch {}
}

async function setHelperMode($: EngineInterface, value: ToolkitHelperMode) {
  await update($, helperModeA, () => value)
  try {
    await $.store.set('helperMode', value)
  } catch {}
}

// Reads Claude Code's always-on Remote Control setting for the Settings row. The row shows only where this build has
// the setting and the command and no policy locks the setting; elsewhere it's null and the row hides.
async function noteRemote($: EngineInterface) {
  try {
    const row = (await $.config.list()).find(r => r.key === REMOTE_ROW)
    const hasCommand = (await $.command.list()).some(c => c.name === REMOTE_COMMAND)
    const value = row === undefined || row.isLocked || !hasCommand ? null : row.value === 'true'
    await update($, remoteA, () => value)
  } catch {}
}

// On sets the always-on setting and connects this tab too, since the setting only takes hold in tabs that start after
// it. Off sets the setting; a connected tab stays connected until it closes.
async function setRemote($: EngineInterface, value: boolean) {
  try {
    const set = await $.config.set({ key: REMOTE_ROW, value: value ? 'true' : 'false' })
    if (set.deny !== undefined) {
      $.ui.toast(`Couldn't change Remote Control: ${set.deny}`)
      return
    }
    await update($, remoteA, () => value)
  } catch {
    $.ui.toast("Couldn't change Remote Control.")
    return
  }
  if (!value) {
    $.ui.toast('Remote Control is off for new tabs. Connected tabs stay connected until you close them.')
    return
  }
  try {
    await $.command.run({ command: REMOTE_COMMAND })
    $.ui.toast('Remote Control is on for every new tab, and for this one.')
  } catch {
    $.ui.toast("Remote Control is on for every new tab. This tab couldn't connect; restart it to connect it.")
  }
}

export function short(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`
  if (n >= 1_000) return `${Math.round(n / 1_000)}K`
  return `${Math.round(n)}`
}

const money = (usd: number) => `$${Math.max(0, usd).toFixed(2)}`
// A report's dollars: cents under $100, else whole dollars with commas, such as $4,965.
export const dollars = (usd: number) =>
  usd < 99.995 ? money(usd) : `$${String(Math.round(usd)).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`
const plural =(n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

// The date of a moment in this computer's time zone, as YYYY-MM-DD (Batch 63).
export function localDay(ms: number): string {
  return asLocal(ms).toISOString().slice(0, 10)
}

// A moment in this computer's time zone as "October 18, 1:32 PM".
export function localWhen(ms: number): string {
  const d = asLocal(ms)
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${timeOfDay(d, true)}`
}

const noonOf = (day: string) => new Date(`${day}T12:00:00Z`)
const addDays = (day: string, n: number) => new Date(noonOf(day).getTime() + n * 86_400_000).toISOString().slice(0, 10)

// The first day a tab covers: today, this week from Monday, this month, this year, or everything.
export function periodStart(tab: ReportTab, today: string): string {
  if (tab === 'today') return today
  if (tab === 'week') return addDays(today, -((noonOf(today).getUTCDay() + 6) % 7))
  if (tab === 'month') return `${today.slice(0, 8)}01`
  if (tab === 'year') return `${today.slice(0, 5)}01-01`
  return '0000-01-01'
}

// How the report's cost line names each tab's period.
const PERIOD_WORDS: Record<ReportTab, string> = {
  today: 'today',
  week: 'this week',
  month: 'this month',
  year: 'this year',
  all: 'all time',
}

// A day as "Sep 13".
export const shortDay = (day: string) => `${MONTHS[noonOf(day).getUTCMonth()]?.slice(0, 3)} ${noonOf(day).getUTCDate()}`

function periodTitle(tab: ReportTab, today: string, from: string): string {
  const d = noonOf(today)
  const monthDay = (day: string) => `${MONTHS[noonOf(day).getUTCMonth()]} ${noonOf(day).getUTCDate()}`
  if (tab === 'today') return `${WEEKDAYS[d.getUTCDay()]}, ${monthDay(today)}`
  if (tab === 'week') return `week of ${monthDay(from)}`
  if (tab === 'month') return `${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`
  if (tab === 'year') return `${d.getUTCFullYear()}`
  return 'all time'
}

function kindOfTool(tool: string): string | null {
  if (tool === 'Edit' || tool === 'Write' || tool === 'NotebookEdit') return 'build'
  if (tool === 'Bash' || tool === 'PowerShell') return 'run'
  if (tool.startsWith('mcp__claude-in-chrome__') || tool.includes('Claude_Browser')) return 'browser'
  if (tool === 'Read' || tool === 'Grep' || tool === 'Glob' || tool === 'WebSearch' || tool === 'WebFetch') return 'research'
  if (tool === 'Agent') return 'helpers'
  return null
}

// A request's type of work, judged from the tools it used: Building when it changed files (Claude reads before it
// edits, so reads outnumber edits), else the kind it used most; with none, planning and talk.
export function workType(tools: readonly string[]): string {
  const counts = new Map<string, number>()
  for (const t of tools) {
    const kind = kindOfTool(t)
    if (kind !== null) counts.set(kind, (counts.get(kind) ?? 0) + 1)
  }
  if (counts.has('build')) return 'build'
  let best = 'talk'
  let most = 0
  for (const w of WORK_TYPES) {
    const n = counts.get(w.key) ?? 0
    if (n > most) {
      best = w.key
      most = n
    }
  }
  return best
}

const emptyDay = (): ReportDay => ({
  sessions: [],
  requests: 0,
  ms: 0,
  types: {},
  tokensIn: 0,
  tokensCached: 0,
  tokensOut: 0,
  costUsd: 0,
  ownCalls: 0,
  ownTokens: 0,
})

// Each session keeps its own record per day (`day:YYYY-MM-DD:<session>`), so two tabs finishing at once can't
// overwrite each other's counts. A new record splits its cost by type of work from the start.
async function updateDay($: EngineInterface, now: number, change: (d: ReportDay, session: string) => ReportDay) {
  try {
    let session = 'unknown'
    try {
      session = await $.session.id()
    } catch {}
    const key = `day:${localDay(now)}:${session}`
    const old = (await $.store.get(key)) as Partial<ReportDay> | undefined
    await $.store.set(key, change(old === undefined ? { ...emptyDay(), hasTypeCost: true } : { ...emptyDay(), ...old }, session))
  } catch {}
}

// Adds cost to one type of work, which may have no request of its own that day (a helper that ends after midnight).
const withTypeCost = (types: ReportDay['types'], type: string, usd: number): ReportDay['types'] =>
  usd > 0
    ? { ...types, [type]: { requests: 0, ms: 0, ...types[type], costUsd: (types[type]?.costUsd ?? 0) + usd } }
    : types

// The type of work the last finished request was, for a helper that ends after it.
let lastType = 'helpers'

// What the session has spent since it was last counted into the report: Claude's requests, helper agents (also those
// that finish after Claude's reply), and anything in between. /clear starts the session's cost over.
async function spentSinceCounted($: EngineInterface): Promise<number> {
  try {
    const u = await $.session.usage()
    if (u.cost === undefined) return 0
    const usd = u.cost.usd
    let spent = 0
    await update($, costSeenA, old => {
      const seen = old === null ? usd : old.since === u.startedAt ? old.usd : 0
      spent = Math.max(0, usd - seen)
      return { usd: Math.max(seen, usd), since: u.startedAt }
    })
    return spent
  } catch {
    return 0
  }
}

// The estimate check's record of this session: Claude Code's own cost so far. A later session checks it.
async function noteSessionCost($: EngineInterface) {
  try {
    const u = await $.session.usage()
    if (u.cost === undefined || u.cost.usd <= 0) return
    const record: SessionCostCheck = { claudeUsd: u.cost.usd, since: u.startedAt, at: await $.clock.now() }
    await $.store.set(`costCheck:${await $.session.id()}`, record)
  } catch {}
}

// Counts a finished helper agent's tokens into today's report. Its time falls inside the request that started it,
// and its cost goes to that request's type of work: the one judged so far, or the last one if it has finished.
async function recordHelper($: EngineInterface, usage: TurnTokens | undefined) {
  try {
    const now = await $.clock.now()
    const run = await read($, runA)
    const type = run == null ? lastType : workType(run.tools)
    const spent = await spentSinceCounted($)
    await noteSessionCost($)
    await updateDay($, now, d => ({
      ...d,
      types: withTypeCost(d.types, type, spent),
      tokensIn: d.tokensIn + (usage ? usage.input_tokens + usage.cache_creation_input_tokens : 0),
      tokensCached: d.tokensCached + (usage?.cache_read_input_tokens ?? 0),
      tokensOut: d.tokensOut + (usage?.output_tokens ?? 0),
      costUsd: d.costUsd + spent,
    }))
  } catch {}
}

// Counts one finished request of the main loop into today's report. Tokens in are the new ones; the conversation
// Claude re-reads from cache at every step is kept apart. Time spent waiting on the person's answers isn't work.
async function recordTurn($: EngineInterface, durationMs: number, usage: TurnTokens | undefined, run: ToolkitRun | null) {
  try {
    const now = await $.clock.now()
    const type = workType(run?.tools ?? [])
    lastType = type
    const spent = await spentSinceCounted($)
    await noteSessionCost($)
    const waited = Math.min(durationMs, run?.waitMs ?? 0)
    const ms = durationMs - waited
    await updateDay($, now, (d, session) => ({
      ...d,
      sessions: d.sessions.includes(session) ? d.sessions : [...d.sessions, session],
      requests: d.requests + 1,
      ms: d.ms + ms,
      types: withTypeCost(
        {
          ...d.types,
          [type]: { ...d.types[type], requests: (d.types[type]?.requests ?? 0) + 1, ms: (d.types[type]?.ms ?? 0) + ms },
        },
        type,
        spent,
      ),
      tokensIn: d.tokensIn + (usage ? usage.input_tokens + usage.cache_creation_input_tokens : 0),
      tokensCached: d.tokensCached + (usage?.cache_read_input_tokens ?? 0),
      tokensOut: d.tokensOut + (usage?.output_tokens ?? 0),
      costUsd: d.costUsd + spent,
      ...(waited > 0 ? { waitMs: (d.waitMs ?? 0) + waited } : {}),
    }))
  } catch {}
}

type TurnTokens = {
  input_tokens: number
  output_tokens: number
  cache_read_input_tokens: number
  cache_creation_input_tokens: number
}

// A request's cost at API prices, from its model and tokens; null for a model with no price.
export function estimatedCost(
  model: string,
  t: { uncached: number; writes5m: number; writes1h: number; cached: number; out: number },
): number | null {
  if (t.uncached + t.writes5m + t.writes1h + t.cached + t.out === 0) return 0
  const key = Object.keys(PRICES)
    .filter(k => model.startsWith(k))
    .sort((a, b) => b.length - a.length)[0]
  const p = key === undefined ? undefined : PRICES[key]
  if (p === undefined) return null
  return (t.uncached * p[0] + t.out * p[1] + t.writes5m * p[2] + t.writes1h * p[3] + t.cached * p[4]) / 1_000_000
}

// One line of the backfill script: a request, or from version 4 on a helper agent's tokens (a `helper` line, whose
// time falls inside the request that started it). `cost` is absent on lines from before version 3, which carry no
// model, and null for a model with no price.
type PastLine = {
  isHelper: boolean
  at: number
  session: string
  tools: string[]
  took: number
  waited: number
  tokensIn: number
  tokensCached: number
  tokensOut: number
  cost?: number | null
}

function pastLine(line: string): PastLine | null {
  const fields = line.replace(/\r$/, '').split('\t')
  const isHelper = fields[0] === 'helper'
  const [ts, session, tools, took, tokensIn, tokensCached, tokensOut, model, uncached, writes5m, writes1h, waited] =
    isHelper ? [fields[1], fields[2], '', '0', ...fields.slice(3)] : fields
  const at = Date.parse(ts ?? '')
  if (!session || Number.isNaN(at)) return null
  return {
    isHelper,
    at,
    session,
    tools: tools ? tools.split(',') : [],
    took: Number(took) || 0,
    waited: Number(waited) || 0,
    tokensIn: Number(tokensIn) || 0,
    tokensCached: Number(tokensCached) || 0,
    tokensOut: Number(tokensOut) || 0,
    cost:
      model === undefined
        ? undefined
        : estimatedCost(model, {
            uncached: Number(uncached) || 0,
            writes5m: Number(writes5m) || 0,
            writes1h: Number(writes1h) || 0,
            cached: Number(tokensCached) || 0,
            out: Number(tokensOut) || 0,
          }),
  }
}

// The backfill script's lines, each with its type of work. A helper takes the type of the request in its session that
// started last before it, or Working with helpers when none did.
export function typedLines(text: string): (PastLine & { type: string })[] {
  const lines = text
    .split('\n')
    .map(pastLine)
    .filter((p): p is PastLine => p !== null)
  const starts = new Map<string, { at: number; type: string }[]>()
  for (const p of lines) {
    if (!p.isHelper) starts.set(p.session, [...(starts.get(p.session) ?? []), { at: p.at, type: workType(p.tools) }])
  }
  for (const s of starts.values()) s.sort((a, b) => a.at - b.at)
  return lines.map(p => ({
    ...p,
    type: p.isHelper
      ? ([...(starts.get(p.session) ?? [])].reverse().find(s => s.at <= p.at)?.type ?? 'helpers')
      : workType(p.tools),
  }))
}

// Turns the backfill script's lines into totals per local day, for the requests made before live counting began.
// Lines from version 3 on add the model, the token split that prices them, and the time spent waiting on answers.
// Version 4 adds helper agents' tokens and cost. Each type of work keeps its share of the cost.
export function backfillDays(text: string, beforeMs: number): Record<string, ReportDay> {
  const days: Record<string, ReportDay> = {}
  for (const p of typedLines(text)) {
    if (p.at >= beforeMs) continue
    const d = (days[localDay(p.at)] ??= { ...emptyDay(), isBackfilled: true })
    if (!p.isHelper) {
      const type = p.type
      const wait = Math.min(p.took, p.waited)
      const ms = p.took - wait
      if (!d.sessions.includes(p.session)) d.sessions.push(p.session)
      d.requests += 1
      d.ms += ms
      d.types[type] = { ...d.types[type], requests: (d.types[type]?.requests ?? 0) + 1, ms: (d.types[type]?.ms ?? 0) + ms }
      if (wait > 0) d.waitMs = (d.waitMs ?? 0) + wait
    }
    if (p.cost) d.types = withTypeCost(d.types, p.type, p.cost)
    d.tokensIn += p.tokensIn
    d.tokensCached += p.tokensCached
    d.tokensOut += p.tokensOut
    if (p.cost !== undefined) {
      d.costUsd += p.cost ?? 0
      d.isCostEstimated = d.isCostEstimated !== false && p.cost !== null
    }
  }
  return days
}

// The estimate check: each session's cost estimated from its session files, helpers included, counting only the
// work between the start of Claude Code's own count and the moment it was taken. Null where a model has no price.
export function sessionEstimates(
  text: string,
  windows: Record<string, { since: number; at: number }>,
): Record<string, number | null> {
  const estimates: Record<string, number | null> = {}
  for (const line of text.split('\n')) {
    const p = pastLine(line)
    const w = p === null ? undefined : windows[p.session]
    if (p === null || w === undefined || p.at < w.since || p.at > w.at) continue
    const old = estimates[p.session]
    estimates[p.session] = old === null || p.cost == null ? null : (old ?? 0) + p.cost
  }
  return estimates
}

export function checkText(c: ToolkitCheck): string {
  const apart = Math.round(((c.estimateUsd - c.claudeUsd) / c.claudeUsd) * 100)
  const gap = apart === 0 ? 'they match' : `${Math.abs(apart)}% ${apart < 0 ? 'lower' : 'higher'}`
  return `Estimate check: ${plural(c.sessions, 'past session')} · Claude Code ${money(c.claudeUsd)} · estimate ${money(c.estimateUsd)} (${gap}).`
}

// Whether a script read everything it should have. backfill.ps1 names a file it couldn't read in its error text, then goes
// on without it and ends with 0, so any error text there counts as a failure. backfill.pl ends with an error instead, and
// Perl warns of harmless things on its own, such as a language setting the computer doesn't have.
const readAll = (command: readonly string[], code: number | null, errors: string) =>
  code === 0 && (command[0] === PERL || errors.trim() === '')

// Every line the script prints since a time; undefined where it can't run or read it all. After a failure it waits a day,
// since a file that can never be read would otherwise have every session read the whole year again (Batch 65).
async function pastText($: EngineInterface, sinceMs: number): Promise<string | undefined> {
  const command = await pastCommand($, sinceMs)
  if (command === undefined) return undefined
  const now = await $.clock.now()
  const failedAt = await $.store.get('pastFailedAt')
  // A time still to come means the clock was set back, so it doesn't hold anything up.
  if (typeof failedAt === 'number' && failedAt <= now && now - failedAt < PAST_RETRY_MS) return undefined
  const text = await readPast($, command).catch(() => undefined)
  // With no session folder, as on a new computer, there's nothing to read, so that's no failure.
  const hasFailed = text === undefined && (await $.fs.exists(`${await homeOf($)}/.claude/projects`).catch(() => true))
  if (hasFailed) await $.store.set('pastFailedAt', now)
  else await $.store.delete('pastFailedAt')
  return text
}

// What the command prints; undefined where it didn't read it all. `$.process.run` passes on only the first 4 MiB a
// program prints. Where that cuts the lines off, the same command runs again as a stream, which passes on all of it
// (Batch 65). It's always one run over every session: a helper's file can repeat a reply from another session's, and only
// a run that reads both counts it once.
async function readPast($: EngineInterface, command: string[]): Promise<string | undefined> {
  const r = await $.process.run(command, { timeoutMs: 600_000 })
  if (!readAll(command, r.exitCode, r.stderr)) return undefined
  if (!r.isStdoutTruncated) return r.stdout
  const stream = $.process.spawn({ argv: command })
  const said = { stdout: '', stderr: '' }
  for (;;) {
    const piece = await stream.next()
    if (piece.done) return readAll(command, piece.value.code, said.stderr) ? said.stdout : undefined
    said[piece.value.stream] += piece.value.text
  }
}

// Once per BACKFILL_VERSION: the past year of session files fills in everything before live counting began, as one
// `day:YYYY-MM-DD:past` record per day. It replaces that day's earlier record, once the whole year is read; until then
// they all stay. A day keeps its record too where the files no longer have every session the record names, so cleaned-up
// files never shrink it. The first builds named a day's record `day:YYYY-MM-DD`; a day that has one gets its new count
// under that name, and the report leaves out its `:past` record. So each day changes in one save, nothing is ever
// deleted, and no failure can leave a day counted twice or not at all. It leaves live records, one per session, alone.
async function backfill($: EngineInterface) {
  try {
    const now = await $.clock.now()
    const liveSince = Number(await $.store.get('liveSince')) || now
    const text = await pastText($, now - 366 * 86_400_000)
    if (text === undefined) return
    for (const [day, d] of Object.entries(backfillDays(text, liveSince))) {
      const whole = `day:${day}`
      const key = (await $.store.get(whole)) === undefined ? `${whole}:past` : whole
      const old = (await $.store.get(key)) as Partial<ReportDay> | undefined
      if (old?.sessions?.some(s => !d.sessions.includes(s))) continue
      await $.store.set(key, { ...d, hasTypeCost: true })
    }
    await $.store.set('backfilledAt', now)
    await $.store.set('backfillVersion', BACKFILL_VERSION)
    await splitPastCosts($, text)
  } catch {}
}

// A record's cost split by type of work: by each type's share of the cost estimated from the session files, or by
// each type's share of the time (or requests) where the files don't cover it. Cost with no type to go to goes to
// Working with helpers, so the types always add up to the record's cost.
export function splitCost(d: ReportDay, estimate: Record<string, number> | undefined): ReportDay {
  const isByTime = Object.values(estimate ?? {}).reduce((n, x) => n + x, 0) <= 0
  const weights: Record<string, number> = isByTime
    ? Object.fromEntries(Object.entries(d.types).map(([t, v]) => [t, d.ms > 0 ? v.ms : v.requests]))
    : (estimate ?? {})
  const total = Object.values(weights).reduce((n, x) => n + x, 0)
  let types: ReportDay['types'] = Object.fromEntries(Object.entries(d.types).map(([t, v]) => [t, { requests: v.requests, ms: v.ms }]))
  if (total > 0) for (const [t, w] of Object.entries(weights)) types = withTypeCost(types, t, (d.costUsd * w) / total)
  else types = withTypeCost(types, 'helpers', d.costUsd)
  return { ...d, types, hasTypeCost: true, ...(isByTime && d.costUsd > 0 ? { isTypeCostByTime: true } : {}) }
}

// Once, for records kept before cost was split by type of work: each gets its split from the session files. The
// script's lines come from the backfill when it just ran.
async function splitPastCosts($: EngineInterface, text?: string) {
  try {
    const isDue = async (k: string) => {
      const d = (await $.store.get(k)) as Partial<ReportDay> | undefined
      return d !== undefined && d.hasTypeCost !== true ? { ...emptyDay(), ...d } : null
    }
    const due: string[] = []
    for (const k of await $.store.keys()) {
      if (/^day:\d{4}-\d{2}-\d{2}:/.test(k) && (await isDue(k)) !== null) due.push(k)
    }
    const now = await $.clock.now()
    if (due.length === 0) return void (await $.store.set('typeCostSplit', now))
    let lines = text
    if (lines === undefined) {
      // Another tab that started at the same time may be splitting already.
      if (now - (Number(await $.store.get('typeCostSplitStarted')) || 0) < SPLIT_WAIT_MS) return
      await $.store.set('typeCostSplitStarted', now)
      lines = await pastText($, now - 366 * 86_400_000)
      if (lines === undefined) return
    }
    // The estimate per record, as the records are kept: before live counting began, one per day; after, one per
    // session per day.
    const liveSince = Number(await $.store.get('liveSince')) || Infinity
    const estimates = new Map<string, Record<string, number>>()
    for (const p of typedLines(lines)) {
      if (!p.cost) continue
      const key = `day:${localDay(p.at)}:${p.at < liveSince ? 'past' : p.session}`
      const e = estimates.get(key) ?? {}
      e[p.type] = (e[p.type] ?? 0) + p.cost
      estimates.set(key, e)
    }
    // Read again, since the script takes a while and this session may have counted more in the meantime.
    for (const k of due) {
      const d = await isDue(k)
      if (d !== null) await $.store.set(k, splitCost(d, estimates.get(k)))
    }
    await $.store.set('typeCostSplit', now)
  } catch {}
}

// At session start: each earlier session not checked yet gets the toolkit's estimate for the same span, read from its
// session files by the backfill script. The newest CHECKS_KEPT checked sessions are kept.
async function checkEstimates($: EngineInterface) {
  try {
    const current = await $.session.id()
    const checks: Record<string, SessionCostCheck> = {}
    for (const k of await $.store.keys()) {
      const c = k.startsWith('costCheck:') ? ((await $.store.get(k)) as SessionCostCheck | undefined) : undefined
      if (c) checks[k.slice('costCheck:'.length)] = c
    }
    const due = Object.keys(checks).filter(s => s !== current && checks[s]?.estimateUsd === undefined)
    const since = Math.min(...due.map(s => checks[s]?.since ?? 0)) - 86_400_000
    const command = due.length > 0 ? await pastCommand($, since, due) : undefined
    let isRead = due.length === 0
    if (command !== undefined) {
      const r = await $.process.run(command, { timeoutMs: 120_000 }).catch(() => undefined)
      if (r !== undefined && readAll(command, r.exitCode, r.stderr) && !r.isStdoutTruncated) {
        isRead = true
        const estimates = sessionEstimates(r.stdout, checks)
        for (const s of due) {
          const c = checks[s]
          if (c) await $.store.set(`costCheck:${s}`, (checks[s] = { ...c, estimateUsd: estimates[s] ?? null }))
        }
      }
    }
    // Where their files can't be read, no session gets checked, so the newest are kept as they are.
    const checked = Object.keys(checks)
      .filter(s => !isRead || checks[s]?.estimateUsd !== undefined)
      .sort((a, b) => (checks[b]?.at ?? 0) - (checks[a]?.at ?? 0))
    for (const s of checked.slice(CHECKS_KEPT)) await $.store.delete(`costCheck:${s}`)
  } catch {}
}

async function showReport($: EngineInterface, tab: ReportTab) {
  try {
    const now = await $.clock.now()
    const today = localDay(now)
    const from = periodStart(tab, today)
    // Every day is read, for the all-time cost; the period's days are those from its first day through today.
    const dated: { day: string; d: ReportDay }[] = []
    const keys = (await $.store.keys()).filter(k => k.startsWith('day:'))
    for (const k of keys) {
      // A day with a record from the first builds has its past work there.
      if (k.endsWith(':past') && keys.includes(k.slice(0, 14))) continue
      const d = (await $.store.get(k)) as Partial<ReportDay> | undefined
      if (d) dated.push({ day: k.slice(4, 14), d: { ...emptyDay(), ...d } })
    }
    const inPeriod = dated.filter(x => x.day >= from && x.day <= today)
    const days = inPeriod.map(x => x.d)
    const sum = (f: (d: ReportDay) => number) => days.reduce((n, d) => n + f(d), 0)
    const types = WORK_TYPES.map(w => ({
      ...w,
      requests: sum(d => d.types[w.key]?.requests ?? 0),
      ms: sum(d => d.types[w.key]?.ms ?? 0),
      costUsd: sum(d => d.types[w.key]?.costUsd ?? 0),
    })).filter(t => t.requests > 0 || t.costUsd > 0)
    const isUncosted = (d: ReportDay) => d.isBackfilled === true && d.isCostEstimated !== true
    const counted = dated.filter(x => x.d.requests > 0 || x.d.costUsd > 0).map(x => x.day)
    const months = new Map<string, number>()
    if (tab === 'year' || tab === 'all') {
      for (const x of inPeriod) months.set(x.day.slice(0, 7), (months.get(x.day.slice(0, 7)) ?? 0) + x.d.costUsd)
    }
    const ms = sum(d => d.ms)
    types.sort((a, b) => (ms > 0 ? b.ms - a.ms : b.requests - a.requests))
    let fiveHour: number | null = null
    let week: number | null = null
    try {
      const limits = (await $.session.usage()).rateLimits
      fiveHour = fiveHourOf(limits)
      const w = limits.find(l => l.kind === 'seven_day')
      week = w ? Math.round(w.percentUsed) : null
    } catch {}
    // The estimate check covers the past sessions checked so far, whatever the tab.
    const checked: SessionCostCheck[] = []
    for (const k of await $.store.keys()) {
      const c = k.startsWith('costCheck:') ? ((await $.store.get(k)) as SessionCostCheck | undefined) : undefined
      if (typeof c?.estimateUsd === 'number') checked.push(c)
    }
    const check: ToolkitCheck | null =
      checked.length === 0
        ? null
        : {
            sessions: checked.length,
            claudeUsd: checked.reduce((n, c) => n + c.claudeUsd, 0),
            estimateUsd: checked.reduce((n, c) => n + (c.estimateUsd ?? 0), 0),
          }
    const report: ToolkitReport = {
      tab,
      title: periodTitle(tab, today, from),
      sessions: new Set(days.flatMap(d => d.sessions)).size,
      requests: sum(d => d.requests),
      ms,
      types,
      tokensIn: sum(d => d.tokensIn),
      tokensCached: sum(d => d.tokensCached),
      tokensOut: sum(d => d.tokensOut),
      costUsd: sum(d => d.costUsd),
      ownCalls: sum(d => d.ownCalls),
      ownTokens: sum(d => d.ownTokens),
      fiveHour,
      week,
      waitMs: sum(d => d.waitMs ?? 0),
      helperMs: sum(d => d.helperMs ?? 0),
      allCostUsd: dated.reduce((n, x) => n + x.d.costUsd, 0),
      allHasCost: !dated.some(x => isUncosted(x.d)),
      firstDay: counted.length === 0 ? null : counted.reduce((a, b) => (b < a ? b : a)),
      months: [...months.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([key, costUsd]) => ({ key, costUsd })),
      byTimeUsd: sum(d => (d.isTypeCostByTime === true ? d.costUsd : 0)),
      hasBackfill: days.some(d => d.isBackfilled === true),
      hasCost: !days.some(isUncosted),
      liveSince: Number(await $.store.get('liveSince')) || null,
      pastFailedAt:
        (await $.store.get('backfillVersion')) === BACKFILL_VERSION ? null : Number(await $.store.get('pastFailedAt')) || null,
      check,
    }
    await update($, reportA, () => report)
  } catch {}
}

async function openReport($: EngineInterface) {
  await showReport($, 'today')
  await $.ui.open({ id: REPORT_PANE, title: "Today's report", focus: true, closeOnEscape: true })
}

// Opens a Windows Terminal tab in this folder running a fresh Claude session, with an empty box. In a project folder,
// the tab takes the project's color and its background. It names the project's own entry in Windows Terminal's menu:
// left to itself, Terminal matches the command to the first entry that runs the same script, and the tab takes that
// project's background the next time Terminal reloads its settings. An id Terminal doesn't know does no harm.
// Where Terminal has the entry, the entry alone colors the tab, so a later press in the Color row recolors it. Where
// it doesn't, the color and background ride on the command, and that tab keeps them until it closes.
async function newTab($: EngineInterface) {
  if ((await read($, systemA)) === 'mac') return newMacTab($)
  const cwd = await $.session.cwd()
  const project = await read($, projectA)
  const found = PROJECT_COLORS.find(c => c.key === project?.color)
  let look: string[] = []
  if (found !== undefined && project != null) {
    const guid = profileGuid(project.dir)
    look = (await terminalHas($, guid))
      ? ['--profile', guid]
      : ['--profile', guid, '--tabColor', found.hex, '--colorScheme', schemeName(found.label)]
  }
  try {
    await $.process.run(['wt.exe', '-w', '0', 'new-tab', '-d', cwd, ...look, ...POWERSHELL, `${$.plugin.root}/scripts/new-tab.ps1`])
  } catch (error) {
    // It didn't start. Where that's because the PC has no Windows Terminal, say so (Batch 62).
    const isThere = await $.process.run(['where.exe', 'wt.exe']).then(r => r.exitCode === 0, () => true)
    if (isThere) throw error
    $.ui.toast(NO_TERMINAL)
  }
}

// Text as one word for the shell: in single quotes, with each quote inside it closed, escaped, and opened again.
const shellWord = (text: string) => `'${text.replace(/'/g, `'\\''`)}'`

// A "#RRGGBB" color as AppleScript counts it: red, green, and blue from 0 to 65535.
const macColor = (hex: string) => [1, 3, 5].map(i => String(parseInt(hex.slice(i, i + 2), 16) * 257))

// A press while one is still opening does nothing: the Mac may be asking the person, and a second would open two.
let isMacTabOpening = false

async function newMacTab($: EngineInterface) {
  if (isMacTabOpening) return
  isMacTabOpening = true
  try {
    await openMacTab($)
  } finally {
    isMacTabOpening = false
  }
}

// New tab on a Mac (Batch 66): a window in Apple's Terminal or a tab in iTerm2, through a script that types the command
// into it, so it finds claude the way the person's own tabs do. In another terminal, or where the script fails (the
// person said no when the Mac asked), the command goes on the clipboard instead.
async function openMacTab($: EngineInterface) {
  const cwd = await $.session.cwd()
  // Typed into a terminal, a control character in a folder's name would act as a key press.
  if (/\p{Cc}/u.test(cwd)) throw new Error("the folder's name has a control character")
  const go = `cd ${shellWord(cwd)} && `
  const script = MAC_TAB_SCRIPTS[(await read($, macTerminalA)) ?? 'other']
  if (script !== undefined) {
    const project = await read($, projectA)
    const bg = PROJECT_COLORS.find(c => c.key === project?.color)?.bg
    // The window or tab keeps the project's name, so Claude Code leaves its title alone, as new-tab.ps1 has it do.
    const argv = [
      MAC_OSASCRIPT,
      `${$.plugin.root}/scripts/${script}`,
      `${go}CLAUDE_CODE_DISABLE_TERMINAL_TITLE=1 claude`,
      project?.name ?? projectName(cwd),
      ...(bg === undefined ? [] : macColor(bg)),
    ]
    const r = await $.process.run(argv, { timeoutMs: MAC_TAB_MS }).catch(() => null)
    if (r?.exitCode === 0) return
  }
  const text = `${go}claude`
  const isCopied = await $.ui.copy({ text }).then(r => r.isCopied, () => false)
  if (!isCopied) $.ui.toast(`Couldn't copy the command. Open a new tab and type: ${text}`, { timeoutMs: 20_000 })
  else {
    const why = script === undefined ? 'Copied.' : "Your Mac didn't open it, so the command is copied."
    $.ui.toast(`${why} Open a new tab, paste, and press Return to start Claude in this folder.`, { timeoutMs: 10_000 })
  }
}

// Whether Windows Terminal has a project's entry: the toolkit's menu file lists it, and Terminal's own settings file
// names it, which Terminal does once it has read the entry.
async function terminalHas($: EngineInterface, guid: string): Promise<boolean> {
  try {
    const appData = await $.env.get('LOCALAPPDATA')
    if (!appData) return false
    const menu = await $.fs.read(`${appData}\\${FRAGMENT_DIR}\\${FRAGMENT_FILE}`)
    if (!menu.includes(guid)) return false
    for (const file of TERMINAL_SETTINGS) {
      const text = await $.fs.read(`${appData}\\${file}`).catch(() => null)
      if (text !== null) return text.includes(guid)
    }
  } catch {}
  return false
}

let clearTimer: Timer | null = null

// Clear runs on a second press within CLEAR_ARM_MS, so one stray press can't end the conversation. From the nudge,
// it also puts the nudge away.
async function pressClear($: EngineInterface, isNudge = false) {
  clearTimer?.cancel()
  clearTimer = null
  if (!(await read($, clearArmedA))) {
    await update($, clearArmedA, () => true)
    clearTimer = $.clock.after(CLEAR_ARM_MS, () => void update($, clearArmedA, () => false))
    $.ui.toast('Press Clear again to start a fresh conversation in this tab.')
    return
  }
  await update($, clearArmedA, () => false)
  if (isNudge) await dismissNudge($)
  await launch($, 'clear')
}

let tabTimer: Timer | null = null

// After a wrap-up, New tab's highlight blinks for TAB_FLASH_MS (Batch 61). A press on it or a new message stops it.
// The timer starts before the first await, so a stop that comes while it's lighting up still finds it.
async function flashTab($: EngineInterface) {
  tabTimer?.cancel()
  let blinks = 0
  tabTimer = $.clock.every(TAB_BLINK_MS, () => {
    blinks += 1
    if (blinks * TAB_BLINK_MS >= TAB_FLASH_MS) void stopTabFlash($)
    else void update($, tabLitA, () => blinks % 2 === 0).catch(() => {})
  })
  await update($, tabLitA, () => true)
}

async function stopTabFlash($: EngineInterface) {
  tabTimer?.cancel()
  tabTimer = null
  try {
    await update($, tabLitA, () => false)
  } catch {}
}

// Opens the session's folder in File Explorer or Finder. Explorer's exit code says nothing (it's 1 when all went well);
// the Mac's does.
async function openFolder($: EngineInterface) {
  const cwd = await $.session.cwd()
  if ((await read($, systemA)) !== 'mac') return void (await $.process.run(['explorer.exe', cwd]))
  const r = await $.process.run([MAC_OPEN, cwd])
  if (r.exitCode !== 0) throw new Error(`open ended with ${r.exitCode}`)
}

async function launch($: EngineInterface, key: string, startMessage = START_PROMPT) {
  try {
    if (key === 'start') await $.prompt.submit({ text: startMessage, asUser: true })
    if (key === 'tab') {
      await stopTabFlash($)
      await newTab($)
    }
    if (key === 'folder') await openFolder($)
    if (key === 'report') await openReport($)
    if (key === 'menu') await openMenu($)
    if (key === 'clear') await $.command.run({ command: 'clear' })
    // A compaction a hook skips gets the engine's own line saying why.
    if (key === 'compact' && (await $.session.compact()).skip === undefined) {
      $.ui.toast('Conversation compacted. Claude carries on from a summary.')
    }
  } catch {
    $.ui.toast(
      key === 'compact'
        ? "Couldn't compact. If Claude is working, press Compact again once it's idle."
        : `Couldn't run ${[...LAUNCHES, ...FRESH].find(l => l.key === key)?.label ?? key}.`,
    )
  }
}

// Which nudge shows for these readings; a dismissed one stays away until its reading drops below the line. `away` is
// when Claude last replied (`since`), the conversation's tokens, and the time now: an hour away from a long
// conversation comes first, and a dismissed one stays away until the next message and another hour away.
export function nudgeFor(
  context: number | null,
  fiveHour: number | null,
  dismissed: readonly string[],
  away: { since: number | null; tokens: number | null; now: number } | null = null,
) {
  const isContext = context !== null && context >= NUDGE_CONTEXT
  const isFiveHour = fiveHour !== null && fiveHour >= NUDGE_FIVE_HOUR
  const welcome: ToolkitNudge | null =
    away !== null && away.since !== null && away.tokens !== null && away.tokens >= AWAY_TOKENS && away.now - away.since >= AWAY_MS
      ? { reason: 'away', since: away.since, tokens: away.tokens }
      : null
  const stillDismissed = dismissed.filter(r => (r === 'context' ? isContext : r === 'away' ? welcome !== null : isFiveHour))
  let nudge: ToolkitNudge | null = null
  if (welcome !== null && !stillDismissed.includes('away')) nudge = welcome
  else if (isContext && context !== null && !stillDismissed.includes('context')) nudge = { reason: 'context', percent: context }
  else if (isFiveHour && fiveHour !== null && !stillDismissed.includes('fiveHour')) {
    nudge = { reason: 'fiveHour', percent: fiveHour }
  }
  return { nudge, dismissed: stillDismissed }
}

export function nudgeText(n: ToolkitNudge, now = 0): string {
  if (n.reason === 'away') {
    // Kept as short as the context nudge's text, so it fits beside the three buttons at 110 columns.
    return `Away ${duration(now - n.since)}. Your next message rereads ${amount(n.tokens)} tokens at full price.`
  }
  return n.reason === 'context'
    ? `Context is ${n.percent}% full. Wrap up now so the next session starts fresh.`
    : `You've used ${n.percent}% of your 5-hour limit. It's a good time to wrap up.`
}

// Called after each context or 5-hour reading, and when a turn starts; a limit's nudge that just appeared also shows
// once as a toast. The "Welcome back" one doesn't: nobody's there to see it.
async function checkNudge($: EngineInterface) {
  try {
    const away = {
      since: await read($, lastReplyA),
      tokens: (await read($, usageA))?.contextTokens ?? null,
      now: (await read($, nowA)) ?? 0,
    }
    const found = nudgeFor(await read($, contextA), await read($, fiveHourA), (await read($, nudgeDismissedA)) ?? [], away)
    const before = await read($, nudgeA)
    await update($, nudgeDismissedA, () => found.dismissed)
    await update($, nudgeA, () => found.nudge)
    if (found.nudge !== null && found.nudge.reason !== 'away' && before?.reason !== found.nudge.reason) {
      $.ui.toast(nudgeText(found.nudge))
    }
  } catch {}
}

// Called each minute by the strip's timer: once Claude's last reply is an hour old, the nudge takes it from there.
async function checkAway($: EngineInterface) {
  try {
    const since = await read($, lastReplyA)
    if (since != null && ((await read($, nowA)) ?? 0) - since >= AWAY_MS) await checkNudge($)
  } catch {}
}

// A "Needs you" alert through Claude Code's own notification channel; where that only rings the bell or finds no
// channel, the system's own notification: from scripts\notify.ps1 on Windows, and from the Mac's own tool on a Mac
// (Batch 64). A channel the person turned off stays off. The title names the project ("ClaudeMods needs you"), so an
// alert from one of several tabs says which one.
async function needsYou($: EngineInterface, text: string) {
  let title = ALERT_TITLE
  try {
    const project = await read($, projectA)
    if (project != null && project.isOutside !== true) title = `${project.name} needs you`
  } catch {}
  try {
    const r = await $.ui.notify(text, { title })
    if (r.isSent ? r.channel !== 'terminal_bell' : r.reason !== 'no-channel') return
  } catch {}
  try {
    const system = await read($, systemA)
    if (system === 'mac') await $.process.run([...MAC_NOTIFY, title, text], { timeoutMs: 20_000 })
    if (system !== 'windows') return
    const script = `${$.plugin.root}/scripts/notify.ps1`
    await $.process.run([...POWERSHELL, script, '-Title', title, '-Text', text], { timeoutMs: 20_000 })
  } catch {}
}

// Alerts run after the hook returns, so a question or a finished turn isn't held up by them.
function alertLater($: EngineInterface, text: string) {
  $.clock.after(0, () => void needsYou($, text))
}

// Notes the system this session runs on, from its folder's path (Batch 62): a Mac's or Linux's starts with one "/", and
// a Windows one with a drive or, on a network, two slashes. Environment variables would mislead: Git Bash on Windows
// sets a "/" home, and Linux inside Windows (WSL) can carry Windows' own variables. No program runs to find out.
async function noteSystem($: EngineInterface, cwd: string) {
  try {
    const isWindows = !/^\/(?!\/)/.test(cwd)
    const isMac = !isWindows && (await $.fs.exists(MAC_FILE).catch(() => false))
    if (isMac) {
      const name = await $.env.get('TERM_PROGRAM').catch(() => undefined)
      await update($, macTerminalA, () => MAC_TERMINALS[name ?? ''] ?? 'other')
    }
    await update($, systemA, () => (isWindows ? 'windows' : isMac ? 'mac' : 'linux'))
  } catch {}
}

// The person's home folder, as each system names it.
const homeOf = async ($: EngineInterface) =>
  (await read($, systemA)) === 'windows' ? $.env.get('USERPROFILE') : $.env.get('HOME')

// The command that reads the session files changed since a time, or only the given sessions' files: backfill.ps1 on
// Windows and backfill.pl, which prints the same lines, elsewhere (Batch 65). Undefined where there's no home folder or
// no Perl, so nothing runs.
async function pastCommand($: EngineInterface, sinceMs: number, sessions: readonly string[] = []): Promise<string[] | undefined> {
  const home = await homeOf($)
  if (!home) return undefined
  const since = new Date(sinceMs).toISOString()
  const ids = sessions.join(',')
  const script = `${$.plugin.root}/scripts/backfill`
  if ((await read($, systemA)) === 'windows') {
    const only = ids === '' ? [] : ['-Sessions', ids]
    return [...POWERSHELL, `${script}.ps1`, '-Projects', `${home}\\.claude\\projects`, '-Since', since, ...only]
  }
  if (!(await $.fs.exists(PERL))) return undefined
  return [PERL, `${script}.pl`, `${home}/.claude/projects`, since, ids]
}

// What marks a project folder: its own CLAUDE.md or, with none in it or any folder above it, its Git folder (a file in a
// linked worktree), so people whose projects have no CLAUDE.md get no warning (Batch 63).
const RULES_FILES = ['CLAUDE.md', '.claude/CLAUDE.md']
const GIT_FOLDER = ['.git']

// Whether a folder has its own CLAUDE.md, in it or a folder above it; the home folder's doesn't count.
export function isProjectFolder(found: readonly { dir: string }[], home: string | undefined): boolean {
  return projectDir(found, home) !== null
}

// The project's own folder: the nearest one with a CLAUDE.md, found root first, leaving out the home folder.
export function projectDir(found: readonly { dir: string }[], home: string | undefined): string | null {
  const trim = (p: string) => p.replace(/[\\/]+$/, '')
  const nearest = [...found].reverse().find(f => home === undefined || trim(f.dir).toLowerCase() !== trim(home).toLowerCase())
  // The top folder on a Mac or Linux is "/", which trims to nothing.
  return nearest === undefined ? null : trim(nearest.dir) || nearest.dir
}

// The name the strip shows for a project: its folder's name, cut with "…" past NAME_MAX.
export function projectName(dir: string): string {
  const name = dir.split(/[\\/]/).pop() || dir
  return name.length > NAME_MAX ? `${name.slice(0, NAME_MAX - 1)}…` : name
}

// A project seen for the first time gets the color fewest projects have, the first in the list on a tie.
export function pickColor(taken: readonly string[]): string {
  const uses = (key: string) => taken.filter(t => t === key).length
  return PROJECT_COLORS.reduce((best, c) => (uses(c.key) < uses(best.key) ? c : best)).key
}

export const folderText = (folder: string) =>
  `This session is outside a project folder (${folder}). Start Claude Code in the project's own folder so its rules and map load.`

// Whether a folder is one the Claude app made for a spare session, which it starts ahead of time and then moves into
// the folder picked: `.claude\spares\spare-…` under the home folder (Batch 57).
export const isSpareFolder = (dir: string) => /[\\/]\.claude[\\/]spares[\\/]spare-[^\\/]+[\\/]?$/i.test(dir)

// The folder the folder check last looked at, so a session that moves gets checked again.
let checkedCwd: string | null = null

// What a /clear carries over: the project and its folder warning, which don't change with it, and what the report and
// Terminal menu panes showed, since they stay open through it.
let carried: { project: ToolkitProject | null; folderWarning: string | null; tab: ReportTab | null; isMenuRead: boolean } | null = null

// A spare session has no folder of its own yet: no warning, no name or color, and the strip reads Session.
async function clearFolder($: EngineInterface) {
  await update($, folderWarningA, () => null)
  await update($, projectA, () => null)
}

async function checkFolder($: EngineInterface, cwd: string) {
  try {
    checkedCwd = cwd
    if (isSpareFolder(cwd)) return await clearFolder($)
    const home = await homeOf($)
    const ruled = projectDir(await $.fs.ancestors({ names: RULES_FILES }), home)
    const started = ruled !== null ? null : await $.session.cwd()
    const dir = started === null ? ruled : await folderAbove($, started, home, GIT_FOLDER)
    const folder = dir !== null ? null : started
    await update($, folderWarningA, () => folder)
    if (folder !== null) $.ui.toast(folderText(folder))
    // Outside a project folder, the folder Claude Code started in still gets a name and color.
    if (dir !== null) await noteProject($, dir)
    else if (folder !== null) await noteProject($, folder, true)
  } catch {}
}

// The nearest folder at or above `dir` that holds one of `marks`, leaving out the home folder and its .claude folder,
// whose CLAUDE.md files are the global rules; null where there's none. The engine's own walk covers only the folder
// the session started in, so a session that moved is walked here. Folders join with "\" on Windows and "/" elsewhere.
async function folderAbove($: EngineInterface, dir: string, home: string | undefined, marks: string[]): Promise<string | null> {
  const isThere = (path: string) => $.fs.exists(path).catch(() => false)
  const sep = (await read($, systemA)) === 'windows' ? '\\' : '/'
  const homeKey = (home ?? '').toLowerCase().replace(/[\\/]+$/, '')
  const parts = dir.replace(/[\\/]+$/, '').split(sep === '/' ? /\/+/ : /[\\/]+/)
  for (let n = parts.length; n > 0; n--) {
    const d = parts.slice(0, n).join(sep)
    if (homeKey !== '' && (d.toLowerCase() === homeKey || d.toLowerCase() === `${homeKey}${sep}.claude`)) continue
    for (const mark of marks) if (await isThere(`${d}${sep}${mark.replace('/', sep)}`)) return d || sep
  }
  return null
}

// A session whose folder changed since the last check (the Claude app moving a spare session into the folder picked)
// is checked again: its project's name and color, or the warning (Batch 57).
async function recheckFolder($: EngineInterface) {
  try {
    if (checkedCwd === null) return
    const cwd = await $.session.cwd()
    if (cwd.toLowerCase() === checkedCwd.toLowerCase()) return
    checkedCwd = cwd
    if (isSpareFolder(cwd)) return await clearFolder($)
    const home = await homeOf($)
    const dir = (await folderAbove($, cwd, home, RULES_FILES)) ?? (await folderAbove($, cwd, home, GIT_FOLDER))
    await update($, folderWarningA, () => (dir === null ? cwd : null))
    if (dir === null) $.ui.toast(folderText(cwd))
    await noteProject($, dir ?? cwd, dir === null)
  } catch {}
}

// Spare folders colored before Batch 57 leave the saved colors and folders, so they no longer count against the
// colors new projects get (Adam OK'd, 2026-11-26).
async function dropSpareFolders($: EngineInterface) {
  try {
    const keep = <T,>(o: Record<string, T>) => Object.fromEntries(Object.entries(o).filter(([k]) => !isSpareFolder(k)))
    for (const key of ['projectColors', 'projectDirs']) {
      const saved = ((await $.store.get(key)) ?? {}) as Record<string, unknown>
      if (Object.keys(saved).some(isSpareFolder)) await $.store.set(key, keep(saved))
    }
  } catch {}
}

// A saved color, moved on from one that left the list.
const currentColor = (key: string | undefined) => (key === undefined ? undefined : (RETIRED_COLORS[key] ?? key))

// Gives the strip and New tab the project's color, picking one the first time the toolkit sees the project. A project
// folder also joins Windows Terminal's menu.
async function noteProject($: EngineInterface, dir: string, isOutside = false) {
  const all = ((await $.store.get('projectColors')) ?? {}) as Record<string, string>
  const was = all[dir.toLowerCase()]
  const saved = currentColor(was)
  const color =
    saved !== undefined && PROJECT_COLORS.some(c => c.key === saved) ? saved : pickColor(Object.values(all).map(c => RETIRED_COLORS[c] ?? c))
  if (color !== was) await $.store.set('projectColors', { ...all, [dir.toLowerCase()]: color })
  const project: ToolkitProject = { name: projectName(dir), dir, color, isOutside }
  await update($, projectA, () => project)
  if (!isOutside) await noteProjectDir($, dir)
  await writeMenu($)
}

// A press in the Color row gives the project that color, here, on tabs New tab opens from now on, and on its entry in
// Windows Terminal's menu.
async function setProjectColor($: EngineInterface, color: string) {
  const project = await read($, projectA)
  if (project == null) return
  await update($, projectA, () => ({ ...project, color }))
  try {
    const all = ((await $.store.get('projectColors')) ?? {}) as Record<string, string>
    await $.store.set('projectColors', { ...all, [project.dir.toLowerCase()]: color })
  } catch {}
  await writeMenu($)
}

// The project folders the toolkit has seen, by lowercased path: each one's path as written on disk, or null for a
// folder that isn't a project's (one the toolkit only colored because Claude Code started there).
type ProjectDirs = Record<string, string | null>

async function noteProjectDir($: EngineInterface, dir: string) {
  try {
    const dirs = ((await $.store.get('projectDirs')) ?? {}) as ProjectDirs
    if (dirs[dir.toLowerCase()] !== dir) await $.store.set('projectDirs', { ...dirs, [dir.toLowerCase()]: dir })
  } catch {}
}

// A folder's path as written on disk, from a lowercased one, such as D:\MyProject from d:\myproject; null when it
// isn't there.
async function pathOnDisk($: EngineInterface, lower: string): Promise<string | null> {
  const [drive, ...parts] = lower.split(/[\\/]+/).filter(Boolean)
  if (drive === undefined || !/^[a-z]:$/i.test(drive)) return null
  let path = drive.toUpperCase()
  for (const part of parts) {
    const hit = (await $.fs.list(`${path}\\`)).find(x => x.kind === 'dir' && x.name.toLowerCase() === part.toLowerCase())
    if (hit === undefined) return null
    path = `${path}\\${hit.name}`
  }
  return path
}

// A stable profile id from a project's folder, so Windows Terminal keeps one entry per project across rewrites.
export function profileGuid(dir: string): string {
  const key = dir.toLowerCase()
  let hex = ''
  for (const seed of [0x811c9dc5, 0x2c1b3c6d, 0x297a2d39, 0x6c8e9cf5]) {
    let h = seed
    for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 0x01000193) >>> 0
    hex += h.toString(16).padStart(8, '0')
  }
  return `{${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}}`
}

// The fragment file Windows Terminal reads: one profile per project, named for its folder, that opens a tab there in
// the project's color and starts Claude with New tab's script. Sorted by name, as the menu lists them. It also holds
// one color scheme per color, for these profiles and for New tab: the color's background, its text-selection
// highlight, and Dark+'s text colors.
export function menuText(projects: readonly { dir: string; color: string }[], script: string): string {
  const schemes = PROJECT_COLORS.map(c => ({ name: schemeName(c.label), background: c.bg, selectionBackground: c.hex, ...SCHEME_TEXT }))
  const profiles = projects
    .map(p => {
      const color = PROJECT_COLORS.find(c => c.key === currentColor(p.color))
      return {
        guid: profileGuid(p.dir),
        name: p.dir.split(/[\\/]/).pop() || p.dir,
        commandline: `powershell.exe -NoProfile -ExecutionPolicy Bypass -File "${script}"`,
        startingDirectory: p.dir,
        tabColor: color?.hex,
        colorScheme: color === undefined ? undefined : schemeName(color.label),
      }
    })
    .sort((a, b) => a.name.localeCompare(b.name))
  return `${JSON.stringify({ schemes, profiles }, null, 2)}\n`
}

// The project folders the toolkit has seen that are still on disk, with their colors: what Windows Terminal's menu can
// list. Folders seen before the menu existed are checked once: those with their own CLAUDE.md join.
async function menuProjects($: EngineInterface): Promise<{ key: string; dir: string; color: string }[]> {
  const colors = ((await $.store.get('projectColors')) ?? {}) as Record<string, string>
  const dirs = ((await $.store.get('projectDirs')) ?? {}) as ProjectDirs
  const home = ((await $.env.get('USERPROFILE')) ?? '').toLowerCase().replace(/[\\/]+$/, '')
  // A network location, which the engine won't check, counts as not there.
  const isThere = (path: string) => $.fs.exists(path).catch(() => false)
  let isNew = false
  for (const lower of Object.keys(colors)) {
    if (lower in dirs) continue
    const dir = lower === home ? null : await pathOnDisk($, lower).catch(() => null)
    const isProject = dir !== null && ((await isThere(`${dir}\\CLAUDE.md`)) || (await isThere(`${dir}\\.claude\\CLAUDE.md`)))
    dirs[lower] = isProject ? dir : null
    isNew = true
  }
  if (isNew) await $.store.set('projectDirs', dirs)
  const projects: { key: string; dir: string; color: string }[] = []
  for (const [lower, dir] of Object.entries(dirs)) {
    const color = colors[lower]
    if (dir !== null && color !== undefined && (await isThere(dir))) projects.push({ key: lower, dir, color })
  }
  return projects
}

// The project folders removed from Windows Terminal's menu in the Terminal menu pane, lowercased.
const menuRemoved = async ($: EngineInterface) => ((await $.store.get('menuRemoved')) ?? []) as string[]

// Keeps Windows Terminal's menu in step with the project folders the toolkit has seen and their colors, leaving out
// those removed in the Terminal menu pane. Written only when it changes. Terminal reads the file only when its own
// settings file changes, so a script then sets that file's "last changed" time. Terminal reloads, and gives the new
// colors to the tabs already open from these entries.
async function writeMenu($: EngineInterface) {
  try {
    if ((await read($, systemA)) !== 'windows') return
    const appData = await $.env.get('LOCALAPPDATA')
    if (!appData) return
    const removed = await menuRemoved($)
    const projects = (await menuProjects($)).filter(p => !removed.includes(p.key))
    const script = `${$.plugin.root}/scripts/new-tab.ps1`.replace(/\//g, '\\')
    const text = menuText(projects, script)
    const path = `${appData}\\${FRAGMENT_DIR}\\${FRAGMENT_FILE}`
    const old = await $.fs.read(path).catch(() => null)
    if (old !== text && (old !== null || projects.length > 0)) {
      await $.fs.write(path, text)
      await $.process.run([...POWERSHELL, `${$.plugin.root}/scripts/reload-terminal.ps1`], { timeoutMs: 20_000 })
    }
  } catch {}
}

// The Terminal menu pane's list: every project Windows Terminal's menu can list, sorted by name as the menu is, each
// marked if it's been removed.
async function showMenu($: EngineInterface) {
  try {
    const removed = await menuRemoved($)
    const entries: ToolkitMenuEntry[] = (await menuProjects($))
      .map(p => ({
        key: p.key,
        dir: p.dir,
        name: p.dir.split(/[\\/]/).pop() || p.dir,
        color: currentColor(p.color) ?? p.color,
        isRemoved: removed.includes(p.key),
      }))
      .sort((a, b) => a.name.localeCompare(b.name))
    await update($, menuA, () => entries)
  } catch {}
}

async function openMenu($: EngineInterface) {
  await showMenu($)
  await $.ui.open({ id: MENU_PANE, title: "Terminal's menu", focus: true, closeOnEscape: true })
}

// Remove takes a project out of Windows Terminal's menu, and it stays out, even when Claude starts there again, until
// Add back puts it back.
async function setMenuRemoved($: EngineInterface, key: string, isRemoved: boolean) {
  try {
    const removed = (await menuRemoved($)).filter(k => k !== key)
    await $.store.set('menuRemoved', isRemoved ? [...removed, key] : removed)
  } catch {}
  await writeMenu($)
  await showMenu($)
}

async function compactFromNudge($: EngineInterface) {
  await dismissNudge($)
  await launch($, 'compact')
}

async function dismissNudge($: EngineInterface) {
  const n = await read($, nudgeA)
  if (n == null) return
  await update($, nudgeDismissedA, old => [...(old ?? []).filter(r => r !== n.reason), n.reason])
  await checkNudge($)
}

async function openHelp($: EngineInterface) {
  try {
    await $.ui.open({ id: HELP_PANE, title: 'AP Toolkit help', focus: true, closeOnEscape: true })
  } catch {}
}

function clearPending(kind: 'model' | 'effort') {
  return (p: ToolkitPending | null): ToolkitPending | null => {
    if (p === null) return null
    const rest = { ...p }
    delete rest[kind]
    return rest.model === undefined && rest.effort === undefined ? null : rest
  }
}

// Claude Code keeps an effort setting per model, so the toolkit remembers the last one it saw for each.
async function savedEffort($: EngineInterface, model: string | null): Promise<string | null> {
  if (model === null) return null
  try {
    const all = ((await $.store.get('effortByModel')) ?? {}) as Record<string, string>
    return effortLevel(all[model])
  } catch {
    return null
  }
}

async function saveEffort($: EngineInterface, model: string | null, effort: string) {
  if (model === null) return
  try {
    const all = ((await $.store.get('effortByModel')) ?? {}) as Record<string, string>
    if (all[model] !== effort) await $.store.set('effortByModel', { ...all, [model]: effort })
  } catch {}
}

// Reads the model in use from Claude Code: its family, and its name with its version. Resolves to the family; a model
// outside the four families changes nothing and resolves to null.
async function noteModel($: EngineInterface): Promise<string | null> {
  const inUse = await $.session.model()
  const model = family(inUse)
  if (model !== null) {
    await update($, modelA, () => model)
    await update($, modelNameA, () => versionName(inUse))
  }
  return model
}

// The engine queues the command and runs it once Claude is idle; the panel shows it as waiting until then. Claude Code
// can turn a switch down with only a message in the conversation, so the panel then shows the model really in use.
async function switchModel($: EngineInterface, key: string) {
  const m = MODELS.find(x => x.key === key)
  if (!m) return
  await update($, pendingA, p => ({ ...(p ?? {}), model: key }))
  try {
    await $.command.run({ command: 'model', args: m.id })
    const effort = await savedEffort($, await noteModel($))
    await update($, effortA, () => effort)
  } catch {
    $.ui.toast(`Couldn't switch to ${m.label}.`)
  }
  await update($, pendingA, clearPending('model'))
}

async function switchEffort($: EngineInterface, key: string) {
  await update($, pendingA, p => ({ ...(p ?? {}), effort: key }))
  try {
    await $.command.run({ command: 'effort', args: key })
    await update($, effortA, () => key)
    await saveEffort($, await read($, modelA), key)
  } catch {
    $.ui.toast(`Couldn't change effort to ${effortLabel(key)}.`)
  }
  await update($, pendingA, clearPending('effort'))
}

// ▴ on the strip opens the controls box, and ▾ closes it; it remembers which. Opening it while Clean View has it
// tucked away shows it until the turn ends.
async function setControlsOpen($: EngineInterface, value: boolean) {
  await update($, controlsOpenA, () => value)
  await update($, peekA, () => value)
  try {
    await $.store.set('controlsOpen', value)
  } catch {}
  // Another tab may have changed the Remote Control setting since this one read it.
  if (value) await noteRemote($)
}

// Reads what the panel shows into the session's values: the saved settings, the model and effort, the version, the
// limits, and the helpers. A session's start needs it, and so does a /clear, which empties those values.
async function fillPanel($: EngineInterface, cwd: string) {
  await noteSystem($, cwd)
  try {
    const controlsOpen = (await $.store.get('controlsOpen')) === true
    await update($, controlsOpenA, () => controlsOpen)
    const cleanView = (await $.store.get('cleanView')) !== false
    await update($, cleanViewA, () => cleanView)
    const savedMode = await $.store.get('helperMode')
    const helperMode = HELPER_MODES.find(m => m.key === savedMode)?.key ?? 'lowest'
    await update($, helperModeA, () => helperMode)
    await update($, clearArmedA, () => false)
    await update($, stopArmedA, () => null)
    // A /clear keeps the same module, so a blink still going stops here too.
    await stopTabFlash($)
    // A reload mid-turn keeps the run in $.state; its clock starts again.
    if ((await read($, runA)) != null) startTicker($)
    const noEffort = await $.store.get('noEffort')
    if (Array.isArray(noEffort)) {
      await update($, noEffortA, () => noEffort.filter((x): x is string => typeof x === 'string'))
    }
  } catch {}
  try {
    const effort = await savedEffort($, await noteModel($))
    await update($, effortA, old => effort ?? old)
  } catch {}
  try {
    const names = (await $.command.list()).map(c => c.name)
    await update($, hasEffortA, () => names.includes('effort'))
  } catch {}
  await noteRemote($)
  // The panel's version tag comes from plugin.json, so a batch bumps it in one place.
  try {
    const manifest = JSON.parse(await $.fs.read(`${$.plugin.root}/.claude-plugin/plugin.json`)) as { version?: unknown }
    await update($, versionA, () => (typeof manifest.version === 'string' ? manifest.version : null))
  } catch {}
  try {
    const usage = await $.session.usage()
    await update($, fiveHourA, () => fiveHourOf(usage.rateLimits))
    await update($, contextA, () => usage.context.percent ?? null)
    await noteUsage($, usage)
  } catch {}
  await countSessionTokens($)
  await countHelpers($)
  await checkNudge($)
}

export const register: Register = (on, options) => {
  ticker = null
  frames = null
  lastDrawn = 0
  stripTimer = null
  clearTimer = null
  stopTimer = null
  tabTimer = null
  tweens.clear()
  const rate = typeof options.hourlyRate === 'number' && options.hourlyRate > 0 ? options.hourlyRate : DEFAULT_RATE
  const isAlerting = options.needsYouAlerts !== false
  is24Hour = options.clock === '24-hour'
  const startMessage =
    typeof options.startMessage === 'string' && options.startMessage.trim() !== '' ? options.startMessage : START_PROMPT
  const wrapped = wrapDone(typeof options.wrapUpLine === 'string' ? options.wrapUpLine : WRAP_LINE)

  on('session.start', async ($, e, next) => {
    await fillPanel($, e.cwd)
    try {
      stripTimer ??= $.clock.every(STRIP_REFRESH_MS, () => {
        void $.clock
          .now()
          .then(now => update($, nowA, old => Math.max(old, now)))
          .then(() => checkAway($))
          .catch(() => {})
      })
    } catch {}
    await dropSpareFolders($)
    await checkFolder($, e.cwd)
    try {
      await $.command.register({ name: 'report', description: "Open Today's report: time, type of work, and usage" })
      if ((await $.store.get('liveSince')) === undefined) await $.store.set('liveSince', await $.clock.now())
      if ((await $.store.get('backfillVersion')) !== BACKFILL_VERSION) $.clock.after(10_000, () => void backfill($))
      else if ((await $.store.get('typeCostSplit')) === undefined) $.clock.after(30_000, () => void splitPastCosts($))
      $.clock.after(20_000, () => void checkEstimates($))
    } catch {}
    return next(e)
  })

  // A /clear empties the session's values and fires no session.start, so the panel fills again here, with the project's
  // name and color, and a report or menu left open gets its figures back (Batch 71).
  on('classic.SessionStart', { source: 'clear' }, async ($, e, next) => {
    const result = await next(e)
    try {
      const was = carried
      carried = null
      if (was !== null) {
        await update($, projectA, () => was.project)
        await update($, folderWarningA, () => was.folderWarning)
      }
      await fillPanel($, await $.session.cwd())
      if (was !== null && was.tab !== null) await showReport($, was.tab)
      if (was?.isMenuRead) await showMenu($)
    } catch {}
    return result
  })

  on('command.run', { command: 'report' }, async $ => {
    try {
      await openReport($)
      return { text: "Today's report is open above the prompt." }
    } catch {
      return { text: "Today's report couldn't open." }
    }
  })

  // A change to the Remote Control setting in /config shows on the Settings row; the toolkit's own change doesn't come
  // through here.
  on('config.set', { key: REMOTE_ROW }, async ($, e, next) => {
    const result = await next(e)
    try {
      if (result.deny === undefined) await update($, remoteA, old => (old === null ? null : result.value === 'true'))
    } catch {}
    return result
  })

  on('session.measure', async ($, e, next) => {
    try {
      await update($, fiveHourA, () => fiveHourOf(e.rateLimits))
      await update($, contextA, old => e.context.percent ?? old)
    } catch {}
    await noteUsage($, e)
    await checkNudge($)
    return next(e)
  })

  // A /clear starts the session over under a new id, so the strip's session figures start over too.
  on('session.end', async ($, e, next) => {
    if (e.reason === 'clear') {
      try {
        carried = {
          project: await read($, projectA),
          folderWarning: await read($, folderWarningA),
          tab: (await read($, reportA))?.tab ?? null,
          isMenuRead: (await read($, menuA)) != null,
        }
        await update($, sessionTokensA, () => 0)
        await update($, timeA, () => NO_TIME)
        await update($, usageA, old =>
          old === null ? null : { ...old, costUsd: 0, contextTokens: null, contextPercent: null },
        )
      } catch {}
    }
    return next(e)
  })

  on('turn.start', async ($, e, next) => {
    if (e.agentId !== undefined) {
      await countHelpers($, { started: e.agentId })
      // A helper that finished and is sent more work is working again, and its time counts from now.
      try {
        const was = ((await read($, agentsA)) ?? []).find(a => a.id === e.agentId)
        if (was !== undefined && !isWorking(was)) helperSince.set(e.agentId, await $.clock.now())
      } catch {}
      await updateAgent($, e.agentId, a => {
        if (isWorking(a)) return a
        const { endedAt: _, ...rest } = a
        return { ...rest, status: 'working', doing: 'thinking' }
      })
      return next(e)
    }
    // A new message stops New tab's blink after a wrap-up (Batch 61).
    await stopTabFlash($)
    await clearWork($)
    // A backstop for a folder move that came with no CwdChanged event.
    await recheckFolder($)
    try {
      const now = await $.clock.now()
      // The report counts the session's cost from its first request here; what came before was counted elsewhere.
      let costAtStart: number | null = null
      try {
        const u = await $.session.usage()
        if (u.cost !== undefined) {
          const usd = u.cost.usd
          costAtStart = usd
          await update($, costSeenA, old => old ?? { usd, since: u.startedAt })
        }
      } catch {}
      // The work view's "this turn" counts from the session's tokens and cost as the turn starts.
      const tokensAtStart = (await read($, sessionTokensA)) ?? 0
      await update($, runA, () => ({
        startedAt: now,
        doing: 'thinking',
        doingSince: now,
        tools: [],
        tokensAtStart,
        costAtStart,
        mainTokens: 0,
        outTokens: 0,
        shells: 0,
        failed: 0,
      }))
      await update($, doneA, () => null)
      await update($, peekA, () => false)
      // A finished list is cleared; one Claude is still working through carries on.
      await update($, todosA, old => ((old ?? []).every(t => t.status === 'completed') ? [] : (old ?? [])))
      await update($, nowA, () => now)
      startTicker($)
      // A new message warms the cache again, so the "Welcome back" nudge goes until the next hour away.
      await update($, lastReplyA, () => null)
      await checkNudge($)
    } catch {}
    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    const result = await next(e)
    if (e.agentId === undefined) {
      // Helpers still working keep the clock going for their lines.
      await settleAgents($)
      if (!((await read($, agentsA)) ?? []).some(isWorking)) stopTicker()
      const run = await read($, runA)
      await recordTurn($, e.durationMs, e.usage, run)
      try {
        const now = await $.clock.now()
        await update($, lastReplyA, () => now)
        const todos = (await read($, todosA)) ?? []
        const tokens = await countSessionTokens($, true)
        let usd = (await read($, usageA))?.costUsd ?? null
        try {
          const u = await $.session.usage()
          await noteUsage($, u)
          usd = u.cost?.usd ?? usd
        } catch {}
        // A shell whose end the toolkit missed shows how the turn ended.
        const missed: ToolkitShell['status'] = e.isAborted ? 'failed' : 'done'
        await update($, shellsA, old =>
          (old ?? []).some(s => s.status === 'running')
            ? (old ?? []).map(s => (s.status === 'running' ? { ...s, status: missed, endedAt: now } : s))
            : (old ?? []),
        )
        // The request's time by the clock, from Enter to done (Batch 56). Claude Code's own figure can run shorter.
        const tookMs = run == null ? e.durationMs : Math.max(0, now - run.startedAt)
        if (run != null) {
          const waited = Math.min(tookMs, run.waitMs ?? 0)
          await update($, timeA, t => ({
            ...(t ?? NO_TIME),
            claudeMs: (t ?? NO_TIME).claudeMs + tookMs - waited,
            waitMs: (t ?? NO_TIME).waitMs + waited,
          }))
        }
        const done: ToolkitDone = {
          tookMs,
          completed: todos.filter(t => t.status === 'completed').length,
          total: todos.length,
          isAborted: e.isAborted,
          ...(run == null
            ? {}
            : {
                startedAt: run.startedAt,
                endedAt: now,
                shells: run.shells ?? 0,
                failed: run.failed ?? 0,
                helpers: ((await read($, agentsA)) ?? []).length,
                tokens: Math.max(0, (tokens ?? 0) - (run.tokensAtStart ?? tokens ?? 0)),
                tokensOut: run.outTokens ?? 0,
                costUsd: usd !== null && run.costAtStart != null ? Math.max(0, usd - run.costAtStart) : null,
              }),
        }
        await update($, doneA, () => done)
        await update($, runA, () => null)
        await update($, peekA, () => false)
        const hasTab = (await read($, systemA)) !== 'linux'
        if (hasTab && !e.isAborted && wrapped?.test(e.answer)) await flashTab($)
        if (isAlerting && !e.isAborted && e.durationMs >= LONG_RUN_MS) {
          // The alert keeps Claude Code's own figure, which also decides whether the request ran long enough.
          alertLater($, `Claude finished. ${doneText({ ...done, tookMs: e.durationMs }).replace(/^\S+ /, '')}.`)
        }
      } catch {}
    } else {
      await recordHelper($, e.usage)
      await endAgent($, e.agentId, e.reason, e.usage)
      await countSessionTokens($)
    }
    await countHelpers($, { ended: e.agentId })
    return result
  })

  // Feeds the Now line, the checklist and the shells from the main loop's tool calls, and a helper's line from its own.
  on('tool.call', async ($, e, next) => {
    const tool = String(e.tool)
    const input = e as unknown as Record<string, unknown>
    if (e.agentId !== undefined) {
      await updateAgent($, e.agentId, a => ({ ...a, doing: doing(tool, input) }))
      return next(e)
    }
    try {
      await setDoing($, doing(tool, input))
      await update($, runA, r => (r == null ? null : { ...r, tools: [...r.tools, tool] }))
    } catch {}
    if (isAlerting && tool === 'AskUserQuestion') alertLater($, 'Claude has a question for you.')
    if (isAlerting && tool === 'ExitPlanMode') alertLater($, 'Claude has a plan ready for your OK.')
    const asked = WAITING_TOOLS.includes(tool) ? await $.clock.now() : null
    const shell = tool === 'Bash' || tool === 'PowerShell' ? await startShell($, input) : null
    const result = await next(e)
    if (shell !== null) await endShell($, shell, result)
    if (asked !== null) {
      try {
        const waited = Math.max(0, (await $.clock.now()) - asked)
        await update($, runA, r => (r == null ? null : { ...r, waitMs: (r.waitMs ?? 0) + waited }))
      } catch {}
    }
    if (result.deny === undefined && !result.isError) {
      try {
        const now = await $.clock.now()
        await update($, todosA, old => nextTodos(old ?? [], tool, input, result.result, now))
      } catch {}
    }
    return result
  }).catch(($, e, next) => next(e))

  // Each request Claude sends names the model and effort really in use.
  on('turn.step', async function* ($, e, next) {
    if (e.agentId === undefined) {
      try {
        const model = family(e.model)
        if (model !== null) {
          const effort = effortLevel(e.effort)
          const takesNone = e.effort === undefined
          await update($, modelA, () => model)
          await update($, modelNameA, () => versionName(e.model))
          await update($, effortA, () => effort)
          let before: string[] = []
          let after: string[] = []
          await update($, noEffortA, old => {
            before = old ?? []
            const without = before.filter(x => x !== model)
            after = takesNone ? [...without, model] : without
            return after
          })
          if (after.length !== before.length) await $.store.set('noEffort', after)
          if (effort !== null) await saveEffort($, model, effort)
        }
        await setDoing($, 'thinking')
      } catch {}
      // Each reply's new tokens count into the strip and this turn's figures right away.
      const main = yield* next(e)
      await addTokens($, newTokens(main.usage ?? undefined), true, main.usage?.output_tokens ?? 0)
      return main
    }
    // A helper's request: its line says it's thinking, then counts the request's tokens, their cost at the model's
    // prices, and the model it ran on.
    const id = e.agentId
    await updateAgent($, id, a => (a.doing === 'thinking' ? a : { ...a, doing: 'thinking' }))
    const result = yield* next(e)
    const usage = result.usage ?? undefined
    const model = family(e.model)
    let cost: number | null = 0
    if (usage) {
      const tokens = {
        uncached: usage.input_tokens,
        writes5m: usage.cache_creation_input_tokens,
        writes1h: 0,
        cached: usage.cache_read_input_tokens,
        out: usage.output_tokens,
      }
      // An older model with its own price keeps it; one without takes the price of today's model of that name.
      cost = estimatedCost(e.model, tokens) ?? estimatedCost(MODELS.find(m => m.key === model)?.id ?? '', tokens)
    }
    await updateAgent($, id, a => ({
      ...a,
      model: model ?? a.model,
      tokens: a.tokens + newTokens(usage),
      costUsd: (a.costUsd ?? 0) + (cost ?? 0),
    }))
    await addTokens($, newTokens(usage), false, usage?.output_tokens ?? 0)
    return result
  })

  // Keep the panel right when the person types /model or /effort themselves.
  on('command.run', { command: 'model' }, async ($, e, next) => {
    const result = await next(e)
    try {
      const before = await read($, modelA)
      const model = await noteModel($)
      if (model !== null && model !== before) {
        const effort = await savedEffort($, model)
        await update($, effortA, () => effort)
      }
      await update($, pendingA, clearPending('model'))
    } catch {}
    return result
  }).catch(($, e, next) => next(e))

  on('command.run', { command: 'effort' }, async ($, e, next) => {
    const result = await next(e)
    try {
      const effort = effortLevel(e.args)
      if (effort !== null) {
        await update($, effortA, () => effort)
        await saveEffort($, await read($, modelA), effort)
      }
      await update($, pendingA, clearPending('effort'))
    } catch {}
    return result
  }).catch(($, e, next) => next(e))

  // The status row rides at the end of Claude Code's own gray hint line, so it never reads as a warning. Claude Code
  // puts its own "·" before a tail, so the tail starts with a space only.
  on('ui.render', { component: 'PromptHint' }, async ($, e, next) => {
    try {
      const model = await read($, modelA)
      const text = statusText({
        model,
        name: await read($, modelNameA),
        effort: await read($, effortA),
        takesEffort: takesEffortOf(await read($, hasEffortA), (await read($, noEffortA)) ?? [], model),
        helpers: (await read($, helpersA)) ?? 0,
      })
      if (text) return next({ ...e, props: { ...e.props, tail: ` ${text}` } })
    } catch {}
    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) return next(e)

    const controlsOpen = await read($, controlsOpenA)
    const usage = await read($, usageA)
    const sessionTokens = (await read($, sessionTokensA)) ?? 0
    const model = await read($, modelA)
    const modelName = (await read($, modelNameA)) ?? modelLabel(model)
    const effort = await read($, effortA)
    const pending = await read($, pendingA)
    const noEffort = (await read($, noEffortA)) ?? []
    const hasEffort = await read($, hasEffortA)
    const cleanView = await read($, cleanViewA)
    const peek = await read($, peekA)
    const run = await read($, runA)
    const done = await read($, doneA)
    const todos = (await read($, todosA)) ?? []
    const now = await read($, nowA)
    const helperMode = await read($, helperModeA)
    const nudge = await read($, nudgeA)
    const folderWarning = await read($, folderWarningA)
    const clearArmed = await read($, clearArmedA)
    const version = await read($, versionA)
    const agents = (await read($, agentsA)) ?? []
    const working = agents.filter(isWorking).length
    const shells = (await read($, shellsA)) ?? []
    const stopArmed = await read($, stopArmedA)
    const project = await read($, projectA)
    const projectColor = PROJECT_COLORS.find(c => c.key === project?.color)
    const remote = await read($, remoteA)
    const time = (await read($, timeA)) ?? NO_TIME
    const isTabLit = (await read($, tabLitA)) === true
    const { Box, Button, Text } = $.ui.resolve(e)
    // The Claude app draws each Button as its own button and drops a fill on the Text inside it, so there a filled
    // Button sits on a Box that carries the fill. The terminal draws the fill on the Text as written.
    const isApp = e.surface !== 'terminal'
    const launches = launchesOn((await read($, systemA)) ?? 'windows', (await read($, macTerminalA)) ?? 'other', isApp)
    const filled = (fill: string | undefined, button: RenderElement) =>
      isApp && fill != null ? (
        <Box backgroundColor={fill} flexShrink={0}>
          {button}
        </Box>
      ) : (
        button
      )

    const isNarrow = e.props.bodyColumns < NARROW
    const takesEffort = takesEffortOf(hasEffort, noEffort, model)

    // The controls box (Batch 50): a rounded box as wide as the band, 6 rows where the 74-cell box took 16. Each row's
    // groups wrap onto another row where the band is narrower than bodyColumns says (the Claude app), so nothing spills.
    const width = e.props.bodyColumns
    const inner = Math.max(0, width - PANEL_FRAME)
    // The swatches with a cell after each, each this many cells wide, then the longest color name.
    const swatchRow = (cells: number) =>
      PROJECT_COLORS.length * (cells + 1) + Math.max(...PROJECT_COLORS.map(c => c.label.length))
    // The title row's right end: New tab (Batch 59) and the version where they fit, then the ? and ▾ buttons. Where
    // New tab doesn't fit there, it goes back to the Session row.
    const tabLaunch = launches.find(l => l.key === 'tab')
    const tabCells = tabLaunch ? 2 + tabLaunch.label.length + 2 : 0
    const isTabOnTitle = tabLaunch != null && inner >= TITLE.length + 1 + tabCells + TITLE_BUTTONS
    const versionCells = version !== null ? `v${version}`.length + 2 : 0
    const isVersionOnTitle =
      version !== null && inner >= TITLE.length + 1 + (isTabOnTitle ? tabCells : 0) + versionCells + TITLE_BUTTONS
    const titleRest = (isTabOnTitle ? tabCells : 0) + (isVersionOnTitle ? versionCells : 0) + TITLE_BUTTONS
    // The colors sit on the title row where they fit whole with their name. Otherwise they get a row of their own,
    // where they slim to two cells where three don't fit, and drop the name where that still doesn't.
    const isColorOnTitle = inner >= TITLE.length + 2 + LABEL_WIDTH + swatchRow(3) + 1 + titleRest
    const isSlim = inner < LABEL_WIDTH + swatchRow(3)
    const hasColorName = inner >= LABEL_WIDTH + swatchRow(isSlim ? 2 : 3)
    const nextHelper =
      HELPER_MODES[(HELPER_MODES.findIndex(m => m.key === helperMode) + 1) % HELPER_MODES.length]?.key ?? 'lowest'
    const helperLabel = HELPER_MODES.find(m => m.key === helperMode)?.[isNarrow ? 'short' : 'label'] ?? ''
    // The box's rows (Batch 58, docs\design\batch-58-box-layout-picks.html, C): actions on the left after a gray label,
    // and on the right one setting per row, its label and control lined up in a column of fixed width: Model with
    // Effort, Session with Clean View, Tools with Helpers, Time with Remote Control. Where the band can't hold both
    // sides, a row's setting wraps under its actions. In the terminal the chips touch, their own padding between them.
    const chipGap = isApp ? 1 : 0
    const chipsWidth = (labels: string[]) => labels.reduce((n, t) => n + t.length + 2 + chipGap, -chipGap)
    const fullModels = MODELS.map(m => m.label)
    const fullEfforts = EFFORTS.map(x => x.chip ?? x.label)
    const rightOf = (efforts: string[]) =>
      RIGHT_LABEL + Math.max(chipsWidth(efforts), helperLabel.length + 2, '○ Off'.length + 2)
    // Short chip names where the full ones don't leave room for both sides.
    const isShortChips =
      isNarrow || ROW_LABEL + chipsWidth(fullModels) + GROUP_GAP + rightOf(fullEfforts) > inner
    const modelChips = isShortChips ? MODELS.map(m => m.short) : fullModels
    const effortChips = isShortChips ? EFFORTS.map(x => x.short) : fullEfforts
    const rightWidth = rightOf(effortChips)
    const isSideBySide = ROW_LABEL + chipsWidth(modelChips) + GROUP_GAP + rightWidth <= inner
    const leftRoom = isSideBySide ? inner - GROUP_GAP - rightWidth : inner
    // New tab lines up with the settings' controls below it (Batch 59) where the rows sit side by side and the title
    // row has the room, colors and all.
    const alignedRest = rightWidth - RIGHT_LABEL
    const isTabAligned =
      isTabOnTitle &&
      isSideBySide &&
      alignedRest > titleRest &&
      inner >= (isColorOnTitle ? TITLE.length + 2 + LABEL_WIDTH + swatchRow(3) + 1 : TITLE.length + 1) + alignedRest
    // A row's left side: its label and first group, then each group after a gap.
    const leftWidth = (widths: number[]) => ROW_LABEL + widths.reduce((n, w) => n + w + GROUP_GAP, -GROUP_GAP)
    const buttonCells = (label: string) => 2 + label.length
    const sessionLaunches = launches.filter(l => l.key === 'start' || (l.key === 'tab' && !isTabOnTitle))
    const toolLaunches = launches.filter(l => l.key !== 'start' && l.key !== 'tab')
    const versionTail = version !== null && !isVersionOnTitle ? [`v${version}`.length] : []
    // Tools: the full names where the row fits them, then "Open folder", then the short names. Past that it wraps.
    const toolsWith = (name: (l: Launch) => string) => leftWidth([...toolLaunches.map(l => buttonCells(name(l))), ...versionTail])
    const midName = (l: Launch) => l.mid ?? l.label
    const toolName: (l: Launch) => string =
      toolsWith(l => l.label) <= leftRoom ? l => l.label : toolsWith(midName) <= leftRoom ? midName : l => l.short
    // Session: Start session, New tab where the title row has no room for it, Clear, and Compact, short where the full
    // names don't fit. A first press on Clear reads "Sure? Clear", or "Sure?" where that doesn't fit.
    const sessionWith = (name: (l: Launch) => string, clear: string) =>
      leftWidth([...sessionLaunches.map(l => buttonCells(name(l))), buttonCells(clear), buttonCells('Compact')])
    const sessionName: (l: Launch) => string = sessionWith(l => l.label, 'Clear') <= leftRoom ? l => l.label : l => l.short
    const clearLabel = !clearArmed ? 'Clear' : sessionWith(sessionName, 'Sure? Clear') <= leftRoom ? 'Sure? Clear' : 'Sure?'
    // The Time row (Batch 56): the session's time so far, counting the request and the helpers still working. A part
    // with nothing to show yet is left out, and so is the row until something has counted.
    const liveClaudeMs =
      e.props.isWorking && run != null ? Math.max(0, Math.max(now, run.startedAt) - run.startedAt - (run.waitMs ?? 0)) : 0
    const liveHelperMs = agents
      .filter(isWorking)
      .reduce((n, a) => n + Math.max(0, now - (helperSince.get(a.id) ?? a.startedAt)), 0)
    // Whole seconds, cut down as the Done line's clock cuts them, so the two read the same.
    const timeParts = [
      { label: 'Claude', ms: time.claudeMs + liveClaudeMs },
      { label: 'helpers', ms: time.helperMs + liveHelperMs },
      { label: 'waited on you', ms: time.waitMs },
    ]
      .map(p => ({ ...p, ms: p.ms - (p.ms % 1000) }))
      .filter(p => p.ms >= 1000)
    const timeWidths = timeParts.map(p => `${p.label} ${duration(p.ms)}`.length)
    // "this session" closes the Time row where it fits.
    const hasThisSession = timeParts.length > 0 && leftWidth([...timeWidths, 'this session'.length]) <= leftRoom
    // The Time row's left side: the "Switches to…" note while a switch waits, else the session's time, else nothing
    // yet. The row shows when either side has something.
    const pendingTarget =
      pending == null
        ? ''
        : [pending.model ? modelLabel(pending.model) : '', pending.effort ? effortLabel(pending.effort) : ''].filter(Boolean).join(' · ')

    // The rows the open box takes: its border and title, the Color row where the colors leave the title, then each row
    // as its groups wrap at this width, with one more where its setting wraps under its actions.
    const rowsOf = (widths: number[], hasRight: boolean) =>
      packRows([ROW_LABEL + (widths[0] ?? 0), ...widths.slice(1)], GROUP_GAP, leftRoom) + (hasRight && !isSideBySide ? 1 : 0)
    const timeRowsOf = (widths: number[]) =>
      widths.length > 0
        ? rowsOf(widths, remote != null)
        : remote != null
          ? 1
          : 0
    const timeRows = timeRowsOf(hasThisSession ? [...timeWidths, 'this session'.length] : timeWidths)
    const fullRows =
      3 +
      (project != null && projectColor && !isColorOnTitle ? 1 : 0) +
      rowsOf([chipsWidth(modelChips)], true) +
      rowsOf([...sessionLaunches.map(l => buttonCells(sessionName(l))), buttonCells(clearLabel), buttonCells('Compact')], true) +
      rowsOf([...toolLaunches.map(l => buttonCells(toolName(l))), ...versionTail], true) +
      (pending != null ? 1 + (remote != null && !isSideBySide ? 1 : 0) : timeRows)

    // The work view: while Claude works, Steps, Time, Now, then shells and helpers stack above the strip, each section
    // ending in a gray row; after the turn, one Done line folds them in until the next message. While the clock moves,
    // spinners turn, the shine sweeps the current step, numbers count up, and a new or changed part lights up briefly.
    // A part that doesn't fit the window moves to a new line inside its own section.
    const isLive = e.props.isWorking && run != null
    const isMoving = e.props.isWorking || working > 0
    if (isMoving && ticker !== null) startFrames($, now)
    const frame = Math.floor(now / FRAME_MS)
    const spin = SPIN[Math.floor(frame / 2) % SPIN.length] ?? '◐'
    const at = Math.max(now, run?.startedAt ?? 0)
    const lit = (since: number | undefined) => (isMoving && since !== undefined && now - since < FLASH_MS ? 'subtle' : undefined)
    const label = (text: string) => (
      <Box width={STRIP_LABEL} flexShrink={0}>
        {text ? <Text dimColor>{`  ${text}`}</Text> : null}
      </Box>
    )
    // A gray row is clipped to one row, so it stops at the band's edge where the band is narrower than bodyColumns
    // says (the Claude app): it can't spill onto a second row and push the band past its rows.
    const grayRow = () => (
      <Box height={1} overflow="hidden" flexShrink={0}>
        <Text color="subtle">{'─'.repeat(Math.max(0, e.props.bodyColumns))}</Text>
      </Box>
    )
    // This turn's tokens read new ("in") and written ("out"), as Claude Code counts them, then its cost.
    const turnPart = (tokens: number, out: number, usd: number | null) => (
      <Text>
        <Text dimColor>this turn </Text>
        {amount(Math.round(tweened('turnIn', Math.max(0, tokens - out), now, isMoving)))}
        <Text dimColor> in · </Text>
        {amount(Math.round(tweened('turnOut', out, now, isMoving)))}
        <Text dimColor> out</Text>
        {usd === null ? null : (
          <Text>
            <Text dimColor> · </Text>
            {money(tweened('turnCost', usd, now, isMoving))}
          </Text>
        )}
      </Text>
    )

    const shineCells = (cells: number) => {
      const peak = frame % (cells + SHINE_REST)
      return Array.from({ length: cells }, (_, j) => (
        <Text color={j === peak ? SHINE_PEAK : Math.abs(j - peak) === 1 ? SHINE_NEAR : 'claude'}>█</Text>
      ))
    }
    const cells = stepCells(todos.length)
    const stepsBar =
      todos.length === 0 ? (
        <Text>{shineCells(STEPS_BAR - 1)}</Text>
      ) : (
        <Text>
          {todos.map((t, i) => (
            <Text>
              {i > 0 ? ' ' : null}
              {t.status === 'completed' ? (
                <Text color="success">{'█'.repeat(cells)}</Text>
              ) : t.status === 'in_progress' ? (
                shineCells(cells)
              ) : (
                <Text backgroundColor="subtle">{' '.repeat(cells)}</Text>
              )}
            </Text>
          ))}
        </Text>
      )
    const current = todos.find(t => t.status === 'in_progress')
    const completed = todos.filter(t => t.status === 'completed').length
    const stepMs = current === undefined ? 0 : Math.max(0, at - (current.startedAt ?? run?.startedAt ?? at))
    const stepText =
      todos.length === 0 ? (
        <Text color="claude">{spin} Working</Text>
      ) : (
        <Text wrap="truncate-end">
          {completed} of {todos.length}
          {current === undefined ? null : (
            <Text>
              <Text dimColor> · </Text>
              <Text color={stepMs >= SLOW_STEP_MS ? 'warning' : 'claude'} backgroundColor={lit(current.startedAt)}>
                {spin} {current.activeForm}
              </Text>
              <Text dimColor> · {ticking(stepMs)}</Text>
            </Text>
          )}
        </Text>
      )
    // The checklist runs across under the bar; a long one folds its finished steps into one part.
    const isFolded = todos.length > MAX_ITEMS
    const listed = isFolded ? todos.filter(t => t.status !== 'completed') : todos
    const folded = todos.length - listed.length
    const more = Math.max(0, listed.length - MAX_ITEMS)
    const checklist = (
      <Box>
        {label('')}
        <Box flexWrap="wrap" columnGap={2} flexShrink={1}>
          {folded > 0 ? (
            <Text>
              <Text color="success">✓</Text>
              <Text dimColor> {folded} done</Text>
            </Text>
          ) : null}
          {listed.slice(0, MAX_ITEMS).map(t =>
            t.status === 'completed' ? (
              <Text wrap="truncate-end">
                <Text color="success" backgroundColor={lit(t.doneAt)}>
                  ✓
                </Text>
                <Text dimColor> {t.content}</Text>
              </Text>
            ) : t.status === 'in_progress' ? (
              <Text color="claude" wrap="truncate-end">
                {spin} {t.content}
              </Text>
            ) : (
              <Text wrap="truncate-end">
                <Text dimColor>○</Text> {t.content}
              </Text>
            ),
          )}
          {more > 0 ? <Text dimColor>… {more} more</Text> : null}
        </Box>
      </Box>
    )
    const finish = run == null ? null : finishAt(todos, run.startedAt, at)
    const lastDone = Math.max(0, ...todos.map(t => t.doneAt ?? 0))

    // A shell's time on the right, and a helper's figures, as plain text for working out how many rows a line takes.
    const shellMs = (s: ToolkitShell) => (s.endedAt ?? Math.max(now, s.startedAt)) - s.startedAt
    const shellEnd = (s: ToolkitShell) =>
      s.status === 'running'
        ? minSec(shellMs(s))
        : s.status === 'failed'
          ? `${s.exitCode === undefined ? 'failed' : `exit ${s.exitCode}`} · ${shellTime(shellMs(s))}`
          : s.status === 'background'
            ? 'in background'
            : shellTime(shellMs(s))
    const helperMs = (a: ToolkitAgent) => (a.endedAt ?? Math.max(now, a.startedAt)) - a.startedAt
    const helperEnd = (a: ToolkitAgent) => `${amount(a.tokens)} · ${money(a.costUsd ?? 0)} · ${minSec(helperMs(a))}`
    const shellRow = (s: ToolkitShell, i: number) => {
      const ms = shellMs(s)
      const isSlow = s.status === 'running' && ms >= SLOW_SHELL_MS
      const icon =
        s.status === 'running'
          ? { mark: spin, color: isSlow ? 'warning' : 'claude' }
          : s.status === 'failed'
            ? { mark: '✗', color: 'error' }
            : s.status === 'background'
              ? { mark: '◌', color: 'inactive' }
              : { mark: '✓', color: 'success' }
      return (
        <Box justifyContent="space-between" columnGap={2}>
          <Box flexShrink={1}>
            {label(i === 0 ? 'Shells' : '')}
            <Text color={icon.color} backgroundColor={lit(s.endedAt)}>
              {icon.mark}{' '}
            </Text>
            <Box flexWrap="wrap" columnGap={2} flexShrink={1}>
              <Box width={WORK_COLUMN} flexShrink={1}>
                <Text color="suggestion" wrap="truncate-end" backgroundColor={lit(s.startedAt)}>
                  {s.command}
                </Text>
              </Box>
              {s.why ? (
                <Text wrap="truncate-end" backgroundColor={lit(s.startedAt)}>
                  {s.why}
                </Text>
              ) : null}
            </Box>
          </Box>
          <Box flexShrink={0}>
            {s.status === 'running' ? (
              <Text color={isSlow ? 'warning' : 'claude'}>{minSec(ms)}</Text>
            ) : s.status === 'failed' ? (
              <Text>
                <Text color="error">{s.exitCode === undefined ? 'failed' : `exit ${s.exitCode}`}</Text>
                <Text dimColor> · {shellTime(ms)}</Text>
              </Text>
            ) : (
              <Text dimColor>{s.status === 'background' ? 'in background' : shellTime(ms)}</Text>
            )}
          </Box>
        </Box>
      )
    }
    const helperRow = ({ agent: a, depth }: { agent: ToolkitAgent; depth: number }, i: number) => {
      const isOn = isWorking(a)
      const mark = isOn ? { mark: DOTS[(frame + i * 3) % DOTS.length] ?? '⠋', color: 'claude' } : endMark(a)
      const ms = helperMs(a)
      const tokens = Math.round(tweened(`helper:${a.id}`, a.tokens, now, isMoving))
      return (
        <Box justifyContent="space-between" columnGap={2}>
          <Box flexShrink={1}>
            {label(i === 0 ? 'Helpers' : '')}
            <Text color={mark.color} backgroundColor={lit(a.endedAt)}>
              {mark.mark}{' '}
            </Text>
            <Box flexWrap="wrap" columnGap={2} flexShrink={1}>
              <Box width={WORK_COLUMN} flexShrink={1}>
                <Text wrap="truncate-end">
                  {depth > 0 ? `${'  '.repeat(depth - 1)}↳ ` : null}
                  <Text color="permission">{MODELS.find(m => m.key === a.model)?.short ?? 'Helper'}</Text>
                  <Text backgroundColor={lit(a.startedAt)}>
                    {'  '}
                    {a.task}
                  </Text>
                </Text>
              </Box>
              <Text dimColor wrap="truncate-end">
                {helperDoing(a)}
              </Text>
            </Box>
          </Box>
          <Box flexShrink={0} gap={1}>
            <Text dimColor>
              {amount(tokens)} · {money(a.costUsd ?? 0)} · {minSec(ms)}
            </Text>
            {isOn ? (
              <Button key={`stop-${a.id}`} plain onPress={() => pressStop($, a.id)}>
                <Text color="error">{stopArmed === a.id ? 'Sure? ■' : '■'}</Text>
              </Button>
            ) : (
              <Text> </Text>
            )}
          </Box>
        </Box>
      )
    }

    // Warnings sit on top of everything else, minimized or not: the folder check, then the wrap-up nudge.
    const folderRow =
      folderWarning == null ? null : (
        <Box gap={1} justifyContent="flex-end">
          <Text color="warning" wrap="truncate-end">
            ⚠ {folderText(folderWarning)}
          </Text>
          <Button key="folder-ok" label="Got it" onPress={() => update($, folderWarningA, () => null)} />
        </Box>
      )
    const nudgeRow =
      nudge == null ? null : (
        <Box gap={1} justifyContent="flex-end">
          <Text color="warning" wrap="truncate-end">
            ⚠ {nudgeText(nudge, now ?? 0)}
          </Text>
          <Button key="nudge-compact" label="Compact" variant="primary" onPress={() => compactFromNudge($)} />
          <Button key="nudge-clear" label={clearArmed ? 'Sure? Clear' : 'Clear'} onPress={() => pressClear($, true)} />
          <Button key="nudge-later" label="Not now" onPress={() => dismissNudge($)} />
        </Box>
      )
    // The strip: two labeled lines above the prompt, Session and Limits. A part that doesn't fit the window moves to a
    // new line inside its own row, under the first part, so nothing falls off.
    const blocks = (percent: number, cells = METER) => {
      const m = meter(percent, cells)
      return (
        <Text>
          <Text color={tone(percent)}>{m.full}</Text>
          {m.part ? (
            <Text color={tone(percent)} backgroundColor="subtle">
              {m.part}
            </Text>
          ) : null}
          <Text backgroundColor="subtle">{m.empty}</Text>
        </Text>
      )
    }
    // The controls box opens with ▴; while the work view shows, it stays tucked away unless opened this turn.
    const isControlsShown = controlsOpen && (!isLive || peek)
    const isBeat = e.props.isWorking && Math.floor(now / 1000) % 2 === 1
    const contextShown = usage?.contextPercent == null ? null : tweened('context', usage.contextPercent, now, isMoving)
    const contextPart =
      contextShown === null || usage === null ? (
        <Text dimColor wrap="truncate-end">
          Context shows after first reply
        </Text>
      ) : (
        <Text wrap="truncate-end">
          <Text dimColor>Context </Text>
          {blocks(contextShown)}
          <Text> {Math.round(contextShown)}%</Text>
          <Text dimColor>
            {'  '}
            {amount(usage.contextTokens ?? 0)}/{amount(usage.contextWindow)}
          </Text>
        </Text>
      )
    // A pace warning keeps the reset time after it, dim (Batch 52). isNoteOut leaves the week's reset time out.
    const limitPart = (label: string, l: ToolkitLimit, isNoteOut = false) => {
      const t = limitText(l, now, isShortLimits)
      const then = t.isPace ? resetText(l, now, isShortLimits) : ''
      return (
        <Text wrap="truncate-end">
          <Text dimColor>{label} </Text>
          {blocks(tweened(`limit:${l.kind}`, t.used, now, isMoving))}
          <Text> {t.left}</Text>
          {t.note && !isNoteOut ? (
            <Text color={t.isPace ? 'warning' : undefined} dimColor={!t.isPace}>
              {' '}
              · {t.note}
            </Text>
          ) : null}
          {then ? <Text dimColor>{` · ${then}`}</Text> : null}
        </Text>
      )
    }
    const fiveHourLimit = usage?.limits.find(l => l.kind === 'five_hour')
    const weekLimit = usage?.limits.find(l => l.kind === 'seven_day')
    // The rows the strip takes once its parts that don't fit move to new lines, so the work view leaves room for it.
    const sessionWidth = `${amount(sessionTokens)} tokens · ${money(usage?.costUsd ?? 0)} at API prices`.length
    const contextWidth =
      contextShown === null || usage === null
        ? 'Context shows after first reply'.length
        : `Context ${' '.repeat(METER)} ${Math.round(contextShown)}%  ${amount(usage.contextTokens ?? 0)}/${amount(usage.contextWindow)}`
            .length
    const modelWidth =
      `${modelName}${takesEffort && effortLabel(effort) ? ` · ${effortLabel(effort)}` : ''}`.length + 2
    const limitWidth = (name: string, l: ToolkitLimit, isShort: boolean, isNoteOut = false) => {
      const t = limitText(l, now, isShort)
      const notes = [isNoteOut ? '' : t.note, t.isPace ? resetText(l, now, isShort) : ''].filter(Boolean)
      return `${name} ${' '.repeat(METER)} ${t.left}${notes.map(n => ` · ${n}`).join('')}`.length
    }
    const limitWidthsOf = (isShort: boolean, isWeekNoteOut = false) => [
      ...(fiveHourLimit === undefined ? [] : [limitWidth('5h', fiveHourLimit, isShort)]),
      ...(weekLimit === undefined ? [] : [limitWidth('Week', weekLimit, isShort, isWeekNoteOut)]),
    ]
    // The 5-hour and week windows share one row: where the full notes don't fit, the short ones do. A pace warning
    // keeps the 5-hour reset time, so while it shows, the week's reset time steps aside where the row is still short of
    // room (Batch 52). Past that, in a narrow window, the week moves to a row of its own.
    const limitRoom = e.props.bodyColumns - STRIP_LABEL
    const rowWidth = (widths: number[]) => widths.reduce((n, w) => n + w + 3, -3)
    const isShortLimits = rowWidth(limitWidthsOf(false)) > limitRoom
    const isWeekNoteOut =
      isShortLimits &&
      fiveHourLimit !== undefined &&
      limitText(fiveHourLimit, now, true).isPace &&
      rowWidth(limitWidthsOf(true)) > limitRoom
    const limitWidths = limitWidthsOf(isShortLimits, isWeekNoteOut)
    // Once the folder check has run, the project's name, bold and in its color, takes the place of "Session"; the
    // line's figures move right to make room.
    const sessionLabel = project != null && projectColor ? Math.max(STRIP_LABEL, project.name.length + 4) : STRIP_LABEL
    // While Claude works, the three bars share the second row (Batch 51), under the session's tokens, cost, and model
    // (Batch 53). Context reads how full it is, beside limits that read how much is left, and the 5-hour bar keeps its
    // reset time (Batch 52). Context's token count and the week's reset time come back when Claude finishes; a pace
    // warning turns the 5-hour "left" amber until then.
    const isGaugeRow = e.props.isWorking
    // Before the first reply, one short note stands in for the bars that haven't come yet.
    const hasLimits = fiveHourLimit !== undefined || weekLimit !== undefined
    const waitNote =
      contextShown === null || usage === null
        ? hasLimits
          ? null
          : 'Context, 5h, and Week show after first reply'
        : hasLimits
          ? null
          : '5h and Week show after first reply'
    const gaugeWidth = (name: string, text: string) => `${name} ${' '.repeat(WORKING_METER)} ${text}`.length
    const fiveHourReset = fiveHourLimit === undefined ? '' : resetText(fiveHourLimit, now, true)
    const gaugeWidths = [
      ...(contextShown === null || usage === null ? [] : [gaugeWidth('Context', `${Math.round(contextShown)}% full`)]),
      ...(waitNote === null ? [] : [waitNote.length]),
      ...(fiveHourLimit === undefined
        ? []
        : [gaugeWidth('5h', `${limitText(fiveHourLimit, now, true).left}${fiveHourReset ? ` · ${fiveHourReset}` : ''}`)]),
      ...(weekLimit === undefined ? [] : [gaugeWidth('Week', limitText(weekLimit, now, true).left)]),
    ]
    const lineRoom = e.props.bodyColumns - sessionLabel - modelWidth - 3
    // The strip clock (Batch 56): this request's time from Enter, ticking while Claude works, on the top line where it
    // fits without a new row, else beside the bars. In the app, whose band can be narrower than bodyColumns says, it
    // always sits beside the bars. Between turns, the last request's time stays where the top line has room; the Done
    // line holds it where it doesn't.
    const clock =
      isLive && run
        ? { label: 'this request', time: ticking(at - run.startedAt) }
        : !e.props.isWorking && done?.endedAt !== undefined
          ? { label: 'last request', time: ticking(done.tookMs) }
          : null
    const clockWidth = clock === null ? 0 : `${clock.label} ${clock.time}`.length
    const topWidths = isGaugeRow ? [sessionWidth] : [sessionWidth, contextWidth]
    const isClockOnTop =
      clock !== null && !isApp && packRows([...topWidths, clockWidth], 3, lineRoom) === packRows(topWidths, 3, lineRoom)
    const isClockBeside = clock !== null && isGaugeRow && !isClockOnTop
    const clockPart =
      clock === null ? null : (
        <Text wrap="truncate-end">
          <Text dimColor>{clock.label} </Text>
          {clock.time}
        </Text>
      )
    const stripRows = isGaugeRow
      ? packRows([sessionWidth], 3, lineRoom) +
        packRows(isClockBeside ? [...gaugeWidths, clockWidth] : gaugeWidths, GAUGE_GAP, e.props.bodyColumns - STRIP_LABEL)
      : packRows([sessionWidth, contextWidth], 3, lineRoom) +
        packRows(limitWidths.length > 0 ? limitWidths : ['5h and Week show after first reply'.length], 3, e.props.bodyColumns - STRIP_LABEL)
    const gauge = (label: string, percent: number, text: string, isWarn: boolean, note = '') => (
      <Text wrap="truncate-end">
        <Text dimColor>{label} </Text>
        {blocks(percent, WORKING_METER)}
        <Text color={isWarn ? 'warning' : undefined}> {text}</Text>
        {note ? <Text dimColor>{` · ${note}`}</Text> : null}
      </Text>
    )
    const limitGauge = (label: string, l: ToolkitLimit) => {
      const t = limitText(l, now, true)
      const note = l.kind === 'five_hour' ? fiveHourReset : ''
      return gauge(label, tweened(`limit:${l.kind}`, t.used, now, isMoving), t.left, t.isPace, note)
    }
    const gauges = [
      contextShown === null || usage === null ? null : gauge('Context', contextShown, `${Math.round(contextShown)}% full`, false),
      waitNote === null ? null : (
        <Text dimColor wrap="truncate-end">
          {waitNote}
        </Text>
      ),
      fiveHourLimit !== undefined ? limitGauge('5h', fiveHourLimit) : null,
      weekLimit !== undefined ? limitGauge('Week', weekLimit) : null,
      isClockBeside ? clockPart : null,
    ]
    const strip = (
      <Box flexDirection="column">
        <Box justifyContent="space-between" columnGap={3}>
          <Box flexShrink={1}>
            <Box width={sessionLabel} flexShrink={0}>
              <Text>
                <Text color="claude" dimColor={isBeat}>
                  ◆
                </Text>
                {project != null && projectColor ? (
                  <Text color={projectColor.hex} bold>
                    {` ${project.name}`}
                  </Text>
                ) : (
                  <Text dimColor> Session</Text>
                )}
              </Text>
            </Box>
            <Box flexWrap="wrap" columnGap={3} flexShrink={1}>
              <Text wrap="truncate-end">
                {amount(Math.round(tweened('tokens', sessionTokens, now, isMoving)))}
                <Text dimColor> tokens · </Text>
                {money(tweened('cost', usage?.costUsd ?? 0, now, isMoving))}
                <Text dimColor> at API prices</Text>
              </Text>
              {isGaugeRow ? null : contextPart}
              {isClockOnTop ? clockPart : null}
            </Box>
          </Box>
          <Box flexShrink={0} gap={1}>
            <Text>
              <Text color="claude">{modelName}</Text>
              {takesEffort && effortLabel(effort) ? (
                <Text>
                  <Text dimColor> · </Text>
                  <Text color="permission">{effortLabel(effort)}</Text>
                </Text>
              ) : null}
            </Text>
            {isControlsShown ? (
              <Button key="close-controls" label="▾" plain onPress={() => setControlsOpen($, false)} />
            ) : (
              <Button key="restore" label="▴" plain onPress={() => setControlsOpen($, true)} />
            )}
          </Box>
        </Box>
        {isGaugeRow ? (
          <Box>
            <Box width={STRIP_LABEL} flexShrink={0} />
            <Box flexWrap="wrap" columnGap={GAUGE_GAP} flexShrink={1}>
              {gauges}
            </Box>
          </Box>
        ) : (
          <Box>
            <Box width={STRIP_LABEL} flexShrink={0}>
              <Text dimColor>{'  '}Limits</Text>
            </Box>
            <Box flexWrap="wrap" columnGap={3} flexShrink={1}>
              {fiveHourLimit === undefined && weekLimit === undefined ? (
                <Text dimColor wrap="truncate-end">
                  5h and Week show after first reply
                </Text>
              ) : null}
              {fiveHourLimit !== undefined ? limitPart('5h', fiveHourLimit) : null}
              {weekLimit !== undefined ? limitPart('Week', weekLimit, isWeekNoteOut) : null}
            </Box>
          </Box>
        )}
      </Box>
    )

    // The band shows at most maxRows rows, and a taller one scrolls from the top, which takes the strip out of view. So
    // where the open box and the strip don't fit on their own, the session's time leaves the box (Batch 71), and the
    // work view gets the rows still left.
    const bandRows = e.props.maxRows - (folderWarning == null ? 0 : 1) - (nudge == null ? 0 : 1) - stripRows
    const isTimeOut = isControlsShown && pending == null && fullRows > bandRows && timeRowsOf([]) < timeRows
    const controlsRows = !isControlsShown ? 0 : isTimeOut ? fullRows - timeRows + timeRowsOf([]) : fullRows
    const shownTime = isTimeOut ? [] : timeParts
    const hasTimeRow = pending != null || shownTime.length > 0 || remote != null
    const room = e.props.bodyColumns - STRIP_LABEL - 1
    // Helpers still working are the last lines to give way, the newest first: the line under the prompt counts them all.
    const workingKeys = nest(agents)
      .filter(x => isWorking(x.agent))
      .map(x => `helper:${x.agent.id}`)
      .reverse()
    const helperPart = ({ agent: a }: { agent: ToolkitAgent }) => ({
      key: `helper:${a.id}`,
      rows: packRows([WORK_COLUMN, helperDoing(a).length], 2, room - 6 - helperEnd(a).length),
      ...(workingKeys.includes(`helper:${a.parentId}`) ? { under: `helper:${a.parentId}` } : {}),
    })

    let work: RenderElement | null = null
    if (isLive && run) {
      const turnTokens = Math.max(0, sessionTokens - (run.tokensAtStart ?? sessionTokens))
      const turnOut = Math.min(turnTokens, run.outTokens ?? 0)
      const turnCost =
        run.costAtStart != null && usage?.costUsd != null ? Math.max(0, usage.costUsd - run.costAtStart) : null
      const isSlowAction = at - run.doingSince >= SLOW_STEP_MS
      const started = `started ${localClock(run.startedAt, at)} · ${ticking(at - run.startedAt)} so far`
      const ends =
        todos.length === 0
          ? null
          : finish === null
            ? '· ends: estimate after this step'
            : `· ends about ${localClock(finish, at)}, ${leftText(finish - at)}`
      const helpers = nest(agents)

      // The work view gives way least needed first: the gray rows, the checklist, the Time line, finished helpers, the
      // oldest shells, the Now line, then helpers still working, and Steps where the open box needs its row. Each
      // line's rows come from its parts' widths, a column to spare.
      const turnWidth =
        `this turn ${amount(turnTokens - turnOut)} in · ${amount(turnOut)} out${turnCost === null ? '' : ` · ${money(turnCost)}`}`.length
      const stepWidth =
        todos.length === 0
          ? `${spin} Working`.length
          : `${completed} of ${todos.length}${current === undefined ? '' : ` · ${spin} ${current.activeForm} · ${ticking(stepMs)}`}`.length
      const barWidth = todos.length === 0 ? STEPS_BAR - 1 : todos.length * (cells + 1) - 1
      const listWidths = [
        ...(folded > 0 ? [`✓ ${folded} done`] : []),
        ...listed.slice(0, MAX_ITEMS).map(t => `✓ ${t.content}`),
        ...(more > 0 ? [`… ${more} more`] : []),
      ].map(w => w.length)
      const parts = [
        { key: 'steps', rows: packRows([barWidth, stepWidth], 2, room - turnWidth - 3) },
        { key: 'checklist', rows: todos.length === 0 ? 0 : packRows(listWidths, 2, room) },
        { key: 'gray', rows: shells.length + agents.length > 0 ? 4 : 3 },
        { key: 'time', rows: packRows(ends === null ? [started.length] : [started.length, ends.length], 1, room) },
        { key: 'now', rows: 1 },
        ...shells.map(s => ({ key: `shell:${s.id}`, rows: packRows([WORK_COLUMN, s.why.length], 2, room - 4 - shellEnd(s).length) })),
        ...helpers.map(helperPart),
      ]
      const shellKeys = (status: readonly ToolkitShell['status'][]) =>
        shells.filter(s => status.includes(s.status)).map(s => `shell:${s.id}`)
      const kept = fitParts(bandRows - controlsRows, parts, [
        'gray',
        'checklist',
        'time',
        ...helpers.filter(x => !isWorking(x.agent)).map(x => `helper:${x.agent.id}`),
        ...shellKeys(['done', 'background']),
        ...shellKeys(['failed']),
        ...shellKeys(['running']),
        'now',
        ...workingKeys,
        ...(isControlsShown ? ['steps'] : []),
      ])
      const isGray = kept.has('gray')
      const shownShells = shells.filter(s => kept.has(`shell:${s.id}`))
      const shownHelpers = helpers.filter(x => kept.has(`helper:${x.agent.id}`))

      work = (
        <Box flexDirection="column">
          {kept.has('steps') ? (
            <Box justifyContent="space-between" columnGap={3}>
              <Box flexShrink={1}>
                {label('Steps')}
                <Box flexWrap="wrap" columnGap={2} flexShrink={1}>
                  {stepsBar}
                  {stepText}
                </Box>
              </Box>
              <Box flexShrink={0}>{turnPart(turnTokens, turnOut, turnCost)}</Box>
            </Box>
          ) : null}
          {todos.length > 0 && kept.has('checklist') ? checklist : null}
          {isGray ? grayRow() : null}
          {kept.has('time') ? (
            <Box>
              {label('Time')}
              <Box flexWrap="wrap" columnGap={1} flexShrink={1}>
                <Text wrap="truncate-end">
                  <Text dimColor>started </Text>
                  {localClock(run.startedAt, at)}
                  <Text dimColor> · </Text>
                  {ticking(at - run.startedAt)} so far
                </Text>
                {todos.length === 0 ? null : finish === null ? (
                  <Text dimColor wrap="truncate-end">
                    {ends}
                  </Text>
                ) : (
                  <Text wrap="truncate-end">
                    <Text dimColor>· ends about </Text>
                    <Text backgroundColor={lit(lastDone)}>{localClock(finish, at)}</Text>
                    <Text dimColor>, {leftText(finish - at)}</Text>
                  </Text>
                )}
              </Box>
            </Box>
          ) : null}
          {isGray && kept.has('time') ? grayRow() : null}
          {kept.has('now') ? (
            <Box>
              {label('Now')}
              <Text wrap="truncate-end" color={isSlowAction ? 'warning' : undefined} backgroundColor={lit(run.doingSince)}>
                {run.doing}
              </Text>
            </Box>
          ) : null}
          {isGray && kept.has('now') ? grayRow() : null}
          {shownShells.length + shownHelpers.length > 0 ? (
            <Box flexDirection="column">
              {shownShells.map(shellRow)}
              {shownHelpers.map(helperRow)}
              {isGray ? grayRow() : null}
            </Box>
          ) : null}
        </Box>
      )
    } else {
      // After the turn, the gray row gives way first, then the Done line, then the helpers.
      const isDone = done != null && !e.props.isWorking
      const helpers = nest(agents.filter(isWorking))
      const parts = [...(isDone ? [{ key: 'done', rows: 1 }] : []), ...helpers.map(helperPart), { key: 'gray', rows: 1 }]
      const kept = fitParts(bandRows - controlsRows, parts, ['gray', 'done', ...workingKeys])
      const d = isDone && kept.has('done') ? doneLine(done, now) : null
      const shownHelpers = helpers.filter(x => kept.has(`helper:${x.agent.id}`))
      if (d !== null || shownHelpers.length > 0) {
        work = (
          <Box flexDirection="column">
            {d === null || done == null ? null : (
              <Box justifyContent="space-between" columnGap={3}>
                <Box flexShrink={1}>
                  {label('Done')}
                  <Text wrap="truncate-end">
                    <Text color={d.color}>{d.mark}</Text> {d.text}
                  </Text>
                </Box>
                {done.tokens === undefined ? null : (
                  <Box flexShrink={0}>{turnPart(done.tokens, Math.min(done.tokens, done.tokensOut ?? 0), done.costUsd ?? null)}</Box>
                )}
              </Box>
            )}
            {shownHelpers.map(helperRow)}
            {kept.has('gray') ? grayRow() : null}
          </Box>
        )
      }
    }

    // Everything stacks above the strip: warnings, the work view, then the controls.
    const band = (controls: RenderElement | null) => (
      <Box flexDirection="column">
        {folderRow}
        {nudgeRow}
        {work}
        {controls}
        {strip}
      </Box>
    )

    if (!isControlsShown) return band(null)

    // A session on an older version lights none of the buttons, so a press on its family's moves it to the new one.
    const shownModel = pending?.model ? modelLabel(pending.model) : modelName
    const shownEffort = pending?.effort ?? effort
    const whyNoEffort = hasEffort
      ? `${modelName} doesn't use an effort setting.`
      : "This version of Claude Code doesn't have /effort."

    const waiting =
      pending == null ? null : (
        <Text dimColor wrap="truncate-end">
          {e.props.isWorking ? `Switches to ${pendingTarget} when Claude finishes` : `Switching to ${pendingTarget}…`}
        </Text>
      )

    // The full panel follows docs\design\batch-50-bar-layout-picks.html (A). Its widths and the rows it takes are
    // worked out above the work view, which leaves room for it.
    // The Color label, then the swatches, each `cells` wide with the one in use marked ✓, then the color's name where
    // there's room.
    const colors =
      project != null && projectColor
        ? (cells: number, hasName: boolean) => (
            <Box flexShrink={1}>
              <Box width={LABEL_WIDTH} flexShrink={0}>
                <Text dimColor>COLOR</Text>
              </Box>
              <Box gap={1} flexWrap="wrap" flexShrink={1}>
                {PROJECT_COLORS.map(c => {
                  const swatch = (
                    <Text backgroundColor={c.hex} color="inverseText">
                      {c.key === project.color ? (cells === 2 ? '✓ ' : ' ✓ ') : cells === 2 ? '  ' : '   '}
                    </Text>
                  )
                  // In the app, the color in use is drawn as text, not a button, so its ✓ keeps its own color on the
                  // fill. A press on it does nothing anyway.
                  if (isApp && c.key === project.color) return swatch
                  return filled(
                    c.hex,
                    <Button key={`color-${c.key}`} plain onPress={() => (c.key === project.color ? undefined : setProjectColor($, c.key))}>
                      {swatch}
                    </Button>,
                  )
                })}
                {hasName ? <Text dimColor>{projectColor.label}</Text> : null}
              </Box>
            </Box>
          )
        : null
    // A model or effort: the one in use sits on a colored block.
    const chip = (key: string, label: string, isPicked: boolean, color: string, onPress: () => void, isDim = false) =>
      filled(
        isPicked ? color : undefined,
        <Button key={key} plain dimColor={isDim} onPress={onPress}>
          <Text backgroundColor={isPicked ? color : undefined} color={isPicked ? 'inverseText' : undefined}>
            {` ${label} `}
          </Text>
        </Button>,
      )
    // A setting's pill, green while it's on. Its key is named for what a press does: Clean View's reads clean-off while
    // it's on. What each setting does is in Help.
    const pill = (isOn: boolean, key: string, text: string, onPress: () => void) =>
      filled(
        isOn ? 'success' : 'subtle',
        <Button key={key} plain onPress={onPress}>
          <Text backgroundColor={isOn ? 'success' : 'subtle'} color={isOn ? 'inverseText' : 'text'}>
            {` ${text} `}
          </Text>
        </Button>,
      )
    // A launch button: its icon in its color, then its name. Lit, it draws as it does under the pointer (Batch 61).
    const launchButton = (key: string, icon: string, color: string, name: string, onPress: () => void, isLit = false) => (
      // In the app the fill goes on this Box, so a blink doesn't change the tree around the Button.
      <Box flexShrink={0} backgroundColor={isApp && isLit ? 'subtle' : undefined}>
        {isLit ? (
          <Button key={`launch-${key}`} plain onPress={onPress}>
            <Text inverse>
              <Text color={color}>{icon}</Text> {name}
            </Text>
          </Button>
        ) : (
          <Button key={`launch-${key}`} plain onPress={onPress}>
            <Text color={color}>{icon}</Text> {name}
          </Button>
        )}
      </Box>
    )
    // One of the box's rows: the gray label and first group held together, the other groups after a gap, wrapping
    // where they don't fit; then the setting on the right, its label and control in the fixed-width column.
    const boxRow = (label: string, groups: (RenderElement | null)[], setting: { label: string; control: RenderElement } | null) => (
      <Box flexWrap="wrap" columnGap={GROUP_GAP} justifyContent="space-between">
        {groups.length === 0 && !isSideBySide ? null : (
          <Box flexWrap="wrap" columnGap={GROUP_GAP} flexShrink={1}>
            <Box flexShrink={0}>
              <Box width={ROW_LABEL} flexShrink={0}>
                <Text dimColor>{label}</Text>
              </Box>
              {groups[0] ?? null}
            </Box>
            {groups.slice(1)}
          </Box>
        )}
        {setting === null ? null : (
          <Box width={rightWidth} flexShrink={0}>
            <Box width={RIGHT_LABEL} flexShrink={0}>
              <Text dimColor>{setting.label}</Text>
            </Box>
            {setting.control}
          </Box>
        )}
      </Box>
    )

    return band(
      <Box>
        <Box flexDirection="column" width={width} borderStyle="round" borderColor="warning" paddingX={1}>
          <Box justifyContent="space-between" gap={1}>
            <Box columnGap={2} flexShrink={1} flexWrap="wrap">
              <Text color="claude" bold wrap="truncate-end">
                {TITLE}
              </Text>
              {colors !== null && isColorOnTitle ? colors(3, true) : null}
            </Box>
            <Box gap={2} flexShrink={0} width={isTabAligned ? alignedRest : undefined} justifyContent="space-between">
              {isTabOnTitle && tabLaunch
                ? launchButton(
                    tabLaunch.key,
                    tabLaunch.icon,
                    tabLaunch.color,
                    tabLaunch.label,
                    () => launch($, tabLaunch.key),
                    isTabLit,
                  )
                : null}
              <Box gap={2} flexShrink={0}>
                {isVersionOnTitle ? <Text dimColor>v{version}</Text> : null}
                <Button key="help" label="?" plain onPress={() => openHelp($)} />
                <Button key="minimize" label="▾" plain onPress={() => setControlsOpen($, false)} />
              </Box>
            </Box>
          </Box>
          {boxRow(
            'MODEL',
            [
              <Box gap={chipGap} flexShrink={0}>
                {MODELS.map((m, i) =>
                  chip(`model-${m.key}`, modelChips[i] ?? m.label, m.label === shownModel, 'claude', () =>
                    m.label === shownModel ? undefined : switchModel($, m.key),
                  ),
                )}
              </Box>,
            ],
            {
              label: 'EFFORT',
              control: (
                <Box gap={chipGap} flexShrink={0}>
                  {EFFORTS.map((x, i) =>
                    chip(
                      `effort-${x.key}`,
                      effortChips[i] ?? x.label,
                      takesEffort && x.key === shownEffort,
                      'permission',
                      () =>
                        !takesEffort ? $.ui.toast(whyNoEffort) : x.key === shownEffort ? undefined : switchEffort($, x.key),
                      !takesEffort,
                    ),
                  )}
                </Box>
              ),
            },
          )}
          {colors !== null && !isColorOnTitle ? colors(isSlim ? 2 : 3, hasColorName) : null}
          {boxRow(
            'SESSION',
            [
              ...sessionLaunches.map(l =>
                launchButton(l.key, l.icon, l.color, sessionName(l), () => launch($, l.key, startMessage), l.key === 'tab' && isTabLit),
              ),
              ...FRESH.map(f =>
                launchButton(f.key, f.icon, f.color, f.key === 'clear' ? clearLabel : f.label, () =>
                  f.key === 'clear' ? pressClear($) : launch($, f.key),
                ),
              ),
            ],
            {
              label: 'CLEAN VIEW',
              control: pill(cleanView, cleanView ? 'clean-off' : 'clean-on', cleanView ? '● On' : '○ Off', () =>
                setCleanView($, !cleanView),
              ),
            },
          )}
          {boxRow(
            'TOOLS',
            [
              ...toolLaunches.map(l => launchButton(l.key, l.icon, l.color, toolName(l), () => launch($, l.key, startMessage))),
              version !== null && !isVersionOnTitle ? <Text dimColor>v{version}</Text> : null,
            ],
            { label: 'HELPERS', control: pill(false, `helpers-${nextHelper}`, helperLabel, () => setHelperMode($, nextHelper)) },
          )}
          {hasTimeRow
            ? boxRow(
                shownTime.length > 0 && waiting === null ? 'TIME' : '',
                waiting !== null
                  ? [waiting]
                  : [
                      ...shownTime.map(p => (
                        <Text>
                          <Text dimColor>{p.label} </Text>
                          {duration(p.ms)}
                        </Text>
                      )),
                      ...(hasThisSession && !isTimeOut ? [<Text dimColor>this session</Text>] : []),
                    ],
                remote == null
                  ? null
                  : {
                      label: 'REMOTE',
                      control: pill(remote, remote ? 'remote-off' : 'remote-on', remote ? '● On' : '○ Off', () => setRemote($, !remote)),
                    },
              )
            : null}
        </Box>
      </Box>,
    )
  })

  // Clean View: tool calls and their output draw nothing; Claude's words, the checklist and the spinner stay.
  on('ui.render', { component: 'ToolUse' }, async ($, e, next) => {
    if (KEEP_ROWS.includes(e.props.tool) || !(await read($, cleanViewA))) return next(e)
    const { Box } = $.ui.resolve(e)
    return <Box />
  })

  on('ui.render', { component: 'ToolResult' }, async ($, e, next) => {
    if (KEEP_ROWS.includes(e.props.tool) || !(await read($, cleanViewA))) return next(e)
    const { Box } = $.ui.resolve(e)
    return <Box />
  })

  on('ui.render', { component: 'ToolGroup' }, async ($, e, next) => {
    if (!(await read($, cleanViewA))) return next(e)
    const { Box } = $.ui.resolve(e)
    return <Box />
  })

  // Helper agents: Fast & Cheap runs each on Haiku, Same as me on Claude's own model. Forks always inherit. Each
  // helper that starts gets a line in the work view.
  on('agent.spawn', async ($, e, next) => {
    const mode = e.fork ? null : await read($, helperModeA)
    const result = await next(mode === 'fast' ? { ...e, model: 'haiku' } : mode === 'same' ? { ...e, model: e.parentModel } : e)
    if (result.agentId !== undefined) await startHelper($, result.agentId, e.parentAgentId, e.description, result.model)
    return result
  }).catch(($, e, next) => next(e))

  // Lowest that fits: Claude picks each helper's model, told to pick the lowest that fits.
  on('prompt.compose', async ($, e, next) => {
    const result = await next(e)
    try {
      if (!e.tools.includes('Agent') || (await read($, helperModeA)) !== 'lowest') return result
      return { sections: [...result.sections, { id: 'ap-toolkit:helpers', text: LOWEST_THAT_FITS, scope: 'session' }] }
    } catch {
      return result
    }
  })

  // Permission prompts and MCP questions get a "Needs you" alert too; the toolkit's own notices are left alone.
  // The session's folder changed, as when the Claude app moves a spare session into the folder picked (Batch 57).
  on('classic.CwdChanged', async ($, e, next) => {
    const result = await next(e)
    await recheckFolder($)
    return result
  })

  on('classic.Notification', async ($, e, next) => {
    const result = await next(e)
    if (isAlerting && ASKING_NOTICES.includes(e.notification_type)) alertLater($, e.message)
    return result
  })

  on('ui.render', { component: 'Pane', requestId: HELP_PANE }, async ($, e) => {
    const { Markdown } = $.ui.resolve(e)
    return <Markdown text={helpText((await read($, systemA)) ?? 'windows')} />
  })

  // Terminal's menu: each project with its color swatch, folder name, and folder, and Remove or Add back.
  on('ui.render', { component: 'Pane', requestId: MENU_PANE }, async ($, e) => {
    const entries = await read($, menuA)
    const { Box, Button, Text } = $.ui.resolve(e)
    if (entries == null) return <Text dimColor>Reading the menu…</Text>
    const shown = entries.filter(m => !m.isRemoved)
    const removed = entries.filter(m => m.isRemoved)
    const nameWidth = Math.max(0, ...entries.map(m => m.name.length))
    const row = (m: ToolkitMenuEntry) => (
      <Box gap={1}>
        {m.isRemoved ? (
          <Text dimColor>░░</Text>
        ) : (
          <Text backgroundColor={PROJECT_COLORS.find(c => c.key === m.color)?.hex}>{'  '}</Text>
        )}
        <Box width={nameWidth} flexShrink={0}>
          <Text dimColor={m.isRemoved}>{m.name}</Text>
        </Box>
        <Box flexGrow={1} flexShrink={1}>
          <Text dimColor wrap="truncate-end">
            {m.dir}
          </Text>
        </Box>
        <Button
          key={`menu-${m.isRemoved ? 'add' : 'remove'}-${m.key}`}
          label={m.isRemoved ? 'Add back' : 'Remove'}
          variant="secondary"
          onPress={() => setMenuRemoved($, m.key, !m.isRemoved)}
        />
      </Box>
    )
    return (
      <Box flexDirection="column" gap={1}>
        <Text bold color="claude">
          Terminal's menu
        </Text>
        <Text>Each project here has an entry in the ∨ menu next to Terminal's +. It opens a tab there, in the project's color, with Claude running.</Text>
        {entries.length === 0 ? (
          <Text dimColor>No projects yet. A folder with its own CLAUDE.md, or a Git folder, joins the first time Claude starts there.</Text>
        ) : null}
        {shown.length > 0 ? <Box flexDirection="column">{shown.map(row)}</Box> : null}
        {removed.length > 0 ? (
          <Box flexDirection="column">
            <Text dimColor>Removed</Text>
            {removed.map(row)}
          </Box>
        ) : null}
        <Text dimColor>Terminal shows a change the next time it starts. A project whose folder is gone leaves the menu by itself.</Text>
      </Box>
    )
  })

  on('ui.render', { component: 'Pane', requestId: REPORT_PANE }, async ($, e) => {
    const r = await read($, reportA)
    const { Box, Button, Text } = $.ui.resolve(e)
    if (r == null) return <Text dimColor>Working out the report…</Text>

    const isNarrow = e.props.bodyColumns < 72
    // Shares go by time where the period has it; days backfilled before version 2 have request counts only.
    const byTime = r.ms > 0
    const share = (t: { requests: number; ms: number }) =>
      Math.round(((byTime ? t.ms : t.requests) / Math.max(1, byTime ? r.ms : r.requests)) * 100)
    const worth = Math.round((r.ms / 3_600_000) * rate)
    const headline =
      r.requests === 0
        ? 'Nothing yet for this period.'
        : [
            byTime ? `${duration(r.ms)} of Claude's work` : undefined,
            plural(r.sessions, 'session'),
            plural(r.requests, 'request'),
            byTime ? `≈ $${worth} of work at $${rate}/hr` : undefined,
          ]
            .filter(Boolean)
            .join(' · ')
    // Cost at API prices shows in one place: this period's, then all time's, on every tab. Days backfilled before cost
    // estimates have no cost, so a period with one says so rather than undercount it.
    const sinceText = r.firstDay === null ? '' : ` since ${shortDay(r.firstDay)}`
    const cost = [
      r.tab === 'all' ? undefined : r.hasCost ? `${dollars(r.costUsd)} ${PERIOD_WORDS[r.tab]}` : `not known ${PERIOD_WORDS[r.tab]}`,
      r.allHasCost ? `${dollars(r.allCostUsd)} all time` : r.tab === 'all' ? 'not known all time' : undefined,
    ]
      .filter(Boolean)
      .join(' · ')
    // Each type of work's share of the cost, lined up on the right.
    const typeCost = r.types.map(t => dollars(t.costUsd))
    const typeCostWidth = Math.max(0, ...typeCost.map(c => c.length))
    // The Year and All time tabs: each month's cost, its bar against the dearest month, and the running total.
    const dearest = Math.max(0, ...r.months.map(m => m.costUsd))
    let running = 0
    const months = r.months.map(m => {
      running += m.costUsd
      const label = `${MONTHS[Number(m.key.slice(5, 7)) - 1]?.slice(0, 3)} ${m.key.slice(0, 4)}`
      const from = r.firstDay !== null && r.firstDay.startsWith(m.key) && !r.firstDay.endsWith('-01') ? ` from ${shortDay(r.firstDay)}` : ''
      return { label: `${label}${from}`, percent: dearest > 0 ? (m.costUsd / dearest) * 100 : 0, cost: dollars(m.costUsd), total: dollars(running) }
    })
    const monthWidth = Math.max('month'.length, ...months.map(m => m.cost.length)) + 2
    const totalWidth = Math.max('running total'.length, ...months.map(m => m.total.length)) + 2
    const barWidth = isNarrow ? 8 : 16
    const usage = [
      `${short(r.tokensIn)} tokens in`,
      `${short(r.tokensOut)} out`,
      r.tokensCached > 0 ? `${short(r.tokensCached)} re-read from cache` : undefined,
      r.fiveHour !== null ? `5h ${r.fiveHour}% now` : undefined,
      r.week !== null ? `week ${r.week}%` : undefined,
    ]
      .filter(Boolean)
      .join(' · ')
    const own = r.ownCalls === 0 ? 'none' : `${plural(r.ownCalls, 'Haiku call')} · ${short(r.ownTokens)} tokens`

    return (
      <Box flexDirection="column" gap={1}>
        <Box flexDirection={isNarrow ? 'column' : 'row'} justifyContent="space-between">
          <Text bold color="claude">
            Today's report · {r.title}
          </Text>
          <Box gap={1}>
            {REPORT_TABS.map(t => (
              <Button
                key={`tab-${t.key}`}
                label={t.label}
                variant={t.key === r.tab ? 'primary' : 'secondary'}
                onPress={() => showReport($, t.key)}
              />
            ))}
          </Box>
        </Box>
        <Text>{headline}</Text>
        {cost !== '' ? (
          <Text wrap="truncate-end">
            <Text dimColor>API cost </Text>
            {cost}
            {r.allHasCost ? <Text dimColor>{sinceText}</Text> : null}
          </Text>
        ) : null}
        {r.allHasCost && r.hasCost && months.length > 0 ? (
          <Box flexDirection="column">
            <Text dimColor wrap="truncate-end">
              {'API cost by month'.padEnd(22 + barWidth)}
              {'month'.padStart(monthWidth)}
              {'running total'.padStart(totalWidth)}
            </Text>
            {months.map(m => (
              <Text wrap="truncate-end">
                <Text>{m.label.padEnd(22)}</Text>
                <Text color="claude">{bar(m.percent, barWidth)}</Text>
                <Text>{m.cost.padStart(monthWidth)}</Text>
                <Text>{m.total.padStart(totalWidth)}</Text>
              </Text>
            ))}
          </Box>
        ) : null}
        {r.types.length > 0 ? (
          <Box flexDirection="column">
            {r.types.map((t, i) => (
              <Text wrap="truncate-end">
                <Text>{t.label.padEnd(22)}</Text>
                <Text color="claude">{bar(share(t), barWidth)}</Text>
                <Text> {String(share(t)).padStart(3)}%</Text>
                <Text dimColor>
                  {'  '}
                  {[t.ms > 0 ? duration(t.ms) : undefined, plural(t.requests, 'request')].filter(Boolean).join(' · ')}
                </Text>
                {r.hasCost ? <Text> · {(typeCost[i] ?? '').padStart(typeCostWidth)}</Text> : null}
              </Text>
            ))}
          </Box>
        ) : null}
        <Box flexDirection="column">
          <Text wrap="truncate-end">
            <Text dimColor>Usage </Text>
            {usage}
          </Text>
          <Text wrap="truncate-end">
            <Text dimColor>Toolkit's own use </Text>
            {own}
          </Text>
        </Box>
        {r.check !== null ? <Text dimColor>{checkText(r.check)}</Text> : null}
        {r.waitMs > 0 ? (
          <Text dimColor>Time Claude waited on your answers is left out: {duration(r.waitMs)}.</Text>
        ) : null}
        {r.helperMs > 0 ? (
          <Text dimColor>
            Helpers worked {duration(r.helperMs)} beside Claude. They run side by side, so their time can add up past the clock.
          </Text>
        ) : null}
        {r.hasBackfill && r.liveSince !== null ? (
          <Text dimColor>
            Work before {localWhen(r.liveSince)} comes from past session files
            {r.hasCost ? '; its cost is estimated from tokens and model prices.' : ', which carry no cost.'}
          </Text>
        ) : null}
        {r.pastFailedAt ? (
          <Text>
            ⚠ Earlier days may be missing: on {localWhen(r.pastFailedAt)}, the toolkit couldn't finish reading your past session
            files. The first session you start after {localWhen(r.pastFailedAt + PAST_RETRY_MS)} tries again. If this stays, ask
            Claude why AP Toolkit can't read them.
          </Text>
        ) : null}
        {r.hasCost && r.byTimeUsd > 0 ? (
          <Text dimColor>
            {dollars(r.byTimeUsd)} of the cost by type of work is split by time, since the session files don't cover that
            work.
          </Text>
        ) : null}
      </Box>
    )
  })
}
