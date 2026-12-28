# promptdoge

A small pixel doge that lives beside the prompt in Claude Code. It keeps you
company while you work, and it never sits on top of your text.

## What it does

- **Sits, blinks and wags** while it waits for you.
- **Runs** while Claude works.
- **Droops its ears** when a command fails.
- **Jumps** when tests pass or a `git push` goes through.
- **Talks now and then**, in a small bubble, about what just happened: "12 tests,
  very pass", "3rd error, much sad", "wow, 40 minutes".
- **Notices what you work on**: the file you keep coming back to, and now and
  then the project. It reads only their names.
- **Likes to be petted.** Click it.
- **Pants** when the context window is nearly full, so you know it is time to
  wrap up or compact.
- **Falls asleep** when you leave it alone for a few minutes. Any key wakes it.

When the conversation reaches down to where it sits, it sinks out of the way and
stands up again once there is room. The bubble only opens where nothing is
written; with no such place, a shorter line goes under its feet. Your status line stays as it is.

## Install

In Claude Code, type:

```
/plugin install promptdoge --marketplace ard0x10/promptdoge
```

Answer `y` to add the marketplace, then pick where to install it.

It needs a terminal and the fullscreen layout, which is
`"tui": "fullscreen"` in your Claude Code settings.

## Use

`/doge` hides it and calls it back. It remembers your choice.

It holds still while the window is in the background, and when you have asked
for reduced motion. It sends nothing anywhere and uses none of your tokens.

## Change it

The doge is drawn as text in `hooks/frames.ts`, one character a pixel, and what
it says is in `hooks/moods.ts`. Run your own copy with:

```
claude --plugin-dir path/to/promptdoge
```

and check it with `claude plugin test path/to/promptdoge`.

## License

MIT
