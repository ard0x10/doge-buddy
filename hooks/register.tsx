import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { DogeProps, Happening, Line } from '../types'
import {
  againLine,
  BACK_LINE,
  commitLine,
  committedOf,
  doingOf,
  doneLine,
  errorLine,
  fullLine,
  happeningOf,
  isProjectTurn,
  passedOf,
  passLine,
  shipLine,
  SHELLS,
  workLine,
} from './moods'
import { BUBBLE, DOG, LIFT, PEEK, ROWS } from './size'

const isHidden = atom({ plugin: 'doge-buddy', key: 'isHidden' } as const, false)
const happened = atom({ plugin: 'doge-buddy', key: 'happened' } as const, null)
const said = atom({ plugin: 'doge-buddy', key: 'said' } as const, null)
const isFull = atom({ plugin: 'doge-buddy', key: 'isFull' } as const, false)
const isAsleep = atom({ plugin: 'doge-buddy', key: 'isAsleep' } as const, false)

const FULL_PERCENT = 80
const IDLE_CHECK_MS = 30_000
const IDLE_CHECKS_TO_SLEEP = 10
// How long it has been quiet before it talks about nothing much.
const WORK_QUIET_MS = 60_000
const NEWS_QUIET_MS = 15_000
// About as long as a line stays up: a finished turn cuts none short.
const DONE_QUIET_MS = 5_000
// Turns that changed a file before coming back to it is worth a word.
const TURNS_TO_KNOW = 2

const idle = { checks: 0, isBusy: false, isAsleep: false }
const talk = { at: -Infinity, works: 0 }
const turn = { nth: 0, startedAt: 0, errors: 0, files: new Set<string>() }
/** Turns that changed each file. */
const visits = new Map<string, number>()

async function say($: EngineInterface, line: Line, quietMs = 0) {
  const now = await $.clock.now()
  if (now - talk.at < quietMs) {
    return
  }
  talk.at = now
  await update($, said, last => ({ ...line, count: (last?.count ?? 0) + 1 }))
}

/** Whether it was asleep. */
async function wake($: EngineInterface): Promise<boolean> {
  idle.checks = 0
  if (!idle.isAsleep) {
    return false
  }
  idle.isAsleep = false
  await update($, isAsleep, () => false)

  return true
}

async function react($: EngineInterface, kind: Happening) {
  await update($, happened, last => ({ kind, count: (last?.count ?? 0) + 1 }))
}

/** Reacts to what a shell command came to, and says so where there is something to say. */
async function hear($: EngineInterface, command: string, output: string, isError: boolean) {
  const what = happeningOf(command, output, isError)
  if (what !== undefined) {
    await react($, what)
  }
  if (what === 'error') {
    turn.errors += 1
    await say($, errorLine(turn.errors), turn.errors > 1 ? 0 : NEWS_QUIET_MS)
  } else if (what === 'pass') {
    await say($, passLine(passedOf(output)))
  } else if (what === 'ship') {
    await say($, shipLine(output))
  } else {
    const files = committedOf(command, output)
    if (files > 0) {
      await say($, commitLine(files))
    }
  }
}

/** The project the turn changed something in, where version control knows one. */
async function projectOf($: EngineInterface, file: string | undefined): Promise<string | undefined> {
  if (file === undefined) {
    return undefined
  }
  const copy = await $.vcs.detect({ path: file.replace(/[\\/][^\\/]*$/, '') }).catch(() => null)

  return copy?.mainRoot ?? copy?.root
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'doge',
      description: 'Show or hide the doge beside the prompt',
      argumentHint: '[on|off]',
      immediate: true,
    })
    const wasHidden = (await $.store.get('isHidden')) === true
    await update($, isHidden, () => wasHidden)
    await update($, isAsleep, () => false)
    $.clock.every(IDLE_CHECK_MS, async () => {
      idle.checks = idle.isBusy ? 0 : idle.checks + 1
      if (idle.checks >= IDLE_CHECKS_TO_SLEEP && !idle.isAsleep) {
        idle.isAsleep = true
        await update($, isAsleep, () => true)
      }
    })

    return next(e)
  })

  on('command.run', { command: 'doge' }, async ($, e) => {
    const word = e.args.trim().toLowerCase()
    const hide = word === 'off' || (word !== 'on' && !(await read($, isHidden)))
    await update($, isHidden, () => hide)
    await $.store.set('isHidden', hide)

    return { text: hide ? 'doge went for a nap. /doge calls it back.' : 'such return. wow.' }
  })

  on('prompt.edit', ($, e, next) => {
    void wake($).then(wasAsleep => (wasAsleep ? say($, BACK_LINE) : undefined))

    return next(e)
  })

  // A pet is drawn where it lands; only the waking is news out here.
  on('ui.message', { element: 'dog' }, async ($, e, next) => {
    await wake($)

    return next(e)
  })

  on('turn.start', async ($, e, next) => {
    if (e.agentId === undefined) {
      idle.isBusy = true
      await wake($)
      turn.nth += 1
      turn.errors = 0
      turn.files.clear()
      turn.startedAt = await $.clock.now()
    }

    return next(e)
  })

  on('tool.call', async ($, e, next) => {
    if (e.agentId !== undefined) {
      return next(e)
    }
    const kind = doingOf(e.tool)
    const path = 'file_path' in e ? String(e.file_path) : undefined
    if (kind !== undefined) {
      talk.works += 1
      const isKnown = path !== undefined && !turn.files.has(path) && (visits.get(path) ?? 0) >= TURNS_TO_KNOW
      if (kind === 'code' && isKnown) {
        await say($, againLine(path), NEWS_QUIET_MS)
      } else {
        await say($, workLine(kind, talk.works, path), WORK_QUIET_MS)
      }
    }
    const ran = await next(e)
    if (ran.deny !== undefined) {
      return ran
    }
    if (kind === 'code' && path !== undefined && ran.isError !== true) {
      if (!turn.files.has(path)) {
        visits.set(path, (visits.get(path) ?? 0) + 1)
      }
      turn.files.add(path)
    }
    if (SHELLS.includes(e.tool) && 'command' in e) {
      await hear($, String(e.command), ran.text ?? '', ran.isError === true)
    }

    return ran
  })

  on('turn.complete', async ($, e, next) => {
    if (e.agentId === undefined) {
      idle.isBusy = false
      idle.checks = 0
      if (e.reason === 'answer') {
        await react($, 'done')
        const minutes = Math.floor(((await $.clock.now()) - turn.startedAt) / 60_000)
        const project = isProjectTurn(turn.nth) ? await projectOf($, [...turn.files].at(-1)) : undefined
        const line = doneLine({ minutes, files: turn.files.size, nth: turn.nth, ...(project ? { project } : {}) })
        if (line !== undefined) {
          await say($, line, DONE_QUIET_MS)
        }
      }
    }

    return next(e)
  })

  on('session.measure', async ($, e, next) => {
    const percent = e.context.percent ?? 0
    const full = percent >= FULL_PERCENT
    if (full !== (await read($, isFull))) {
      await update($, isFull, () => full)
      if (full) {
        await say($, fullLine(percent))
      }
    }

    return next(e)
  })

  on('ui.render', { component: 'BesidePrompt' }, async ($, e, next) => {
    if (e.surface !== 'terminal' || e.props.maxColumns < DOG || (await read($, isHidden))) {
      return next(e)
    }

    const { Box, Client } = $.ui.resolve(e)
    const columns = Math.max(DOG, Math.min(DOG + BUBBLE, e.props.floatColumns))
    const props: DogeProps = {
      columns,
      isWorking: e.props.isWorking,
      happened: await read($, happened),
      said: await read($, said),
      isFull: await read($, isFull),
      isAsleep: await read($, isAsleep),
      isTight: e.props.floatRows < ROWS - PEEK,
    }

    // The cell keeps the prompt clear of the dog; the dog itself floats, so a
    // taller drawing is not cut at the prompt's top, nor a bubble beside or over it.
    return (
      <Box width={DOG} height={PEEK}>
        <Box position="absolute" right={0} bottom={0} width={columns} height={LIFT + ROWS}>
          <Client key="dog" module="./dog.tsx" props={props} width={columns} height={LIFT + ROWS} />
        </Box>
      </Box>
    )
  })
}
