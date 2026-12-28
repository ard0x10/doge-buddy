import type { ClientSurface } from 'claude-code'

import type { DogeProps, Happening, Line } from '../types'
import { FRAMES, HEART, PALETTE, PEEK_ROWS } from './frames'
import type { Frame } from './frames'
import { PET_LINES, pick } from './moods'
import { DOG, LIFT, PEEK, ROWS } from './size'

const TICK_MS = 170
const CLEAR = '.'.repeat(DOG)
// Ticks it waits after the text has gone before it stands up again.
const STAND_AFTER = 4
// Ticks a line stays up.
const LINE_TICKS = 30

type Reaction = Happening | 'pet'

const REACTION_TICKS: Record<Reaction, number> = { done: 36, error: 20, pass: 24, ship: 24, pet: 20 }
const GRAY = '#9aa4b2'
const CREAM = '#ffecbe'
const INK = '#220c0a'
// The column of the dog its bubble's tail comes down on.
const CROWN = 5

type Pose = { frame: Frame; isUp: boolean }

/** Where a bubble goes, in cells of the region. */
type Spot = { x: number; y: number; isOver: boolean }

/** Rows count from the dog's own first. `isPeeking`: only its eyes are out. */
type View = {
  frame: Frame
  top: number
  isPeeking: boolean
  /** What stands in the dog's own columns: a line too wide for a bubble's room, or snores. */
  word: string
  color: string
  wordRow: number
  bubble: (Spot & { text: string }) | null
  /** Pixel rows the heart has risen, or null for none. */
  heart: number | null
}

type Ink = { text: string; color?: string; backgroundColor?: string }

const life = {
  tick: 0,
  hold: 0,
  duck: 0,
  reaction: 0,
  kind: null as Reaction | null,
  line: null as Line | null,
  lineTicks: 0,
  pets: 0,
  seen: null as number | null,
  heard: null as number | null,
  props: null as DogeProps | null,
}

const reacting = (): Reaction | null => (life.reaction > 0 ? life.kind : null)

const isSleeping = (): boolean =>
  life.props?.isAsleep === true && !life.props.isWorking && reacting() !== 'pet'

/** Columns left of the dog, where the bubble goes. */
const roomLeft = (): number => Math.max(0, (life.props?.columns ?? DOG) - DOG)

function start(kind: Reaction) {
  life.kind = kind
  life.reaction = REACTION_TICKS[kind]
}

function tell(line: Line) {
  life.line = line
  life.lineTicks = LINE_TICKS
}

function pose(): Pose {
  const { tick, props } = life
  const still = (frame: Frame): Pose => ({ frame, isUp: false })
  const at = tick % 40
  const now = reacting()

  if (now === 'pet') {
    return still('pet')
  }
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

/** Whole rows of `art` with nothing drawn in them, from the top. */
function airOver(art: readonly string[]): number {
  const first = art.findIndex(row => row !== CLEAR)

  return Math.floor(Math.max(0, first) / 2)
}

/** Rows from the top that the conversation reaches down to over the dog. */
function textDepth(surface: ClientSurface<View>): number {
  return surface.beneath
    .filter(b => b.kind === 'conversation' && b.x + b.columns > roomLeft())
    .reduce((depth, b) => Math.max(depth, Math.ceil(b.y + b.rows) - LIFT), 0)
}

/**
 * Where a bubble for `text` fits: beside the head, else over it, else nowhere.
 * `top` is the row of the region the dog starts at.
 */
function spotFor(surface: ClientSurface<View>, text: string, top: number): Spot | null {
  const wide = text.length + 2
  const isFree = ({ x, y }: Spot): boolean =>
    x >= 0 &&
    y >= 0 &&
    !surface.beneath.some(
      b => b.x < x + wide + 1 && b.x + b.columns > x && b.y < y + LIFT && b.y + b.rows > y,
    )
  const besides = [top, top - 1, top + 1, top - 2].map(y => ({ x: roomLeft() - wide - 2, y, isOver: false }))
  const overs = Array.from({ length: LIFT + 1 }, (_, up) => ({
    x: Math.max(0, (life.props?.columns ?? DOG) - wide - 1),
    y: top - LIFT - up,
    isOver: true,
  }))

  return [...besides, ...overs].find(isFree) ?? null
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
  const isAsleep = isSleeping()
  const line = life.lineTicks > 0 ? life.line : null
  const spot = line ? spotFor(surface, line.text, top + LIFT) : null
  // With no room for a bubble it talks from under its feet, the one row no text
  // ever reaches. Asleep the z's rise over its back, where there is room for them.
  const snore = isAsleep ? (['z', 'z z', 'z z z'][Math.floor(life.tick / 8) % 3] ?? '') : ''
  const word = line ? (spot ? '' : line.short) : snore
  const wordRow = line === null && isAsleep ? (top - 1 >= duck ? top - 1 : -1) : ROWS - 1

  // Eyes alone make no faces: the frames that move the head do not fit there.
  return {
    frame: isPeeking ? (isAsleep || frame === 'blink' || frame === 'pet' ? 'blink' : 'sit') : frame,
    top,
    isPeeking,
    word: isPeeking ? '' : word,
    color: line ? CREAM : GRAY,
    wordRow,
    bubble: line && spot ? { ...spot, text: line.text } : null,
    heart: reacting() === 'pet' && !isPeeking ? Math.floor((REACTION_TICKS.pet - life.reaction) / 3) % 5 : null,
  }
}

const isSame = (a: View | undefined, b: View): boolean => JSON.stringify(a) === JSON.stringify(b)

/** `row` with `mark` laid over it from the column the head leaves clear. */
function laid(row: string, mark: string): string {
  const from = DOG - mark.length

  return row.slice(0, from) + [...mark].map((c, i) => (c === '.' ? (row[from + i] ?? '.') : c)).join('')
}

function paint(view: View): readonly string[] {
  const art = FRAMES[view.frame]
  const body = art.slice(airOver(art) * 2)
  const seen = view.isPeeking ? PEEK_ROWS.map(row => art[row] ?? CLEAR) : body
  const start = view.isPeeking ? ROWS - PEEK : view.top

  const rows = [...Array<string>(start * 2).fill(CLEAR), ...seen].slice(0, ROWS * 2)
  if (view.heart === null) {
    return rows
  }
  const from = view.top * 2 + 4 - view.heart

  return rows.map((row, i) => laid(row, HEART[i - from] ?? '.....'))
}

const BLANK: Ink = { text: ' ' }

/** Two pixels to a cell, the upper and the lower. */
function cellOf(up: string | undefined, low: string | undefined): Ink {
  if (up) {
    return { text: '▀', color: up, ...(low ? { backgroundColor: low } : {}) }
  }

  return low ? { text: '▄', color: low } : BLANK
}

function put(row: Ink[] | undefined, x: number, text: string, ink: Omit<Ink, 'text'>) {
  ;[...text].forEach((c, i) => {
    if (row && row[x + i]) {
      row[x + i] = { ...ink, text: c }
    }
  })
}

function drawBubble(rows: Ink[][], { text, x, y, isOver }: Spot & { text: string }) {
  const wide = text.length + 2
  const cream = { color: CREAM }
  put(rows[y], x, '▄'.repeat(wide), cream)
  put(rows[y + 1], x, ` ${text} `, { color: INK, backgroundColor: CREAM })
  put(rows[y + 2], x, '▀'.repeat(wide), cream)
  if (isOver) {
    put(rows[y + 2], Math.max(x + 1, roomLeft() + CROWN), '█', cream)
  } else {
    put(rows[y + 1], x + wide, '▀', cream)
  }
}

/** The whole region, a cell at a time. */
function draw(view: View): Ink[][] {
  const left = roomLeft()
  const pixels = paint(view)
  const rows = Array.from({ length: LIFT + ROWS }, () => Array<Ink>(left + DOG).fill(BLANK))
  for (let y = 0; y < ROWS; y += 1) {
    for (let x = 0; x < DOG; x += 1) {
      const row = rows[LIFT + y]
      if (row) {
        row[left + x] = cellOf(PALETTE[pixels[y * 2]?.[x] ?? '.'], PALETTE[pixels[y * 2 + 1]?.[x] ?? '.'])
      }
    }
  }
  const { word, wordRow, color, bubble } = view
  if (word !== '' && wordRow >= 0) {
    const row = rows[LIFT + wordRow]
    row?.fill(BLANK)
    const spare = DOG - word.length
    put(row, left + (wordRow === ROWS - 1 ? Math.floor(spare / 2) : spare), word, { color })
  }
  if (bubble) {
    drawBubble(rows, bubble)
  }

  return rows
}

/** Neighbours of one look as one run of text. */
function runs(cells: readonly Ink[]): Ink[] {
  const out: Ink[] = []
  for (const cell of cells) {
    const last = out[out.length - 1]
    if (last && last.color === cell.color && last.backgroundColor === cell.backgroundColor) {
      last.text += cell.text
    } else {
      out.push({ ...cell })
    }
  }

  return out
}

/** What happened before this drawing first looked is no news to it. */
function notice(props: DogeProps) {
  if (props.isWorking && !life.props?.isWorking) {
    life.reaction = 0
    life.lineTicks = 0
  }
  const count = props.happened?.count ?? 0
  if (life.seen !== null && count > life.seen && props.happened) {
    start(props.happened.kind)
  }
  const said = props.said?.count ?? 0
  if (life.heard !== null && said > life.heard && props.said) {
    tell(props.said)
  }
  life.seen = count
  life.heard = said
  life.props = props
}

function pet() {
  start('pet')
  tell(pick(PET_LINES, life.pets))
  life.pets += 1
}

export default function Dog(props: DogeProps, surface: ClientSurface<View>) {
  notice(props)

  if (surface.state === undefined) {
    surface.setState(look(surface))
    surface.onPointer(e => {
      const isOnDog = e.x >= roomLeft() && e.y >= LIFT + (surface.state?.top ?? 0)
      if (e.type === 'down' && e.button === 'left' && isOnDog) {
        pet()
        surface.setState(look(surface))
        surface.post('pet')
      }
    })
    surface.every(TICK_MS, () => {
      if (!surface.isWindowFocused) {
        return
      }
      // With less motion asked for it holds each pose still, and lines still end.
      life.tick += surface.isMotionReduced ? 0 : 1
      life.hold = Math.max(0, life.hold - 1)
      life.reaction = Math.max(0, life.reaction - 1)
      life.lineTicks = Math.max(0, life.lineTicks - 1)
      const next = look(surface)
      if (!isSame(surface.state, next)) {
        surface.setState(next)
      }
    })
  }

  const { Box, Text } = surface.elements

  return (
    <Box flexDirection="column" width={props.columns} height={LIFT + ROWS}>
      {draw(look(surface)).map(row => (
        <Box flexDirection="row" height={1}>
          {runs(row).map(({ text, ...ink }) => (
            <Text {...ink}>{text}</Text>
          ))}
        </Box>
      ))}
    </Box>
  )
}
