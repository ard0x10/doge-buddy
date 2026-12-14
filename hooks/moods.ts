import type { Doing, Happening } from '../types'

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

const DOING_WORDS: Record<Doing, readonly string[]> = {
  search: ['such search', 'many file', 'very look'],
  code: ['very code', 'such edit', 'much type'],
  command: ['much command', 'very shell', 'so terminal'],
  web: ['such internet', 'many tab'],
  team: ['many helper', 'such team'],
}

const HAPPENING_WORDS: Record<Happening, readonly string[]> = {
  done: ['much done, wow', 'so finish, wow', 'very done, wow'],
  error: ['such error', 'very broken', 'much sad'],
  pass: ['very pass, wow', 'such green, wow'],
  ship: ['much ship, wow', 'very push, wow'],
}

const pick = (words: readonly string[], count: number): string => words[count % words.length] ?? ''

export const doingWord = (kind: Doing, count: number): string => pick(DOING_WORDS[kind], count)
export const happeningWord = (kind: Happening, count: number): string => pick(HAPPENING_WORDS[kind], count)
