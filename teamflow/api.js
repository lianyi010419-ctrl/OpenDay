import { all, one, sql, tx, check, str, today } from "../db.js";
import { createHash } from "node:crypto";
const deny = (ok) => check(ok, 403, "无操作权限", "FORBIDDEN"),
  found = (x) => check(x, 404, "记录不存在", "NOT_FOUND"),
  conflict = (ok, msg = "版本已变化，请刷新核对") =>
    check(ok, 409, msg, "VERSION_CONFLICT");
const actions = (r, u, review) =>
  r.uid === u
    ? { DRAFT: ["edit", "submit"], PENDING: ["withdraw"], REJECTED: ["copy"] }[
        r.status
      ] || []
    : review && r.status === "PENDING"
      ? ["approve", "reject"]
      : [];
export default function team(req, res) {
  const t = +req.params.tid,
    u = req.uid,
    b = req.body || {},
    q = req.query,
    [_, kind, id, act] = req.path.split("/"),
    get = req.method === "GET";
  const data = tx(() => {
    const m = one(
      "select * from members where uid=? and tid=? and active=1",
      u,
      t,
    );
    found(m);
    const review = m.role !== "MEMBER",
      adm = m.role === "ADMIN";
    const visibility = review ? "(uid=? or status!='DRAFT')" : "uid=?";
    const load = () => {
      let r = one(
        "select *, (select name from users where id=uid) name from requests where tid=? and id=? and " +
          visibility,
        t,
        id,
        u,
      );
      found(r);
      return { ...r, allowedActions: actions(r, u, review) };
    };
    if (kind === "members") {
      deny(adm);
      if (get)
        return {
          items: all(
            "select m.*,name from members m join users on users.id=m.uid where tid=?",
            t,
          ),
        };
      check(req.method === "PATCH" && id);
      const row = one("select * from members where tid=? and uid=?", t, id);
      found(row);
      conflict(row.version === b.expectedVersion);
      check(
        ["MEMBER", "REVIEWER", "ADMIN"].includes(b.role) &&
          [0, 1].includes(b.active),
      );
      sql(
        "update members set role=?,active=?,version=version+1 where tid=? and uid=?",
        b.role,
        b.active,
        t,
        id,
      );
      conflict(
        one(
          "select 1 from members where tid=? and active=1 and role='ADMIN'",
          t,
        ),
        "必须保留至少一名有效管理员",
      );
      return { ok: true };
    }
    if (kind === "summary" && get) {
      const scope = review ? "status!='DRAFT'" : "uid=" + u;
      return {
        counts: all(
          "select status,count(*) n from requests where tid=? and " +
            scope +
            " group by status",
          t,
        ),
        days: all(
          "select substr(time,1,10) day,count(*) n from audit where action='SUBMIT' and time>=? and time<? and rid in(select id from requests where tid=? and " +
            scope +
            ") group by day",
          q.from || today(-6),
          q.to || today(1),
          t,
        ),
        today: today(),
      };
    }
    found(kind === "requests");
    if (get) {
      if (id) {
        let r = load();
        return act === "audit"
          ? {
              items: all(
                "select a.*,name from audit a join users on users.id=a.uid where rid=? order by version desc",
                id,
              ),
            }
          : r;
      }
      const scope = q.scope || "mine";
      if (scope !== "mine") deny(review);
      let limit = Math.min(100, Math.max(1, parseInt(q.limit) || 20));
      let items = all(
        `select r.*,name from requests r join users on users.id=r.uid where tid=? and ${scope === "mine" ? "uid=?" : scope === "inbox" ? "uid!=? and status='PENDING'" : visibility} and (?='' or status=?) and created>=? and created<=? and r.id<? order by r.id desc limit ?`,
        t,
        u,
        q.status || "",
        q.status || "",
        q.from || "",
        q.to || "9999",
        Number(q.cursor) || Number.MAX_SAFE_INTEGER,
        limit + 1,
      );
      return {
        items: items.slice(0, limit),
        nextCursor: items.length > limit ? items[limit - 1].id : null,
      };
    }
    const key = req.get("Idempotency-Key");
    check(/^[\da-f-]{36}$/i.test(key || ""));
    const hash = createHash("sha256")
      .update(req.method + req.path + JSON.stringify(b))
      .digest("hex");
    let r = id ? load() : null;
    if (act === "decision") deny(review && r.uid !== u);
    else if (id) deny(r.uid === u);
    let receipt = one(
      "select * from receipts where tid=? and uid=? and key=?",
      t,
      u,
      key,
    );
    if (receipt) {
      check(hash === receipt.hash, 409, "重复使用操作编号", "KEY_REUSED");
      return JSON.parse(receipt.result);
    }
    if (id) conflict(r.version === b.expectedVersion);
    let action = "CREATE",
      rid = id,
      version = 0,
      comment = b.comment || "";
    check(typeof comment === "string" && comment.length <= 500);
    if (!id || !act) {
      check(
        !id
          ? req.method === "POST"
          : req.method === "PATCH" && r.status === "DRAFT",
      );
      const fields = [
        str(b.title),
        str(b.venue),
        str(b.eventDate, 10),
        str(b.purpose, 2000),
      ];
      check(
        /^\d{4}-\d\d-\d\d$/.test(b.eventDate) &&
          isFinite(Date.parse(b.eventDate)) &&
          new Date(b.eventDate).toISOString().startsWith(b.eventDate) &&
          b.eventDate >= today(),
        422,
        "请选择今天或之后的日期",
      );
      if (id) {
        action = "EDIT";
        version = r.version + 1;
        sql(
          "update requests set title=?,venue=?,eventDate=?,purpose=?,version=? where tid=? and id=?",
          ...fields,
          version,
          t,
          id,
        );
      } else
        rid = sql(
          "insert into requests(tid,uid,title,venue,eventDate,purpose,created) values(?,?,?,?,?,?,?)",
          t,
          u,
          ...fields,
          today(),
        ).lastInsertRowid;
    } else {
      check(
        req.method === "POST" &&
          ["decision", "submit", "withdraw"].includes(act),
      );
      action = act === "decision" ? b.decision : act.toUpperCase();
      check(act !== "decision" || ["APPROVE", "REJECT"].includes(action));
      check(
        r.allowedActions.includes(action.toLowerCase()),
        422,
        "当前状态无法执行该操作",
        "INVALID_TRANSITION",
      );
      if (action === "SUBMIT")
        check(r.eventDate >= today(), 422, "活动日期已过");
      if (action === "REJECT") str(comment, 500);
      version = r.version + 1;
      conflict(
        sql(
          "update requests set status=?,version=? where tid=? and id=? and version=?",
          {
            SUBMIT: "PENDING",
            APPROVE: "APPROVED",
            REJECT: "REJECTED",
            WITHDRAW: "WITHDRAWN",
          }[action],
          version,
          t,
          id,
          r.version,
        ).changes,
      );
    }
    sql(
      "insert into audit values(?,?,?,?,?,?,?)",
      rid,
      version,
      u,
      action,
      comment,
      new Date(Date.now() + 28800000)
        .toISOString()
        .slice(0, 19)
        .replace("T", " "),
      req.trace,
    );
    const result = one(
      "select id,tid tenantId,status,version,version auditVersion from requests where tid=? and id=?",
      t,
      rid,
    );
    sql(
      "insert into receipts values(?,?,?,?,?)",
      t,
      u,
      key,
      hash,
      JSON.stringify(result),
    );
    return result;
  });
  res.status(!get && !id && kind === "requests" ? 201 : 200).json(data);
}
