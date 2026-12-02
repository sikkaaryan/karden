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
let avatarPassed = 0;
let celebrationPassed = 0;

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
          ? [{ id: "existing-same-text", playerId: me, name: "You", body: "gg", createdAt: new Date().toISOString(), kind: "text" }]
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
            await page.locator('svg[role="img"][aria-label="You illustrated avatar"]').count() >= 2,
            "room chat should render the sender profile avatar beside an existing message",
          );
          await chatInput.fill("gg");
          await page.locator('button[aria-label="Send chat message"]').click();
          await page.locator('[aria-label="Message failed to send"]').waitFor({ state: "visible" });
          assert.ok(
            await page.locator('svg[role="img"][aria-label="You illustrated avatar"]').count() >= 3,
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

          // Shared match-finish celebration must announce politely, never block controls,
          // and fully honor the OS reduced-motion preference.
          room.status = "finished";
          await page.emulateMedia({ reducedMotion: "reduce" });
          await page.reload({ waitUntil: "domcontentloaded" });
          const celebration = page.locator(".karden-celebration");
          await celebration.waitFor({ state: "visible" });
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

    window.__audioProbe = { contexts: 0, resumed: 0, started: 0, stopped: 0 };
    class FakeAudioParam {
      value = 0;
      setValueAtTime(value) { this.value = value; }
      exponentialRampToValueAtTime(value) { this.value = value; }
      setTargetAtTime(value) { this.value = value; }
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

  await audioPage.route(`${new URL(supabaseUrl).origin}/**`, async route => {
    if (route.request().url().includes("/rest/v1/rpc/")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: "null" });
    }
    return route.abort();
  });

  try {
    await audioPage.goto(`${process.env.BASE_URL ?? "http://127.0.0.1:3000"}/`, { waitUntil: "domcontentloaded" });
    await audioPage.getByRole("button", { name: "Audio settings" }).waitFor({ state: "visible" });
    assert.deepEqual(
      await audioPage.evaluate(() => window.__audioProbe),
      { contexts: 0, resumed: 0, started: 0, stopped: 0 },
      "audio must not create or play before the first user gesture",
    );

    await audioPage.getByRole("button", { name: "Audio settings" }).click();
    await audioPage.getByRole("button", { name: "Enable ambient music" }).click();
    await audioPage.waitForFunction(() => window.__audioProbe.started === 3);
    assert.equal(
      await audioPage.evaluate(() => JSON.parse(localStorage.getItem("karden-audio-preferences")).ambientMusic),
      true,
      "ambient music opt-in must persist",
    );

    await audioPage.locator('input[aria-label="Music volume"]').evaluate(element => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
      setter.call(element, "0.35");
      element.dispatchEvent(new Event("input", { bubbles: true }));
      element.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await audioPage.waitForFunction(() =>
      JSON.parse(localStorage.getItem("karden-audio-preferences")).musicVolume === 0.35
    );

    await audioPage.getByRole("button", { name: "Disable ambient music" }).click();
    await audioPage.waitForFunction(() => window.__audioProbe.stopped === 3, { timeout: 3000 });
    await audioPage.getByRole("button", { name: "Mute all game audio" }).click();
    assert.equal(
      await audioPage.evaluate(() => JSON.parse(localStorage.getItem("karden-audio-preferences")).enabled),
      false,
      "master mute must persist independently of the ambient music toggle",
    );
    audioPassed++;
    console.log("PASS shared audio · gesture unlock, opt-in ambient, volume, stop and persisted mute");
  } catch (error) {
    failures++;
    console.error(`FAIL shared audio: ${error.message}`);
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

} finally {
  await browser.close();
}

console.log(`Mobile layout checks: ${passed} passed across ${playerCounts.length} player counts and ${viewports.length} phone viewports. Shared audio regression checks: ${audioPassed} passed. Avatar upload validation checks: ${avatarPassed} passed. Shared celebration checks: ${celebrationPassed} passed.`);
if (failures) process.exit(1);