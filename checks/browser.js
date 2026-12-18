import { chromium } from "playwright-core";
import { run, origin } from "./harness.js";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import JSZip from "jszip";
const server = await run();
let browser;
try {
  browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || "chrome",
    headless: true,
  });
  const errors = [];
  mkdirSync("checks/screens", { recursive: true });
  async function login(id, app) {
    const page = await browser.newPage({
      viewport: { width: 1366, height: 920 },
    });
    page.setDefaultTimeout(15000);
    page.on("pageerror", (e) => {
      console.error(e);
      errors.push(e);
    });
    await page.goto(origin + "/");
    await page.screenshot({
      path: "checks/screens/home.png",
      fullPage: true,
      animations: "disabled",
    });
    if (app === "teamflow") {
      await page.click("#theme");
      await page.waitForSelector('html[data-theme="dark"]');
      await page.locator("header summary").click();
      await page.waitForSelector(".menu");
      assert.equal(await page.locator(".menu a").count(), 3);
      await page.keyboard.press("Escape");
      await page.screenshot({
        path: "checks/screens/dark-home.png",
        animations: "disabled",
      });
      await page.click("#theme");
      await page.waitForSelector('html[data-theme="light"]');
      await page.locator("[data-project=doclens]").click();
      assert.equal(
        await page.locator(".screen .line a").getAttribute("href"),
        "/doclens/",
      );
      await page.click(".collection-title a");
      await page.locator(".example button").first().click();
      await page.locator(".example button").first().click();
      assert.match(await page.innerText(".example"), /已通过/);
      await page.locator("[data-demo]").nth(1).click();
      await page.locator(".example button").first().click();
      assert.match(await page.innerText(".example"), /15:30/);
      await page.locator("[data-demo]").last().click();
      await page.locator(".map button").press("ArrowRight");
      await page.locator("[data-slug=teamflow]").click();
      await page.waitForSelector(".reading .real");
    }
    await page.goto(origin + "/" + app + "/");
    if (app === "teamflow")
      await page.screenshot({
        path: "checks/screens/login.png",
        animations: "disabled",
      });
    await page.selectOption("select", id);
    await page.fill("[name=password]", "local-test");
    await page.locator("button").click();
    await page.waitForSelector("header");
    return page;
  }
  const a = await login("101", "teamflow");
  await a.waitForSelector(".record:not(.muted)");
  await a.getByText(/林青 · 成员/).waitFor();
  await a.waitForTimeout(1400);
  await a.screenshot({
    animations: "disabled",
    path: "checks/screens/teamflow.png",
  });
  await a.locator(".metric").first().click();
  await a.waitForSelector("button.record .PENDING");
  assert.equal(
    await a.locator("button.record").count(),
    await a.locator("button.record .PENDING").count(),
  );
  await a.locator("nav button").first().click();
  await a.waitForSelector(".metric");
  await a.getByText("新建申请").click();
  for (const [i, v] of ["活动", "大厅", "2099-01-01", "布置"].entries())
    await a.locator("dialog input,dialog textarea").nth(i).fill(v);
  await a.getByText("保存草稿").click();
  await a.getByRole("button", { name: "提交" }).waitFor();
  a.once("dialog", (d) => d.accept());
  await a.getByRole("button", { name: "提交" }).click();
  await a.locator("dialog").waitFor({ state: "hidden" });
  await a.goto(origin + "/doclens/");

  await a.waitForSelector(".ask button:enabled");
  await a.screenshot({
    animations: "disabled",
    path: "checks/screens/library.png",
  });
  await a.locator(".intro button").first().click();
  await a.waitForSelector("button.source");
  await a.screenshot({
    animations: "disabled",
    path: "checks/screens/doclens.png",
  });
  await a.click("button.source");
  await a.waitForSelector("mark");
  await a.keyboard.press("Escape");
  const blank = await browser.newPage();
  await blank.setContent("<p>Orientation handbook registration</p>");
  const pdf = await blank.pdf();
  await blank.close();
  const zip = new JSZip();
  zip.file(
    "word/document.xml",
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>资料核对演示</w:t></w:r></w:p></w:body></w:document>',
  );
  await a.setInputFiles("#upload", [
    {
      name: "资料.docx",
      mimeType:
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      buffer: await zip.generateAsync({ type: "nodebuffer" }),
    },
    { name: "program.pdf", mimeType: "application/pdf", buffer: pdf },
  ]);
  await a.waitForFunction(
    () =>
      document.querySelectorAll("#files small").length === 3 &&
      [...document.querySelectorAll("#files small")].every(
        (s) => s.textContent === "可检索",
      ),
  );
  await a.getByText("资料.docx").click();
  await a
    .locator("dialog pre")
    .getByText("资料核对演示")
    .or(a.locator("dialog pre").filter({ hasText: "资料核对演示" }))
    .first()
    .waitFor();
  await a.keyboard.press("Escape");
  await a.getByText("program.pdf").click();
  await a.locator("dialog pre").filter({ hasText: "Orientation" }).waitFor();
  await a.goto(origin + "/boardroom/?id=1");
  await a.getByText(/已同步/).waitFor();
  await a.screenshot({
    animations: "disabled",
    path: "checks/screens/boardroom.png",
  });
  const b = await login("102", "boardroom");
  await b.screenshot({
    animations: "disabled",
    path: "checks/screens/boards.png",
  });
  await b.click("#cards a");
  await b.getByText(/已同步/).waitFor();
  await a.click('[data-tool="note"]');
  await a.click("canvas", { position: { x: 520, y: 200 } });
  await b.waitForFunction(
    () => document.querySelector("#shapes").options.length === 10,
  );
  await b.click('[data-tool="rect"]');
  await b.click("canvas", { position: { x: 650, y: 500 } });
  await a.waitForFunction(
    () => document.querySelector("#shapes").options.length === 11,
  );
  await a.click("#undo");
  await b.waitForFunction(
    () => document.querySelector("#shapes").options.length === 10,
  );
  for (const path of [
    "/",
    "/projects",
    "/teamflow/",
    "/doclens/",
    "/boardroom/?id=1",
  ]) {
    await a.setViewportSize({ width: 360, height: 800 });
    await a.goto(origin + path);
    await a.waitForTimeout(1200);
    if (path === "/doclens/") {
      await a.click("#manage");
      await a.waitForSelector(".drop");
      await a.click("#manage");
      await a.locator(".drop").waitFor({ state: "hidden" });
    }
    await a.screenshot({
      path: "checks/screens/small-" + (path.split("/")[1] || "home") + ".png",
    });
    assert(
      await a.evaluate(() => document.documentElement.scrollWidth <= 360),
      path,
    );
  }
  for (const path of [
    "/projects/teamflow",
    "/projects/doclens",
    "/projects/boardroom",
    "/about",
    "/blog",
    "/blog/approval",
    "/projects?tag=Vue%203",
  ]) {
    await a.goto(origin + path);
    await a.waitForSelector("main h1");
    assert(
      await a.evaluate(() => document.documentElement.scrollWidth <= 360),
      path,
    );
  }
  assert.equal(await a.locator(".cards article").count(), 1);
  assert.equal(errors.length, 0);
  console.log("Browser checks passed");
} finally {
  await browser?.close();
  server.kill();
}
