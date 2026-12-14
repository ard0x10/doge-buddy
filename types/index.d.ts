/** What Claude is busy with, by the kind of tool it last called. */
export type Doing = 'search' | 'code' | 'command' | 'web' | 'team'

/** Something worth a reaction. */
export type Happening = 'done' | 'error' | 'pass' | 'ship'

/** `count` rises with each one, so the same kind twice is two. */
export type Counted<Kind extends string> = { kind: Kind; count: number }

/** What the hooks module hands the drawing. */
export type DogeProps = {
  isWorking: boolean
  doing: Counted<Doing> | null
  happened: Counted<Happening> | null
  /** The context window is nearly used up. */
  isFull: boolean
  isAsleep: boolean
  /** Too little room above the prompt for the whole dog. */
  isTight: boolean
}

declare module 'claude-code' {
  interface PluginState {
    promptdoge: {
      isHidden: boolean
      doing: Counted<Doing> | null
      happened: Counted<Happening> | null
      isFull: boolean
      isAsleep: boolean
    }
  }
}
