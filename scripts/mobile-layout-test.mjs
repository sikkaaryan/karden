import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const env = Object.fromEntries(readFileSync(".env.local", "utf8").split(/\r?\n/).filter((line) => line && !line.startsWith("#") && line.includes("=")).map((line) => { const i = line.indexOf("="); return [line.slice(0, i), line.slice(i + 1)]; }));
const projectRef = new URL(env.NEXT_PUBLIC_SUPABASE_URL).hostname.split(".")[0];
const storageKey = `sb-${projectRef}-auth-token`;
const me = "player-1";
const players = [{ id: me, name: "Aryan", avatar: "character-01", seat: 0, score: 0, eliminated: false, connected: true, cardCount: 3, isHost: true }, ...["Sik", "Mira", "Dev", "Riya", "Aman"].map((name, i) => ({ id: `player-${i + 2}`, name, avatar: `character-0${i + 2}`, seat: i + 1, score: i * 4, eliminated: false, connected: true, cardCount: 3, isHost: false }))];
const room = { roomId: "playwright-room", code: "TEST42", status: "playing", config: { maxPlayers: 6, initialCards: 3, decks: 1, maxScore: 150, burstPenalty: 20, callThreshold: 10, turnSeconds: 60, jokerRank: "J" }, round: 1, currentPlayerId: me, turnDeadline: new Date(Date.now() + 54000).toISOString(), players, me: { id: me, hand: [{ id: "c1", rank: "A", suit: "S", value: 1 }, { id: "c2", rank: "A", suit: "H", value: 1 }, { id: "c3", rank: "7", suit: "D", value: 7 }] }, drawCount: 30, topDiscard: { id: "d1", rank: "3", suit: "D", value: 3 }, lastAction: null, phase: "playing", roundResult: null, pendingPick: false, handTotal: 9, messages: [] };
const viewports = [{ width: 393, height: 852, name: "iPhone 16 Pro" }, { width: 390, height: 844, name: "iPhone compact" }, { width: 375, height: 667, name: "small iPhone" }, { width: 430, height: 932, name: "large phone" }];
const browser = await chromium.launch({ headless: true });
let failures = 0;
try {
  for (const viewport of viewports) {
    const page = await browser.newPage({ viewport, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    const rpcCalls = [];
    await page.addInitScript(({ storageKey }) => { localStorage.setItem(storageKey, JSON.stringify({ access_token: "playwright-access-token", token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: "playwright-refresh-token", user: { id: "00000000-0000-4000-8000-000000000001", aud: "authenticated", role: "authenticated", email: "test@example.com", app_metadata: { provider: "anonymous", providers: ["anonymous"] }, user_metadata: {}, created_at: new Date().toISOString() } })); }, { storageKey });
    await page.route("**/rest/v1/rpc/**", async (route) => {
      const url = route.request().url();
      if (url.endsWith("/karden_heartbeat")) return route.fulfill({ status: 200, contentType: "application/json", body: "null" });
      if (url.endsWith("/karden_room_snapshot")) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(room) });
      rpcCalls.push({ name: url.split("/").pop(), payload: route.request().postDataJSON?.() ?? {} });
      return route.fulfill({ status: 200, contentType: "application/json", body: "null" });
    });
    try {
      await page.goto(`${process.env.BASE_URL ?? "http://localhost:3000"}/room/TEST42`, { waitUntil: "networkidle" });
      await page.locator(".karden-table").waitFor();
      const layout = await page.evaluate(() => {
        const box = (selector) => { const e = document.querySelector(selector); if (!e) return null; const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom }; };
        const table = box(".karden-table"), self = box(".self-seat"), center = box(".table-center"), hand = box(".hand-fan"), actions = box(".table-actions"), call = box(".call-cta");
        const height = document.documentElement.clientHeight;
        return { width: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth, table, self, center, hand, actions, call, seatInsideTable: !!table && !!self && self.top >= table.top && self.bottom <= table.bottom, seatClearOfCenter: !!self && !!center && (self.bottom <= center.top || self.top >= center.bottom), handVisible: !!hand && hand.top >= 0 && hand.bottom <= height, actionsVisible: !!actions && actions.top >= 0 && actions.bottom <= height, callVisible: !!call && call.top >= 0 && call.bottom <= height };
      });
      assert.equal(layout.width, layout.clientWidth, "horizontal page overflow");
      assert.ok(layout.seatInsideTable, "player seat is clipped by the felt table");
      assert.ok(layout.seatClearOfCenter, "player seat overlaps the piles/timer");
      assert.ok(layout.handVisible, "hand is outside the viewport");
      assert.ok(layout.actionsVisible, "action bar is outside the viewport");
      assert.ok(layout.callVisible, "CALL button is outside the viewport");
      assert.equal(await page.locator('button[aria-label="Draw a card from the deck"]').isEnabled(), true);
      assert.equal(await page.locator('button[aria-label^="Pick open"]').isEnabled(), true);
      await page.locator('button[aria-label="Draw a card from the deck"]').click();
      await page.waitForTimeout(200);
      await page.reload({ waitUntil: "networkidle" });
      await page.locator(".karden-table").waitFor();
      await page.locator('button[aria-label^="Pick open"]').click();
      await page.waitForTimeout(200);
      assert.deepEqual(rpcCalls.filter((x) => x.name === "karden_take_card").map((x) => x.payload.p_source), ["draw", "open"]);
      console.log(`PASS ${viewport.name} ${viewport.width}x${viewport.height} — seat, hand, actions, CALL and both piles`);
    } catch (error) {
      failures++;
      console.error(`FAIL ${viewport.name} ${viewport.width}x${viewport.height}: ${error.message}`);
      await page.screenshot({ path: `/tmp/karden-failed-${viewport.width}x${viewport.height}.png`, fullPage: true }).catch(() => {});
    } finally { await page.close(); }
  }
} finally { await browser.close(); }
if (failures) process.exit(1);
