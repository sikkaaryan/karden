import { chromium } from "playwright";
import assert from "node:assert/strict";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
assert.ok(supabaseUrl, "NEXT_PUBLIC_SUPABASE_URL must be supplied by scripts/test-mobile.sh");
const projectRef = new URL(supabaseUrl).hostname.split(".")[0];
const storageKey = `sb-${projectRef}-auth-token`;
const me = "player-1";
const players = Array.from({ length: 8 }, (_, index) => ({
  id: `player-${index + 1}`,
  name: index === 0 ? "You" : `Player ${index + 1}`,
  avatar: `character-0${index + 1}`,
  seat: index,
  score: index * 4,
  eliminated: false,
  connected: true,
  cardCount: 3,
  isHost: index === 0,
}));
const viewports = [
  { width: 393, height: 852, name: "iPhone 16 Pro" },
  { width: 390, height: 844, name: "iPhone compact" },
  { width: 375, height: 667, name: "small iPhone" },
  { width: 430, height: 932, name: "large phone" },
];
const playerCounts = [2, 3, 4, 5, 6, 7, 8];
const browser = await chromium.launch({ headless: true });
let failures = 0;
let passed = 0;
let audioPassed = 0;
let friendLinkPassed = 0;
let avatarPassed = 0;
let celebrationPassed = 0;
let blackjackCelebrationPassed = 0;
let teenPattiCelebrationPassed = 0;
let unoCelebrationPassed = 0;
let ticTacToeCelebrationPassed = 0;
let rpsCelebrationPassed = 0;
let wordleCelebrationPassed = 0;
let slotsCelebrationPassed = 0;
let luckySpinModalPassed = 0;
let celebrationSoundPassed = 0;
let invitePrefillPassed = 0;
let inviteSharePassed = 0;
let inviteJoinPassed = 0;
let reconnectResumePassed = 0;
let manualInviteCodePassed = 0;
let lobbyMotionPassed = 0;

try {
  for (const viewport of viewports) {
    for (const playerCount of playerCounts) {
      const room = {
        roomId: "playwright-room",
        code: "TEST42",
        status: "playing",
        config: { maxPlayers: 8, initialCards: 3, decks: 1, maxScore: 150, burstPenalty: 20, callThreshold: 10, turnSeconds: 60, jokerRank: "J" },
        round: 1,
        currentPlayerId: me,
        turnDeadline: new Date(Date.now() + 54000).toISOString(),
        players: players.slice(0, playerCount),
        me: { id: me, hand: [{ id: "c1", rank: "A", suit: "S", value: 1 }, { id: "c2", rank: "A", suit: "H", value: 1 }, { id: "c3", rank: "7", suit: "D", value: 7 }] },
        drawCount: 30,
        topDiscard: { id: "d1", rank: "3", suit: "D", value: 3 },
        lastAction: null,
        phase: "playing",
        roundResult: null,
        pendingPick: false,
        handTotal: 9,
        messages: playerCount === 2 && viewport.name === "iPhone 16 Pro"
          ? [{ id: "existing-same-text", playerId: me, name: "You", body: "gg", createdAt: new Date().toISOString(), kind: "text", avatar: "character-01" }]
          : [],
      };
      const page = await browser.newPage({ viewport, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
      const rpcCalls = [];
      const chatAttempts = new Map();
      page.setDefaultTimeout(10000);
      page.setDefaultNavigationTimeout(15000);
      let layoutSnapshot = null;

      await page.addInitScript(({ storageKey }) => {
        localStorage.setItem(storageKey, JSON.stringify({
          access_token: "playwright-access-token",
          token_type: "bearer",
          expires_in: 3600,
          expires_at: Math.floor(Date.now() / 1000) + 3600,
          refresh_token: "playwright-refresh-token",
          user: {
            id: "00000000-0000-4000-8000-000000000001",
            aud: "authenticated",
            role: "authenticated",
            email: "test@example.com",
            app_metadata: { provider: "anonymous", providers: ["anonymous"] },
            user_metadata: {},
            created_at: new Date().toISOString(),
          },
        }));
      }, { storageKey });

      await page.addInitScript(() => {
        window.__kardenAudioFrequencies = [];
        const audioParam = (value = 1) => ({
          value,
          setValueAtTime(value) { if (typeof value === "number") window.__kardenAudioFrequencies.push(value); },
          setTargetAtTime(value) { if (typeof value === "number") this.value = value; },
          cancelScheduledValues() {},
          exponentialRampToValueAtTime(value) { if (typeof value === "number") window.__kardenAudioFrequencies.push(value); },
          linearRampToValueAtTime(value) { if (typeof value === "number") this.value = value; },
        });
        const audioNode = {
          connect() {},
          disconnect() {},
        };
        class TestAudioContext {
          state = "running";
          currentTime = 0;
          destination = {};
          createOscillator() {
            return {
              ...audioNode,
              type: "sine",
              frequency: audioParam(440),
              start() {},
              stop() {},
              onended: null,
            };
          }
          createGain() {
            return { ...audioNode, gain: audioParam(1) };
          }
          createBiquadFilter() {
            return { ...audioNode, type: "lowpass", frequency: audioParam(0) };
          }
          resume() { return Promise.resolve(); }
        }
        Object.defineProperty(window, "AudioContext", { configurable: true, value: TestAudioContext });
      });

      await page.addInitScript(() => {
        window.__kardenShareCalls = [];
        window.__kardenClipboardWrites = [];
        Object.defineProperty(navigator, "share", {
          configurable: true,
          value: async data => { window.__kardenShareCalls.push(data); },
        });
        Object.defineProperty(navigator, "clipboard", {
          configurable: true,
          value: { writeText: async value => { window.__kardenClipboardWrites.push(value); } },
        });
      });

      const supabaseOrigin = new URL(supabaseUrl).origin;
      await page.route(`${supabaseOrigin}/**`, async (route) => {
        const url = route.request().url();
        if (!url.includes("/rest/v1/rpc/")) return route.abort();
        if (url.endsWith("/karden_heartbeat")) {
          return route.fulfill({ status: 200, contentType: "application/json", body: "null" });
        }
        if (url.endsWith("/karden_room_snapshot")) {
          return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(room) });
        }
        const name = url.split("/").pop();
        const payload = route.request().postDataJSON?.() ?? {};
        rpcCalls.push({ name, payload });
        if (name === "karden_send_message") {
          const body = payload.p_body ?? "";
          const attempts = (chatAttempts.get(body) ?? 0) + 1;
          chatAttempts.set(body, attempts);
          // Simulate a lost acknowledgement after commit, then a normal retry failure.
          if (body === "in-flight-echo") {
            // Keep the RPC pending while the room snapshot independently confirms delivery.
            await new Promise(resolve => setTimeout(resolve, 700));
            return route.fulfill({
              status: 500,
              contentType: "application/json",
              body: JSON.stringify({ message: "Late simulated transport timeout" }),
            });
          }
          if (body === "gg" || (body === "retry-me" && attempts === 1) || (body === "🔥" && attempts === 1)) {
            return route.fulfill({
              status: 500,
              contentType: "application/json",
              body: JSON.stringify({ message: "Simulated transport timeout" }),
            });
          }
        }
        return route.fulfill({ status: 200, contentType: "application/json", body: "null" });
      });

      try {
        await page.goto(`${process.env.BASE_URL ?? "http://127.0.0.1:3000"}/room/TEST42`, { waitUntil: "domcontentloaded" });
        await page.locator(".karden-table").waitFor();

        const layout = await page.evaluate(() => {
          const rect = (element) => {
            if (!element) return null;
            const r = element.getBoundingClientRect();
            return { top: r.top, bottom: r.bottom, left: r.left, right: r.right };
          };
          const overlaps = (a, b) => !!a && !!b && a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
          const table = rect(document.querySelector(".karden-table"));
          const self = rect(document.querySelector(".self-seat"));
          const center = rect(document.querySelector(".table-center"));
          const hand = rect(document.querySelector(".hand-fan"));
          const actions = rect(document.querySelector(".table-actions"));
          const call = rect(document.querySelector(".call-cta"));
          const opponents = Array.from(document.querySelectorAll(".table-players .table-seat"), rect);
          const height = document.documentElement.clientHeight;
          const insideTable = (seat) => !!table && !!seat && seat.top >= table.top && seat.bottom <= table.bottom && seat.left >= table.left && seat.right <= table.right;
          const seatsDistinct = opponents.every((seat, i) => opponents.slice(i + 1).every((other) => !overlaps(seat, other)));
          return {
            width: document.documentElement.scrollWidth,
            clientWidth: document.documentElement.clientWidth,
            table,
            self,
            center,
            hand,
            actions,
            call,
            opponents,
            opponentCount: opponents.length,
            opponentSeatsInsideTable: opponents.every(insideTable),
            opponentSeatsDistinct: seatsDistinct,
            opponentSeatsClearOfCenter: opponents.every((seat) => !overlaps(seat, center)),
            seatInsideTable: insideTable(self),
            seatClearOfCenter: !!self && !!center && !overlaps(self, center),
            handVisible: !!hand && hand.top >= 0 && hand.bottom <= height,
            actionsVisible: !!actions && actions.top >= 0 && actions.bottom <= height,
            callVisible: !!call && call.top >= 0 && call.bottom <= height,
          };
        });

        layoutSnapshot = layout;
        assert.equal(layout.width, layout.clientWidth, "horizontal page overflow");
        assert.equal(layout.opponentCount, playerCount - 1, "one or more opponent seats are missing");
        assert.ok(layout.opponentSeatsInsideTable, "an opponent seat is clipped by the felt table");
        assert.ok(layout.opponentSeatsDistinct, "opponent seats overlap each other");
        assert.ok(layout.opponentSeatsClearOfCenter, "an opponent seat overlaps the piles/timer");
        assert.ok(layout.seatInsideTable, "player seat is clipped by the felt table");
        assert.ok(layout.seatClearOfCenter, "player seat overlaps the piles/timer");
        assert.ok(layout.handVisible, "hand is outside the viewport");
        assert.ok(layout.actionsVisible, "action bar is outside the viewport");
        assert.ok(layout.callVisible, "CALL button is outside the viewport");

        assert.equal(await page.locator('button[aria-label="Draw a card from the deck"]').isEnabled(), true);
        assert.equal(await page.locator('button[aria-label^="Pick open"]').isEnabled(), true);
        await page.locator('button[aria-label="Draw a card from the deck"]').click();
        await page.waitForTimeout(200);
        await page.reload({ waitUntil: "domcontentloaded" });
        await page.locator(".karden-table").waitFor();
        await page.locator('button[aria-label^="Pick open"]').click();
        await page.waitForTimeout(200);
        assert.deepEqual(
          rpcCalls.filter((call) => call.name === "karden_take_card").map((call) => call.payload.p_source),
          ["draw", "open"],
          "draw and open-pile actions must reach their respective RPC paths",
        );
        
        if (playerCount === 2 && viewport.name === "iPhone 16 Pro") {
          await page.locator('button[aria-label="Open table chat"]').click();
          const chatInput = page.locator('input[aria-label="Table chat message"]');
          assert.ok(
            await page.locator('img[alt="You avatar"]').count() >= 2,
            "room chat should render the sender profile avatar beside an existing message",
          );
          await chatInput.fill("gg");
          await page.locator('button[aria-label="Send chat message"]').click();
          await page.locator('[aria-label="Message failed to send"]').waitFor({ state: "visible" });
          assert.ok(
            await page.locator('img[alt="You avatar"]').count() >= 3,
            "optimistic pending chat sends should retain the current player's profile avatar",
          );
          assert.equal(await page.locator('.karden-room [role="alert"]').count(), 1, "failed send should expose its error");

          // The server committed the message, but the RPC acknowledgement was lost.
          // A later room snapshot must reconcile the pending row and clear the stale error.
          room.messages.push({
            id: "late-echo",
            playerId: me,
            name: "You",
            body: "gg",
            createdAt: new Date().toISOString(),
            kind: "text",
          });
          await page.locator('button[aria-label="Draw a card from the deck"]').click();
          await page.locator('[aria-label="Message failed to send"]').waitFor({ state: "detached" });
          assert.equal(await page.locator('.karden-room [role="alert"]').count(), 0, "late delivery must clear the stale send error");
          assert.equal(await page.getByText("gg", { exact: true }).count(), 2, "the late server echo should replace the pending row");

          // A snapshot can confirm delivery before the original RPC rejects.
          await chatInput.fill("in-flight-echo");
          await page.locator('button[aria-label="Send chat message"]').click();
          await page.locator('[aria-label="Message sending"]').waitFor({ state: "visible" });
          room.messages.push({
            id: "in-flight-echo-id",
            playerId: me,
            name: "You",
            body: "in-flight-echo",
            createdAt: new Date().toISOString(),
            kind: "text",
          });
          await page.locator('button[aria-label="Draw a card from the deck"]').click();
          await page.waitForTimeout(900);
          assert.equal(await page.locator('.karden-room [role="alert"]').count(), 0,
            "a late RPC rejection must not restore an error after delivery was confirmed");
          assert.equal(await page.locator('[aria-label="Message failed to send"]').count(), 0,
            "a confirmed in-flight delivery must not return to the failed state");
          assert.equal(await page.getByText("in-flight-echo", { exact: true }).count(), 1,
            "the authoritative room echo should appear once");

          // A genuine failure remains retryable; retrying the same draft can then succeed.
          await chatInput.fill("retry-me");
          await page.locator('button[aria-label="Send chat message"]').click();
          await page.locator('[aria-label="Message failed to send"]').waitFor({ state: "visible" });
          await page.getByRole("button", { name: /Retry/ }).click();
          await page.locator('[aria-label="Message sent"]').waitFor({ state: "visible" });
          assert.equal(
            await page.locator('[aria-label="Message sent"]').count(),
            1,
            "a successful retry must expose its delivered status accessibly",
          );

          // Quick emoji actions retain the reaction kind across a failed send and Retry.
          await page.locator('button[aria-label="Send emoji 🔥"]').click();
          await page.locator('[aria-label="Message failed to send"]').filter({ hasText: "🔥" }).waitFor({ state: "visible" });
          assert.equal(await page.locator('.karden-room [role="alert"]').count(), 1,
            "a failed quick reaction should show one in-room error");
          await page.getByRole("button", { name: /Retry/ }).click();
          await page.locator('[aria-label="Message sent"]').filter({ hasText: "🔥" }).waitFor({ state: "visible" });
          const reactionCalls = rpcCalls.filter(call => call.name === "karden_send_message" && call.payload.p_body === "🔥");
          assert.equal(reactionCalls.length, 2, "the failed reaction and retry should both reach the send RPC");
          assert.ok(reactionCalls.every(call => call.payload.p_kind === "reaction"),
            "quick emoji retry must preserve the reaction message kind");

          // Presets are ordinary bounded chat text and use the same send/error lifecycle.
          await page.locator('button[aria-label="Send quick message Nice move!"]').click();
          await page.locator('[aria-label="Message sent"]').filter({ hasText: "Nice move!" }).waitFor({ state: "visible" });
          assert.ok(rpcCalls.some(call => call.name === "karden_send_message" && call.payload.p_body === "Nice move!" && call.payload.p_kind === "text"),
            "quick preset should use the normal text-message RPC contract");

          // Invitations must disappear as soon as gameplay starts.
          assert.equal(await page.locator('button[aria-label="Share room"]').count(), 0,
            "active KARDEN gameplay must not expose invite sharing");
          assert.equal(await page.locator('button[aria-label="Copy room link"]').count(), 0,
            "active KARDEN gameplay must not expose invite-link copying");

          // The original KARDEN lobby uses a path-based invite URL (rather than ?room=).
          // Verify both the native share payload and the clipboard fallback only in the lobby.
          room.status = "lobby";
          await page.reload({ waitUntil: "domcontentloaded" });
          await page.getByText("Players at the table").waitFor();
          const kardenInviteButton = page.locator('button[aria-label="Share room"]');
          assert.equal(await kardenInviteButton.count(), 1, "KARDEN lobby must expose room invitations");
          await kardenInviteButton.click();
          await page.waitForFunction(() => window.__kardenShareCalls?.length === 1);
          const kardenSharePayload = await page.evaluate(() => window.__kardenShareCalls[0]);
          assert.equal(kardenSharePayload.title, "Join my KARDEN room");
          assert.equal(kardenSharePayload.text, "Join my KARDEN table! Room code: TEST42");
          assert.equal(
            kardenSharePayload.url,
            new URL("/room/TEST42", process.env.BASE_URL ?? "http://127.0.0.1:3000").toString(),
          );
          inviteSharePassed++;
          console.log("PASS KARDEN room invite sharing · native Web Share · path-based room URL");

          await page.evaluate(() => Object.defineProperty(navigator, "share", {
            configurable: true,
            value: undefined,
          }));
          await kardenInviteButton.click();
          await page.waitForFunction(() => window.__kardenClipboardWrites?.length === 1);
          assert.equal(
            await page.evaluate(() => window.__kardenClipboardWrites[0]),
            new URL("/room/TEST42", process.env.BASE_URL ?? "http://127.0.0.1:3000").toString(),
            "KARDEN clipboard fallback must copy the path-based room URL",
          );
          await page.locator('button[aria-label="Copy room link"]').getByText("Copied!").waitFor({ state: "visible" });
          inviteSharePassed++;
          console.log("PASS KARDEN room invite sharing · clipboard fallback · path-based room URL");

          // Shared match-finish celebration must announce politely, never block controls,
          // and fully honor the OS reduced-motion preference.
          room.status = "finished";
          await page.emulateMedia({ reducedMotion: "reduce" });
          await page.reload({ waitUntil: "domcontentloaded" });
          const celebration = page.locator(".karden-celebration");
          await celebration.waitFor({ state: "visible" });
          await page.waitForFunction(() => window.__kardenAudioFrequencies?.includes(1046.5), null, { timeout: 5000 });
          const celebrationFrequencies = await page.evaluate(() => window.__kardenAudioFrequencies);
          assert.ok(celebrationFrequencies.includes(523.25) && celebrationFrequencies.includes(1046.5),
            "opening a victory celebration should play the four-note victory fanfare");
          celebrationSoundPassed++;
          assert.equal(await celebration.getAttribute("aria-live"), "polite",
            "the match-finish overlay should announce its result politely");
          assert.equal(await celebration.locator('[role="status"]').count(), 1,
            "the result should expose a single status region");
          const celebrationStyles = await page.evaluate(() => {
            const overlay = document.querySelector(".karden-celebration");
            const card = document.querySelector(".karden-celebration__card");
            const confetti = document.querySelector(".karden-celebration__confetti i");
            return {
              pointerEvents: getComputedStyle(overlay).pointerEvents,
              overlayAnimation: getComputedStyle(overlay).animationName,
              cardAnimation: getComputedStyle(card).animationName,
              confettiAnimation: getComputedStyle(confetti).animationName,
              scrollWidth: document.documentElement.scrollWidth,
              clientWidth: document.documentElement.clientWidth,
            };
          });
          assert.equal(celebrationStyles.pointerEvents, "none",
            "the celebration overlay must not intercept game controls");
          assert.equal(celebrationStyles.overlayAnimation, "none",
            "reduced motion must disable the celebration overlay animation");
          assert.equal(celebrationStyles.cardAnimation, "none",
            "reduced motion must disable the celebration card animation");
          assert.equal(celebrationStyles.confettiAnimation, "none",
            "reduced motion must disable confetti animation");
          assert.equal(celebrationStyles.scrollWidth, celebrationStyles.clientWidth,
            "the celebration overlay must not introduce horizontal overflow");
          await page.getByRole("button", { name: "Rematch · Play again" }).click({ trial: true });
          celebrationPassed++;
          console.log("PASS shared celebration · polite status, non-blocking overlay, reduced motion and no overflow");
        }

        passed++;
        console.log(`PASS ${playerCount} players · ${viewport.name} ${viewport.width}x${viewport.height}`);
      } catch (error) {
        failures++;
        console.error(`FAIL ${playerCount} players · ${viewport.name} ${viewport.width}x${viewport.height}: ${error.message}`, layoutSnapshot ? JSON.stringify(layoutSnapshot) : "No layout snapshot");
        await page.screenshot({ path: `/tmp/karden-failed-${playerCount}p-${viewport.width}x${viewport.height}.png`, fullPage: true }).catch(() => {});
      } finally {
        await page.close();
      }
    }
  }
  // Shared audio settings: no autoplay before a gesture, opt-in ambient playback,
  // independent volume control, clean shutdown, and persisted master mute.
  const audioPage = await browser.newPage({ viewport: viewports[0], deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  audioPage.setDefaultTimeout(10000);
  await audioPage.addInitScript(({ storageKey }) => {
    localStorage.setItem(storageKey, JSON.stringify({
      access_token: "playwright-access-token",
      token_type: "bearer",
      expires_in: 3600,
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      refresh_token: "playwright-refresh-token",
      user: {
        id: "00000000-0000-4000-8000-000000000001",
        aud: "authenticated",
        role: "authenticated",
        email: "audio-test@example.com",
        app_metadata: { provider: "anonymous", providers: ["anonymous"] },
        user_metadata: {},
        created_at: new Date().toISOString(),
      },
    }));

    window.__audioProbe = { contexts: 0, resumed: 0, started: 0, stopped: 0, tracks: [] };
    class FakeHTMLAudio {
      constructor(src) {
        this.src = src;
        this.volume = 1;
        this.loop = false;
        this.paused = true;
        window.__audioProbe.tracks.push(this);
      }
      addEventListener() {}
      play() {
        this.paused = false;
        window.__audioProbe.started += 1;
        return Promise.resolve();
      }
      pause() {
        if (!this.paused) window.__audioProbe.stopped += 1;
        this.paused = true;
      }
    }
    Object.defineProperty(window, "Audio", { configurable: true, value: FakeHTMLAudio });
    class FakeAudioParam {
      value = 0;
      setValueAtTime(value) { this.value = value; }
      exponentialRampToValueAtTime(value) { this.value = value; }
      setTargetAtTime(value) { this.value = value; }
      linearRampToValueAtTime(value) { this.value = value; }
      cancelScheduledValues() {}
    }
    class FakeAudioNode {
      gain = new FakeAudioParam();
      frequency = new FakeAudioParam();
      type = "sine";
      connect() { return this; }
      disconnect() {}
      start() { window.__audioProbe.started += 1; }
      stop() { window.__audioProbe.stopped += 1; }
    }
    class FakeAudioContext {
      state = "suspended";
      currentTime = 1;
      destination = new FakeAudioNode();
      constructor() { window.__audioProbe.contexts += 1; }
      resume() {
        this.state = "running";
        window.__audioProbe.resumed += 1;
        return Promise.resolve();
      }
      createOscillator() { return new FakeAudioNode(); }
      createGain() { return new FakeAudioNode(); }
      createBiquadFilter() { return new FakeAudioNode(); }
    }
    Object.defineProperty(window, "AudioContext", { configurable: true, value: FakeAudioContext });
  }, { storageKey });

  const audioProfile = {
    displayName: "Audio Tester",
    avatar: "ace",
    gamesPlayed: 0,
    wins: 0,
    losses: 0,
    draws: 0,
  };
  const audioUser = {
    id: "00000000-0000-4000-8000-000000000001",
    aud: "authenticated",
    role: "authenticated",
    email: "audio-test@example.com",
    app_metadata: { provider: "anonymous", providers: ["anonymous"] },
    user_metadata: {},
    created_at: new Date().toISOString(),
  };
  await audioPage.route(`${new URL(supabaseUrl).origin}/**`, async route => {
    const url = route.request().url();
    if (url.includes("/auth/v1/user")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(audioUser) });
    }
    if (url.endsWith("/rest/v1/rpc/karden_my_profile")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(audioProfile) });
    }
    if (url.includes("/rest/v1/rpc/")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: "null" });
    }
    return route.abort();
  });

  let audioStage = "initial lobby load";
  try {
    await audioPage.goto(`${process.env.BASE_URL ?? "http://127.0.0.1:3000"}/`, { waitUntil: "domcontentloaded" });
    // Wait for client hydration: the first-gesture audio unlock is registered in
    // an effect, so clicking before hydration would make this test lose the gesture.
    await audioPage.waitForLoadState("networkidle");
    await audioPage.waitForTimeout(150);
    assert.equal(await audioPage.getByRole("button", { name: "Audio settings" }).count(), 0,
      "the main lobby must not display an audio or sound control");
    assert.deepEqual(
      await audioPage.evaluate(() => window.__audioProbe),
      { contexts: 0, resumed: 0, started: 0, stopped: 0, tracks: [] },
      "audio must not create or play before the first user gesture",
    );

    audioStage = "unlock from lobby gesture";
    await audioPage.locator(".karden-sequence-hero").click();
    await audioPage.waitForFunction(() => window.__audioProbe.started >= 1, null, { timeout: 5000 });
    audioStage = "verify lobby soundtrack";
    // Verify the lobby soundtrack while the lobby is still active. Navigating to
    // /profile intentionally fades scene music out, so checking its live volume
    // after that navigation would test the wrong route lifecycle.
    await audioPage.waitForFunction(() => window.__audioProbe.tracks.some(track =>
      track.src.endsWith("/audio/lobby-l1.mp3") && track.loop && track.volume >= 0.29
    ), null, { timeout: 5000 });
    assert.ok(await audioPage.evaluate(() => window.__audioProbe.tracks.some(track =>
      track.src.endsWith("/audio/lobby-l1.mp3") && track.loop && Math.abs(track.volume - 0.3) < 0.01
    )), "the lobby must play its selected looping soundtrack at 30% volume");
    audioStage = "open profile audio settings";
    await audioPage.goto((process.env.BASE_URL ?? "http://127.0.0.1:3000") + "/profile", { waitUntil: "domcontentloaded" });
    await audioPage.getByRole("heading", { name: "Player profile" }).waitFor({ state: "visible" });
    await audioPage.getByRole("button", { name: "Audio settings" }).click();
    await audioPage.getByRole("button", { name: "Disable ambient music" }).waitFor({ state: "visible" });
    assert.equal(
      await audioPage.locator('input[aria-label="Lobby soundtrack volume"]').inputValue(),
      "0.3",
      "the lobby soundtrack must default to 30% volume",
    );

    audioStage = "change music volume";
    await audioPage.locator('input[aria-label="Music volume"]').evaluate(element => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
      setter.call(element, "0.35");
      element.dispatchEvent(new Event("input", { bubbles: true }));
      element.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await audioPage.waitForFunction(() =>
      JSON.parse(localStorage.getItem("karden-audio-preferences-v2")).musicVolume === 0.35
    );

    await audioPage.goto((process.env.BASE_URL ?? "http://127.0.0.1:3000") + "/", { waitUntil: "domcontentloaded" });
    await audioPage.waitForLoadState("networkidle");
    await audioPage.waitForTimeout(150);
    await audioPage.locator(".karden-sequence-cta").click();
    await audioPage.waitForURL(/\/games\/karden/);
    await audioPage.waitForFunction(() => window.__audioProbe.started >= 2, null, { timeout: 5000 });
    await audioPage.waitForFunction(() => window.__audioProbe.stopped >= 1, null, { timeout: 5000 });
    await audioPage.waitForFunction(() => window.__audioProbe.tracks.some(track =>
      track.src.endsWith("/audio/gameplay-g2.mp3") && track.loop && track.volume >= 0.34
    ), null, { timeout: 3000 });
    assert.ok(await audioPage.evaluate(() => window.__audioProbe.tracks.some(track =>
      track.src.endsWith("/audio/gameplay-g2.mp3") && track.loop && Math.abs(track.volume - 0.35) < 0.01
    )), "gameplay must switch to its separate soundtrack at the selected music volume");
    audioStage = "restore lobby soundtrack";
    await audioPage.goBack();
    await audioPage.waitForURL(url => url.pathname === "/");
    await audioPage.waitForFunction(() => window.__audioProbe.started >= 3, null, { timeout: 5000 });
    await audioPage.waitForFunction(() => window.__audioProbe.stopped >= 2, null, { timeout: 5000 });
    assert.ok(await audioPage.evaluate(() => window.__audioProbe.tracks.at(-1)?.src.endsWith("/audio/lobby-l1.mp3")),
      "returning to the lobby must restore the lobby soundtrack");

    // Audio controls intentionally live on the profile screen, not in the lobby.
    audioStage = "open profile to persist master mute";
    await audioPage.goto((process.env.BASE_URL ?? "http://127.0.0.1:3000") + "/profile", { waitUntil: "domcontentloaded" });
    await audioPage.getByRole("button", { name: "Audio settings" }).click();
    audioStage = "persist master mute";
    await audioPage.getByRole("button", { name: "Mute all game audio" }).click();
    assert.equal(
      await audioPage.evaluate(() => JSON.parse(localStorage.getItem("karden-audio-preferences-v2")).enabled),
      false,
      "master mute must persist independently of the ambient music toggle",
    );
    audioPassed++;
    console.log("PASS shared audio · gesture unlock, opt-in ambient, volume, stop and persisted mute");
  } catch (error) {
    failures++;
    console.error(`FAIL shared audio [${audioStage}]: ${error.stack ?? error.message}`);
    await audioPage.screenshot({ path: "/tmp/karden-audio-failure.png", fullPage: true }).catch(() => {});
  } finally {
    await audioPage.close();
  }

  // Rejecting a replacement avatar must also clear any previously accepted file.
  // Otherwise an invalid second selection can still be uploaded when the profile is saved.
  const profilePage = await browser.newPage({ viewport: viewports[0], deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  profilePage.setDefaultTimeout(10000);
  const profileUser = {
    id: "00000000-0000-4000-8000-000000000001",
    aud: "authenticated",
    role: "authenticated",
    email: "avatar-test@example.com",
    app_metadata: { provider: "anonymous", providers: ["anonymous"] },
    user_metadata: {},
    created_at: new Date().toISOString(),
  };
  const profileData = { displayName: "Avatar Tester", avatar: "ace", gamesPlayed: 4, wins: 2, losses: 1, draws: 1 };
  let avatarUploadCount = 0;
  let profileUpdatePayload = null;
  await profilePage.addInitScript(({ storageKey }) => {
    localStorage.setItem(storageKey, JSON.stringify({
      access_token: "playwright-access-token",
      token_type: "bearer",
      expires_in: 3600,
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      refresh_token: "playwright-refresh-token",
      user: {
        id: "00000000-0000-4000-8000-000000000001",
        aud: "authenticated",
        role: "authenticated",
        email: "avatar-test@example.com",
        app_metadata: { provider: "anonymous", providers: ["anonymous"] },
        user_metadata: {},
        created_at: new Date().toISOString(),
      },
    }));
  }, { storageKey });

  await profilePage.route(`${new URL(supabaseUrl).origin}/**`, async route => {
    const url = route.request().url();
    if (url.includes("/auth/v1/user")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(profileUser) });
    }
    if (url.endsWith("/rest/v1/rpc/karden_my_profile")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(profileData) });
    }
    if (url.endsWith("/rest/v1/rpc/karden_update_profile")) {
      profileUpdatePayload = route.request().postDataJSON?.() ?? null;
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(profileData) });
    }
    if (url.includes("/storage/v1/object/karden-avatars/")) {
      avatarUploadCount++;
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ Key: "karden-avatars/test/avatar" }) });
    }
    return route.abort();
  });

  try {
    await profilePage.goto(`${process.env.BASE_URL ?? "http://127.0.0.1:3000"}/profile`, { waitUntil: "domcontentloaded" });
    const avatarInput = profilePage.getByLabel("Upload profile photo");
    await avatarInput.waitFor({ state: "attached" });
    await avatarInput.focus();
    const uploadFocus = await avatarInput.evaluate(element => ({
      within: element.parentElement?.matches(":focus-within"),
      shadow: element.parentElement ? getComputedStyle(element.parentElement).boxShadow : "none",
    }));
    assert.equal(uploadFocus.within, true, "keyboard focus must be reflected on the upload tile");
    assert.notEqual(uploadFocus.shadow, "none", "the focused upload tile must show a visible focus ring");
    await avatarInput.setInputFiles({
      name: "accepted.png",
      mimeType: "image/png",
      buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR4nGNgYAAAAAMAASsJTYQAAAAASUVORK5CYII=", "base64"),
    });
    await profilePage.getByText("accepted.png · ready to upload").waitFor({ state: "visible" });

    await avatarInput.setInputFiles({
      name: "rejected.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("not an image"),
    });
    const uploadError = profilePage.locator("#avatar-upload-error");
    await uploadError.getByText("Choose a JPG, PNG or WebP image.").waitFor({ state: "visible" });
    assert.equal(await avatarInput.getAttribute("aria-invalid"), "true", "a rejected image must mark the upload control invalid");
    assert.equal(await avatarInput.getAttribute("aria-describedby"), "avatar-upload-error", "the upload error must be associated with the control");
    assert.equal(
      await profilePage.getByText("accepted.png · ready to upload").count(),
      0,
      "a rejected replacement must clear the previously accepted file",
    );

    await avatarInput.setInputFiles({
      name: "oversized.png",
      mimeType: "image/png",
      buffer: Buffer.alloc(2 * 1024 * 1024 + 1),
    });
    await profilePage.locator("#avatar-upload-error")
      .getByText("Your photo must be 2 MB or smaller.")
      .waitFor({ state: "visible" });
    assert.equal(await avatarInput.getAttribute("aria-invalid"), "true", "an oversized image must mark the upload control invalid");
    assert.equal(
      await profilePage.getByText("accepted.png · ready to upload").count(),
      0,
      "an oversized replacement must not restore a previously accepted file",
    );

    await profilePage.getByRole("button", { name: "Choose avatar 01" }).click();
    await profilePage.locator("#avatar-upload-error").waitFor({ state: "detached" });
    assert.equal(await profilePage.locator("#avatar-upload-error").count(), 0, "choosing a built-in avatar must clear the upload error");
    assert.equal(await avatarInput.getAttribute("aria-invalid"), null, "the upload control must return to a valid state");

    await profilePage.getByRole("button", { name: "Save profile" }).click();
    await profilePage.getByText("Your profile is saved.").waitFor({ state: "visible" });
    assert.equal(avatarUploadCount, 0, "saving after a rejected replacement must not upload the stale accepted file");
    assert.equal(profileUpdatePayload?.p_avatar, "ace", "the saved profile should retain its current built-in avatar");
    avatarPassed++;
    console.log("PASS avatar upload validation · rejected replacement clears prior file and blocks stale upload");
  } catch (error) {
    failures++;
    console.error(`FAIL avatar upload validation: ${error.message}`);
    await profilePage.screenshot({ path: "/tmp/karden-avatar-upload-failure.png", fullPage: true }).catch(() => {});
  } finally {
    await profilePage.close();
  }


  // Verify the shared celebration on the two remaining multiplayer game surfaces.
  // These are mocked RPC-backed browser scenarios; they do not mutate live game rooms.
  const gameUserId = "00000000-0000-4000-8000-000000000001";
  const gameUser = {
    id: gameUserId,
    aud: "authenticated",
    role: "authenticated",
    email: "game-finish-test@example.com",
    app_metadata: { provider: "anonymous", providers: ["anonymous"] },
    user_metadata: {},
    created_at: new Date().toISOString(),
  };
  const gameProfile = { displayName: "Finish Tester", avatar: "ace" };
  const gameOrigin = new URL(supabaseUrl).origin;

  async function createFinishTestPage() {
    const page = await browser.newPage({
      viewport: viewports[0],
      deviceScaleFactor: 1,
      isMobile: true,
      hasTouch: true,
    });
    page.setDefaultTimeout(10000);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.addInitScript(({ storageKey, user }) => {
      localStorage.setItem(storageKey, JSON.stringify({
        access_token: "playwright-access-token",
        token_type: "bearer",
        expires_in: 3600,
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        refresh_token: "playwright-refresh-token",
        user,
      }));
    }, { storageKey, user: gameUser });
    await page.addInitScript(() => {
      window.__kardenAudioFrequencies = [];
      const audioParam = (value = 0) => ({
        value,
        setValueAtTime(next) { if (typeof next === "number") window.__kardenAudioFrequencies.push(next); },
        setTargetAtTime(next) { this.value = next; },
        cancelScheduledValues() {},
        exponentialRampToValueAtTime(next) { if (typeof next === "number") window.__kardenAudioFrequencies.push(next); },
        linearRampToValueAtTime(next) { this.value = next; },
      });
      const audioNode = { connect() {}, disconnect() {} };
      class TestAudioContext {
        state = "running";
        currentTime = 0;
        destination = {};
        createOscillator() {
          return {
            ...audioNode,
            type: "sine",
            frequency: audioParam(440),
            start() {},
            stop() {},
            onended: null,
          };
        }
        createGain() { return { ...audioNode, gain: audioParam(1) }; }
        createBiquadFilter() { return { ...audioNode, type: "lowpass", frequency: audioParam(0) }; }
        resume() { return Promise.resolve(); }
      }
      Object.defineProperty(window, "AudioContext", { configurable: true, value: TestAudioContext });
    });
    return page;
  }

  // Friend invitation deep links must submit the inviter's code automatically
  // for signed-in users, and must require a permanent account for anonymous users.
  {
    const referralPage = await createFinishTestPage();
    const friendRpcCalls = [];
    try {
      await referralPage.route(`${gameOrigin}/**`, async route => {
        const url = route.request().url();
        if (url.includes("/auth/v1/user")) {
          return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(gameUser) });
        }
        if (!url.includes("/rest/v1/rpc/")) return route.abort();
        const name = url.split("/").pop();
        if (name === "karden_add_friend") {
          friendRpcCalls.push(route.request().postDataJSON?.() ?? {});
          return route.fulfill({
            status: 200, contentType: "application/json",
            body: JSON.stringify({ status: "pending", message: "Friend request sent" }),
          });
        }
        if (name === "karden_my_profile") {
          return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(gameProfile) });
        }
        if (name === "karden_friend_list" || name === "karden_room_invites") {
          return route.fulfill({ status: 200, contentType: "application/json", body: "[]" });
        }
        return route.fulfill({ status: 200, contentType: "application/json", body: "null" });
      });
      await referralPage.goto(`${process.env.BASE_URL ?? "http://127.0.0.1:3000"}/?friend=abc123`, { waitUntil: "domcontentloaded" });
      await referralPage.getByRole("status").filter({ hasText: "Friend request sent" }).waitFor({ state: "visible" });
      assert.deepEqual(friendRpcCalls, [{ p_friend_code: "ABC123" }],
        "a signed-in friend-link recipient must automatically submit the normalized inviter code exactly once");
      assert.equal(new URL(referralPage.url()).searchParams.has("friend"), false,
        "the referral code should be removed from the address after the request is submitted");
      friendLinkPassed++;
      console.log("PASS friend invitation link · signed-in recipient automatically sends normalized friend request");
    } catch (error) {
      failures++;
      console.error(`FAIL friend invitation link (signed in): ${error.message}`);
      await referralPage.screenshot({ path: "/tmp/karden-friend-link-signed-in-failure.png", fullPage: true }).catch(() => {});
    } finally {
      await referralPage.close();
    }
  }

  {
    const anonymousPage = await browser.newPage({ viewport: viewports[0], deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    const anonymousUser = { ...gameUser, is_anonymous: true, app_metadata: { provider: "anonymous", providers: ["anonymous"] } };
    await anonymousPage.addInitScript(({ storageKey, user }) => {
      localStorage.setItem(storageKey, JSON.stringify({
        access_token: "playwright-access-token", token_type: "bearer", expires_in: 3600,
        expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: "playwright-refresh-token", user,
      }));
    }, { storageKey, user: anonymousUser });
    try {
      await anonymousPage.route(`${gameOrigin}/**`, async route => {
        const url = route.request().url();
        if (url.includes("/auth/v1/user")) {
          return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(anonymousUser) });
        }
        if (url.includes("/rest/v1/rpc/")) {
          return route.fulfill({ status: 200, contentType: "application/json", body: "null" });
        }
        return route.abort();
      });
      await anonymousPage.goto(`${process.env.BASE_URL ?? "http://127.0.0.1:3000"}/?friend=abc123`, { waitUntil: "domcontentloaded" });
      await anonymousPage.waitForURL(/\/welcome\?friend=ABC123/);
      await anonymousPage.getByText("You’ve been invited to become friends on KARDEN", { exact: false }).waitFor({ state: "visible" });
      assert.equal(await anonymousPage.getByRole("button", { name: "Continue as Guest" }).count(), 0,
        "anonymous recipients must not be allowed to bypass account creation for a friend invitation");
      await anonymousPage.getByRole("button", { name: "Sign in with email" }).click();
      assert.equal(new URL(anonymousPage.url()).searchParams.get("friend"), "ABC123",
        "the invitation code must remain attached when the recipient chooses sign-in");
      friendLinkPassed++;
      console.log("PASS friend invitation link · anonymous recipient is routed to account access and cannot continue as guest");
    } catch (error) {
      failures++;
      console.error(`FAIL friend invitation link (anonymous): ${error.message}`);
      await anonymousPage.screenshot({ path: "/tmp/karden-friend-link-anonymous-failure.png", fullPage: true }).catch(() => {});
    } finally {
      await anonymousPage.close();
    }
  }

  async function assertSharedCelebration(page, gameName, expectedText, underlyingControl) {
    const celebration = page.locator(".karden-celebration");
    await celebration.waitFor({ state: "visible" });
    assert.equal(await celebration.getAttribute("aria-live"), "polite", gameName + " should announce politely");
    assert.equal(await celebration.locator('[role="status"]').count(), 1, gameName + " should expose one celebration status region");
    const announcement = (await celebration.innerText()).replace(/\s+/g, " ");
    assert.ok(announcement.includes(expectedText), gameName + " should show the expected result copy");
    const styles = await page.evaluate(() => {
      const overlay = document.querySelector(".karden-celebration");
      const card = document.querySelector(".karden-celebration__card");
      const confetti = document.querySelector(".karden-celebration__confetti i");
      return {
        pointerEvents: getComputedStyle(overlay).pointerEvents,
        overlayAnimation: getComputedStyle(overlay).animationName,
        cardAnimation: getComputedStyle(card).animationName,
        confettiAnimation: getComputedStyle(confetti).animationName,
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      };
    });
    assert.equal(styles.pointerEvents, "none", gameName + " celebration must not block controls");
    assert.equal(styles.overlayAnimation, "none", gameName + " overlay animation must respect reduced motion");
    assert.equal(styles.cardAnimation, "none", gameName + " card animation must respect reduced motion");
    assert.equal(styles.confettiAnimation, "none", gameName + " confetti animation must respect reduced motion");
    assert.equal(styles.scrollWidth, styles.clientWidth, gameName + " celebration must not add horizontal overflow");
    await underlyingControl.click({ trial: true });
  }

  // Blackjack: create a mocked table whose first authoritative snapshot is settled.
  const blackjackPage = await createFinishTestPage();
  const blackjackRpcCalls = [];
  const blackjackPageErrors = [];
  blackjackPage.on("pageerror", error => blackjackPageErrors.push(error.message));
  const blackjackSnapshot = {
    id: "blackjack-finish-test",
    code: "BJTEST",
    status: "finished",
    phase: "settled",
    round: 1,
    dealer: [
      { rank: "10", suit: "S", value: 10 },
      { rank: "7", suit: "H", value: 7 },
    ],
    players: [{
      user_id: gameUserId,
      seat: 1,
      name: "Finish Tester",
      bet: 1000,
      hands: [[
        { rank: "K", suit: "H", value: 10 },
        { rank: "8", suit: "C", value: 8 },
      ]],
      active_hand: 0,
      status: "settled",
      connected: true,
      balance: 199000,
    }],
    balance: 199000,
    current_seat: null,
  };
  await blackjackPage.route(`${gameOrigin}/**`, async route => {
    const url = route.request().url();
    if (url.includes("/auth/v1/user")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(gameUser) });
    }
    if (!url.includes("/rest/v1/rpc/")) return route.abort();
    const name = url.split("/").pop();
    if (route.request().method() === "POST") blackjackRpcCalls.push({ name, body: route.request().postData() });
    if (name === "karden_my_profile") {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(gameProfile) });
    }
    if (name === "blackjack_wallet") {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ balance: 200000 }) });
    }
    if (name === "blackjack_create_table") {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ code: "BJTEST", balance: 200000 }) });
    }
    if (name === "blackjack_snapshot" || name === "blackjack_heartbeat") {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(blackjackSnapshot) });
    }
    return route.fulfill({ status: 200, contentType: "application/json", body: "null" });
  });

  try {
    const profileResponse = blackjackPage.waitForResponse(response =>
      response.url().includes("/rest/v1/rpc/karden_my_profile"),
    { timeout: 10000 });
    await blackjackPage.goto(`${process.env.BASE_URL ?? "http://127.0.0.1:3000"}/games/blackjack`, { waitUntil: "domcontentloaded" });
    assert.equal((await profileResponse).status(), 200, "Blackjack profile RPC must complete before interaction");
    // SSR controls can be visible before React handlers hydrate; wait for the profile-driven client render.
    await blackjackPage.waitForFunction(() =>
      document.querySelector(".bj-lobby-panel input.field")?.value === "Finish Tester",
    null, { timeout: 10000 });
    const createTableResponse = blackjackPage.waitForResponse(response =>
      response.url().includes("/rest/v1/rpc/blackjack_create_table"),
    );
    const snapshotResponse = blackjackPage.waitForResponse(response =>
      response.url().includes("/rest/v1/rpc/blackjack_snapshot"),
    );
    await blackjackPage.locator(".bj-gold-button").click();
    assert.equal((await createTableResponse).status(), 200, "Blackjack create-table RPC must succeed");
    assert.equal((await snapshotResponse).status(), 200, "Blackjack settled snapshot RPC must succeed");
    const celebration = blackjackPage.locator(".karden-celebration");
    await celebration.waitFor({ state: "visible" });
    assert.equal(await celebration.getAttribute("aria-live"), "polite",
      "Blackjack's settled round should announce politely");
    assert.equal(await celebration.locator('[role="status"]').count(), 1,
      "Blackjack should expose one celebration status region");
    assert.match(await celebration.innerText(), /ROUND SETTLED/,
      "Blackjack should show its settled-round title");
    const styles = await blackjackPage.evaluate(() => {
      const overlay = document.querySelector(".karden-celebration");
      const card = document.querySelector(".karden-celebration__card");
      const confetti = document.querySelector(".karden-celebration__confetti i");
      return {
        pointerEvents: getComputedStyle(overlay).pointerEvents,
        overlayAnimation: getComputedStyle(overlay).animationName,
        cardAnimation: getComputedStyle(card).animationName,
        confettiAnimation: getComputedStyle(confetti).animationName,
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      };
    });
    assert.equal(styles.pointerEvents, "none", "Blackjack's celebration must not block table controls");
    assert.equal(styles.overlayAnimation, "none", "reduced motion must disable Blackjack's overlay animation");
    assert.equal(styles.cardAnimation, "none", "reduced motion must disable Blackjack's card animation");
    assert.equal(styles.confettiAnimation, "none", "reduced motion must disable Blackjack's confetti animation");
    assert.equal(styles.scrollWidth, styles.clientWidth, "Blackjack's celebration must not add horizontal overflow");
    await blackjackPage.getByRole("button", { name: "Leaderboard" }).click({ trial: true });
    blackjackCelebrationPassed++;
    console.log("PASS Blackjack celebration · settled snapshot, polite status, reduced motion, no overflow and non-blocking table controls");
  } catch (error) {
    failures++;
    const bodyText = await blackjackPage.locator("body").innerText().catch(() => "<body unavailable>");
    const uiError = await blackjackPage.locator(".bj-error").innerText().catch(() => "");
    console.error(`FAIL Blackjack celebration: ${error.message}; RPC=${JSON.stringify(blackjackRpcCalls)}; UI=${uiError}; PAGE_ERRORS=${JSON.stringify(blackjackPageErrors)}; BODY=${bodyText.slice(0, 1800)}`);
    await blackjackPage.screenshot({ path: "/tmp/karden-failed-blackjack-celebration.png", fullPage: true }).catch(() => {});
  } finally {
    await blackjackPage.close();
  }

  // Teen Patti: create a mocked room whose first snapshot contains a settled winner.
  const teenPattiPage = await createFinishTestPage();
  const teenPattiRpcCalls = [];
  const teenPattiPageErrors = [];
  teenPattiPage.on("pageerror", error => teenPattiPageErrors.push(error.message));
  const teenPattiSnapshot = {
    id: "teen-patti-finish-test",
    code: "TPTEST",
    status: "settled",
    phase: "settled",
    variation: "classic",
    variation_config: {},
    dealer_seat: 0,
    turn_seat: null,
    round: 1,
    boot: 100,
    current_bet: 100,
    last_bet_type: "blind",
    pot: 300,
    winner_id: gameUserId,
    winner_cards: [{ rank: "A", suit: "S" }, { rank: "A", suit: "H" }, { rank: "K", suit: "D" }],
    winner_hand_label: "Pair",
    last_action_at: new Date().toISOString(),
    players: [
      {
        user_id: gameUserId,
        seat: 0,
        name: "Finish Tester",
        avatar: "ace",
        cards: [{ rank: "A", suit: "S" }, { rank: "A", suit: "H" }, { rank: "K", suit: "D" }],
        assumed_card: null,
        seen: true,
        folded: false,
        connected: true,
        bet_total: 300,
      },
      {
        user_id: "00000000-0000-4000-8000-000000000002",
        seat: 1,
        name: "Opponent",
        avatar: "king",
        cards: [{ rank: "Q", suit: "S" }, { rank: "J", suit: "H" }, { rank: "10", suit: "D" }],
        assumed_card: null,
        seen: true,
        folded: false,
        connected: true,
        bet_total: 300,
      },
    ],
    balance: 199700,
    my_seat: 0,
    is_dealer: true,
  };
  await teenPattiPage.route(`${gameOrigin}/**`, async route => {
    const url = route.request().url();
    if (url.includes("/auth/v1/user")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(gameUser) });
    }
    if (!url.includes("/rest/v1/rpc/")) return route.abort();
    const name = url.split("/").pop();
    if (route.request().method() === "POST") teenPattiRpcCalls.push({ name, body: route.request().postData() });
    if (name === "karden_my_profile") {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(gameProfile) });
    }
    if (name === "teen_patti_create") {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ code: "TPTEST" }) });
    }
    if (name === "teen_patti_snapshot" || name === "teen_patti_heartbeat") {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(teenPattiSnapshot) });
    }
    if (name === "teen_patti_chat_list") {
      return route.fulfill({ status: 200, contentType: "application/json", body: "[]" });
    }
    return route.fulfill({ status: 200, contentType: "application/json", body: "null" });
  });

  try {
    const profileResponse = teenPattiPage.waitForResponse(response =>
      response.url().includes("/rest/v1/rpc/karden_my_profile"),
    { timeout: 10000 });
    await teenPattiPage.goto(`${process.env.BASE_URL ?? "http://127.0.0.1:3000"}/games/teen-patti`, { waitUntil: "domcontentloaded" });
    assert.equal((await profileResponse).status(), 200, "Teen Patti profile RPC must complete before interaction");
    await teenPattiPage.waitForFunction(() =>
      document.querySelector(".tp-create-panel .tp-create-name")?.value === "Finish Tester",
    null, { timeout: 10000 });
    const createRoomResponse = teenPattiPage.waitForResponse(response =>
      response.url().includes("/rest/v1/rpc/teen_patti_create"),
    );
    const snapshotResponse = teenPattiPage.waitForResponse(response =>
      response.url().includes("/rest/v1/rpc/teen_patti_snapshot"),
    );
    await teenPattiPage.locator(".tp-create-submit").click();
    assert.equal((await createRoomResponse).status(), 200, "Teen Patti create-room RPC must succeed");
    assert.equal((await snapshotResponse).status(), 200, "Teen Patti settled snapshot RPC must succeed");
    const celebration = teenPattiPage.locator(".karden-celebration");
    await celebration.waitFor({ state: "visible" });
    assert.equal(await celebration.getAttribute("aria-live"), "polite",
      "Teen Patti's settled round should announce politely");
    assert.equal(await celebration.locator('[role="status"]').count(), 1,
      "Teen Patti should expose one celebration status region");
    assert.match(await celebration.innerText(), /Finish Tester/,
      "Teen Patti should announce the settled winner");
    assert.match(await celebration.innerText(), /300 chips/,
      "Teen Patti should include the settled pot in the subtitle");
    const styles = await teenPattiPage.evaluate(() => {
      const overlay = document.querySelector(".karden-celebration");
      const card = document.querySelector(".karden-celebration__card");
      const confetti = document.querySelector(".karden-celebration__confetti i");
      return {
        pointerEvents: getComputedStyle(overlay).pointerEvents,
        overlayAnimation: getComputedStyle(overlay).animationName,
        cardAnimation: getComputedStyle(card).animationName,
        confettiAnimation: getComputedStyle(confetti).animationName,
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      };
    });
    assert.equal(styles.pointerEvents, "none", "Teen Patti's celebration must not block table controls");
    assert.equal(styles.overlayAnimation, "none", "reduced motion must disable Teen Patti's overlay animation");
    assert.equal(styles.cardAnimation, "none", "reduced motion must disable Teen Patti's card animation");
    assert.equal(styles.confettiAnimation, "none", "reduced motion must disable Teen Patti's confetti animation");
    assert.equal(styles.scrollWidth, styles.clientWidth, "Teen Patti's celebration must not add horizontal overflow");
    await teenPattiPage.getByRole("link", { name: "Back to lobby" }).click({ trial: true });
    teenPattiCelebrationPassed++;
    console.log("PASS Teen Patti celebration · settled winner, polite status, pot subtitle, reduced motion, no overflow and non-blocking navigation");
  } catch (error) {
    failures++;
    const bodyText = await teenPattiPage.locator("body").innerText().catch(() => "<body unavailable>");
    const uiError = await teenPattiPage.locator(".tp-error").innerText().catch(() => "");
    console.error(`FAIL Teen Patti celebration: ${error.message}; RPC=${JSON.stringify(teenPattiRpcCalls)}; UI=${uiError}; PAGE_ERRORS=${JSON.stringify(teenPattiPageErrors)}; BODY=${bodyText.slice(0, 1800)}`);
    await teenPattiPage.screenshot({ path: "/tmp/karden-teen-patti-celebration-failure.png", fullPage: true }).catch(() => {});
  } finally {
    await teenPattiPage.close();
  }


  // UNO: create a mocked finished match and verify its shared celebration.
  const unoPage = await createFinishTestPage();
  const unoRpcCalls = [];
  const unoPageErrors = [];
  unoPage.on("pageerror", error => unoPageErrors.push(error.message));
  const unoSnapshot = {
    code: "UNO123",
    status: "finished",
    target: 500,
    maxPlayers: 4,
    players: [
      { id: gameUserId, name: "Finish Tester", seat: 0, cardCount: 0, score: 500, isHost: true },
      { id: "00000000-0000-4000-8000-000000000002", name: "Opponent", seat: 1, cardCount: 3, score: 200, isHost: false },
    ],
    hand: [],
    top: { id: "uno-top", color: "red", value: "5" },
    drawCount: 30,
    currentPlayerId: null,
    meId: gameUserId,
    activeColor: "red",
    unoPending: null,
    winnerId: gameUserId,
    lastAction: "Match complete",
    pendingChallenge: false,
    challengeBy: null,
    roundEndedAt: new Date().toISOString(),
  };
  // Invite sharing must use a waiting-room fixture, not the finished-match
  // snapshot used by the separate UNO celebration regression.
  const unoInviteSnapshot = {
    ...unoSnapshot,
    status: "lobby",
    winnerId: null,
    lastAction: null,
    roundEndedAt: null,
  };
  await unoPage.route(`${gameOrigin}/**`, async route => {
    const url = route.request().url();
    if (url.includes("/auth/v1/user")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(gameUser) });
    }
    if (!url.includes("/rest/v1/rpc/")) return route.abort();
    const name = url.split("/").pop();
    if (route.request().method() === "POST") unoRpcCalls.push({ name, body: route.request().postData() });
    if (name === "karden_my_profile") {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(gameProfile) });
    }
    if (name === "uno_create_room") {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ code: "UNO123" }) });
    }
    if (name === "uno_snapshot") {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(unoSnapshot) });
    }
    if (name === "uno_chat_list") {
      return route.fulfill({ status: 200, contentType: "application/json", body: "[]" });
    }
    return route.fulfill({ status: 200, contentType: "application/json", body: "null" });
  });

  try {
    const profileResponse = unoPage.waitForResponse(response =>
      response.url().includes("/rest/v1/rpc/karden_my_profile"),
    { timeout: 10000 });
    await unoPage.goto(`${process.env.BASE_URL ?? "http://127.0.0.1:3000"}/games/uno`, { waitUntil: "domcontentloaded" });
    assert.equal((await profileResponse).status(), 200, "UNO profile RPC must complete before interaction");
    await unoPage.waitForFunction(() =>
      document.querySelector(".uno-profile-name strong")?.textContent?.trim() === "Finish Tester",
    null, { timeout: 10000 });
    const createRoomResponse = unoPage.waitForResponse(response =>
      response.url().includes("/rest/v1/rpc/uno_create_room"),
    );
    const snapshotResponse = unoPage.waitForResponse(response =>
      response.url().includes("/rest/v1/rpc/uno_snapshot"),
    );
    await unoPage.locator(".uno-entry .uno-primary").click();
    assert.equal((await createRoomResponse).status(), 200, "UNO create-room RPC must succeed");
    assert.equal((await snapshotResponse).status(), 200, "UNO finished snapshot RPC must succeed");
    const celebration = unoPage.locator(".karden-celebration");
    await celebration.waitFor({ state: "visible" });
    assert.equal(await celebration.getAttribute("aria-live"), "polite",
      "UNO's finished match should announce politely");
    assert.equal(await celebration.locator('[role="status"]').count(), 1,
      "UNO should expose one celebration status region");
    assert.match(await celebration.innerText(), /Finish Tester/,
      "UNO should announce the match champion");
    assert.match(await celebration.innerText(), /UNO · Match champion/,
      "UNO should identify the match-level result");
    const styles = await unoPage.evaluate(() => {
      const overlay = document.querySelector(".karden-celebration");
      const card = document.querySelector(".karden-celebration__card");
      const confetti = document.querySelector(".karden-celebration__confetti i");
      return {
        pointerEvents: getComputedStyle(overlay).pointerEvents,
        overlayAnimation: getComputedStyle(overlay).animationName,
        cardAnimation: getComputedStyle(card).animationName,
        confettiAnimation: getComputedStyle(confetti).animationName,
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      };
    });
    assert.equal(styles.pointerEvents, "none", "UNO's celebration must not intercept game controls");
    assert.equal(styles.overlayAnimation, "none", "reduced motion must disable UNO's overlay animation");
    assert.equal(styles.cardAnimation, "none", "reduced motion must disable UNO's card animation");
    assert.equal(styles.confettiAnimation, "none", "reduced motion must disable UNO's confetti animation");
    assert.equal(styles.scrollWidth, styles.clientWidth, "UNO's celebration must not add horizontal overflow");
    await unoPage.getByRole("button", { name: /REMATCH/ }).click({ trial: true });
    unoCelebrationPassed++;
    console.log("PASS UNO finish celebration · match champion, polite status, reduced motion, no overflow and rematch hit-test");
  } catch (error) {
    failures++;
    const bodyText = await unoPage.locator("body").innerText().catch(() => "<body unavailable>");
    const uiError = await unoPage.locator(".uno-error").innerText().catch(() => "");
    console.error(`FAIL UNO finish celebration: ${error.message}; RPC=${JSON.stringify(unoRpcCalls)}; UI=${uiError}; PAGE_ERRORS=${JSON.stringify(unoPageErrors)}; BODY=${bodyText.slice(0, 1800)}`);
    await unoPage.screenshot({ path: "/tmp/karden-uno-celebration-failure.png", fullPage: true }).catch(() => {});
  } finally {
    await unoPage.close();
  }


  // Tic Tac Toe: a finished match should announce its winner without blocking navigation.
  const ticTacToePage = await createFinishTestPage();
  const ticTacToeRpcCalls = [];
  const ticTacToePageErrors = [];
  ticTacToePage.on("pageerror", error => ticTacToePageErrors.push(error.message));
  const ticTacToeSnapshot = {
    id: "tic-tac-toe-finish-test", code: "TTT123", hostId: gameUserId,
    player1Name: "Finish Tester", player2Id: "00000000-0000-4000-8000-000000000002",
    player2Name: "Opponent", board: ["X", "O", "X", "O", "X", "O", "X", "O", "X"],
    turnMark: "X", status: "finished", winner: "X", rematchVotes: [], myId: gameUserId,
  };
  await ticTacToePage.route(`${gameOrigin}/**`, async route => {
    const url = route.request().url();
    if (url.includes("/auth/v1/user")) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(gameUser) });
    if (!url.includes("/rest/v1/rpc/")) return route.abort();
    const name = url.split("/").pop();
    if (route.request().method() === "POST") ticTacToeRpcCalls.push({ name, body: route.request().postData() });
    if (name === "karden_my_profile") return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(gameProfile) });
    if (name === "karden_game3_create") return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ code: "TTT123" }) });
    if (name === "karden_game3_snapshot") return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(ticTacToeSnapshot) });
    return route.fulfill({ status: 200, contentType: "application/json", body: "null" });
  });
  try {
    const profileResponse = ticTacToePage.waitForResponse(response => response.url().includes("/rest/v1/rpc/karden_my_profile"), { timeout: 10000 });
    await ticTacToePage.goto(`${process.env.BASE_URL ?? "http://127.0.0.1:3000"}/games/tic-tac-toe`, { waitUntil: "domcontentloaded" });
    assert.equal((await profileResponse).status(), 200, "Tic Tac Toe profile RPC must succeed");
    await ticTacToePage.waitForFunction(() => document.querySelector("#ttt-name")?.value === "Finish Tester", null, { timeout: 10000 });
    const createResponse = ticTacToePage.waitForResponse(response => response.url().includes("/rest/v1/rpc/karden_game3_create"), { timeout: 10000 });
    const snapshotResponse = ticTacToePage.waitForResponse(response => response.url().includes("/rest/v1/rpc/karden_game3_snapshot"), { timeout: 10000 });
    await ticTacToePage.locator(".ttt-primary").click();
    assert.equal((await createResponse).status(), 200, "Tic Tac Toe create-match RPC must succeed");
    assert.equal((await snapshotResponse).status(), 200, "Tic Tac Toe finished snapshot RPC must succeed");
    await assertSharedCelebration(ticTacToePage, "Tic Tac Toe", "Finish Tester", ticTacToePage.getByRole("link", { name: "Back to KARDEN" }));
    assert.equal(ticTacToePageErrors.length, 0, "Tic Tac Toe celebration should not produce browser errors");
    ticTacToeCelebrationPassed++;
    console.log("PASS Tic Tac Toe celebration · winner announcement, reduced motion, no overflow and non-blocking navigation");
  } catch (error) {
    failures++;
    const bodyText = await ticTacToePage.locator("body").innerText().catch(() => "<body unavailable>");
    console.error(`FAIL Tic Tac Toe celebration: ${error.message}; RPC=${JSON.stringify(ticTacToeRpcCalls)}; PAGE_ERRORS=${JSON.stringify(ticTacToePageErrors)}; BODY=${bodyText.slice(0, 1600)}`);
    await ticTacToePage.screenshot({ path: "/tmp/karden-tic-tac-toe-celebration-failure.png", fullPage: true }).catch(() => {});
  } finally { await ticTacToePage.close(); }

  // Rock Paper Scissors: a finished best-of-five match should announce its champion.
  const rpsFinishPage = await createFinishTestPage();
  const rpsFinishRpcCalls = [];
  const rpsFinishPageErrors = [];
  rpsFinishPage.on("pageerror", error => rpsFinishPageErrors.push(error.message));
  const rpsFinishedSnapshot = {
    id: "rps-finish-test", code: "RPS123", hostId: gameUserId,
    player1Name: "Finish Tester", player2Id: "00000000-0000-4000-8000-000000000002",
    player2Name: "Opponent", status: "finished", roundNumber: 5,
    player1Score: 3, player2Score: 1, myChoice: null, opponentLocked: false,
    opponentChoice: null, player1Choice: "rock", player2Choice: "scissors",
    roundDeadline: null, roundWinner: gameUserId, roundResult: "ROCK CRUSHES SCISSORS",
    winnerId: gameUserId, rematchVotes: [], myId: gameUserId,
  };
  await rpsFinishPage.route(`${gameOrigin}/**`, async route => {
    const url = route.request().url();
    if (url.includes("/auth/v1/user")) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(gameUser) });
    if (!url.includes("/rest/v1/rpc/")) return route.abort();
    const name = url.split("/").pop();
    if (route.request().method() === "POST") rpsFinishRpcCalls.push({ name, body: route.request().postData() });
    if (name === "karden_my_profile") return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(gameProfile) });
    if (name === "karden_game5_create") return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ code: "RPS123" }) });
    if (name === "karden_game5_snapshot") return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(rpsFinishedSnapshot) });
    return route.fulfill({ status: 200, contentType: "application/json", body: "null" });
  });
  try {
    const profileResponse = rpsFinishPage.waitForResponse(response => response.url().includes("/rest/v1/rpc/karden_my_profile"), { timeout: 10000 });
    await rpsFinishPage.goto(`${process.env.BASE_URL ?? "http://127.0.0.1:3000"}/games/rock-paper-scissors`, { waitUntil: "domcontentloaded" });
    assert.equal((await profileResponse).status(), 200, "Rock Paper Scissors profile RPC must succeed");
    await rpsFinishPage.waitForFunction(() => document.querySelector("#rps-name")?.value === "Finish Tester", null, { timeout: 10000 });
    const createResponse = rpsFinishPage.waitForResponse(response => response.url().includes("/rest/v1/rpc/karden_game5_create"), { timeout: 10000 });
    const snapshotResponse = rpsFinishPage.waitForResponse(response => response.url().includes("/rest/v1/rpc/karden_game5_snapshot"), { timeout: 10000 });
    await rpsFinishPage.locator(".rps-primary").click();
    assert.equal((await createResponse).status(), 200, "Rock Paper Scissors create-match RPC must succeed");
    assert.equal((await snapshotResponse).status(), 200, "Rock Paper Scissors finished snapshot RPC must succeed");
    await assertSharedCelebration(rpsFinishPage, "Rock Paper Scissors", "YOU WIN! 3 — 1 · Best of 5", rpsFinishPage.getByRole("button", { name: /REMATCH/ }));
    assert.equal(rpsFinishPageErrors.length, 0, "Rock Paper Scissors celebration should not produce browser errors");
    rpsCelebrationPassed++;
    console.log("PASS Rock Paper Scissors celebration · match champion, final score, reduced motion and rematch hit-test");
  } catch (error) {
    failures++;
    const bodyText = await rpsFinishPage.locator("body").innerText().catch(() => "<body unavailable>");
    console.error(`FAIL Rock Paper Scissors celebration: ${error.message}; RPC=${JSON.stringify(rpsFinishRpcCalls)}; PAGE_ERRORS=${JSON.stringify(rpsFinishPageErrors)}; BODY=${bodyText.slice(0, 1600)}`);
    await rpsFinishPage.screenshot({ path: "/tmp/karden-rps-celebration-failure.png", fullPage: true }).catch(() => {});
  } finally { await rpsFinishPage.close(); }

  // Wordle: a solved puzzle should announce success and leave Play again reachable.
  const wordlePage = await createFinishTestPage();
  const wordleRpcCalls = [];
  const wordlePageErrors = [];
  wordlePage.on("pageerror", error => wordlePageErrors.push(error.message));
  const solvedWordle = { game_id: "wordle-finish-test", date: "2026-12-02", guesses: ["APPLE"], feedback: ["GGGGG"], solved: true, finished: true, answer: "APPLE" };
  await wordlePage.route(`${gameOrigin}/**`, async route => {
    const url = route.request().url();
    if (url.includes("/auth/v1/user")) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(gameUser) });
    if (!url.includes("/rest/v1/rpc/")) return route.abort();
    const name = url.split("/").pop();
    if (route.request().method() === "POST") wordleRpcCalls.push({ name, body: route.request().postData() });
    if (name === "karden_wordle_snapshot") return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(solvedWordle) });
    if (name === "karden_wordle_leaderboard") return route.fulfill({ status: 200, contentType: "application/json", body: "[]" });
    return route.fulfill({ status: 200, contentType: "application/json", body: "null" });
  });
  try {
    const snapshotResponse = wordlePage.waitForResponse(response => response.url().includes("/rest/v1/rpc/karden_wordle_snapshot"), { timeout: 10000 });
    const leaderboardResponse = wordlePage.waitForResponse(response => response.url().includes("/rest/v1/rpc/karden_wordle_leaderboard"), { timeout: 10000 });
    await wordlePage.goto(`${process.env.BASE_URL ?? "http://127.0.0.1:3000"}/games/wordle`, { waitUntil: "domcontentloaded" });
    assert.equal((await snapshotResponse).status(), 200, "Wordle solved snapshot RPC must succeed");
    assert.equal((await leaderboardResponse).status(), 200, "Wordle leaderboard RPC must succeed");
    await assertSharedCelebration(wordlePage, "Wordle", "PUZZLE SOLVED! You found the word in 1 guesses.", wordlePage.getByRole("button", { name: "Play again" }));
    assert.equal(wordlePageErrors.length, 0, "Wordle celebration should not produce browser errors");
    wordleCelebrationPassed++;
    console.log("PASS Wordle celebration · solved banner, reduced motion, no overflow and replay hit-test");
  } catch (error) {
    failures++;
    const bodyText = await wordlePage.locator("body").innerText().catch(() => "<body unavailable>");
    console.error(`FAIL Wordle celebration: ${error.message}; RPC=${JSON.stringify(wordleRpcCalls)}; PAGE_ERRORS=${JSON.stringify(wordlePageErrors)}; BODY=${bodyText.slice(0, 1600)}`);
    await wordlePage.screenshot({ path: "/tmp/karden-wordle-celebration-failure.png", fullPage: true }).catch(() => {});
  } finally { await wordlePage.close(); }

  // Slots: a server-confirmed winning spin should trigger the shared celebration after all reels stop.
  const slotsPage = await createFinishTestPage();
  const slotsRpcCalls = [];
  const slotsPageErrors = [];
  slotsPage.on("pageerror", error => slotsPageErrors.push(error.message));
  const winningSlotsSpin = {
    grid: [
      ["A", "A", "A", "A", "A"],
      ["K", "Q", "J", "10", "W"],
      ["10", "J", "Q", "K", "A"],
    ],
    wins: [{ way: 1, symbol: "A", count: 5, payout: 12000, rows: [1, 1, 1, 1, 1] }],
    payout: 12000,
    bet: 1000,
    balance: 211000,
    winningWays: 1,
  };
  await slotsPage.route(`${gameOrigin}/**`, async route => {
    const url = route.request().url();
    if (url.includes("/auth/v1/user")) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(gameUser) });
    if (!url.includes("/rest/v1/rpc/")) return route.abort();
    const name = url.split("/").pop();
    if (route.request().method() === "POST") slotsRpcCalls.push({ name, body: route.request().postData() });
    if (name === "karden_slots_snapshot") return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ balance: 200000 }) });
    if (name === "karden_slots_spin") return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(winningSlotsSpin) });
    return route.fulfill({ status: 200, contentType: "application/json", body: "null" });
  });
  try {
    const snapshotResponse = slotsPage.waitForResponse(response => response.url().includes("/rest/v1/rpc/karden_slots_snapshot"), { timeout: 10000 });
    await slotsPage.goto(`${process.env.BASE_URL ?? "http://127.0.0.1:3000"}/games/slots`, { waitUntil: "domcontentloaded" });
    assert.equal((await snapshotResponse).status(), 200, "Slots wallet snapshot RPC must succeed");
    const spinButton = slotsPage.locator(".slots-spin-button");
    await spinButton.waitFor({ state: "visible" });
    assert.equal(await spinButton.isEnabled(), true, "Slots should enable a spin when the wallet has enough chips");
    const spinResponse = slotsPage.waitForResponse(response => response.url().includes("/rest/v1/rpc/karden_slots_spin"), { timeout: 10000 });
    await spinButton.click();
    assert.equal((await spinResponse).status(), 200, "Slots winning-spin RPC must succeed");
    await assertSharedCelebration(slotsPage, "Slots", "MEGA WIN! +12,000 chips", spinButton);
    assert.equal(slotsPageErrors.length, 0, "Slots celebration should not produce browser errors");
    slotsCelebrationPassed++;
    console.log("PASS Slots celebration · server-confirmed payout, reduced motion, no overflow and spin control remains reachable");
  } catch (error) {
    failures++;
    const bodyText = await slotsPage.locator("body").innerText().catch(() => "<body unavailable>");
    console.error(`FAIL Slots celebration: ${error.message}; RPC=${JSON.stringify(slotsRpcCalls)}; PAGE_ERRORS=${JSON.stringify(slotsPageErrors)}; BODY=${bodyText.slice(0, 1600)}`);
    await slotsPage.screenshot({ path: "/tmp/karden-slots-celebration-failure.png", fullPage: true }).catch(() => {});
  } finally { await slotsPage.close(); }

  // Lucky Spin: the server result should open the dedicated prize dialog after the wheel animation.
  const luckySpinPage = await createFinishTestPage();
  const luckySpinRpcCalls = [];
  const luckySpinPageErrors = [];
  luckySpinPage.on("pageerror", error => luckySpinPageErrors.push(error.message));
  await luckySpinPage.addInitScript(() => {
    const originalSetTimeout = window.setTimeout.bind(window);
    window.setTimeout = (handler, delay, ...args) =>
      originalSetTimeout(handler, delay === 7200 ? 300 : delay, ...args);
  });
  const luckySpinResult = { prize: "50000", reward: 50000, balance: 250000, used: 1, remaining: 4, date: "2026-12-02" };
  await luckySpinPage.route(`${gameOrigin}/**`, async route => {
    const url = route.request().url();
    if (url.includes("/auth/v1/user")) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(gameUser) });
    if (!url.includes("/rest/v1/rpc/")) return route.abort();
    const name = url.split("/").pop();
    if (route.request().method() === "POST") luckySpinRpcCalls.push({ name, body: route.request().postData() });
    if (name === "karden_lucky_spin_snapshot") {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ balance: 200000, used: 0, remaining: 5, date: "2026-12-02" }) });
    }
    if (name === "karden_lucky_spin") return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(luckySpinResult) });
    return route.fulfill({ status: 200, contentType: "application/json", body: "null" });
  });
  try {
    const snapshotResponse = luckySpinPage.waitForResponse(response => response.url().includes("/rest/v1/rpc/karden_lucky_spin_snapshot"), { timeout: 10000 });
    await luckySpinPage.goto(`${process.env.BASE_URL ?? "http://127.0.0.1:3000"}/games/lucky-spin`, { waitUntil: "domcontentloaded" });
    assert.equal((await snapshotResponse).status(), 200, "Lucky Spin state snapshot RPC must succeed");
    const spinButton = luckySpinPage.locator(".lucky-spin-button");
    await spinButton.waitFor({ state: "visible" });
    assert.equal(await spinButton.isEnabled(), true, "Lucky Spin should allow a spin while chances remain");
    const spinResponse = luckySpinPage.waitForResponse(response => response.url().includes("/rest/v1/rpc/karden_lucky_spin"), { timeout: 10000 });
    await spinButton.click();
    assert.equal((await spinResponse).status(), 200, "Lucky Spin result RPC must succeed");
    await luckySpinPage.locator(".lucky-wheel.is-spinning").waitFor({ state: "visible" });
    const resultDialog = luckySpinPage.locator(".lucky-result-modal");
    await resultDialog.waitFor({ state: "visible" });
    assert.equal(await resultDialog.getAttribute("role"), "dialog", "Lucky Spin result should use a dialog role");
    assert.equal(await resultDialog.getAttribute("aria-modal"), "true", "Lucky Spin result should be modal");
    assert.equal(await resultDialog.locator("#lucky-result-title").innerText(), "You Won 50,000!", "Lucky Spin should show the server-selected prize");
    assert.match(await resultDialog.innerText(), /\+50,000 chips/, "Lucky Spin should show the credited chip reward");
    assert.ok((await resultDialog.locator(".lucky-result-balance").innerText()).includes("Wallet balance"), "Lucky Spin should label the wallet balance");
    assert.equal(await resultDialog.locator(".lucky-result-balance b").innerText(), "2,50,000", "Lucky Spin should show the authoritative wallet balance using en-IN grouping");
    assert.equal(await luckySpinPage.locator(".lucky-chances").innerText().then(t => t.includes("4 / 5")), true, "Lucky Spin should consume one daily chance");
    const overflow = await luckySpinPage.evaluate(() => document.documentElement.scrollWidth === document.documentElement.clientWidth);
    assert.equal(overflow, true, "Lucky Spin prize dialog should not add horizontal overflow");
    await resultDialog.getByRole("button", { name: /CONTINUE/ }).click();
    await resultDialog.waitFor({ state: "hidden" });
    assert.equal(luckySpinPageErrors.length, 0, "Lucky Spin result dialog should not produce browser errors");
    luckySpinModalPassed++;
    console.log("PASS Lucky Spin result modal · server prize, wallet/chance updates, accessible dialog and continue action");
  } catch (error) {
    failures++;
    const bodyText = await luckySpinPage.locator("body").innerText().catch(() => "<body unavailable>");
    console.error(`FAIL Lucky Spin result modal: ${error.message}; RPC=${JSON.stringify(luckySpinRpcCalls)}; PAGE_ERRORS=${JSON.stringify(luckySpinPageErrors)}; BODY=${bodyText.slice(0, 1600)}`);
    await luckySpinPage.screenshot({ path: "/tmp/karden-lucky-spin-modal-failure.png", fullPage: true }).catch(() => {});
  } finally { await luckySpinPage.close(); }

  // Room-specific invite URLs should prefill the join code on every multiplayer game lobby.
  async function createInviteTestPage() {
    const page = await createFinishTestPage();
    await page.route(`${gameOrigin}/**`, async route => {
      const url = route.request().url();
      if (url.includes("/auth/v1/user")) {
        return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(gameUser) });
      }
      if (!url.includes("/rest/v1/rpc/")) return route.abort();
      const name = url.split("/").pop();
      if (name === "karden_my_profile") {
        return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(gameProfile) });
      }
      if (name === "blackjack_wallet") {
        return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ balance: 200000 }) });
      }
      if (name === "karden_room_invites") {
        return route.fulfill({ status: 200, contentType: "application/json", body: "[]" });
      }
      return route.fulfill({ status: 200, contentType: "application/json", body: "null" });
    });
    return page;
  }

  // Manual room-code entry follows the same uppercase/alphanumeric/six-character contract as invite links.
  const manualInviteCodeCases = [
    { name: "Blackjack", path: "/games/blackjack", input: ".bj-join input.field", profile: ".bj-lobby-panel input.field" },
    { name: "Teen Patti", path: "/games/teen-patti", input: ".tp-create-code", profile: ".tp-create-name:not(.tp-create-code)", joinTab: ".tp-entry-tabs button:nth-child(2)" },
    { name: "UNO", path: "/games/uno", input: '.uno-entry input[placeholder="ROOM CODE"]', profile: ".uno-profile-name strong", joinTab: ".uno-tabs button:nth-child(2)" },
    { name: "Tic Tac Toe", path: "/games/tic-tac-toe", input: 'input[aria-label="Match code"]', profile: "#ttt-name" },
    { name: "Rock Paper Scissors", path: "/games/rock-paper-scissors", input: 'input[aria-label="Room code"]', profile: "#rps-name" },
  ];
  for (const testCase of manualInviteCodeCases) {
    const page = await createInviteTestPage();
    try {
      await page.goto(`${process.env.BASE_URL ?? "http://127.0.0.1:3000"}${testCase.path}`, { waitUntil: "domcontentloaded" });
      await page.waitForFunction(({ profileSelector }) => {
        const profile = document.querySelector(profileSelector);
        return !!profile && (("value" in profile && profile.value === "Finish Tester") || profile.textContent?.trim() === "Finish Tester");
      }, { profileSelector: testCase.profile }, { timeout: 10000 });
      if (testCase.joinTab) await page.locator(testCase.joinTab).click();
      const input = page.locator(testCase.input);
      await input.waitFor({ state: "visible" });
      await input.fill("t-p!12");
      assert.equal(await input.inputValue(), "TP12", testCase.name + " manual room-code entry must uppercase and strip non-alphanumeric characters");
      await input.fill("abcdef1234");
      assert.equal(await input.inputValue(), "ABCDEF", testCase.name + " manual room-code entry must cap the normalized code at six characters");
      manualInviteCodePassed++;
      console.log("PASS " + testCase.name + " manual invite-code normalization · uppercase, alphanumeric, six-character limit");
    } catch (error) {
      failures++;
      console.error("FAIL " + testCase.name + " manual invite-code normalization: " + error.message);
      await page.screenshot({ path: "/tmp/karden-" + testCase.name.toLowerCase().replace(/[^a-z]+/g, "-") + "-manual-invite-code-failure.png", fullPage: true }).catch(() => {});
    } finally {
      await page.close();
    }
  }

  const invitePrefillCases = [
    { name: "Blackjack", path: "/games/blackjack", input: ".bj-join input.field", profile: ".bj-lobby-panel input.field", join: ".bj-outline-button", queryCode: "i-nv!123", expectedCode: "INV123" },
    { name: "Teen Patti", path: "/games/teen-patti", input: ".tp-create-code", profile: ".tp-create-name:not(.tp-create-code)", join: ".tp-create-submit", queryCode: "t-p1-23x", expectedCode: "TP123X" },
    { name: "UNO", path: "/games/uno", input: '.uno-entry input[placeholder="ROOM CODE"]', profile: ".uno-profile-name strong", join: ".uno-entry .uno-primary", queryCode: "i-nv!123", expectedCode: "INV123" },
    { name: "Tic Tac Toe", path: "/games/tic-tac-toe", input: 'input[aria-label="Match code"]', profile: "#ttt-name", join: ".ttt-join-row button", queryCode: "i-nv!123", expectedCode: "INV123" },
    { name: "Rock Paper Scissors", path: "/games/rock-paper-scissors", input: 'input[aria-label="Room code"]', profile: "#rps-name", join: ".rps-join button", queryCode: "i-nv!123", expectedCode: "INV123" },
  ];

  for (const inviteCase of invitePrefillCases) {
    const invitePage = await createInviteTestPage();
    try {
      const expectedCode = inviteCase.expectedCode ?? "INV123";
      const queryCode = inviteCase.queryCode ?? expectedCode;
      await invitePage.goto(`${process.env.BASE_URL ?? "http://127.0.0.1:3000"}${inviteCase.path}?room=${encodeURIComponent(queryCode)}`, { waitUntil: "domcontentloaded" });
      await invitePage.locator(inviteCase.input).waitFor({ state: "visible" });
      await invitePage.waitForFunction(({ inputSelector, profileSelector, expectedCode }) => {
        const input = document.querySelector(inputSelector);
        const profile = document.querySelector(profileSelector);
        const profileReady = !!profile && (
          ("value" in profile && profile.value === "Finish Tester") ||
          profile.textContent?.trim() === "Finish Tester"
        );
        return !!input && "value" in input && input.value === expectedCode && profileReady;
      }, { inputSelector: inviteCase.input, profileSelector: inviteCase.profile, expectedCode }, { timeout: 10000 });
      const inviteInput = invitePage.locator(inviteCase.input);
      const joinAction = invitePage.locator(inviteCase.join);
      assert.equal(await inviteInput.inputValue(), expectedCode, `${inviteCase.name} invite link must prefill a normalized six-character room code`);
      assert.equal(await joinAction.isEnabled(), true, `${inviteCase.name} invite link should leave the join action enabled`);
      await inviteInput.fill("t-p!12");
      assert.equal(await inviteInput.inputValue(), "TP12", `${inviteCase.name} manual code entry should uppercase and strip separators`);
      assert.equal(await joinAction.isEnabled(), false, `${inviteCase.name} should block a room code shorter than six characters`);
      await inviteInput.fill("abcdef1234");
      assert.equal(await inviteInput.inputValue(), "ABCDEF", `${inviteCase.name} manual code entry should cap normalized values at six characters`);
      assert.equal(await joinAction.isEnabled(), true, `${inviteCase.name} should enable joining after a valid normalized code`);
      manualInviteCodePassed++;
      invitePrefillPassed++;
      console.log(`PASS ${inviteCase.name} invite link · room code prefilled and join action enabled`);
    } catch (error) {
      failures++;
      console.error(`FAIL ${inviteCase.name} invite link: ${error.message}`);
      await invitePage.screenshot({ path: `/tmp/karden-${inviteCase.name.toLowerCase().replace(/[^a-z]+/g, "-")}-invite-failure.png`, fullPage: true }).catch(() => {});
    } finally {
      await invitePage.close();
    }
  }



  // Exercise the actual RPS invite button across native share, clipboard fallback, cancellation and unsupported browsers.
  const inviteShareModes = [
    { mode: "native", label: "native Web Share" },
    { mode: "clipboard", label: "clipboard fallback" },
    { mode: "cancel", label: "share cancellation" },
    { mode: "unavailable", label: "unavailable sharing" },
  ];
  for (const shareCase of inviteShareModes) {
    const sharePage = await createFinishTestPage();
    const shareSnapshot = {
      id: "rps-share-test",
      code: "RPSTST",
      hostId: gameUserId,
      player1Name: "Finish Tester",
      player2Id: null,
      player2Name: null,
      status: "waiting",
      roundNumber: 1,
      player1Score: 0,
      player2Score: 0,
      myChoice: null,
      opponentLocked: false,
      opponentChoice: null,
      player1Choice: null,
      player2Choice: null,
      roundDeadline: null,
      roundWinner: null,
      roundResult: null,
      winnerId: null,
      rematchVotes: [],
      myId: gameUserId,
    };
    try {
      await sharePage.addInitScript(({ mode }) => {
        window.__kardenShareCalls = [];
        window.__kardenClipboardWrites = [];
        const share = mode === "native"
          ? async data => { window.__kardenShareCalls.push(data); }
          : mode === "cancel"
            ? async () => {
              window.__kardenShareCalls.push({ cancelled: true });
              throw new DOMException("Share dismissed by the user.", "AbortError");
            }
            : undefined;
        const clipboard = mode === "clipboard"
          ? { writeText: async value => { window.__kardenClipboardWrites.push(value); } }
          : undefined;
        Object.defineProperty(navigator, "share", { configurable: true, value: share });
        Object.defineProperty(navigator, "clipboard", { configurable: true, value: clipboard });
      }, { mode: shareCase.mode });
      await sharePage.route(`${gameOrigin}/**`, async route => {
        const url = route.request().url();
        if (url.includes("/auth/v1/user")) {
          return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(gameUser) });
        }
        if (!url.includes("/rest/v1/rpc/")) return route.abort();
        const name = url.split("/").pop();
        if (name === "karden_my_profile") {
          return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(gameProfile) });
        }
        if (name === "karden_game5_create") {
          return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ code: "RPSTST" }) });
        }
        if (name === "karden_game5_snapshot") {
          return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(shareSnapshot) });
        }
        return route.fulfill({ status: 200, contentType: "application/json", body: "null" });
      });
      await sharePage.goto(`${process.env.BASE_URL ?? "http://127.0.0.1:3000"}/games/rock-paper-scissors`, { waitUntil: "domcontentloaded" });
      await sharePage.waitForFunction(() =>
        document.querySelector("#rps-name")?.value === "Finish Tester",
      null, { timeout: 10000 });
      const createResponse = sharePage.waitForResponse(response =>
        response.url().includes("/rest/v1/rpc/karden_game5_create"),
      );
      const snapshotResponse = sharePage.waitForResponse(response =>
        response.url().includes("/rest/v1/rpc/karden_game5_snapshot"),
      );
      await sharePage.locator(".rps-primary").click();
      assert.equal((await createResponse).status(), 200, "RPS create-room RPC must succeed before invite sharing");
      assert.equal((await snapshotResponse).status(), 200, "RPS waiting-room snapshot must load before invite sharing");
      await sharePage.locator(".rps-room-lobby").waitFor({ state: "visible" });
      const inviteButton = sharePage.locator(".game-friends-invite__sharing button:nth-of-type(2)");
      await inviteButton.click();

      if (shareCase.mode === "native") {
        await sharePage.waitForFunction(() => window.__kardenShareCalls?.length === 1);
        const payload = await sharePage.evaluate(() => window.__kardenShareCalls[0]);
        assert.equal(payload.title, "Join my KARDEN Rock Paper Scissors room");
        assert.equal(payload.text, "Join my Rock Paper Scissors room with code RPSTST.");
        const sharedUrl = new URL(payload.url);
        assert.equal(sharedUrl.pathname, "/games/rock-paper-scissors");
        assert.equal(sharedUrl.searchParams.get("room"), "RPSTST");
        await inviteButton.getByText("Invite shared").waitFor({ state: "visible" });
      } else if (shareCase.mode === "clipboard") {
        await sharePage.waitForFunction(() => window.__kardenClipboardWrites?.length === 1);
        const copiedUrl = await sharePage.evaluate(() => window.__kardenClipboardWrites[0]);
        const copied = new URL(copiedUrl);
        assert.equal(copied.pathname, "/games/rock-paper-scissors");
        assert.equal(copied.searchParams.get("room"), "RPSTST");
        await inviteButton.getByText("Link copied").waitFor({ state: "visible" });
      } else if (shareCase.mode === "cancel") {
        await sharePage.waitForFunction(() => window.__kardenShareCalls?.length === 1);
        await sharePage.waitForTimeout(25);
        assert.equal(await sharePage.locator(".rps-error").count(), 0, "user cancellation must not display an error");
        assert.match(await inviteButton.innerText(), /Share invite/, "cancellation must leave the invite action ready to retry");
      } else {
        await sharePage.locator(".rps-error").getByText("Sharing is unavailable in this browser.").waitFor({ state: "visible" });
      }

      inviteSharePassed++;
      console.log(`PASS RPS invite sharing · ${shareCase.label}`);
    } catch (error) {
      failures++;
      console.error(`FAIL RPS invite sharing (${shareCase.label}): ${error.message}`);
      await sharePage.screenshot({ path: `/tmp/karden-rps-invite-${shareCase.mode}-failure.png`, fullPage: true }).catch(() => {});
    } finally {
      await sharePage.close();
    }
  }

  // Verify invite sharing on every multiplayer game lobby, not only the RPS implementation.
  const inviteTttSnapshot = {
    id: "ttt-invite-test",
    code: "TTTEST",
    hostId: gameUserId,
    player1Name: "Finish Tester",
    player2Id: null,
    player2Name: null,
    board: Array(9).fill(null),
    turnMark: "X",
    status: "waiting",
    winner: null,
    rematchVotes: [],
    myId: gameUserId,
  };

  async function runGameInviteShareScenario(testCase, mode = "native") {
    const page = await createFinishTestPage();
    const pageErrors = [];
    const baseUrl = process.env.BASE_URL || "http://127.0.0.1:3000";
    page.on("pageerror", error => pageErrors.push(error.message));
    await page.addInitScript(({ mode }) => {
      window.__kardenShareCalls = [];
      window.__kardenClipboardWrites = [];
      const share = mode === "native"
        ? async data => { window.__kardenShareCalls.push(data); }
        : undefined;
      const clipboard = {
        writeText: async value => { window.__kardenClipboardWrites.push(value); },
      };
      Object.defineProperty(navigator, "share", { configurable: true, value: share });
      Object.defineProperty(navigator, "clipboard", { configurable: true, value: clipboard });
    }, { mode });

    await page.route(gameOrigin + "/**", async route => {
      const url = route.request().url();
      if (url.includes("/auth/v1/user")) {
        return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(gameUser) });
      }
      if (!url.includes("/rest/v1/rpc/")) return route.abort();
      const name = url.split("/").pop();
      if (name === "karden_my_profile") {
        return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(gameProfile) });
      }
      if (name === "blackjack_wallet") {
        return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ balance: 200000 }) });
      }
      if (name === testCase.createRpc) {
        return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ code: testCase.code, balance: 200000 }) });
      }
      if (name === testCase.snapshotRpc) {
        return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(testCase.snapshot) });
      }
      if (name === "teen_patti_chat_list" || name === "uno_chat_list") {
        return route.fulfill({ status: 200, contentType: "application/json", body: "[]" });
      }
      return route.fulfill({ status: 200, contentType: "application/json", body: "null" });
    });

    try {
      const profileResponse = page.waitForResponse(response =>
        response.url().includes("/rest/v1/rpc/karden_my_profile"),
      { timeout: 10000 });
      await page.goto(baseUrl + testCase.path, { waitUntil: "domcontentloaded" });
      assert.equal((await profileResponse).status(), 200, testCase.name + " profile RPC must succeed");
      await page.waitForFunction(({ selector, kind }) => {
        const element = document.querySelector(selector);
        if (!element) return false;
        return kind === "value"
          ? element.value === "Finish Tester"
          : element.textContent?.trim() === "Finish Tester";
      }, { selector: testCase.profileSelector, kind: testCase.profileKind }, { timeout: 10000 });

      const createResponse = page.waitForResponse(response =>
        response.url().includes("/rest/v1/rpc/" + testCase.createRpc),
      { timeout: 10000 });
      const snapshotResponse = page.waitForResponse(response =>
        response.url().includes("/rest/v1/rpc/" + testCase.snapshotRpc),
      { timeout: 10000 });
      await page.locator(testCase.createSelector).click();
      assert.equal((await createResponse).status(), 200, testCase.name + " room creation must succeed");
      assert.equal((await snapshotResponse).status(), 200, testCase.name + " room snapshot must load");
      if (testCase.name === "UNO") {
        assert.equal(
          await page.locator(".uno-result-overlay").count(),
          0,
          "UNO invite-sharing must use the waiting-room state without a match-result overlay",
        );
      }
      const inviteButton = page.locator(testCase.shareSelector);
      await inviteButton.waitFor({ state: "visible" });
      await inviteButton.click();

      const expectedUrl = new URL(testCase.path + "?room=" + testCase.code, baseUrl).toString();
      if (mode === "native") {
        await page.waitForFunction(() => window.__kardenShareCalls?.length === 1);
        const payload = await page.evaluate(() => window.__kardenShareCalls[0]);
        assert.equal(payload.title, testCase.title, testCase.name + " share title must identify the game");
        assert.equal(payload.text, testCase.text, testCase.name + " share message must include the room code");
        const sharedUrl = new URL(payload.url);
        assert.equal(sharedUrl.pathname, testCase.path, testCase.name + " share URL must open the correct game");
        assert.equal(sharedUrl.searchParams.get("room"), testCase.code, testCase.name + " share URL must carry the room code");
      } else {
        await page.waitForFunction(() => window.__kardenClipboardWrites?.length === 1);
        assert.equal(await page.evaluate(() => window.__kardenClipboardWrites[0]), expectedUrl,
          testCase.name + " clipboard fallback must copy its room-specific URL");
      }

      await page.waitForFunction(({ selector, expected }) => {
        const element = document.querySelector(selector);
        return !!element && ((element.innerText || "").includes(expected) || element.getAttribute("aria-label") === expected);
      }, { selector: testCase.statusSelector, expected: mode === "native" ? testCase.nativeStatus : testCase.clipboardStatus }, { timeout: 5000 });
      console.log("PASS " + testCase.name + " invite sharing · " + (mode === "native" ? "native Web Share" : "clipboard fallback") + " · game-specific room URL and visible status");
      inviteSharePassed++;
    } catch (error) {
      failures++;
      console.error("FAIL " + testCase.name + " invite sharing (" + mode + "): " + error.message + "; PAGE_ERRORS=" + JSON.stringify(pageErrors));
      await page.screenshot({ path: "/tmp/karden-" + testCase.name.toLowerCase().replace(/[^a-z]+/g, "-") + "-share-" + mode + "-failure.png", fullPage: true }).catch(() => {});
    } finally {
      await page.close();
    }
  }

  const crossGameInviteCases = [
    {
      name: "Blackjack", path: "/games/blackjack", code: "BJTEST",
      createRpc: "blackjack_create_table", snapshotRpc: "blackjack_snapshot", snapshot: { ...blackjackSnapshot, status: "waiting" },
      profileSelector: ".bj-lobby-panel input.field", profileKind: "value",
      createSelector: ".bj-gold-button", shareSelector: ".game-friends-invite__sharing button:nth-of-type(2)",
      statusSelector: ".game-friends-invite__sharing button:nth-of-type(2)", nativeStatus: "Invite shared", clipboardStatus: "Link copied",
      title: "Join my KARDEN Blackjack room", text: "Join my Blackjack room with code BJTEST.",
    },
    {
      name: "Teen Patti", path: "/games/teen-patti", code: "TPTEST",
      createRpc: "teen_patti_create", snapshotRpc: "teen_patti_snapshot", snapshot: { ...teenPattiSnapshot, status: "waiting", phase: "lobby", is_host: true },
      profileSelector: ".tp-create-panel .tp-create-name", profileKind: "value",
      createSelector: ".tp-create-submit", shareSelector: ".game-friends-invite__sharing button:nth-of-type(2)",
      statusSelector: ".game-friends-invite__sharing button:nth-of-type(2)", nativeStatus: "Invite shared", clipboardStatus: "Link copied",
      title: "Join my KARDEN Teen Patti room", text: "Join my Teen Patti room with code TPTEST.",
    },
    {
      name: "UNO", path: "/games/uno", code: "UNO123",
      createRpc: "uno_create_room", snapshotRpc: "uno_snapshot", snapshot: unoInviteSnapshot,
      profileSelector: ".uno-profile-name strong", profileKind: "text",
      createSelector: ".uno-entry .uno-primary", shareSelector: ".game-friends-invite__sharing button:nth-of-type(2)",
      statusSelector: ".game-friends-invite__sharing button:nth-of-type(2)", nativeStatus: "Invite shared", clipboardStatus: "Link copied",
      title: "Join my KARDEN UNO room", text: "Join my UNO room with code UNO123.",
    },
    {
      name: "Tic Tac Toe", path: "/games/tic-tac-toe", code: "TTTEST",
      createRpc: "karden_game3_create", snapshotRpc: "karden_game3_snapshot", snapshot: inviteTttSnapshot,
      profileSelector: "#ttt-name", profileKind: "value",
      createSelector: ".ttt-primary", shareSelector: ".game-friends-invite__sharing button:nth-of-type(2)",
      statusSelector: ".game-friends-invite__sharing button:nth-of-type(2)", nativeStatus: "Invite shared", clipboardStatus: "Link copied",
      title: "Join my KARDEN Tic Tac Toe room", text: "Join my Tic Tac Toe room with code TTTEST.",
    },
  ];

  for (const testCase of crossGameInviteCases) {
    await runGameInviteShareScenario(testCase, "native");
  }
  await runGameInviteShareScenario(crossGameInviteCases.find(testCase => testCase.name === "Teen Patti"), "clipboard");


  // Exercise the real join buttons after following game-specific invite URLs.
  // Success and backend rejection are mocked; no live room is joined or mutated.
  const rpsInviteJoinSnapshot = {
    id: "rps-invite-join-test", code: "RPS123", hostId: gameUserId,
    player1Name: "Host", player2Id: gameUserId, player2Name: "Finish Tester",
    status: "waiting", roundNumber: 1, player1Score: 0, player2Score: 0,
    myChoice: null, opponentLocked: false, opponentChoice: null,
    player1Choice: null, player2Choice: null, roundDeadline: null,
    roundWinner: null, roundResult: null, winnerId: null, rematchVotes: [],
    myId: gameUserId,
  };
  // Teen Patti deep links must normalize malformed/overlong room codes before rendering.
  {
    const page = await createInviteTestPage();
    try {
      await page.goto(`${process.env.BASE_URL ?? "http://127.0.0.1:3000"}/games/teen-patti?room=t-p!123456789`, { waitUntil: "domcontentloaded" });
      await page.waitForFunction(() => document.querySelector(".tp-create-name:not(.tp-create-code)")?.value === "Finish Tester", null, { timeout: 10000 });
      await page.locator(".tp-create-code").waitFor({ state: "visible" });
      assert.equal(await page.locator(".tp-create-code").inputValue(), "TP1234", "Teen Patti invite query must strip non-alphanumeric characters and cap the code at six characters");
      assert.equal(await page.locator(".tp-create-submit").isEnabled(), true, "normalized six-character room code should enable Join");
      inviteJoinPassed++;
      console.log("PASS Teen Patti invite deep-link sanitization · uppercase, alphanumeric, six-character limit");
    } catch (error) {
      failures++;
      console.error("FAIL Teen Patti invite deep-link sanitization: " + error.message);
      await page.screenshot({ path: "/tmp/karden-teen-patti-invite-sanitize-failure.png", fullPage: true }).catch(() => {});
    } finally {
      await page.close();
    }
  }

  const inviteJoinCases = [
    {
      name: "Blackjack", path: "/games/blackjack", code: "BJTEST",
      input: ".bj-join input.field", profile: ".bj-lobby-panel input.field",
      join: ".bj-outline-button", error: ".bj-error",
      joinRpc: "blackjack_join_table", snapshotRpc: "blackjack_snapshot",
      startRpc: "blackjack_start_table", startSelector: ".bj-room-lobby .bj-gold-button",
      lobbySelector: ".bj-room-lobby", gameSelector: ".bj-table-info",
      snapshot: { ...blackjackSnapshot, status: "waiting", phase: "betting" },
    },
    {
      name: "Teen Patti", path: "/games/teen-patti", code: "TPTEST",
      input: ".tp-create-code", profile: ".tp-create-name:not(.tp-create-code)",
      join: ".tp-create-submit", error: ".tp-error",
      joinRpc: "teen_patti_join", snapshotRpc: "teen_patti_snapshot",
      startRpc: "teen_patti_start", startSelector: ".tp-primary",
      startedStatus: "playing", startedPhase: "betting",
      startedText: { selector: ".tp-status-line", text: "BETTING" },
      snapshot: { ...teenPattiSnapshot, status: "waiting", phase: "lobby", is_dealer: true, is_host: true },
    },
    {
      name: "UNO", path: "/games/uno", code: "UNO123",
      input: 'input[placeholder="ROOM CODE"]', profile: ".uno-profile-name strong",
      join: ".uno-entry .uno-primary", error: ".uno-error",
      joinRpc: "uno_join_room", snapshotRpc: "uno_snapshot",
      startRpc: "uno_start", startSelector: ".uno-room-lobby .uno-primary",
      lobbySelector: ".uno-room-lobby", gameSelector: ".uno-table",
      snapshot: unoInviteSnapshot,
    },
    {
      name: "Tic Tac Toe", path: "/games/tic-tac-toe", code: "TTTEST",
      input: 'input[aria-label="Match code"]', profile: "#ttt-name",
      join: ".ttt-join-row button", error: ".ttt-error",
      joinRpc: "karden_game3_join", snapshotRpc: "karden_game3_snapshot",
      startRpc: "karden_game3_start", startSelector: ".ttt-room-lobby .ttt-primary",
      lobbySelector: ".ttt-room-lobby", gameSelector: ".ttt-board",
      snapshot: { ...inviteTttSnapshot, player2Id: "opponent-user", player2Name: "Opponent" },
    },
    {
      name: "Rock Paper Scissors", path: "/games/rock-paper-scissors", code: "RPS123",
      input: 'input[aria-label="Room code"]', profile: "#rps-name",
      join: ".rps-join button", error: ".rps-error",
      joinRpc: "karden_game5_join", snapshotRpc: "karden_game5_snapshot",
      startRpc: "karden_game5_start", startSelector: ".rps-room-lobby .rps-primary",
      lobbySelector: ".rps-room-lobby", gameSelector: ".rps-round",
      snapshot: { ...rpsInviteJoinSnapshot, player2Id: "opponent-user", player2Name: "Opponent" },
    },
  ];

  async function runInviteJoinScenario(testCase, shouldSucceed) {
    const page = await createInviteTestPage();
    await page.addInitScript(() => {
      const originalSetInterval = window.setInterval.bind(window);
      window.setInterval = (handler, delay, ...args) => {
        if (typeof delay === "number" && delay >= 1000) return 0;
        return originalSetInterval(handler, delay, ...args);
      };
      // Keep focus/pageshow resume events from racing the explicit online transition below.
      Object.defineProperty(navigator, "onLine", { configurable: true, value: false });
    });
    const requested = [];
    const code = shouldSucceed ? testCase.code : "BAD999";
    const rpcCode = shouldSucceed ? testCase.code : "BAD999";
    try {
      await page.route(gameOrigin + "/**", async route => {
        const url = route.request().url();
        if (url.includes("/auth/v1/user")) {
          return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(gameUser) });
        }
        if (!url.includes("/rest/v1/rpc/")) return route.abort();
        const name = url.split("/").pop();
        if (name === "karden_my_profile") {
          return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(gameProfile) });
        }
        if (name === "blackjack_wallet") {
          return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ balance: 200000 }) });
        }
        if (name === "teen_patti_chat_list" || name === "uno_chat_list" || name === "karden_room_invites") {
          return route.fulfill({ status: 200, contentType: "application/json", body: "[]" });
        }
        if (name === testCase.joinRpc) {
          const payload = route.request().postDataJSON?.() ?? {};
          requested.push({ name, payload });
          if (!shouldSucceed) {
            return route.fulfill({
              status: 400, contentType: "application/json",
              body: JSON.stringify({ message: "Room is unavailable, full, or closed." }),
            });
          }
          return route.fulfill({
            status: 200, contentType: "application/json",
            body: JSON.stringify({ code: rpcCode }),
          });
        }
        if (testCase.startRpc && name === testCase.startRpc) {
          requested.push({ name, payload: route.request().postDataJSON?.() ?? {} });
          return route.fulfill({
            status: 200, contentType: "application/json",
            body: JSON.stringify({
              ...testCase.snapshot,
              code: rpcCode,
              status: testCase.startedStatus ?? "playing",
              ...(testCase.startedPhase ? { phase: testCase.startedPhase } : {}),
            }),
          });
        }
        if (name === testCase.snapshotRpc) {
          requested.push({ name, payload: route.request().postDataJSON?.() ?? {} });
          const snapshot = { ...testCase.snapshot, code: rpcCode };
          if (testCase.startRpc && requested.some(call => call.name === testCase.startRpc)) {
            snapshot.status = testCase.startedStatus ?? "playing";
            if (testCase.startedPhase) snapshot.phase = testCase.startedPhase;
          }
          return route.fulfill({
            status: 200, contentType: "application/json",
            body: JSON.stringify(snapshot),
          });
        }
        return route.fulfill({ status: 200, contentType: "application/json", body: "null" });
      });

      await page.goto((process.env.BASE_URL ?? "http://127.0.0.1:3000") + testCase.path + "?room=" + code, { waitUntil: "domcontentloaded" });
      await page.waitForFunction(({ inputSelector, profileSelector, codeForPage }) => {
        const input = document.querySelector(inputSelector);
        const profile = document.querySelector(profileSelector);
        const profileReady = !!profile && (
          ("value" in profile && profile.value === "Finish Tester") ||
          profile.textContent?.trim() === "Finish Tester"
        );
        return !!input && "value" in input && input.value === codeForPage && profileReady;
      }, { inputSelector: testCase.input, profileSelector: testCase.profile, codeForPage: code }, { timeout: 10000 });

      const joinButton = page.locator(testCase.join);
      await joinButton.waitFor({ state: "visible" });
      assert.equal(await page.locator(testCase.input).inputValue(), code, testCase.name + " invite code should be prefilled");
      assert.equal(await joinButton.isEnabled(), true, testCase.name + " join action should be enabled");
      const joinResponse = page.waitForResponse(response => response.url().includes("/rest/v1/rpc/" + testCase.joinRpc), { timeout: 10000 });
      const snapshotResponse = shouldSucceed ? page.waitForResponse(response => response.url().includes("/rest/v1/rpc/" + testCase.snapshotRpc), { timeout: 10000 }) : null;
      await joinButton.click();
      const response = await joinResponse;
      if (shouldSucceed) {
        assert.equal(response.status(), 200, testCase.name + " join RPC should succeed");
        const joinCall = requested.find(call => call.name === testCase.joinRpc);
        assert.equal(joinCall?.payload.p_code, testCase.code, testCase.name + " must send the invite's exact room code");
        assert.equal((await snapshotResponse).status(), 200, testCase.name + " joined-room snapshot should load");
        await page.locator(testCase.join).waitFor({ state: "hidden", timeout: 10000 });
        assert.equal(
          requested.filter(call => call.name === testCase.snapshotRpc).length,
          1,
          testCase.name + " should load exactly one initial snapshot after joining",
        );
        if (testCase.startRpc) {
          const startButton = page.locator(testCase.startSelector);
          await startButton.waitFor({ state: "visible" });
          assert.equal(await startButton.isEnabled(), true, testCase.name + " host start must be enabled when the room meets its minimum player count");
          const startResponse = page.waitForResponse(response => response.url().includes("/rest/v1/rpc/" + testCase.startRpc), { timeout: 10000 });
          await startButton.click();
          assert.equal((await startResponse).status(), 200, testCase.name + " host start RPC should succeed");
          assert.ok(requested.some(call => call.name === testCase.startRpc), testCase.name + " should invoke the game-specific host start RPC");
          if (testCase.lobbySelector) await page.locator(testCase.lobbySelector).waitFor({ state: "hidden", timeout: 10000 });
          if (testCase.gameSelector) await page.locator(testCase.gameSelector).waitFor({ state: "visible", timeout: 10000 });
          await page.locator(".game-friends-invite").waitFor({ state: "hidden", timeout: 10000 });
          assert.equal(await page.locator(".game-friends-invite").count(), 0, testCase.name + " invite panel must disappear after gameplay starts");
          if (testCase.startedText) await page.locator(testCase.startedText.selector).filter({ hasText: testCase.startedText.text }).waitFor({ state: "visible", timeout: 10000 });
        }
        const snapshotsBeforeResume = requested.filter(call => call.name === testCase.snapshotRpc).length;
        const resumedSnapshot = page.waitForResponse(response => response.url().includes("/rest/v1/rpc/" + testCase.snapshotRpc), { timeout: 5000 });
        await page.evaluate(() => {
          Object.defineProperty(navigator, "onLine", { configurable: true, value: true });
          window.dispatchEvent(new Event("online"));
        });
        assert.equal((await resumedSnapshot).status(), 200, testCase.name + " should refresh its room snapshot after connectivity returns");
        assert.ok(requested.filter(call => call.name === testCase.snapshotRpc).length > snapshotsBeforeResume, testCase.name + " should issue a fresh snapshot request on resume");
        reconnectResumePassed++;
        inviteJoinPassed++;
        console.log("PASS " + testCase.name + " invite acceptance and reconnect · join succeeds and online event refreshes the room");
      } else {
        assert.equal(response.status(), 400, testCase.name + " invalid-room join should be rejected by the backend");
        const errorBanner = page.locator(testCase.error);
        await errorBanner.waitFor({ state: "visible" });
        assert.ok((await errorBanner.innerText()).trim(), testCase.name + " should show a useful join error");
        assert.equal(await page.locator(testCase.join).isVisible(), true, testCase.name + " should remain in the lobby after rejection");
        assert.equal(requested.some(call => call.name === testCase.snapshotRpc), false, testCase.name + " must not load a room snapshot after rejection");
        inviteJoinPassed++;
        console.log("PASS " + testCase.name + " invite rejection · backend error is visible and lobby remains usable");
      }
    } catch (error) {
      failures++;
      console.error("FAIL " + testCase.name + " invite " + (shouldSucceed ? "acceptance" : "rejection") + ": " + error.message + "; RPC=" + JSON.stringify(requested));
      await page.screenshot({ path: "/tmp/karden-" + testCase.name.toLowerCase().replace(/[^a-z]+/g, "-") + "-invite-join-" + (shouldSucceed ? "success" : "reject") + "-failure.png", fullPage: true }).catch(() => {});
    } finally {
      await page.close();
    }
  }

  for (const testCase of inviteJoinCases) {
    await runInviteJoinScenario(testCase, true);
    await runInviteJoinScenario(testCase, false);
  }

  // KARDEN host start gate: the host can start once another player is present;
  // non-hosts never receive the start control.
  {
    const lobbyPlayers = [
      { id: gameUserId, name: "Finish Tester", avatar: "character-01", seat: 0, score: 0, eliminated: false, connected: true, cardCount: 3, isHost: true },
      { id: "00000000-0000-4000-8000-000000000002", name: "Opponent", avatar: "character-02", seat: 1, score: 0, eliminated: false, connected: true, cardCount: 3, isHost: false },
    ];
    const lobbyRoom = {
      roomId: "host-start-room", code: "KARDEN", status: "lobby",
      config: { maxPlayers: 8, initialCards: 3, decks: 1, maxScore: 150, burstPenalty: 20, callThreshold: 10, turnSeconds: 60, jokerRank: "J" },
      round: 0, currentPlayerId: null, turnDeadline: null, players: lobbyPlayers,
      me: { id: gameUserId, hand: [] }, drawCount: 52, topDiscard: null,
      lastAction: null, phase: "lobby", roundResult: null, pendingPick: false,
      handTotal: 0, messages: [],
    };
    let started = false;
    const page = await createFinishTestPage();
    try {
      await page.route(`${gameOrigin}/**`, async route => {
        const url = route.request().url();
        if (url.includes("/auth/v1/user")) {
          return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(gameUser) });
        }
        if (!url.includes("/rest/v1/rpc/")) return route.abort();
        const name = url.split("/").pop();
        if (name === "karden_heartbeat") {
          return route.fulfill({ status: 200, contentType: "application/json", body: "null" });
        }
        if (name === "karden_room_snapshot") {
          const snapshot = started ? {
            ...lobbyRoom, status: "playing", phase: "playing", round: 1,
            currentPlayerId: gameUserId,
            turnDeadline: new Date(Date.now() + 60000).toISOString(),
            topDiscard: { id: "start-discard", rank: "3", suit: "D", value: 3 },
          } : lobbyRoom;
          return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(snapshot) });
        }
        if (name === "karden_start_game") {
          started = true;
          return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ started: true }) });
        }
        if (name === "karden_room_invites" || name === "karden_friend_list") {
          return route.fulfill({ status: 200, contentType: "application/json", body: "[]" });
        }
        if (name === "karden_my_profile") {
          return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(gameProfile) });
        }
        return route.fulfill({ status: 200, contentType: "application/json", body: "null" });
      });
      await page.goto(`${process.env.BASE_URL ?? "http://127.0.0.1:3000"}/room/KARDEN`, { waitUntil: "domcontentloaded" });
      await page.getByText("Players at the table").waitFor({ state: "visible" });
      await page.getByRole("button", { name: "Invite a friend" }).waitFor({ state: "visible" });
      const startButton = page.getByRole("button", { name: "Start game" });
      await startButton.waitFor({ state: "visible" });
      assert.equal(await startButton.isEnabled(), true, "KARDEN host start should be enabled with two players");
      const startResponse = page.waitForResponse(response => response.url().includes("/rest/v1/rpc/karden_start_game"));
      await startButton.click();
      assert.equal((await startResponse).status(), 200, "KARDEN host start RPC should succeed");
      await page.locator(".karden-table").waitFor({ state: "visible" });
      assert.equal(await page.getByRole("button", { name: "Start game" }).count(), 0, "KARDEN start control must disappear after gameplay begins");
      assert.equal(await page.getByRole("button", { name: "Invite a friend" }).count(), 0, "KARDEN invite controls must disappear after gameplay begins");
      console.log("PASS KARDEN room lifecycle · host starts only after second player joins and invites lock after start");

      const nonHostPage = await createFinishTestPage();
      try {
        const nonHostRoom = {
          ...lobbyRoom,
          players: [
            { ...lobbyPlayers[0], id: "00000000-0000-4000-8000-000000000003", isHost: true },
            { ...lobbyPlayers[1], id: gameUserId, isHost: false },
          ],
          me: { id: gameUserId, hand: [] },
        };
        await nonHostPage.route(`${gameOrigin}/**`, async route => {
          const url = route.request().url();
          if (url.includes("/auth/v1/user")) {
            return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(gameUser) });
          }
          if (!url.includes("/rest/v1/rpc/")) return route.abort();
          const name = url.split("/").pop();
          if (name === "karden_heartbeat") return route.fulfill({ status: 200, contentType: "application/json", body: "null" });
          if (name === "karden_room_snapshot") return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(nonHostRoom) });
          if (name === "karden_room_invites" || name === "karden_friend_list") return route.fulfill({ status: 200, contentType: "application/json", body: "[]" });
          if (name === "karden_my_profile") return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(gameProfile) });
          return route.fulfill({ status: 200, contentType: "application/json", body: "null" });
        });
        await nonHostPage.goto(`${process.env.BASE_URL ?? "http://127.0.0.1:3000"}/room/KARDEN`, { waitUntil: "domcontentloaded" });
        await nonHostPage.getByText("Players at the table").waitFor({ state: "visible" });
        assert.equal(await nonHostPage.getByRole("button", { name: "Start game" }).count(), 0, "KARDEN non-host must not receive the start control");
        assert.equal(await nonHostPage.getByRole("button", { name: "Invite a friend" }).count(), 0, "KARDEN non-host must not receive invite controls");
        console.log("PASS KARDEN room lifecycle · non-host cannot start or invite");
      } finally {
        await nonHostPage.close();
      }
    } catch (error) {
      failures++;
      console.error(`FAIL KARDEN room lifecycle: ${error.message}`);
      await page.screenshot({ path: "/tmp/karden-room-lifecycle-failure.png", fullPage: true }).catch(() => {});
    } finally {
      await page.close();
    }
  }

  // Touch-first lobby artwork gets a slow staggered sheen, but never animates for reduced-motion users.
  const lobbyMotionPage = await createFinishTestPage();
  try {
    await lobbyMotionPage.emulateMedia({ reducedMotion: "no-preference" });
    await lobbyMotionPage.route(`${gameOrigin}/**`, async route => {
      const url = route.request().url();
      if (url.includes("/auth/v1/user")) {
        return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(gameUser) });
      }
      if (!url.includes("/rest/v1/rpc/")) return route.abort();
      const name = url.split("/").pop();
      if (name === "karden_my_profile") {
        return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(gameProfile) });
      }
      if (name === "karden_room_invites") {
        return route.fulfill({ status: 200, contentType: "application/json", body: "[]" });
      }
      return route.fulfill({ status: 200, contentType: "application/json", body: "null" });
    });
    await lobbyMotionPage.goto(`${process.env.BASE_URL ?? "http://127.0.0.1:3000"}/`, { waitUntil: "domcontentloaded" });
    await lobbyMotionPage.locator(".lobby-main-grid .lobby-image-tile").first().waitFor({ state: "visible" });
    await lobbyMotionPage.getByRole("heading", { name: "KARDEN" }).waitFor({ state: "visible" });
    await lobbyMotionPage.getByRole("button", { name: /PLAY NOW/i }).waitFor({ state: "visible" });
    await lobbyMotionPage.locator(".karden-sequence-image").waitFor({ state: "visible" });
    await lobbyMotionPage.waitForFunction(() => {
      const image = document.querySelector(".karden-sequence-image");
      return image instanceof HTMLImageElement && image.complete && image.naturalWidth > 0;
    }, null, { timeout: 15000 });
    const heroRender = await lobbyMotionPage.evaluate(() => {
      const hero = document.querySelector(".karden-sequence-hero");
      const image = document.querySelector(".karden-sequence-image");
      const bounds = hero?.getBoundingClientRect();
      return { imageWidth: image?.naturalWidth ?? 0, imageHeight: image?.naturalHeight ?? 0, heroHeight: bounds?.height ?? 0 };
    });
    assert.ok(heroRender.imageWidth > 0 && heroRender.imageHeight > 0, "the cinematic lobby hero image must load successfully");
    assert.ok(heroRender.heroHeight > 0, "the featured hero must occupy visible layout space");
    assert.equal(await lobbyMotionPage.locator(".lobby-nav-refined").count(), 0, "the duplicate Lobby/Games/Friends navigation must be removed");
    assert.equal(await lobbyMotionPage.locator(".lobby-main-grid .lobby-image-tile, .lobby-mini-grid .lobby-image-tile").count(), 8, "all eight game tiles must remain visible in the lobby");
    await lobbyMotionPage.screenshot({ path: "/tmp/karden-lobby-preview.png", fullPage: true });
    const touchMotion = await lobbyMotionPage.evaluate(() => ({
      hoverNone: window.matchMedia("(hover: none)").matches,
      tileCount: document.querySelectorAll(".lobby-main-grid .lobby-image-tile, .lobby-mini-grid .lobby-image-tile").length,
      tileCountWithImages: Array.from(document.querySelectorAll(".lobby-image-tile img")).filter(image => image.complete && image.naturalWidth > 0).length,
      tileAnimation: getComputedStyle(document.querySelector(".lobby-main-grid .lobby-image-tile"), "::after").animationName,
      tileAnimationDuration: getComputedStyle(document.querySelector(".lobby-main-grid .lobby-image-tile"), "::after").animationDuration,
    }));
    assert.equal(touchMotion.hoverNone, true, "the lobby motion check must use a touch-first viewport");
    assert.equal(touchMotion.tileCount, 8, "the three main-game tiles and five mini-game tiles should all be present");
    assert.equal(touchMotion.tileCountWithImages, 8, "all eight game tile images must be loaded");
    assert.equal(touchMotion.tileAnimation, "lobby-tile-glint", "touch devices should receive the ambient tile sheen animation");
    assert.equal(touchMotion.tileAnimationDuration, "7.2s", "touch tile sheen should use the slow ambient animation, not a hover-only effect");
    await lobbyMotionPage.emulateMedia({ reducedMotion: "reduce" });
    const reducedAnimation = await lobbyMotionPage.locator(".lobby-main-grid .lobby-image-tile").first().evaluate(
      element => getComputedStyle(element, "::after").animationName,
    );
    assert.equal(reducedAnimation, "none", "reduced-motion preference must disable tile animation");
    lobbyMotionPassed++;
    console.log("PASS lobby visual readiness · hero image, all 8 game tiles, touch layout and reduced-motion support");
  } catch (error) {
    failures++;
    console.error(`FAIL lobby visual readiness: ${error.message}`);
    await lobbyMotionPage.screenshot({ path: "/tmp/karden-lobby-tile-motion-failure.png", fullPage: true }).catch(() => {});
  } finally {
    await lobbyMotionPage.close();
  }

} finally {
  await browser.close();
}

console.log(`Mobile layout checks: ${passed} passed across ${playerCounts.length} player counts and ${viewports.length} phone viewports. Shared audio regression checks: ${audioPassed} passed. Friend invitation link checks: ${friendLinkPassed} passed. Avatar upload validation checks: ${avatarPassed} passed. KARDEN room celebration checks: ${celebrationPassed} passed. Celebration success-sound checks: ${celebrationSoundPassed} passed. Blackjack celebration checks: ${blackjackCelebrationPassed} passed. Teen Patti celebration checks: ${teenPattiCelebrationPassed} passed. UNO finish celebration checks: ${unoCelebrationPassed} passed. Tic Tac Toe celebration checks: ${ticTacToeCelebrationPassed} passed. Rock Paper Scissors celebration checks: ${rpsCelebrationPassed} passed. Wordle celebration checks: ${wordleCelebrationPassed} passed. Slots celebration checks: ${slotsCelebrationPassed} passed. Lucky Spin modal checks: ${luckySpinModalPassed} passed. Room invite prefill checks: ${invitePrefillPassed} passed. Invite sharing checks: ${inviteSharePassed} passed. Invite join acceptance/rejection checks: ${inviteJoinPassed} passed. Room resume reconnect checks: ${reconnectResumePassed} passed. Manual invite-code normalization checks: ${manualInviteCodePassed} passed. Lobby tile motion checks: ${lobbyMotionPassed} passed.`);
if (failures) process.exit(1);