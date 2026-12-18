import { DatabaseSync } from "node:sqlite";
import { randomBytes, scryptSync } from "node:crypto";
import { mkdirSync, writeFileSync, existsSync } from "node:fs";
if (existsSync(".env")) process.loadEnvFile(".env");
const dir = process.env.DATA_DIR || "data";
mkdirSync(dir, { recursive: true });
export const db = new DatabaseSync(dir + "/open.db");
export const sql = (q, ...a) => db.prepare(q).run(...a),
  one = (q, ...a) => db.prepare(q).get(...a),
  all = (q, ...a) => db.prepare(q).all(...a);
export function tx(fn) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const out = fn();
    db.exec("COMMIT");
    return out;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
export function check(
  ok,
  status = 422,
  message = "请检查输入内容",
  code = "INVALID_INPUT",
) {
  if (!ok) throw Object.assign(new Error(message), { status, code });
}
export const str = (s, n = 100) => {
  check(typeof s === "string" && s.trim() && s.length <= n);
  return s.trim();
};
export const today = (offset = 0) =>
  new Date(Date.now() + 28800000 + 86400000 * offset)
    .toISOString()
    .slice(0, 10);
export const token = () => randomBytes(24).toString("hex");
db.exec(`PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS users(id integer primary key,name text,salt text,hash text);
CREATE TABLE IF NOT EXISTS sessions(key text primary key,uid integer,csrf text,expires integer);
CREATE TABLE IF NOT EXISTS members(tid integer,uid integer,role text,active integer default 1,version integer default 0,primary key(tid,uid));
CREATE TABLE IF NOT EXISTS requests(id integer primary key,tid integer,uid integer,title text,venue text,eventDate text,purpose text,status text default 'DRAFT',version integer default 0,created text);
CREATE INDEX IF NOT EXISTS inbox ON requests(tid,status,id);
CREATE INDEX IF NOT EXISTS mine ON requests(tid,uid,id);
CREATE TABLE IF NOT EXISTS audit(rid integer,version integer,uid integer,action text,comment text,time text,trace text,primary key(rid,version));
CREATE TABLE IF NOT EXISTS receipts(tid integer,uid integer,key text,hash text,result text,primary key(tid,uid,key));
CREATE TABLE IF NOT EXISTS libs(id integer primary key,uid integer,title text);
CREATE TABLE IF NOT EXISTS docs(id integer primary key autoincrement,lid integer,title text,body text,state text,raw blob);
CREATE TABLE IF NOT EXISTS boards(id integer primary key,title text,seq integer default 0,state blob,updated integer);
CREATE TABLE IF NOT EXISTS access(bid integer,uid integer,role text,primary key(bid,uid));
CREATE TABLE IF NOT EXISTS ops(bid integer,op text,seq integer,uid integer,delta blob,primary key(bid,op));
CREATE TABLE IF NOT EXISTS history(id integer primary key,bid integer,title text,seq integer,state blob,time text);`);
if (!one("select id from users"))
  tx(() => {
    const password = process.env.SEED_PASSWORD || token().slice(0, 14);
    if (password.length < 8 || password.length > 256)
      throw Error("SEED_PASSWORD 需要 8 至 256 个字符");
    if (!process.env.SEED_PASSWORD)
      writeFileSync(dir + "/password.txt", password, { mode: 0o600 });
    ["林青", "许澄", "周言", "顾南", "唐禾"].forEach((name, i) => {
      let salt = token();
      sql(
        "insert into users values(?,?,?,?)",
        101 + i,
        name,
        salt,
        scryptSync(password, salt, 64).toString("hex"),
      );
    });
    for (const [tid, uid, role] of [
      [11, 101, "MEMBER"],
      [11, 102, "REVIEWER"],
      [11, 103, "REVIEWER"],
      [11, 104, "ADMIN"],
      [22, 104, "ADMIN"],
      [22, 101, "REVIEWER"],
      [22, 105, "MEMBER"],
    ])
      sql("insert into members(tid,uid,role) values(?,?,?)", tid, uid, role);
    for (let i = 0; i < 14; i++) {
      let tid = i % 2 ? 22 : 11,
        uid = i % 2 ? 105 : 101,
        id = 501 + i,
        status = [
          "PENDING",
          "PENDING",
          "APPROVED",
          "REJECTED",
          "PENDING",
          "WITHDRAWN",
          "DRAFT",
          "DRAFT",
          "APPROVED",
          "APPROVED",
          "REJECTED",
          "WITHDRAWN",
          "PENDING",
          "PENDING",
        ][i],
        v = status === "DRAFT" ? 0 : status === "PENDING" ? 1 : 2,
        date = today(-6 + Math.floor(i / 2));
      sql(
        "insert into requests values(?,?,?,?,?,?,?,?,?,?)",
        id,
        tid,
        uid,
        [
          "开放日大厅布置",
          "新生交流会",
          "志愿者培训",
          "摄影作品展",
          "阅读分享会",
          "社团招新",
          "公益市集",
        ][Math.floor(i / 2)],
        ["中央大厅", "多功能厅", "图书馆", "明理楼"][Math.floor(i / 2) % 4],
        today(7 + i),
        "安排活动场地及现场志愿者服务。",
        status,
        v,
        date,
      );
      for (let j = 0; j <= v; j++)
        sql(
          "insert into audit values(?,?,?,?,?,?,?)",
          id,
          j,
          j === 2 && status !== "WITHDRAWN" ? (tid === 11 ? 102 : 101) : uid,
          [
            "CREATE",
            "SUBMIT",
            { APPROVED: "APPROVE", REJECTED: "REJECT", WITHDRAWN: "WITHDRAW" }[
              status
            ],
          ][j],
          j === 2 && status === "REJECTED" ? "请补充人数" : "",
          date + " 10:0" + j,
          "seed",
        );
    }
    sql("insert into libs values(1,101,'星桥开放日'),(2,105,'远山协会')");
    sql(
      "insert into docs(lid,title,state,body) values(1,'志愿者手册.md','READY',?),(2,'内部说明.md','READY',?)",
      `S01 志愿者报到
志愿者从 08:20 开始报到。签到地点为东门服务台，先领取胸牌，再前往分工区域。

S02 访客入场
访客从 09:00 开始进入展区。当天最后入场时间为 15:30，已入场访客可继续参观至 16:30。

S03 无障碍路线
轮椅使用者请走南门缓坡通道。服务台提供大字版地图，同行人员可一同通行。

S04 失物招领
水杯、雨伞等遗失物品统一送至图书馆一层咨询台。认领时请描述外观和遗失的大致时间。

S05 雨天调整
如遇降雨，室外讲座移至明理楼二层报告厅，原定开始时间保持不变。其他室内活动不受影响。

S06 物资归还
志愿者应在 17:10 前将胸牌、对讲机和标识牌归还到物资点。损坏的设备请单独登记。`,
      "B01 物资管理\n远山协会内部物资柜的编号是 YS-8907。物资点设在西楼二层，值班成员于 07:40 签到。",
    );
    sql(
      "insert into boards values(1,'开放日 · 动线规划',0,null,?)",
      Date.now(),
    );
    sql(
      "insert into access values(1,101,'OWNER'),(1,102,'EDITOR'),(1,103,'VIEWER')",
    );
  });
