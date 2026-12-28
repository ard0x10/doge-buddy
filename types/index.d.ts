/** What Claude is busy with, by the kind of tool it last called. */
export type Doing = 'search' | 'code' | 'command' | 'web' | 'team'

/** Something worth a reaction. */
export type Happening = 'done' | 'error' | 'pass' | 'ship'

/** `count` rises with each one, so the same thing twice is two. */
export type Counted<T> = T & { count: number }

/** `short` is what fits under the dog when the bubble has no room. */
export type Line = { text: string; short: string }

/** What the hooks module hands the drawing. */
export type DogeProps = {
  /** Columns of the whole region: the bubble's room, then the dog. */
  columns: number
  isWorking: boolean
  happened: Counted<{ kind: Happening }> | null
  said: Counted<Line> | null
  /** The context window is nearly used up. */
  isFull: boolean
  isAsleep: boolean
  /** Too little room above the prompt for the whole dog. */
  isTight: boolean
}

declare module 'claude-code' {
  interface PluginState {
    'doge-buddy': {
      isHidden: boolean
      happened: Counted<{ kind: Happening }> | null
      said: Counted<Line> | null
      isFull: boolean
      isAsleep: boolean
    }
  }
}
