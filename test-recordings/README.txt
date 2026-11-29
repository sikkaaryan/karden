exit 0
KARDEN Blackjack two-browser smoke test
Date: 2026-11-30 (UTC session timestamp in report.json)
Target: https://karden-pi.vercel.app/games/blackjack
Two independent Chromium contexts, 390x844 viewport, video recorded per context and combined into blackjack-2-player-test.mp4.
Result: Both sessions loaded; Player 1 created table 2AC07A; Player 2 joined; both sessions displayed 2/4 players. Betting did not progress the table: both remained at Round 0 with 200,000 wallet balances, no deal or card actions. Two 404 resource errors were logged per combined sessions. This is a failed smoke test, not a pass.
See report.json for captured browser text and console logs.