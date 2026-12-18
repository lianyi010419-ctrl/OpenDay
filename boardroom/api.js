import * as Y from "yjs";
import { WebSocketServer } from "ws";
import { one, all, sql, tx, check, str } from "../db.js";
const access = (id, u) =>
  one("select role from access where bid=? and uid=?", id, u)?.role;
const state = (d) => Buffer.from(Y.encodeStateAsUpdate(d));
const b64 = (data) => Buffer.from(data).toString("base64");
function seed() {
  const d = new Y.Doc(),
    map = d.getMap("shapes");
  for (const [i, [x, y, text, color, type, w, h]] of [
    [50, 95, "东门", "#dceaff"],
    [245, 135, "", "#294bb0", "arrow", 76, 0],
    [340, 95, "签到台", "#ffeba8", "note"],
    [535, 135, "", "#294bb0", "arrow", 76, 0],
    [630, 95, "主展区", "#d4f4e3"],
    [50, 300, "南门", "#dceaff"],
    [340, 300, "志愿者服务台", "#ffeba8", "note"],
    [630, 300, "休息区", "#eadfff"],
  ].entries())
    map.set("s" + i, {
      x,
      y,
      text,
      color,
      type: type || "rect",
      w: w ?? 170,
      h: h ?? 80,
    });
  return state(d);
}
function merge(original, delta) {
  const d = new Y.Doc(),
    map = d.getMap("shapes");
  Y.applyUpdate(d, original);
  Y.applyUpdate(d, delta);
  check(
    map.size <= 500 &&
      d.share.size === 1 &&
      !d.store.pendingStructs &&
      !d.store.pendingDs,
  );
  for (const [k, s] of map) {
    check(
      /^[\w-]{1,50}$/.test(k) &&
        s &&
        Object.keys(s).sort().join() === "color,h,text,type,w,x,y" &&
        ["rect", "arrow", "note"].includes(s.type) &&
        typeof s.text === "string" &&
        s.text.length <= 160 &&
        /^#[\da-f]{6}$/i.test(s.color) &&
        [s.x, s.y, s.w, s.h].every(
          (n) => Number.isFinite(n) && Math.abs(n) < 100000,
        ),
    );
  }
  const buf = state(d);
  check(buf.length < 5000000);
  return buf;
}
export default function boards(api, server, session, valid) {
  sql("update boards set state=? where state is null", seed());
  const wss = new WebSocketServer({ server, path: "/ws", maxPayload: 128000 });
  function allowed(ws) {
    const u = session(ws.req)?.uid,
      role = u === ws.uid && access(ws.bid, u);
    if (!role) ws.close(4003);
    return role;
  }
  function send(ws, obj) {
    if (ws.readyState === 1) ws.send(JSON.stringify(obj));
  }
  function broadcast(id, msg, except) {
    for (const ws of wss.clients)
      if (ws.bid === id && ws !== except && allowed(ws)) send(ws, msg);
  }
  api.get("/boards", (req, res) =>
    res.json({
      items: all(
        "select id,title,role,seq,updated from boards join access on bid=id where uid=? order by updated desc",
        req.uid,
      ),
    }),
  );
  function create(uid, title, buf) {
    return tx(() => {
      const id = sql(
        "insert into boards(title,state,updated) values(?,?,?)",
        str(title),
        buf,
        Date.now(),
      ).lastInsertRowid;
      sql("insert into access values(?,?,'OWNER')", id, uid);
      return { id };
    });
  }
  api.post("/boards", (req, res) =>
    res.status(201).json(create(req.uid, req.body.title, state(new Y.Doc()))),
  );
  api.use("/boards/:id", (req, res, next) => {
    req.bid = +req.params.id;
    check(access(req.bid, req.uid) === "OWNER", 403, "仅房主可操作");
    next();
  });
  api.get("/boards/:id/members", (req, res) =>
    res.json({
      items: all(
        "select id,name,role from users left join access on uid=id and bid=? order by id",
        req.bid,
      ),
    }),
  );
  api.patch("/boards/:id/members", (req, res) => {
    const { uid, role } = req.body;
    check(
      Number.isInteger(uid) &&
        uid !== req.uid &&
        one("select id from users where id=?", uid) &&
        ["EDITOR", "VIEWER", "NONE"].includes(role),
    );
    if (role === "NONE")
      sql("delete from access where bid=? and uid=?", req.bid, uid);
    else sql("insert or replace into access values(?,?,?)", req.bid, uid, role);
    for (const ws of wss.clients)
      if (ws.bid === req.bid && ws.uid === uid) ws.close(4003);
    res.json({ ok: true });
  });
  api.get("/boards/:id/history", (req, res) =>
    res.json({
      items: all(
        "select id,title,seq,time from history where bid=? order by id desc",
        req.bid,
      ),
    }),
  );
  api.post("/boards/:id/history", (req, res) => {
    sql(
      "insert into history(title,bid,seq,state,time) select ?,id,seq,state,datetime('now','+8 hours') from boards where id=?",
      str(req.body.title),
      req.bid,
    );
    res.json({ ok: true });
  });
  api.post("/boards/:id/history/:hid/copy", (req, res) => {
    const h = one(
      "select * from history where bid=? and id=?",
      req.bid,
      req.params.hid,
    );
    check(h, 404, "版本不存在");
    res.json(create(req.uid, req.body.title, h.state));
  });
  wss.on("connection", (ws, req) => {
    const params = new URL(req.url, "http://localhost").searchParams;
    ws.req = req;
    ws.uid = session(req)?.uid;
    ws.bid = Number(params.get("id"));
    if (
      !valid(req) ||
      !ws.uid ||
      String(ws.uid) !== params.get("uid") ||
      !allowed(ws)
    )
      return ws.close(4003);
    const id = ws.bid,
      u = ws.uid,
      name = one("select name from users where id=?", u).name;
    const b = one("select seq,state from boards where id=?", id);
    send(ws, {
      type: "sync",
      role: access(id, u),
      seq: b.seq,
      data: b64(b.state),
    });
    let last = 0;
    ws.on("message", (raw) => {
      try {
        const role = allowed(ws);
        if (!role) return;
        const m = JSON.parse(raw.toString());
        if (m.type === "cursor") {
          if (
            Date.now() - last > 45 &&
            Number.isFinite(m.x) &&
            Number.isFinite(m.y)
          ) {
            last = Date.now();
            broadcast(id, { type: "cursor", name, x: m.x, y: m.y }, ws);
          }
          return;
        }
        check(
          role !== "VIEWER" &&
            m.type === "update" &&
            /^[a-f0-9-]{36}$/.test(m.op) &&
            typeof m.data === "string",
        );
        const delta = Buffer.from(m.data, "base64");
        const prev = one("select * from ops where bid=? and op=?", id, m.op);
        if (prev) {
          check(prev.uid === u && delta.equals(prev.delta));
          return send(ws, { type: "ack", seq: prev.seq, op: m.op });
        }
        const seq = tx(() => {
          const row = one("select seq,state from boards where id=?", id),
            seq = row.seq + 1;
          sql(
            "update boards set state=?,seq=?,updated=? where id=?",
            merge(row.state, delta),
            seq,
            Date.now(),
            id,
          );
          sql("insert into ops values(?,?,?,?,?)", id, m.op, seq, u, delta);
          return seq;
        });
        send(ws, { type: "ack", seq, op: m.op });
        broadcast(id, { type: "update", seq, data: b64(delta) }, ws);
      } catch {
        send(ws, { type: "error" });
        ws.close(4002);
      }
    });
    ws.on("error", () => {});
  });
}
