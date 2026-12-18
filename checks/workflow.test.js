import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { setTimeout as wait } from "node:timers/promises";
import WebSocket from "ws";
import * as Y from "yjs";
import { run, origin } from "./harness.js";
async function login(username) {
  let cookie = "",
    csrf = "";
  async function call(
    path,
    body,
    status = 200,
    key = crypto.randomUUID(),
    method = body ? "POST" : "GET",
  ) {
    const form = body instanceof FormData;
    const r = await fetch(origin + "/api/v1" + path, {
      method,
      headers: {
        origin,
        cookie,
        "X-CSRF-Token": csrf,
        "Idempotency-Key": key,
        ...(form ? {} : { "Content-Type": "application/json" }),
      },
      body: form ? body : body ? JSON.stringify(body) : undefined,
    });
    cookie = r.headers.get("set-cookie")?.split(";")[0] || cookie;
    const j = await r.json();
    assert.equal(r.status, status, path + JSON.stringify(j).slice(0, 250));
    return j;
  }
  csrf = (await call("/auth/csrf")).csrf;
  csrf = (await call("/auth/login", { username, password: "local-test" })).csrf;
  call.socket = async () => {
    const ws = new WebSocket(
      origin.replace("http", "ws") + "/ws?id=1&uid=" + username,
      { headers: { cookie, origin } },
    );
    ws.read = async () => JSON.parse((await once(ws, "message"))[0]);
    ws.sync = await ws.read();
    return ws;
  };
  return call;
}
test("本地端到端数据流", { timeout: 30000 }, async (t) => {
  let server = await run();
  t.after(() => server.kill());
  const a = await login(101),
    b = await login(102),
    c = await login(103),
    admin = await login(104);
  await t.test("多租户、版本竞争、幂等、审计与末位管理员", async () => {
    const prefix = "/tenants/11/",
      p = prefix + "requests",
      d = p + "/501/decision",
      body = { decision: "APPROVE", expectedVersion: 1 },
      key = crypto.randomUUID();
    await b("/tenants/22/requests", null, 404);
    await a(p + "?scope=inbox", null, 403);
    await a(d, body, 403);
    await a(prefix + "summary");
    await a(p + "/501");
    const r = await b(d, body, 200, key);
    assert.deepEqual(await b(d, body, 200, key), r);
    await c(d, body, 409);
    await b(d, { ...body, comment: "重复" }, 409, key);
    assert.equal((await a(p + "/501/audit")).items.length, 3);
    await admin(
      prefix + "members/104",
      { role: "MEMBER", active: 1, expectedVersion: 0 },
      409,
      undefined,
      "PATCH",
    );
    const f = {
      title: "新申请",
      purpose: "测试",
      venue: "大厅",
      eventDate: "2099-01-01",
    };
    const draft = await a(p, f, 201),
      path = p + "/" + draft.id;
    await b(path, null, 404);
    await a(path, { ...f, expectedVersion: 0 }, 200, undefined, "PATCH");
    await a(path + "/submit", { expectedVersion: 1 });
    await b(
      path + "/decision",
      { decision: "REJECT", expectedVersion: 2 },
      422,
    );
    await a(path + "/withdraw", { expectedVersion: 2 });
  });
  await t.test("知识库隔离、命中、拒答、上传与删除", async () => {
    const p = "/libraries/1";
    await b(p + "/files/1", null, 404);
    assert.match(
      (await a(p + "/ask", { question: "下午最迟几点能入场" })).sources[0].text,
      /S02.*15:30/s,
    );
    assert.equal(
      (await a(p + "/ask", { question: "午餐多少钱" })).sources.length,
      0,
    );
    const f = new FormData();
    f.append("file", new Blob(["寒假活动安排"]), "hello.md");
    const file = p + "/files/" + (await a(p + "/files", f, 202)).id;
    for (let n = 0; n < 40 && (await a(file)).state !== "READY"; n++)
      await wait(80);
    assert.equal((await a(file)).body, "寒假活动安排");
    await a(file, {}, 200, undefined, "DELETE");
    await a(file, null, 404);
  });
  await t.test("白板授权、广播、去重、重启补发与另存", async () => {
    const x = await a.socket(),
      y = await b.socket(),
      z = await c.socket(),
      doc = new Y.Doc();
    Y.applyUpdate(doc, Buffer.from(x.sync.data, "base64"));
    let msg;
    doc.on(
      "update",
      (u) =>
        (msg = JSON.stringify({
          type: "update",
          op: crypto.randomUUID(),
          data: Buffer.from(u).toString("base64"),
        })),
    );
    const map = doc.getMap("shapes");
    map.set("s0", { ...map.get("s0"), x: 222 });
    z.send(msg);
    assert.equal((await z.read()).type, "error");
    const next = y.read();
    x.send(msg);
    assert.equal((await x.read()).seq, 1);
    assert.equal((await next).seq, 1);
    x.send(msg);
    assert.equal((await x.read()).seq, 1);
    x.close();
    y.close();
    await a("/boards/1/history", { title: "版本一" });
    await a("/boards/1/history/1/copy", { title: "副本" });
    server.kill();
    await once(server, "exit");
    server = await run();
    const w = await a.socket();
    assert.equal(w.sync.seq, 1);
    w.send(msg);
    assert.equal((await w.read()).seq, 1);
    w.close();
  });
});
