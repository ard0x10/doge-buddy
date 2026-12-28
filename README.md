<p align="center">
  <img src=".claude-plugin/icon.png" width="128" alt="The doge's face">
</p>

<h1 align="center">doge-buddy</h1>

<p align="center">
  A small pixel doge that lives beside the prompt in Claude Code.<br>
  It keeps you company while you work, and it never sits on top of your text.
</p>

<p align="center">
  <img src="docs/demo.gif" alt="Claude Code fixes a failing test while the doge runs, gets sad at the failure and celebrates when the tests pass">
</p>

## What it does

<table>
<tr>
<td width="50%" valign="top"><img src="docs/sit.gif" alt="The doge sitting, blinking and wagging its tail"><br><b>Sits, blinks and wags</b> while it waits for you.</td>
<td width="50%" valign="top"><img src="docs/run.gif" alt="The doge running, saying &quot;such edit, dog.tsx&quot;"><br><b>Runs</b> while Claude works, and now and then says at what.</td>
</tr>
<tr>
<td width="50%" valign="top"><img src="docs/error.gif" alt="The doge with drooping ears and a tear, saying &quot;3rd error, much sad&quot;"><br><b>Droops its ears</b> when a command fails.</td>
<td width="50%" valign="top"><img src="docs/pass.gif" alt="The doge jumping, saying &quot;12 tests, very pass&quot;"><br><b>Jumps</b> when the tests pass.</td>
</tr>
<tr>
<td width="50%" valign="top"><img src="docs/ship.gif" alt="The doge jumping, saying &quot;much ship, very main&quot;"><br><b>Celebrates</b> a <code>git push</code>.</td>
<td width="50%" valign="top"><img src="docs/minutes.gif" alt="The doge smiling, saying &quot;wow, 40 minutes&quot;"><br><b>Is impressed</b> by a long turn.</td>
</tr>
<tr>
<td width="50%" valign="top"><img src="docs/again.gif" alt="The doge running, saying &quot;dog.tsx again, wow&quot;"><br><b>Notices</b> the file you keep coming back to.</td>
<td width="50%" valign="top"><img src="docs/pet.gif" alt="The doge with closed eyes and a rising heart, saying &quot;such pet, wow&quot;"><br><b>Likes to be petted.</b> Click it.</td>
</tr>
<tr>
<td width="50%" valign="top"><img src="docs/full.gif" alt="The doge panting, saying &quot;82% full, much context&quot;"><br><b>Pants</b> when the context window is nearly full: time to wrap up or compact.</td>
<td width="50%" valign="top"><img src="docs/sleep.gif" alt="The doge asleep"><br><b>Falls asleep</b> when you leave it alone. Any key wakes it.</td>
</tr>
</table>

It talks now and then, not all the time, and what it says is about what just
happened in your session.

## It stays out of your way

<p align="center">
  <img src="docs/hide.gif" alt="The doge sinks as text comes down over it and stands up again when the text is gone">
</p>

When the conversation reaches down to where it sits, it sinks out of the way and
stands up again once there is room. The bubble only opens where nothing is
written; with no such place, a shorter line goes under its feet. Your status
line stays as it is.

## Install

In Claude Code, type:

```
/plugin install doge-buddy --marketplace ard0x10/doge-buddy
```

Answer `y` to add the marketplace, then pick where to install it.

It needs a terminal and the fullscreen layout, which is
`"tui": "fullscreen"` in your Claude Code settings.

## Use

`/doge` hides it and calls it back. It remembers your choice.

It holds still while the window is in the background, and when you have asked
for reduced motion. It sends nothing anywhere and uses none of your tokens.

## Change it

<p align="center">
  <img src="docs/pixels.png" width="640" alt="The doge as rows of letters, and the same doge as pixels">
</p>

The doge is drawn as text in `hooks/frames.ts`, one character a pixel, and what
it says is in `hooks/moods.ts`. Run your own copy with:

```
claude --plugin-dir path/to/doge-buddy
```

and check it with `claude plugin test path/to/doge-buddy`.

## License

[The Unlicense](LICENSE): public domain, do anything you like with it.

An independent mod, not made by Anthropic.
