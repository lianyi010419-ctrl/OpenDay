import { chromium } from "playwright-core";
import { run, origin } from "./harness.js";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
const srv = await run();
let browser;
try {
  browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || "chrome",
  });
  mkdirSync("checks/screens", { recursive: true });
  const p = await browser.newPage({
    viewport: { width: 1440, height: 980 },
    reducedMotion: "reduce",
  });
  p.setDefaultTimeout(9000);
  const shot = async (name) =>
    p.screenshot({ path: "checks/screens/" + name + ".png" });
  await p.goto(origin);
  await shot("desktop");
  await p.click("#theme");
  await shot("light");
  await p.click("summary");
  await p.click("details a");
  await shot("login");
  await p.goBack();
  await p.click("#theme");
  await p.setViewportSize({ width: 375, height: 840 });
  for (const path of [
    "/",
    "/projects",
    "/projects/teamflow",
    "/about",
    "/blog/approval",
    "/teamflow/",
    "/doclens/",
    "/boardroom/",
  ]) {
    await p.goto(origin + path);
    if (path === "/") await shot("mobile");
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      path,
    );
  }
  console.log("Portfolio and login layout passed");
} finally {
  await browser?.close();
  srv.kill();
}
