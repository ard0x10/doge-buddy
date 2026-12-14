import type { ClientSurface } from 'claude-code'

import type { DogeProps, Happening } from '../types'
import { FRAMES, PALETTE, PEEK_ROWS } from './frames'
import type { Frame } from './frames'
import { doingWord, happeningWord } from './moods'
import { DOG, PEEK, ROWS } from './size'

const TICK_MS = 170
const CLEAR = '.'.repeat(DOG)
// Ticks it waits after the text has gone before it stands up again.
const STAND_AFTER = 4

const REACTION_TICKS: Record<Happening, number> = { done: 36, error: 20, pass: 24, ship: 24 }
const YELLOW = '#f1e05a'
const CYAN = '#6cd4ff'
const GREEN = '#7ee787'
const PINK = '#ff8fab'
const GRAY = '#9aa4b2'
const REACTION_COLOR: Record<Happening, string> = { done: YELLOW, error: PINK, pass: GREEN, ship: CYAN }

type Pose = { frame: Frame; isUp: boolean }

/** `top` is the row the drawing starts at; `isPeeking`, only its eyes are out. */
type View = {
  frame: Frame
  top: number
  isPeeking: boolean
  word: string
  color: string
  wordRow: number
}

const life = {
  tick: 0,
  hold: 0,
  duck: 0,
  reaction: 0,
  seen: null as number | null,
  props: null as DogeProps | null,
}

const reacting = (): Happening | undefined =>
  life.reaction > 0 ? life.props?.happened?.kind : undefined

const isSleeping = (): boolean => life.props?.isAsleep === true && !life.props.isWorking

function pose(): Pose {
  const { tick, props } = life
  const still = (frame: Frame): Pose => ({ frame, isUp: false })
  const at = tick % 40
  const now = reacting()

  if (now === 'error') {
    return still('sad')
  }
  if (now === 'pass' || now === 'ship') {
    return { frame: 'happy', isUp: tick % 4 < 2 }
  }
  if (props?.isWorking) {
    return still(tick % 2 === 0 ? 'run1' : 'run2')
  }
  if (now === 'done') {
    return still(tick % 8 >= 6 ? 'wag' : 'happy')
  }
  if (isSleeping()) {
    return still(tick % 16 < 8 ? 'sleep1' : 'sleep2')
  }
  if (props?.isFull) {
    return still(tick % 6 < 3 ? 'pant1' : 'pant2')
  }
  if (at === 12) {
    return still('blink')
  }

  return still(at >= 24 && at < 32 && at % 2 === 0 ? 'wag' : 'sit')
}

function speech(): { word: string; color: string } {
  const { props, tick } = life
  const now = reacting()
  if (now !== undefined) {
    return { word: happeningWord(now, props?.happened?.count ?? 0), color: REACTION_COLOR[now] }
  }
  if (props?.isWorking) {
    const { doing } = props

    return { word: doing ? doingWord(doing.kind, doing.count) : '', color: CYAN }
  }
  if (isSleeping()) {
    return { word: ['z', 'z z', 'z z z'][Math.floor(tick / 8) % 3] ?? '', color: GRAY }
  }

  return { word: props?.isFull ? 'very full' : '', color: PINK }
}

/** Whole rows of `art` with nothing drawn in them, from the top. */
function airOver(art: readonly string[]): number {
  const first = art.findIndex(row => row !== CLEAR)

  return Math.floor(Math.max(0, first) / 2)
}

/** Rows from the top that the conversation reaches down to. */
function textDepth(surface: ClientSurface<View>): number {
  return surface.beneath
    .filter(b => b.kind === 'conversation')
    .reduce((depth, b) => Math.max(depth, Math.ceil(b.y + b.rows)), 0)
}

function look(surface: ClientSurface<View>): View {
  const depth = textDepth(surface)
  if (depth > 0) {
    // Text that scrolls on is no reason to bob: it stays as low as it had to go.
    life.duck = Math.min(ROWS - PEEK, life.hold > 0 ? Math.max(life.duck, depth) : depth)
    life.hold = STAND_AFTER
  }
  const duck = life.props?.isTight ? ROWS - PEEK : life.hold > 0 ? life.duck : 0

  const { frame, isUp } = pose()
  const rest = 1 + airOver(FRAMES[frame])
  const top = Math.max(isUp ? rest - 1 : rest, duck)
  const isPeeking = top > rest && ROWS - top <= PEEK + 1
  const { word, color } = speech()
  // Awake it talks from under its feet, the one row no text ever reaches.
  // Asleep the z's rise over its back, where there is room for them.
  const wordRow = isSleeping() && reacting() === undefined ? (top - 1 >= duck ? top - 1 : -1) : ROWS - 1

  // Eyes alone make no faces: the frames that move the head do not fit there.
  return {
    frame: isPeeking ? (isSleeping() || frame === 'blink' ? 'blink' : 'sit') : frame,
    top,
    isPeeking,
    word: isPeeking ? '' : word,
    color,
    wordRow,
  }
}

function isSame(a: View | undefined, b: View): boolean {
  return (
    a?.frame === b.frame &&
    a.top === b.top &&
    a.isPeeking === b.isPeeking &&
    a.word === b.word &&
    a.wordRow === b.wordRow &&
    a.color === b.color
  )
}

function paint(view: View): readonly string[] {
  const art = FRAMES[view.frame]
  const body = art.slice(airOver(art) * 2)
  const seen = view.isPeeking ? PEEK_ROWS.map(row => art[row] ?? CLEAR) : body
  const start = view.isPeeking ? ROWS - PEEK : view.top

  return [...Array<string>(start * 2).fill(CLEAR), ...seen].slice(0, ROWS * 2)
}

/** Two pixels to a cell, upper and lower, as runs of one look. */
function runs(top: string, bottom: string) {
  const out: { text: string; color?: string; backgroundColor?: string }[] = []
  for (let i = 0; i < DOG; i += 1) {
    const up = PALETTE[top[i] ?? '.']
    const low = PALETTE[bottom[i] ?? '.']
    const cell = up
      ? { text: '▀', color: up, ...(low ? { backgroundColor: low } : {}) }
      : low
        ? { text: '▄', color: low }
        : { text: ' ' }
    const last = out[out.length - 1]
    if (
      last &&
      last.text[0] === cell.text &&
      last.color === ('color' in cell ? cell.color : undefined) &&
      last.backgroundColor === ('backgroundColor' in cell ? cell.backgroundColor : undefined)
    ) {
      last.text += cell.text
    } else {
      out.push(cell)
    }
  }

  return out
}

/** What happened before this drawing first looked is no news to it. */
function notice(props: DogeProps) {
  const count = props.happened?.count ?? 0
  if (life.seen !== null && count > life.seen && props.happened) {
    life.reaction = REACTION_TICKS[props.happened.kind]
  }
  if (props.isWorking && !life.props?.isWorking) {
    life.reaction = 0
  }
  life.seen = count
  life.props = props
}

export default function Dog(props: DogeProps, surface: ClientSurface<View>) {
  notice(props)

  if (surface.state === undefined) {
    surface.setState(look(surface))
    surface.every(TICK_MS, () => {
      if (!surface.isWindowFocused || surface.isMotionReduced) {
        return
      }
      life.tick += 1
      life.hold = Math.max(0, life.hold - 1)
      life.reaction = Math.max(0, life.reaction - 1)
      const next = look(surface)
      if (!isSame(surface.state, next)) {
        surface.setState(next)
      }
    })
  }

  const { Box, Text } = surface.elements
  const view = look(surface)
  const pixels = paint(view)

  return (
    <Box flexDirection="column" width={DOG} height={ROWS}>
      {Array.from({ length: ROWS }, (_, row) =>
        view.word !== '' && row === view.wordRow ? (
          <Box flexDirection="row" height={1} justifyContent={row === ROWS - 1 ? 'center' : 'flex-end'}>
            <Text color={view.color}>{view.word}</Text>
          </Box>
        ) : (
          <Box flexDirection="row" height={1}>
            {runs(pixels[row * 2] ?? CLEAR, pixels[row * 2 + 1] ?? CLEAR).map(run => {
              const { text, ...ink } = run

              return <Text {...ink}>{text}</Text>
            })}
          </Box>
        ),
      )}
    </Box>
  )
}
