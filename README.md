# Perps Terminal

[Open the hosted terminal](https://maaaaxy12.github.io/perps-terminal/)

Desktop paper trading with read-only Hyperliquid perpetual market data. BTC, SOL and HYPE are available by default. Add another supported symbol using **Add market**. No wallet, signing, deposited funds, token launch or order transmission.

## Run locally

Open index.html in a modern desktop browser or serve this folder with a static server such as `python -m http.server 8080 --bind 127.0.0.1` and visit http://127.0.0.1:8080. The browser must be able to reach https://api.hyperliquid.xyz and wss://api.hyperliquid.xyz. No package installation or API key required.

## What you see

- **Price** is the arithmetic midpoint of Hyperliquid's best perpetual bid and ask. It can differ from a spot price, last trade or exchange mark. Quotes come from l2Book WebSocket updates with HTTP snapshot fallback. Stream indicates an active subscription update and Snapshot means a requested book. A quiet feed triggers polling before expiry. Retry reopens the socket and requests data. The UTC time below the chart is the last accepted book timestamp. Missing, crossed, out-of-order or stale books cannot activate trading. Keep your clock accurate.
- **Chart** uses candleSnapshot OHLC trade history at 1, 5 or 15 minute resolution, with WebSocket updates for the selected interval. A quiet stream triggers snapshot recovery after five seconds, checked every two seconds. The last candle is provisional. Δ shows time between candle messages. RTT measures the WebSocket ping round trip. Neither measures one-way exchange latency. The high and low above the chart cover the displayed window. No generated candles or random feed fallback.
- **Paper positions** use midpoint fills with no fees, funding, partial fills or slippage. Margin, leverage caps and reserve balances belong to this simulator. Each side posts equal margin. If remaining equity falls to 5% of initial notional on either side, both positions close. A finite reserve can cover losses beyond posted margin. Uncovered gains are clipped.
- **Risk preview** shows hypothetical moves only. It cannot change exchange quotes. The account starts at 10,000 paper USD. Reload resets the session.

This is an independent simulation. There is no server-side liquidation service. Unobserved market moves during disconnections, browser suspension or throttling can be missed. The calculation model is different from the venue's liquidation engine.

## Checks

Run `node test.cjs` for settlement and feed validation. Serve the folder over HTTP and visit /smoke.html for an isolated browser test with explicit fixtures. Neither test verifies upstream availability. For a connected check, compare each displayed midpoint to the adjacent bid and ask and check the UTC timestamp. With networking disabled, prices should become unavailable and fills should stop within ten seconds.

[Hyperliquid subscriptions](https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/websocket/subscriptions) · [Info API](https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/info-endpoint)

## Desktop chart analysis

The left rail loads with Lightweight Charts. Drag to draw, or click once for a horizontal line, vertical line or text. For Fibonacci extension, drag the initial swing and adjust the third handle to the desired retracement. Long and short drawings start with a 2:1 reward-to-risk ratio. Drag the target and stop handles independently. These drawings never open or close positions.

Select a stroke to edit it. Drag a handle to resize, drag the stroke to move, and use the eye to hide all drawings. Snap uses the nearest candle's closest OHLC price. Escape cancels, Delete removes, Ctrl/Cmd + Z undoes, and Ctrl/Cmd + Shift + Z redoes. This browser stores drawings per symbol in local storage. Undo history and enabled studies last for the page session.

Indicators use loaded candle data, including the current bar. MA and EMA use 20 closes. Bollinger Bands use 20 closes and two population standard deviations. Rolling VWAP uses 20 typical prices weighted by exchange volume. RSI and ATR use Wilder smoothing. MACD uses 12/26/9 and Stochastic RSI uses 14/14/3/3. Missing inputs and warmup periods leave gaps. The fallback canvas remains available for basic charting if the external chart library fails to load.
