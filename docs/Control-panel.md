# Control panel

`obscura serve --panel` serves the Obscura by Nordic Byte control panel on the
same port as the CDP endpoint. It is a static page (HTML, CSS and JavaScript
compiled into the binary, no external requests) that opens its own CDP
connection to the server and drives one page.

```bash
obscura serve --port 9222 --panel
# open http://127.0.0.1:9222/panel
```

## What it does

- Shows the engine, protocol and endpoint from `/json/version`.
- Opens a page with `Target.createTarget` and a flattened
  `Target.attachToTarget` session at a 1280x800 viewport.
- Streams frames with `Page.startScreencast` (render builds only).
- Navigates with `Page.navigate`; back and forward run `history.back()` and
  `history.forward()`; reload runs `Page.reload`.
- Forwards clicks, wheel scrolling and keys with `Input.dispatchMouseEvent`,
  `Input.insertText` and `Input.dispatchKeyEvent`.
- Downloads a PNG from `Page.captureScreenshot` and a PDF from
  `Page.printToPDF`.
- **New page** closes the current target and opens a fresh one.

The panel is a separate CDP connection, so it does not show pages that a
Puppeteer or Playwright client opened on its own connection. See
[Watch agent sessions live](Watch-agent-sessions-live.md) for that.

## Routes

With `--panel`, `/` and `/panel` return the panel page, and its assets live
under `/panel/`. Without the flag those paths behave as before. `/json/*`,
`/devtools/*` and every WebSocket upgrade are unchanged either way.

## Security

The panel uses the same control checks as every CDP request:

- Requests are accepted only for the bound host, and a browser `Origin` must
  match it (or be listed in `OBSCURA_CDP_ALLOWED_ORIGINS`).
- When `OBSCURA_CDP_TOKEN` is set every request needs a bearer header, which a
  browser cannot send on a page load or WebSocket. The panel is therefore only
  usable on a loopback server without a token. Do not expose it on a public
  interface.

## Branding

Colours, type and logo come from the Nordic Byte design system in
[`assets/brand`](../assets/brand). `nordicbyte-site-tokens.css` is the token
file published on nordicbyte.co.uk; `tokens.css` and `tokens.json` map it to
the panel's variables (ink `#0B1220`, orange `#F26B1D`, logo blue `#0085D6`,
page `#F7F5F2`, Inter, radii 4/8/12 px). The panel embeds Inter (latin
subset, variable weight, about 48 KB) under the SIL Open Font License 1.1;
the license is in `crates/obscura-cdp/panel/fonts/Inter-OFL.txt`. `logo-mark.svg` is traced from the
site favicon (`favicon.png`). The panel ships copies of `tokens.css` and the
mark in `crates/obscura-cdp/panel/`; update both when the brand changes.
