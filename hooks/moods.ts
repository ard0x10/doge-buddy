import type { Doing, Happening, Line } from '../types'
import { LINE } from './size'

const DOING: Record<string, Doing> = {
  Read: 'search',
  Grep: 'search',
  Glob: 'search',
  Edit: 'code',
  Write: 'code',
  NotebookEdit: 'code',
  Bash: 'command',
  PowerShell: 'command',
  WebSearch: 'web',
  WebFetch: 'web',
  Agent: 'team',
}

export const SHELLS: readonly string[] = ['Bash', 'PowerShell']

export function doingOf(tool: string): Doing | undefined {
  return DOING[tool]
}

const PUSH = /(?:^|[;&|(\n]\s*)git(?:\s+-[cC]\s+\S+)*\s+push\b/
const NOT_PUSHED = /--dry-run|Everything up-to-date|\[rejected\]|error: failed to push/
const RUNS_TESTS = /\b(?:test|tests|pytest|vitest|jest|mocha)\b/
const PASSED = /\b[1-9]\d* (?:pass|passed|passing)\b|\bpass [1-9]|\btest result: ok\b/
const FAILED = /\b[1-9]\d* (?:fail|failed|failing|failures?|errors?)\b|\bfail [1-9]|\btest result: FAILED\b/

/**
 * What a finished shell command is worth. Success is read off the output as
 * well as the exit code, which a pipe hides.
 */
export function happeningOf(command: string, output: string, isError: boolean): Happening | undefined {
  if (isError) {
    return 'error'
  }
  if (PUSH.test(command) && !NOT_PUSHED.test(`${command}\n${output}`)) {
    return 'ship'
  }
  if (RUNS_TESTS.test(command)) {
    return FAILED.test(output) ? 'error' : PASSED.test(output) ? 'pass' : undefined
  }

  return undefined
}

const COMMIT = /(?:^|[;&|(\n]\s*)git(?:\s+-[cC]\s+\S+)*\s+commit\b/

/** Tests a run says it passed. The largest count: runners total files too. */
export function passedOf(output: string): number {
  const counts = [...output.matchAll(/\b(\d+) (?:pass|passed|passing)\b|\bpass (\d+)\b/g)]

  return Math.max(0, ...counts.map(m => Number(m[1] ?? m[2])))
}

/** Files a `git commit` says it took, 0 for any other command. */
export function committedOf(command: string, output: string): number {
  return COMMIT.test(command) ? Number(/\b(\d+) files? changed\b/.exec(output)?.[1] ?? 0) : 0
}

const WORK_LINES: Record<Doing, readonly Line[]> = {
  search: [
    { text: 'such search, many file', short: 'such search' },
    { text: 'very look, much find', short: 'very look' },
  ],
  code: [
    { text: 'very code, much type', short: 'very code' },
    { text: 'such edit, so careful', short: 'such edit' },
  ],
  command: [
    { text: 'much shell, so command', short: 'much command' },
    { text: 'so terminal, wow', short: 'so terminal' },
  ],
  web: [
    { text: 'such internet, many tab', short: 'such internet' },
    { text: 'very web, much read', short: 'very web' },
  ],
  team: [
    { text: 'many helper, such team', short: 'many helper' },
    { text: 'much friend, very busy', short: 'much friend' },
  ],
}

const DONE_LINES: readonly Line[] = [
  { text: 'much done, wow', short: 'much done, wow' },
  { text: 'so finish, very proud', short: 'so finish, wow' },
  { text: 'very done, treat now?', short: 'very done, wow' },
]

export const PET_LINES: readonly Line[] = [
  { text: 'such pet, wow', short: 'such pet, wow' },
  { text: 'much love, very hand', short: 'much love' },
  { text: 'so soft, do again', short: 'so soft, wow' },
  { text: 'good human, wow', short: 'good human, wow' },
]

export const BACK_LINE: Line = { text: 'you came back, wow', short: 'such return, wow' }

export const pick = (lines: readonly Line[], count: number): Line =>
  lines[count % lines.length] ?? { text: '', short: '' }

function ordinal(n: number): string {
  const teen = n % 100 >= 11 && n % 100 <= 13

  return `${n}${teen ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`
}

// Letters that take one cell each: a name with wider ones would push the bubble out of shape.
const PLAIN = /^[\p{Script=Latin}\p{N} ._+@()-]+$/u

/** The last name in `path`, or '' where it cannot be drawn cell by cell. */
export function nameOf(path: string): string {
  const name = path.split(/[\\/]/).filter(Boolean).pop() ?? ''

  return PLAIN.test(name) ? name : ''
}

/** The first of `texts` that fits the bubble. */
const fitting = (texts: readonly string[], otherwise: string): string =>
  texts.find(text => text.length <= LINE) ?? otherwise

/** About the file at `path` where its name fits, else about the kind of work. */
export function workLine(kind: Doing, count: number, path?: string): Line {
  const line = pick(WORK_LINES[kind], count)
  const name = nameOf(path ?? '')

  return { ...line, text: fitting(name ? [`${line.short}, ${name}`] : [], line.text) }
}

/** About a file it has watched Claude come back to, turn after turn. */
export function againLine(path: string): Line {
  const name = nameOf(path)

  return { text: fitting(name ? [`${name} again, wow`] : [], 'same file again, wow'), short: 'again, wow' }
}

export const errorLine = (nth: number): Line =>
  nth < 2
    ? { text: 'such error, much sad', short: 'such error' }
    : { text: `${ordinal(nth)} error, much sad`, short: `${ordinal(nth)} error` }

export const passLine = (tests: number): Line => {
  const many = `${tests} test${tests === 1 ? '' : 's'}`

  return { text: `${many}, very pass`, short: `${many}, wow` }
}

export function shipLine(output: string): Line {
  const branch = /->\s*(\S+)/.exec(output)?.[1] ?? ''
  const text = `much ship, very ${branch}`

  return { text: branch && text.length <= LINE ? text : 'much ship, wow', short: 'much ship, wow' }
}

export const commitLine = (files: number): Line => {
  const many = `${files} file${files === 1 ? '' : 's'}`

  return { text: `${many}, such commit`, short: `${many}, wow` }
}

export const fullLine = (percent: number): Line => ({
  text: `${Math.round(percent)}% full, much context`,
  short: 'very full',
})

// Every third turn with nothing to count gets a cheer, every other cheer the project's name.
const CHEER_EVERY = 3

export const isProjectTurn = (nth: number): boolean => nth % (CHEER_EVERY * 2) === CHEER_EVERY

/** What a finished turn is worth saying: how long, how much, or now and then a cheer. */
export function doneLine(turn: {
  minutes: number
  files: number
  nth: number
  /** The folder of the project it changed something in. */
  project?: string
}): Line | undefined {
  const { minutes, files, nth, project } = turn
  if (minutes >= 5) {
    return { text: `wow, ${minutes} minutes`, short: `${minutes} minutes` }
  }
  if (files >= 3) {
    return { text: `${files} files, such change`, short: `${files} files, wow` }
  }

  if (nth % CHEER_EVERY !== 0) {
    return undefined
  }
  const cheer = pick(DONE_LINES, nth / CHEER_EVERY)
  const name = nameOf(project ?? '')

  return name && isProjectTurn(nth)
    ? { ...cheer, text: fitting([`so much ${name}, wow`, `much ${name}, wow`, `much ${name}`], cheer.text) }
    : cheer
}
