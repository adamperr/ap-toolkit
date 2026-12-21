// A switch pressed while Claude works waits here until the command runs.
export type ToolkitPending = { model?: string; effort?: string }

// One item of Claude's to-do list as the checklist draws it; `startedAt` while it's in progress, `doneAt` once done.
export type ToolkitTodo = {
  id?: string
  content: string
  activeForm: string
  status: 'pending' | 'in_progress' | 'completed'
  startedAt?: number
  doneAt?: number
}

// The turn Claude is working on: when it started, what it's doing now and since when, the tools it has used,
// and how long it has waited on the person's answers. The work view adds the session's tokens and cost when it
// started, the main loop's new tokens not yet counted into the report, the tokens Claude and helpers wrote this turn
// (`outTokens`), and the shells it ran and how many failed.
export type ToolkitRun = {
  startedAt: number
  doing: string
  doingSince: number
  tools: string[]
  waitMs?: number
  tokensAtStart?: number
  costAtStart?: number | null
  mainTokens?: number
  outTokens?: number
  shells?: number
  failed?: number
}

// One shell command in the work view: the command, the reason Claude gave, when it ran, and how it ended. A failed
// one keeps its exit code when the error names one.
export type ToolkitShell = {
  id: string
  command: string
  why: string
  startedAt: number
  endedAt?: number
  status: 'running' | 'done' | 'failed' | 'background'
  exitCode?: number
}

// The session's cost as Claude Code counts it, at the last time the report counted it, and when that count began
// (`$.session.usage().startedAt`; /clear starts it over).
export type ToolkitCostSeen = { usd: number; since: number }

// One local day of Today's report, kept in $.store as `day:YYYY-MM-DD:<session>` live and `day:YYYY-MM-DD:past`
// backfilled. Tokens in are new ones; `tokensCached` is what Claude re-read from cache. Tokens and cost include
// helper agents (backfilled from version 4 on). `ms` leaves out the time Claude waited on the person's answers, kept
// in `waitMs`. `helperMs` adds up helper agents' working time (from Batch 56), which runs beside Claude's, so it can
// pass the clock. A backfilled day's cost is estimated from tokens and model prices when `isCostEstimated`; days
// backfilled before version 3 have no cost. Each type of work keeps its share of the cost once `hasTypeCost`; a
// record kept before that is split once, by the session files' estimate or, where they don't cover it, by time
// (`isTypeCostByTime`).
export type ReportDay = {
  sessions: string[]
  requests: number
  ms: number
  types: Record<string, { requests: number; ms: number; costUsd?: number }>
  tokensIn: number
  tokensCached: number
  tokensOut: number
  costUsd: number
  ownCalls: number
  ownTokens: number
  waitMs?: number
  helperMs?: number
  isBackfilled?: boolean
  isCostEstimated?: boolean
  hasTypeCost?: boolean
  isTypeCostByTime?: boolean
}

export type ReportTab = 'today' | 'week' | 'month' | 'year' | 'all'

// The estimate check's record of one session, kept in $.store as `costCheck:<session>`: Claude Code's own cost for
// it, counted from `since` (`$.session.usage().startedAt`) to `at`. `estimateUsd` is the toolkit's estimate for the
// same span from the session files, once a later session has checked it; null where a model has no price.
export type SessionCostCheck = { claudeUsd: number; since: number; at: number; estimateUsd?: number | null }

// The report's estimate check line: the past sessions checked, and both totals.
export type ToolkitCheck = { sessions: number; claudeUsd: number; estimateUsd: number }

// One rate-limit window as the strip's Limits line reads it: `five_hour` or `seven_day`, how much is used, and when it
// resets (ISO 8601).
export type ToolkitLimit = { kind: string; percentUsed: number; resetsAt?: string }

// The strip's figures from `$.session.usage()`: Claude Code's own cost for the session (/cost, at API prices), the
// context window's fill, and the rate-limit windows. A figure the engine hasn't reported yet is null.
export type ToolkitUsage = {
  costUsd: number | null
  contextTokens: number | null
  contextPercent: number | null
  contextWindow: number
  limits: ToolkitLimit[]
}

// The wrap-up nudge on show: which limit is near, and how full it is. Or, after an hour away from a long conversation
// (`away`), when Claude last replied and how many tokens the next message rereads.
export type ToolkitNudge =
  | { reason: 'context' | 'fiveHour'; percent: number }
  | { reason: 'away'; since: number; tokens: number }

// What the report pane draws: one period's totals, worked out when the tab is picked. `allCostUsd` is every day's
// cost, from `firstDay` on; `months` is the period's cost per month, on the Year and All time tabs; `byTimeUsd` is how
// much of the period's cost was split by type of work by time.
export type ToolkitReport = {
  tab: ReportTab
  title: string
  sessions: number
  requests: number
  ms: number
  types: { key: string; label: string; requests: number; ms: number; costUsd: number }[]
  allCostUsd: number
  allHasCost: boolean
  firstDay: string | null
  months: { key: string; costUsd: number }[]
  byTimeUsd: number
  tokensIn: number
  tokensCached: number
  tokensOut: number
  costUsd: number
  ownCalls: number
  ownTokens: number
  fiveHour: number | null
  week: number | null
  waitMs: number
  helperMs: number
  hasBackfill: boolean
  hasCost: boolean
  liveSince: number | null
  // When past session files last couldn't all be read, while past days still wait on them (Batch 65).
  pastFailedAt: number | null
  check: ToolkitCheck | null
}

// How the last turn ended, for "All done · took X · N of N steps" and the work view's Done line: its start and end,
// the shells and helpers it ran, and its tokens, how many of them were written, and cost (null when Claude Code
// reported none).
export type ToolkitDone = {
  tookMs: number
  completed: number
  total: number
  isAborted: boolean
  startedAt?: number
  endedAt?: number
  shells?: number
  failed?: number
  helpers?: number
  tokens?: number
  tokensOut?: number
  costUsd?: number | null
}

// The session's time for the controls box's Time row (Batch 56): Claude's requests from Enter to done, less the time
// they waited on the person's answers (`waitMs`), and helper agents' working time added up. /clear starts it over.
export type ToolkitTime = { claudeMs: number; helperMs: number; waitMs: number }

// Which model helper agents run on: picked per task, Haiku, or Claude's own.
export type ToolkitHelperMode = 'lowest' | 'fast' | 'same'

// The system the session runs on (Batch 62). It decides which launch buttons and Help rows show, and how folders are
// walked. Linux inside Windows (WSL) counts as Linux.
export type ToolkitSystem = 'windows' | 'mac' | 'linux'

// On a Mac, the terminal the session runs in (Batch 66): Apple's Terminal, iTerm2, or any other. It decides what New tab
// does there. On Windows and Linux it stays 'other' and nothing reads it.
export type ToolkitMacTerminal = 'terminal' | 'iterm' | 'other'

// The project this session is in: its folder's name, the folder, and its color's key. Colors are kept in $.store as
// `projectColors`, keyed by the folder in lowercase. Outside a project folder, it's the folder Claude Code started in,
// and `isOutside` is true.
export type ToolkitProject = { name: string; dir: string; color: string; isOutside?: boolean }

// One project in the Terminal menu pane: its folder in lowercase (`key`) and as written on disk, its folder's name, its
// color's key, and whether it's been removed from Windows Terminal's menu. Removed folders are kept in $.store as
// `menuRemoved`, by `key`.
export type ToolkitMenuEntry = { key: string; dir: string; name: string; color: string; isRemoved: boolean }

// One helper agent in the work view: its task and model, what it's doing now, its new tokens (in and out, without
// cache re-reads), and their cost estimated from model prices. `parentId` names the helper that started it; absent
// when Claude did.
export type ToolkitAgent = {
  id: string
  parentId?: string
  task: string
  model: string | null
  startedAt: number
  endedAt?: number
  status: 'working' | 'done' | 'stopped' | 'failed'
  doing: string
  tokens: number
  costUsd?: number
}

declare module 'claude-code' {
  interface PluginState {
    'ap-toolkit': {
      controlsOpen: boolean
      usage: ToolkitUsage | null
      sessionTokens: number
      model: string | null
      modelName: string | null
      effort: string | null
      pending: ToolkitPending | null
      noEffort: string[]
      hasEffortCommand: boolean
      fiveHour: number | null
      context: number | null
      helpers: number
      cleanView: boolean
      peek: boolean
      todos: ToolkitTodo[]
      run: ToolkitRun | null
      costSeen: ToolkitCostSeen | null
      done: ToolkitDone | null
      now: number
      helperMode: ToolkitHelperMode
      report: ToolkitReport | null
      nudge: ToolkitNudge | null
      nudgeDismissed: string[]
      lastReply: number | null
      folderWarning: string | null
      clearArmed: boolean
      version: string | null
      agents: ToolkitAgent[]
      shells: ToolkitShell[]
      stopArmed: string | null
      project: ToolkitProject | null
      menu: ToolkitMenuEntry[] | null
      remote: boolean | null
      time: ToolkitTime
      tabLit: boolean
      system: ToolkitSystem
      macTerminal: ToolkitMacTerminal
    }
  }
}
