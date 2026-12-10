import { chromium } from "playwright";
import assert from "node:assert/strict";

const baseURL = process.env.BASE_URL ?? "http://127.0.0.1:3000";
const supabaseURL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321";
const storageKey = `sb-${new URL(supabaseURL).hostname.split(".")[0]}-auth-token`;
const user = {
  id: "00000000-0000-4000-8000-000000000001",
  aud: "authenticated",
  role: "authenticated",
  email: "lobby-responsive@example.com",
  app_metadata: { provider: "anonymous", providers: ["anonymous"] },
  user_metadata: {},
  created_at: new Date().toISOString(),
};
const session = {
  access_token: "lobby-playwright-token",
  token_type: "bearer",
  expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  refresh_token: "lobby-playwright-refresh",
  user,
};
const viewports = [
  { width: 375, height: 667, name: "small mobile" },
  { width: 390, height: 844, name: "iPhone portrait" },
  { width: 430, height: 932, name: "large mobile" },
  { width: 1024, height: 768, name: "small desktop" },
  { width: 1440, height: 900, name: "desktop" },
];
const browser = await chromium.launch({ headless: true });
let passed = 0;
try {
  for (const viewport of viewports) {
    const page = await browser.newPage({
      viewport: { width: viewport.width, height: viewport.height },
      deviceScaleFactor: 1,
      isMobile: viewport.width < 600,
      hasTouch: viewport.width < 600,
    });
    try {
      await page.addInitScript(({ storageKey, session }) => {
        localStorage.setItem(storageKey, JSON.stringify(session));
      }, { storageKey, session });
      await page.route(new URL(supabaseURL).origin + "/**", async route => {
        const url = route.request().url();
        if (url.includes("/auth/v1/user")) {
          return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(user) });
        }
        if (url.includes("/rest/v1/rpc/karden_my_profile")) {
          return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ displayName: "Preview Member", avatar: "character-01" }) });
        }
        if (url.includes("/rest/v1/rpc/karden_room_invites")) {
          return route.fulfill({ status: 200, contentType: "application/json", body: "[]" });
        }
        if (url.includes("/rest/v1/rpc/")) {
          return route.fulfill({ status: 200, contentType: "application/json", body: "null" });
        }
        return route.abort();
      });
      await page.goto(baseURL, { waitUntil: "domcontentloaded" });
      await page.locator(".lobby-shell").waitFor({ state: "visible" });
      await page.locator(".lobby-main-grid .lobby-image-tile").first().waitFor({ state: "visible" });

      const layout = await page.evaluate(() => {
        const box = selector => {
          const el = document.querySelector(selector);
          if (!el) return null;
          const r = el.getBoundingClientRect();
          return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
        };
        const tiles = [...document.querySelectorAll(".karden-feature, .lobby-main-grid .lobby-image-tile, .lobby-mini-grid .lobby-image-tile")];
        return {
          clientWidth: document.documentElement.clientWidth,
          scrollWidth: document.documentElement.scrollWidth,
          shell: box(".lobby-shell"),
          hero: box(".lobby-hero"),
          header: box(".lobby-header"),
          audio: box(".lobby-audio-pill"),
          profile: box(".lobby-header .karden-avatar"),
          mainTileCount: document.querySelectorAll(".lobby-main-grid .lobby-image-tile").length,
          miniTileCount: document.querySelectorAll(".lobby-mini-grid .lobby-image-tile").length,
          totalTileCount: tiles.length,
          audioLabel: document.querySelector(".lobby-audio-pill")?.textContent?.trim(),
        };
      });
      assert.equal(layout.scrollWidth, layout.clientWidth, viewport.name + ": horizontal page overflow");
      assert.ok(layout.shell && layout.shell.left >= 0 && layout.shell.right <= viewport.width + 1, viewport.name + ": lobby shell escapes viewport");
      assert.ok(layout.hero && layout.hero.left >= 0 && layout.hero.right <= viewport.width + 1, viewport.name + ": hero escapes viewport");
      assert.ok(layout.audio && layout.audio.width > 70, viewport.name + ": visible sound control missing or collapsed");
      assert.ok(layout.profile && layout.profile.width > 24, viewport.name + ": profile control missing");
      assert.ok(layout.audio.right <= layout.profile.left + 1, viewport.name + ": sound and profile controls overlap");
      assert.equal(layout.mainTileCount, 3, viewport.name + ": expected three main game tiles");
      assert.equal(layout.miniTileCount, 5, viewport.name + ": expected five mini-game tiles");
      assert.equal(layout.totalTileCount, 9, viewport.name + ": expected nine game tiles including featured KARDEN");
      assert.equal(layout.audioLabel, "SOUND ON", viewport.name + ": audio state label not visible");
      
      await page.getByRole("button", { name: "Audio settings" }).click();
      await page.getByRole("region", { name: "Audio settings" }).waitFor({ state: "visible" });
      await page.getByRole("button", { name: "Close" }).click();
      await page.locator(".lobby-audio-pill").click();
      assert.equal((await page.locator(".lobby-audio-pill").innerText()).trim(), "SOUND OFF", viewport.name + ": sound toggle did not update");
      await page.locator(".lobby-audio-pill").click();
      assert.equal((await page.locator(".lobby-audio-pill").innerText()).trim(), "SOUND ON", viewport.name + ": sound toggle did not restore");
      
      await page.emulateMedia({ reducedMotion: "reduce" });
      const reduced = await page.locator(".hero-cards span").first().evaluate(el => getComputedStyle(el).animationName);
      assert.equal(reduced, "none", viewport.name + ": reduced-motion did not disable the 3D card animation");
      passed++;
      console.log("PASS lobby responsive · " + viewport.name + " (" + viewport.width + "×" + viewport.height + ")");
    } catch (error) {
      await page.screenshot({ path: "/tmp/karden-lobby-responsive-" + viewport.name.replace(/[^a-z]+/gi, "-") + ".png", fullPage: true }).catch(() => {});
      throw error;
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
}
console.log("Lobby responsive checks: " + passed + "/" + viewports.length + " viewports passed.");
