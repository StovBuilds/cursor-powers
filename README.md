# Cursor Powers

Three free cursor effects for any website. One script tag, no dependencies, about 3-4 KB gzipped each.

| Cursor | What it does |
|---|---|
| **Web Slinger** | Every few seconds, and on every click, a silk line shoots from the cursor to the nearest button or link, holds on, then goes slack and fades. |
| **Lightning** | A crackling trail follows the cursor. Small arcs jump to links and buttons in reach; a click discharges a burst. |
| **Frost** | Ice crystals grow along the cursor's path, creep outward, then melt. A click sets off a frost burst. |

**Try them live:** [adaptprogressevolve.com/resources/cursor-powers](https://adaptprogressevolve.com/resources/cursor-powers)

## Install

### One script tag

Download a file from [`dist/`](dist) and add it before `</body>`. `data-auto` starts it with the defaults:

```html
<script src="lightning.min.js" data-auto></script>
```

Set the main options with data attributes:

```html
<script src="frost.min.js" data-auto data-color="#bfe8ff" data-frequency="12" data-intensity="1.4"></script>
```

### From JavaScript

```html
<script src="cursor-powers.min.js"></script>
<script>
  const fx = CursorPowers.webSlinger({ color: '#eef1f6', frequency: 2600, intensity: 1 })
  fx.set({ intensity: 1.5 })   // change options live
  fx.destroy()                 // remove it completely
</script>
```

### ES module

```js
import { webSlinger, lightning, frost } from './dist/cursor-powers.mjs'

const fx = lightning({ color: '#ffd166' })
```

Importing is safe during server rendering; call the function in the browser.

## Options

Every cursor returns `{ set(options), destroy() }`.

| Option | Web Slinger | Lightning | Frost | Notes |
|---|---|---|---|---|
| `color` | `#eef1f6` | `#9ec9ff` | `#dff4ff` | Strand / glow / crystal colour |
| `frequency` | `2600` ms | `700` ms | `16` px | Time between shots or arcs (0 = click only). Frost: cursor travel between crystals |
| `intensity` | `1` | `1` | `1` | 0.3 to 2. Size, weight, reach and burst size |
| `onClick` | `true` | `true` | `true` | Shoot / discharge / burst on click or tap |
| `reach` | `420` px | | | How far a strand looks for a target |
| `arcRange` | | `170` px | | How close a target must be for an arc |
| `blend` | | `'auto'` | | `'light'` (additive, for dark pages) or `'normal'` (light pages) |
| `edge` | | | `'auto'` | `'dark'` or `'none'`: outline that keeps crystals visible on light pages |
| `max` | | | `320` | Crystal cap |
| `targets` | links, buttons, inputs | same | | CSS selector for what strands and arcs can hit. Add `data-power-target` to any element |
| `touch` | `false` | `false` | `false` | Run on touch-only devices |
| `respectReducedMotion` | `true` | `true` | `true` | Off when the visitor asks for reduced motion |
| `zIndex` | `2147483000` | | | Canvas stacking order |
| `maxDpr` | `2` | | | Pixel-ratio cap for the canvas |

## How it behaves

- One fixed canvas per cursor with `pointer-events: none`, so it never blocks a click.
- Off for visitors with `prefers-reduced-motion`, and on touch-only devices unless `touch: true`.
- Sharp on high-DPI screens (capped at 2x). The loop sleeps when nothing is moving and when the tab is hidden.
- Uses the normal system cursor; the effect draws around it.

## Build

```sh
npm install
npm run build
```

`dist/` is committed, so you can use the files without building.

## Licence

MIT. Free for personal and commercial use. Made by [AI by APE](https://adaptprogressevolve.com).
