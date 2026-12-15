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
  `Target.attachToTarget` session at a 1280x800 viewport, or a 390 px wide
  mobile viewport on a narrow screen. The **Mobile** / **Desktop** button
  switches between them.
- Streams frames with `Page.startScreencast` (render builds only).
- Navigates with `Page.navigate`; back and forward run `history.back()` and
  `history.forward()`; reload runs `Page.reload`.
- Forwards clicks, wheel scrolling and keys with `Input.dispatchMouseEvent`,
  `Input.insertText` and `Input.dispatchKeyEvent`. On a touch screen a tap is
  a click and a drag scrolls the page.
- The text bar under the page sends its text with `Input.insertText`, with
  buttons for Enter and Backspace. Use it on a phone, where the on-screen
  keyboard does not send usable key events.
- Downloads a PNG from `Page.captureScreenshot` and a PDF from
  `Page.printToPDF`.
- **New page** closes the current target and opens a fresh one.

The panel is a separate CDP connection, so it does not show pages that a
Puppeteer or Playwright client opened on its own connection. See
[Watch agent sessions live](Watch-agent-sessions-live.md) for that.

## Use it from a phone

Run Obscura on a computer and open the panel from a phone on the same
network. Listening on a non-loopback address requires a control token:

```bash
export OBSCURA_CDP_TOKEN="$(openssl rand -hex 32)"
obscura serve --host 0.0.0.0 --port 9222 --panel
echo "http://<computer-ip>:9222/panel?token=$OBSCURA_CDP_TOKEN"
```

Open that link on the phone. The server checks the token, stores it in an
`HttpOnly`, `SameSite=Strict` cookie and redirects to `/panel`, so the token
leaves the address bar. The panel's own requests and its WebSocket then
authenticate with the cookie. The computer's firewall must allow the port.

## Routes

With `--panel`, `/` and `/panel` return the panel page, and its assets live
under `/panel/`. Without the flag those paths behave as before. `/json/*`,
`/devtools/*` and every WebSocket upgrade are unchanged either way.

## Security

The panel uses the same control checks as every CDP request:

- Requests are accepted only for the bound host, and a browser `Origin` must
  match it (or be listed in `OBSCURA_CDP_ALLOWED_ORIGINS`).
- When `OBSCURA_CDP_TOKEN` is set every request needs the bearer header. With
  `--panel` only, a browser may instead use the `obscura_panel` cookie set by
  a `/panel?token=...` login link. The link only logs in to panel pages; it
  never authorizes `/json/*` or a WebSocket by itself. The origin and host
  checks still run first, so another site cannot use the cookie. Without
  `--panel` the cookie and the link are ignored.
- Plain HTTP sends the token and the cookie unencrypted. Use the panel only
  on a network you trust, or put it behind a TLS reverse proxy (with
  `OBSCURA_CDP_ALLOWED_ORIGINS` set to the proxy's origin). Do not expose it
  on a public interface.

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
