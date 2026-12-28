import { expect, mock, test } from 'claude-code/testing'

import * as moods from '../hooks/moods'
import { BUBBLE, DOG, LIFT, LINE, ROWS } from '../hooks/size'

const { happeningOf } = moods

const CELL = {
  plugin: 'doge-buddy',
  surface: 'terminal',
  component: 'BesidePrompt',
  requestId: 'beside',
  props: { maxColumns: 40, floatRows: 20, floatColumns: 80, isWorking: false, view: {} },
} as const

const TICK = 170
const SIZE = { columns: BUBBLE + DOG, rows: LIFT + ROWS }
const WORKING = { ...CELL.props, isWorking: true }
const line = { x: BUBBLE, y: LIFT + 1, columns: DOG, rows: 1, kind: 'conversation' } as const
const plain = (tree: unknown): string => JSON.stringify(tree)
const CROWD = { x: 0, y: 0, columns: BUBBLE, rows: LIFT + ROWS, kind: 'conversation' } as const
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
  const top = async () => (await cells()).findIndex(cell => cell !== '') - LIFT
  expect(await top()).toBe(1)
  for (const rows of [2, 3, 4, 5, 6]) {
    await ui.setBeneath([{ ...line, y: LIFT, rows }])
    expect((await cells()).length).toBe(LIFT + ROWS)
    expect(await top()).toBe(rows >= 5 ? 6 : rows)
  }
  await ui.setBeneath([])
  await ui.advance(TICK)
  expect(await top()).toBe(6)
  await ui.advance(TICK * 5)
  expect(await top()).toBe(1)
  await ui.unmount()
})

test('it says what Claude is doing, and then keeps quiet for a while', async ($, on) => {
  const clock = mock.clock(on)
  on('tool.call', () => ({ result: {} }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  const ui = await $.ui.mount({ ...CELL, props: WORKING })
  await ui.resize(SIZE)
  const says = async (text: RegExp) => (await ui.find({ type: 'Text', text, in: 'dog' })) !== undefined
  await $.turn.start({ text: 'hi', turnId: 't' })
  expect(await says(/[a-z]/)).toBe(false)
  await $.tool.call({ tool: 'Grep', pattern: 'x' })
  expect(await says(/find|search/)).toBe(true)
  await ui.advance(TICK * 31)
  expect(await says(/[a-z]/)).toBe(false)
  await $.tool.call({ tool: 'Write', file_path: '/a/dog.tsx', content: 'x' })
  expect(await says(/[a-z]/)).toBe(false)
  await clock.advance(60_000)
  await $.tool.call({ tool: 'Write', file_path: '/a/dog.tsx', content: 'x' })
  expect(await says(/(code|edit), dog\.tsx/)).toBe(true)
  await ui.unmount()
})

test('a failed command saddens it for a moment, and it counts them', async ($, on) => {
  const clock = mock.clock(on)
  on('tool.call', () => ({ result: {}, text: 'Exit code 1', isError: true }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  const ui = await $.ui.mount({ ...CELL, props: WORKING })
  await ui.resize(SIZE)
  const says = async (text: RegExp) => (await ui.find({ type: 'Text', text, in: 'dog' })) !== undefined
  const fail = () => $.tool.call({ tool: 'Bash', command: 'false' })
  await $.turn.start({ text: 'hi', turnId: 't' })
  await fail()
  await fail()
  expect(await says(/2nd error/)).toBe(true)
  await ui.advance(TICK * 31)
  expect(await says(/error/)).toBe(false)
  await $.turn.start({ text: 'again', turnId: 'u' })
  await clock.advance(20_000)
  await fail()
  expect(await says(/such error/)).toBe(true)
  await ui.unmount()
})

test('a finished turn is worth a line when it was long or large, and an aborted one never', async ($, on) => {
  const clock = mock.clock(on)
  on('turn.complete', () => ({ text: '' }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  const ui = await $.ui.mount(CELL)
  await ui.resize(SIZE)
  const says = async (text: RegExp) => (await ui.find({ type: 'Text', text, in: 'dog' })) !== undefined
  await $.turn.start({ text: 'hi', turnId: 't' })
  await clock.advance(40 * 60_000)
  await $.turn.complete({ ...ANSWERED, isAborted: true, reason: 'aborted' })
  expect(await says(/wow/)).toBe(false)
  await $.turn.complete(ANSWERED)
  expect(await says(/wow, 40 minutes/)).toBe(true)
  await ui.advance(TICK * 40)
  expect(await says(/wow/)).toBe(false)
  await ui.unmount()

  expect(moods.doneLine({ minutes: 1, files: 1, nth: 1 })).toBe(undefined)
  expect(moods.doneLine({ minutes: 1, files: 5, nth: 1 })?.text).toBe('5 files, such change')
})

test('it notices the file Claude keeps coming back to, and the project', async ($, on) => {
  const clock = mock.clock(on)
  const asked: string[] = []
  on('tool.call', () => ({ result: {} }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: '' }))
  on('vcs.detect', (_, e) => {
    asked.push(e.path)

    return { vcs: 'git', root: 'C:/code/shop', mainRoot: 'C:/code/shop', revision: null, branch: 'master', defaultBranch: null, remote: null }
  })
  const ui = await $.ui.mount({ ...CELL, props: WORKING })
  await ui.resize(SIZE)
  const says = async (text: RegExp) => (await ui.find({ type: 'Text', text, in: 'dog' })) !== undefined
  const edit = () => $.tool.call({ tool: 'Write', file_path: 'C:\\code\\shop\\ui\\dog.tsx', content: 'x' })
  for (const turnId of ['a', 'b', 'c']) {
    await $.turn.start({ text: 'hi', turnId })
    await clock.advance(20_000)
    await edit()
    expect(await says(/dog\.tsx again/)).toBe(turnId === 'c')
    await edit()
    if (turnId !== 'c') {
      await $.turn.complete(ANSWERED)
    }
  }
  expect(asked).toEqual([])
  await $.turn.complete(ANSWERED)
  expect(await says(/dog\.tsx again/)).toBe(true)
  await clock.advance(6_000)
  await $.turn.complete(ANSWERED)
  expect(asked.slice(1)).toEqual(['C:\\code\\shop\\ui'])
  expect(await says(/so much shop, wow/)).toBe(true)
  await ui.unmount()
})

test('the bubble covers nothing: beside the head, else over it, else its words go underfoot', async $ => {
  const ui = await $.ui.mount(CELL)
  await ui.resize(SIZE)
  await ui.pointer({ type: 'down', x: BUBBLE + 4, y: LIFT + 4, button: 'left' })
  // The cells the bubble's ground and words take, as [row, from, to].
  const bubble = async () => {
    const rows = (await ui.findAll({ type: 'Box', in: 'dog' })).filter(b => b.props['height'] === 1)
    // The last row is the one under its feet.
    const row = rows.slice(0, -1).findIndex(b => b.text.includes(' such pet, wow '))
    const from = row < 0 ? -1 : (rows[row]?.text ?? '').indexOf(' such pet, wow ')

    return row < 0 ? null : [row, from, from + ' such pet, wow '.length]
  }
  const underfoot = async () =>
    (await ui.findAll({ type: 'Box', in: 'dog' })).filter(b => b.props['height'] === 1).at(-1)?.text.trim()
  const beside = await bubble()
  expect(beside).toEqual([LIFT + 2, BUBBLE - 17, BUBBLE - 2])
  // Text that ends short of it is not in its way.
  await ui.setBeneath([{ ...CROWD, columns: BUBBLE - 17 }])
  expect(await bubble()).toEqual(beside)
  await ui.setBeneath([CROWD, { ...line, y: 0, rows: LIFT }])
  expect(await bubble()).toBe(null)
  expect(await underfoot()).toBe('such pet, wow')
  // Room over the dog alone, as when another pet has the columns beside it.
  await ui.setBeneath([{ ...CROWD, columns: 14 }, { ...CROWD, y: LIFT, rows: ROWS }])
  expect(await bubble()).toEqual([LIFT - 1, BUBBLE + DOG - 16, BUBBLE + DOG - 1])
  await ui.unmount()
})

test('a click on it pets it, a click beside it does not, and a pet wakes it', async ($, on) => {
  mock.store(on)
  const clock = mock.clock(on)
  on('command.register', () => ({ value: { command: 'doge' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('ui.message', () => ({}))
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  const ui = await $.ui.mount(CELL)
  await ui.resize(SIZE)
  const says = async (text: RegExp) => (await ui.find({ type: 'Text', text, in: 'dog' })) !== undefined
  const down = { type: 'down', y: LIFT + 5, button: 'left' } as const
  await clock.advance(6 * 60_000)
  expect(await says(/^z/)).toBe(true)
  await ui.pointer({ ...down, x: BUBBLE - 2 })
  expect(await says(/pet|love|soft|human/)).toBe(false)
  await ui.pointer({ ...down, x: BUBBLE + 5 })
  expect(await says(/pet|love|soft|human/)).toBe(true)
  await ui.advance(TICK * 31)
  await clock.settle()
  expect(await says(/pet|love|soft|human/)).toBe(false)
  expect(await says(/^z/)).toBe(false)
  await ui.unmount()
})

test('its lines carry the numbers they are about, and all of them fit', () => {
  expect(moods.passedOf('Test Files  2 passed (2)\n Tests  12 passed (12)')).toBe(12)
  expect(moods.passedOf('no news')).toBe(0)
  expect(moods.committedOf('git commit -m x', '[main 1a2b3c4] x\n 3 files changed, 9 insertions(+)')).toBe(3)
  expect(moods.committedOf('git log --stat', ' 3 files changed')).toBe(0)
  expect(moods.shipLine('   1a2b..3c4d  main -> main').text).toBe('much ship, very main')
  expect([1, 2, 3, 4, 11, 12, 13, 21, 112].map(n => moods.errorLine(n).short)).toEqual(
    ['such', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '112th'].map(n => `${n} error`),
  )
  const kinds = ['search', 'code', 'command', 'web', 'team'] as const
  const lines = [
    ...kinds.flatMap(k => [0, 1].flatMap(i => [moods.workLine(k, i), moods.workLine(k, i, 'C:\\a\\a-very-long-file-name.tsx')])),
    ...[1, 999].flatMap(n => [moods.errorLine(n), moods.passLine(n), moods.commitLine(n)]),
    ...[0, 1, 2, 3].flatMap(i => moods.PET_LINES[i] ?? []),
    ...[3, 6, 9].flatMap(nth => moods.doneLine({ minutes: 0, files: 0, nth }) ?? []),
    moods.doneLine({ minutes: 999, files: 0, nth: 1 }) ?? moods.BACK_LINE,
    moods.doneLine({ minutes: 0, files: 999, nth: 1 }) ?? moods.BACK_LINE,
    moods.shipLine('a -> a-very-long-branch-name-here'),
    moods.fullLine(100),
    moods.BACK_LINE,
    ...['dog.tsx', 'a-very-long-file-name.tsx', '\u{1F4E5} Inbox'].flatMap(n => [
      moods.againLine(`C:\\a\\${n}`),
      moods.doneLine({ minutes: 0, files: 0, nth: 3, project: `C:\\a\\${n}` }) ?? moods.BACK_LINE,
    ]),
  ]
  expect(moods.nameOf('/a/\u{1F4E5} Inbox/')).toBe('')
  expect(moods.nameOf('/a/\u00f6l\u00e7\u00fcm.md')).toBe('\u00f6l\u00e7\u00fcm.md')
  expect(lines.length).toBe(44)
  expect(lines.filter(l => l.text.length > LINE || l.short.length > DOG || l.short === '')).toEqual([])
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

test('a nearly full context is said once, and again after a compaction', async ($, on) => {
  mock.clock(on)
  on('session.measure', (_, e) => ({ changed: e.changed }))
  const ui = await $.ui.mount(CELL)
  await ui.resize(SIZE)
  const isFull = async () => (await ui.find({ type: 'Text', text: /% full/, in: 'dog' })) !== undefined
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
  await ui.advance(TICK * 31)
  await at(85)
  expect(await isFull()).toBe(false)
  await at()
  expect(await isFull()).toBe(false)
  await at(91)
  expect(await isFull()).toBe(true)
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
