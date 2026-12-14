import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { DogeProps, Happening } from '../types'
import { doingOf, happeningOf, SHELLS } from './moods'
import { DOG, PEEK, ROWS } from './size'

const isHidden = atom({ plugin: 'promptdoge', key: 'isHidden' } as const, false)
const doing = atom({ plugin: 'promptdoge', key: 'doing' } as const, null)
const happened = atom({ plugin: 'promptdoge', key: 'happened' } as const, null)
const isFull = atom({ plugin: 'promptdoge', key: 'isFull' } as const, false)
const isAsleep = atom({ plugin: 'promptdoge', key: 'isAsleep' } as const, false)

const FULL_PERCENT = 80
const IDLE_CHECK_MS = 30_000
const IDLE_CHECKS_TO_SLEEP = 10

const idle = { checks: 0, isBusy: false, isAsleep: false }

async function wake($: EngineInterface) {
  idle.checks = 0
  if (idle.isAsleep) {
    idle.isAsleep = false
    await update($, isAsleep, () => false)
  }
}

async function react($: EngineInterface, kind: Happening) {
  await update($, happened, last => ({ kind, count: (last?.count ?? 0) + 1 }))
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
    void wake($)

    return next(e)
  })

  on('turn.start', async ($, e, next) => {
    if (e.agentId === undefined) {
      idle.isBusy = true
      await wake($)
      await update($, doing, () => null)
    }

    return next(e)
  })

  on('tool.call', async ($, e, next) => {
    if (e.agentId !== undefined) {
      return next(e)
    }
    const kind = doingOf(e.tool)
    if (kind !== undefined && (await read($, doing))?.kind !== kind) {
      await update($, doing, last => ({ kind, count: (last?.count ?? 0) + 1 }))
    }
    const ran = await next(e)
    if (SHELLS.includes(e.tool) && 'command' in e && ran.deny === undefined) {
      const what = happeningOf(String(e.command), ran.text ?? '', ran.isError === true)
      if (what !== undefined) {
        await react($, what)
      }
    }

    return ran
  })

  on('turn.complete', async ($, e, next) => {
    if (e.agentId === undefined) {
      idle.isBusy = false
      idle.checks = 0
      if (e.reason === 'answer') {
        await react($, 'done')
      }
    }

    return next(e)
  })

  on('session.measure', async ($, e, next) => {
    const full = (e.context.percent ?? 0) >= FULL_PERCENT
    if (full !== (await read($, isFull))) {
      await update($, isFull, () => full)
    }

    return next(e)
  })

  on('ui.render', { component: 'BesidePrompt' }, async ($, e, next) => {
    if (e.surface !== 'terminal' || e.props.maxColumns < DOG || (await read($, isHidden))) {
      return next(e)
    }

    const { Box, Client } = $.ui.resolve(e)
    const props: DogeProps = {
      isWorking: e.props.isWorking,
      doing: await read($, doing),
      happened: await read($, happened),
      isFull: await read($, isFull),
      isAsleep: await read($, isAsleep),
      isTight: e.props.floatRows < ROWS - PEEK,
    }

    // The cell keeps the prompt clear of the dog; the dog itself floats, so a
    // taller drawing is not cut at the prompt's top.
    return (
      <Box width={DOG} height={PEEK}>
        <Box position="absolute" right={0} bottom={0} width={DOG} height={ROWS}>
          <Client key="dog" module="./dog.tsx" props={props} width={DOG} height={ROWS} />
        </Box>
      </Box>
    )
  })
}
