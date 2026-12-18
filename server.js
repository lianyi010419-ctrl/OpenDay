import express from "express";
import { execFile } from "node:child_process";
import { createServer } from "node:http";
import { scryptSync, timingSafeEqual } from "node:crypto";
import { one, all, sql, check, token } from "./db.js";
import team from "./teamflow/api.js";
import docs from "./doclens/api.js";
import boards from "./boardroom/api.js";
import portfolio from "./portfolio-web/pages.js";
const app = express(),
  server = createServer(app),
  api = express.Router();
const sid = (req) =>
  req.headers.cookie?.match(/(?:^|; *)od=([a-f0-9]+)/)?.[1] || "";
function session(req) {
  const s = one(
    "select * from sessions where key=? and expires>?",
    sid(req),
    Date.now(),
  );
  if (s)
    sql(
      "update sessions set expires=? where key=?",
      Date.now() + 1800000,
      s.key,
    );
  return s;
}
function create(req, res, uid = null) {
  let key = token(),
    csrf = token();
  sql("delete from sessions where key=? or expires<=?", sid(req), Date.now());
  sql(
    "insert into sessions values(?,?,?,?)",
    key,
    uid,
    csrf,
    Date.now() + 1800000,
  );
  res.cookie("od", key, {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.ORIGIN?.startsWith("https:"),
  });
  return { csrf };
}
const host = process.env.HOST || "127.0.0.1",
  port = Number(process.env.PORT || 3000);
if (host !== "127.0.0.1" && !process.env.ORIGIN)
  throw Error("指定 ORIGIN 后方可对外监听");
const valid = (req) =>
  process.env.ORIGIN
    ? req.headers.origin === process.env.ORIGIN
    : ["http://localhost:" + port, "http://127.0.0.1:" + port].includes(
        req.headers.origin,
      );
app.use((req, res, next) => {
  req.trace = token().slice(0, 16);
  res.set({
    "X-Request-Id": req.trace,
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "same-origin",
  });
  next();
});
app.get("/health", (_, res) => res.json(one("select 1 ok")));
app.use("/api/v1", api);
api.use(express.json(), (req, res, next) => {
  res.set("Cache-Control", "no-store");
  req.s = session(req);
  req.uid = req.s?.uid;
  if (req.method !== "GET")
    check(
      valid(req) && req.s && req.get("X-CSRF-Token") === req.s.csrf,
      403,
      "请刷新后重试",
      "CSRF",
    );
  next();
});
api.get("/auth/csrf", (req, res) =>
  res.json({ csrf: req.s?.csrf || create(req, res).csrf }),
);
const attempts = new Map();
api.post("/auth/login", (req, res) => {
  const k = req.ip,
    a = (attempts.get(k) || []).filter((t) => t > Date.now() - 60000);
  check(a.length < 15, 429, "尝试过多，稍后再试");
  attempts.set(k, [...a, Date.now()]);
  const u = one("select * from users where id=?", String(req.body.username));
  const digest = scryptSync(
    String(req.body.password).slice(0, 256),
    u?.salt || "invalid",
    64,
  );
  check(
    u && timingSafeEqual(Buffer.from(u.hash, "hex"), digest),
    401,
    "账号或密码错误",
    "AUTH_REQUIRED",
  );
  attempts.delete(k);
  res.json(create(req, res, u.id));
});
api.use((req, res, next) => {
  check(req.uid, 401, "请登录", "AUTH_REQUIRED");
  next();
});
api.post("/auth/logout", (req, res) => {
  sql("delete from sessions where key=?", sid(req));
  res.clearCookie("od").json({ ok: true });
});
api.get("/me", (req, res) =>
  res.json({
    ...one("select id,name from users where id=?", req.uid),
    memberships: all(
      "select tid,role from members where uid=? and active=1",
      req.uid,
    ),
  }),
);
api.use("/tenants/:tid", team);
docs(api);
boards(api, server, session, valid);
api.use(() => check(false, 404, "接口不存在"));
app.use(express.static("public"));
for (const [path, dir] of [
  ["teamflow", "teamflow/web/dist"],
  ["doclens", "doclens/web"],
  ["boardroom", "boardroom/dist"],
]) {
  app.use(
    "/" + path,
    (req, res, next) => {
      res.set("Cache-Control", "no-store");
      if (!session(req)?.uid)
        return res.sendFile("login.html", { root: "public" });
      next();
    },
    express.static(dir),
  );
}
portfolio(app);
app.use((e, req, res, next) => {
  if (res.headersSent) return next(e);
  if (!e.status) console.error(req.trace, e.name, e.message);
  res
    .status(e.status || 500)
    .json({
      code: e.code || "ERROR",
      message:
        e.status === 400
          ? "请求格式不正确"
          : e.status
            ? e.message
            : "处理失败，请检查服务日志",
      requestId: req.trace,
    });
});
server.listen(port, host, () => {
  const url = process.env.ORIGIN || "http://127.0.0.1:" + port;
  console.log(
    "Open Day  " +
      url +
      "  初始密码见 " +
      (process.env.DATA_DIR || "data") +
      "/password.txt 或 SEED_PASSWORD",
  );
  if (
    process.argv.includes("--open") &&
    process.platform === "win32" &&
    host === "127.0.0.1" &&
    !process.env.ORIGIN
  )
    execFile("explorer.exe", [url], () => {});
});
