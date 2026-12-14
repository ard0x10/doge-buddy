import { expect, mock, test } from 'claude-code/testing'

import { happeningOf } from '../hooks/moods'

const CELL = {
  plugin: 'promptdoge',
  surface: 'terminal',
  component: 'BesidePrompt',
  requestId: 'beside',
  props: { maxColumns: 40, floatRows: 20, floatColumns: 80, isWorking: false, view: {} },
} as const

const TICK = 170
const SIZE = { columns: 16, rows: 9 }
const WORKING = { ...CELL.props, isWorking: true }
const line = { x: 0, y: 1, columns: 16, rows: 1, kind: 'conversation' } as const
const plain = (tree: unknown): string => JSON.stringify(tree)
const ANSWERED = { answer: 'ok', durationMs: 1, turnId: 't', isAborted: false, reason: 'answer' } as const

test('it runs while Claude works and rests after', async $ => {
  const ui = await $.ui.mount(CELL)
  await ui.resize(SIZE)
  const still = plain(await ui.drawn({ in: 'dog' }))
  await ui.redraw(WORKING)
  await ui.advance(TICK)
  const one = plain(await ui.drawn({ in: 'dog' }))
  await ui.advance(TICK)
  const two = plain(await ui.drawn({ in: 'dog' }))
  expect(one === two).toBe(false)
  expect(one === still).toBe(false)
  await ui.unmount()
})

test('it goes only as low as the text does, leaves none of it covered, and stands up after', async $ => {
  const ui = await $.ui.mount(CELL)
  await ui.resize(SIZE)
  const cells = async () =>
    (await ui.findAll({ type: 'Box', in: 'dog' })).filter(b => b.props['height'] === 1).map(b => b.text.trim())
  const top = async () => (await cells()).findIndex(cell => cell !== '')
  expect(await top()).toBe(1)
  for (const rows of [2, 3, 4, 5, 6]) {
    await ui.setBeneath([{ ...line, y: 0, rows }])
    expect((await cells()).length).toBe(9)
    expect(await top()).toBe(rows >= 5 ? 6 : rows)
  }
  await ui.setBeneath([])
  await ui.advance(TICK)
  expect(await top()).toBe(6)
  await ui.advance(TICK * 5)
  expect(await top()).toBe(1)
  await ui.unmount()
})

test('it says what Claude is doing', async ($, on) => {
  on('tool.call', () => ({ result: {} }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  const ui = await $.ui.mount({ ...CELL, props: WORKING })
  await ui.resize(SIZE)
  const says = async (text: RegExp) => (await ui.find({ type: 'Text', text, in: 'dog' })) !== undefined
  await $.turn.start({ text: 'hi', turnId: 't' })
  expect(await says(/[a-z]/)).toBe(false)
  await $.tool.call({ tool: 'Grep', pattern: 'x' })
  expect(await says(/file|look|search/)).toBe(true)
  await $.tool.call({ tool: 'Write', file_path: '/a', content: 'x' })
  expect(await says(/file|look|search/)).toBe(false)
  expect(await says(/code|edit|type/)).toBe(true)
  await ui.redraw(CELL.props)
  expect(await says(/[a-z]/)).toBe(false)
  await ui.unmount()
})

test('a failed command saddens it for a moment, a finished turn does not stay news', async ($, on) => {
  on('tool.call', () => ({ result: {}, text: 'Exit code 1', isError: true }))
  on('turn.complete', () => ({ text: '' }))
  const ui = await $.ui.mount({ ...CELL, props: WORKING })
  await ui.resize(SIZE)
  const says = async (text: RegExp) => (await ui.find({ type: 'Text', text, in: 'dog' })) !== undefined
  await $.tool.call({ tool: 'Bash', command: 'false' })
  expect(await says(/error|broken|sad/)).toBe(true)
  await ui.advance(TICK * 21)
  expect(await says(/error|broken|sad/)).toBe(false)
  expect(await says(/command|shell|terminal/)).toBe(true)

  await ui.redraw(CELL.props)
  await $.turn.complete({ ...ANSWERED, isAborted: true, reason: 'aborted' })
  expect(await says(/wow/)).toBe(false)
  await $.turn.complete(ANSWERED)
  expect(await says(/wow/)).toBe(true)
  await ui.advance(TICK * 40)
  expect(await says(/wow/)).toBe(false)
  await ui.unmount()
})

test('what a command came to is read off its output', () => {
  const cases = [
    ['git push', 'main -> main', false, 'ship'],
    ['cd app && git -C . push origin main', 'main -> main', false, 'ship'],
    ['git push', 'Everything up-to-date', false, undefined],
    ['git push --dry-run', 'main -> main', false, undefined],
    ['git push 2>&1 | tail', ' ! [rejected] main -> main', false, undefined],
    ['git commit -m "push it"', '1 file changed', false, undefined],
    ['npm test', 'Tests  5 passed (5)', false, 'pass'],
    ['npm test | tail', 'Tests  1 failed | 4 passed (5)', false, 'error'],
    ['cargo test', 'test result: ok. 26 passed; 0 failed', false, 'pass'],
    ['ls tests', 'a.ts', false, undefined],
    ['echo 5 passed', '5 passed', false, undefined],
    ['anything', '', true, 'error'],
  ] as const
  for (const [command, output, isError, wanted] of cases) {
    expect([command, output, happeningOf(command, output, isError)]).toEqual([command, output, wanted])
  }
})

test('it falls asleep after five quiet minutes and a key wakes it', async ($, on) => {
  mock.store(on)
  const clock = mock.clock(on)
  on('command.register', () => ({ value: { command: 'doge' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('prompt.edit', (_, e) => ({ text: e.text + e.inputText, cursor: e.cursor + 1 }))
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  const ui = await $.ui.mount(CELL)
  await ui.resize(SIZE)
  const isSnoring = async () => (await ui.find({ type: 'Text', text: /^z/, in: 'dog' })) !== undefined
  const key = { origin: { kind: 'composer' }, text: '', cursor: 0, start: 0, end: 0, inputText: 'a' } as const
  // The kit raises it as any event; its types do not list this one.
  const prompt = $.prompt as unknown as { edit: (e: typeof key) => Promise<unknown> }
  await clock.advance(4 * 60_000)
  expect(await isSnoring()).toBe(false)
  await prompt.edit(key)
  await clock.advance(4 * 60_000)
  expect(await isSnoring()).toBe(false)
  await clock.advance(2 * 60_000)
  expect(await isSnoring()).toBe(true)
  await prompt.edit(key)
  await clock.settle()
  expect(await isSnoring()).toBe(false)
  await ui.unmount()
})

test('a nearly full context shows, and a compacted one does not', async ($, on) => {
  on('session.measure', (_, e) => ({ changed: e.changed }))
  const ui = await $.ui.mount(CELL)
  await ui.resize(SIZE)
  const isFull = async () => (await ui.find({ type: 'Text', text: /very full/, in: 'dog' })) !== undefined
  const at = (percent?: number) =>
    $.session.measure({
      context: { window: 200_000, ...(percent === undefined ? {} : { percent }) },
      rateLimits: [],
      changed: ['context'],
    })
  await at(79)
  expect(await isFull()).toBe(false)
  await at(80)
  expect(await isFull()).toBe(true)
  await at()
  expect(await isFull()).toBe(false)
  await ui.unmount()
})

test('/doge hides it and calls it back', async ($, on) => {
  mock.store(on)
  const ui = await $.ui.mount(CELL)
  const isDrawn = async () => (await ui.findAll({ type: 'Client' })).length > 0
  expect(await isDrawn()).toBe(true)
  const run = {
    command: 'doge',
    args: '',
    origin: { kind: 'composer' },
    presentation: { isFullscreen: true, columns: 120 },
  } as const
  await $.command.run(run)
  expect(await isDrawn()).toBe(false)
  await $.command.run(run)
  expect(await isDrawn()).toBe(true)
  await ui.unmount()
})

test('it stays still with nobody looking', async $ => {
  const ui = await $.ui.mount({ ...CELL, props: WORKING })
  await ui.resize(SIZE)
  await ui.setWindowFocused(false)
  const before = plain(await ui.drawn({ in: 'dog' }))
  await ui.advance(TICK * 5)
  expect(plain(await ui.drawn({ in: 'dog' }))).toBe(before)
  await ui.setWindowFocused(true)
  await ui.advance(TICK)
  expect(plain(await ui.drawn({ in: 'dog' })) === before).toBe(false)
  await ui.unmount()
})
