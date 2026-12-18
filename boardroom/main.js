import * as Y from "yjs";
import { api, esc, logout } from "../public/api.js";
const $ = (s) => document.querySelector(s),
  me = await api("/me"),
  boards = (await api("/boards")).items;
const roles = {
  OWNER: "房主",
  EDITOR: "编辑者",
  VIEWER: "查看者",
  NONE: "无权限",
};
$("#who").textContent = me.name;
$("#who").dataset.initial = me.name.slice(-1);
$("#exit").onclick = logout;
window.onunhandledrejection = (e) => alert(e.reason.message);
function list() {
  $("#cards").innerHTML =
    boards
      .filter((b) => b.title.includes($("#search").value))
      .map(
        (b) =>
          '<a class="panel" href="?id=' +
          b.id +
          '"><div class="preview"></div><b>' +
          esc(b.title) +
          "</b><small>" +
          roles[b.role] +
          " · " +
          new Date(b.updated).toLocaleString() +
          " 更新</small></a>",
      )
      .join("") || "没有匹配的白板";
}
$("#search").oninput = list;
$("#create").onclick = async () => {
  const title = prompt("白板名称");
  if (title?.trim())
    location.search = "?id=" + (await api("/boards", { title })).id;
};
const board = boards.find(
  (b) => b.id === Number(new URLSearchParams(location.search).get("id")),
);
if (!board) list();
else start(board);
function start({ id, title, role }) {
  $("main").hidden = true;
  $("section").hidden = false;
  $("#title").textContent = title;
  $("#owner").hidden = role !== "OWNER";
  const path = "/boards/" + id,
    dlg = $("dialog"),
    article = $("article");
  async function panel(type) {
    const members = type === "members";
    $("dialog h2").textContent = members ? "成员权限" : "历史版本";
    article.replaceChildren();
    if (!members) {
      const mark = document.createElement("button");
      mark.textContent = "标记当前版本";
      mark.onclick = async () => {
        if (queue.length || !connected) return alert("请先等待同步");
        const title = prompt("版本名称");
        if (title) {
          await api(path + "/history", { title });
          panel(type);
        }
      };
      article.append(mark);
    }
    for (const m of (await api(path + "/" + type)).items) {
      const row = document.createElement("div");
      row.className = "row";
      row.textContent = members
        ? m.name
        : m.title + " · #" + m.seq + " · " + m.time;
      if (members) {
        const s = document.createElement("select");
        s.className = "push";
        for (const r of m.role === "OWNER"
          ? ["OWNER"]
          : ["NONE", "EDITOR", "VIEWER"])
          s.add(new Option(roles[r], r));
        s.value = m.role || "NONE";
        s.disabled = m.role === "OWNER";
        s.onchange = async () => {
          await api(path + "/members", { uid: m.id, role: s.value }, "PATCH");
        };
        row.append(s);
      } else {
        const btn = document.createElement("button");
        btn.textContent = "另存为";
        btn.onclick = async () => {
          const title = prompt("新白板名称", m.title);
          if (title)
            location.search =
              "?id=" +
              (await api(path + "/history/" + m.id + "/copy", { title })).id;
        };
        row.append(btn);
      }
      article.append(row);
    }
    dlg.showModal();
  }
  $("#members").onclick = () => panel("members");
  $("#history").onclick = () => panel("history");
  const doc = new Y.Doc(),
    map = doc.getMap("shapes"),
    undo = new Y.UndoManager(map, { captureTimeout: 0 });
  const storage = "pending-" + me.id + "-" + id,
    decode = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  let queue = JSON.parse(localStorage.getItem(storage) || "[]"),
    ws,
    seq = 0,
    connected = false,
    initialized = false,
    blocked = false;
  const writable = () => initialized && !blocked && role !== "VIEWER";
  function status() {
    $("#sync").className =
      blocked || !connected ? "offline" : queue.length ? "pending" : "";
    $("#sync").textContent =
      (blocked
        ? "保存失败或权限变更，请刷新"
        : !connected
          ? "离线 · 待重连"
          : role === "VIEWER"
            ? "只读"
            : queue.length
              ? "同步中"
              : "已同步") +
      " · #" +
      seq +
      " · 待发 " +
      queue.length;
  }
  function persist() {
    try {
      localStorage.setItem(storage, JSON.stringify(queue));
    } catch {
      alert("本地存储已满，请保持页面打开等待同步");
    }
    status();
  }
  doc.on("update", (data, origin) => {
    if (origin === "remote") return;
    const msg = {
      type: "update",
      op: crypto.randomUUID(),
      data: btoa(String.fromCharCode(...data)),
    };
    queue.push(msg);
    persist();
    if (connected && ws.readyState === 1) ws.send(JSON.stringify(msg));
  });
  const cursors = new Map();
  function connect() {
    ws = new WebSocket(
      (location.protocol === "https:" ? "wss://" : "ws://") +
        location.host +
        "/ws?id=" +
        id +
        "&uid=" +
        me.id,
    );
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.type === "cursor") {
        cursors.set(m.name, { ...m, time: Date.now() });
        draw();
        return;
      }
      seq = Math.max(seq, m.seq || 0);
      if (m.type === "sync") {
        role = m.role;
        Y.applyUpdate(doc, decode(m.data), "remote");
        connected = true;
        if (role !== "VIEWER")
          for (const op of queue) {
            Y.applyUpdate(doc, decode(op.data), "remote");
            ws.send(JSON.stringify(op));
          }
        if (!initialized) fit();
        initialized = true;
        document
          .querySelectorAll("[data-tool]")
          .forEach(
            (b) =>
              (b.disabled =
                !writable() && !["select", "pan"].includes(b.dataset.tool)),
          );
      }
      if (m.type === "update") Y.applyUpdate(doc, decode(m.data), "remote");
      if (m.type === "ack") {
        queue = queue.filter((o) => o.op !== m.op);
        persist();
      }
      if (m.type === "error") blocked = true;
      status();
      refresh();
    };
    ws.onclose = (e) => {
      connected = false;
      blocked = blocked || [4002, 4003].includes(e.code);
      status();
      if (!blocked) setTimeout(connect, 1600);
    };
  }
  const canvas = $("canvas"),
    ctx = canvas.getContext("2d"),
    shapes = $("#shapes");
  let scale = 1,
    ox = 0,
    oy = 0,
    tool = "select",
    selection = null,
    drag = null,
    space = false;
  const position = (e) => ({
    x: e.clientX - canvas.getBoundingClientRect().left,
    y: e.clientY - canvas.getBoundingClientRect().top,
  });
  const world = (p) => ({ x: (p.x - ox) / scale, y: (p.y - oy) / scale });
  function draw() {
    const d = devicePixelRatio;
    ctx.setTransform(d, 0, 0, d, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.translate(ox, oy);
    ctx.scale(scale, scale);
    const entries = [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
    if (drag?.mode === "add") entries.push(["preview", drag.preview]);
    for (const [key, shape] of entries) {
      const { x, y, w, h, type, color, text } =
        drag?.id === key ? drag.preview : shape;
      ctx.save();
      ctx.translate(x, y);
      ctx.fillStyle = color;
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      if (type === "arrow") {
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(w, h);
        ctx.stroke();
        ctx.translate(w, h);
        ctx.rotate(Math.atan2(h, w));
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(-14, -7);
        ctx.lineTo(-14, 7);
        ctx.fill();
      } else {
        ctx.shadowBlur = 14;
        ctx.shadowColor = "#24305218";
        ctx.shadowOffsetY = 6;
        ctx.beginPath();
        ctx.roundRect(0, 0, w, h, type === "note" ? 2 : 12);
        ctx.fill();
        ctx.shadowColor = "transparent";
        if (type === "note") {
          ctx.fillStyle = "#0001";
          ctx.fillRect(0, 0, w, 10);
          ctx.fillStyle = "#ffffff80";
          ctx.fillRect(w / 2 - 20, -4, 40, 13);
        }
        ctx.fillStyle =
          parseInt(color.slice(1, 3), 16) * 0.299 +
            parseInt(color.slice(3, 5), 16) * 0.587 +
            parseInt(color.slice(5, 7), 16) * 0.114 <
          137
            ? "white"
            : "#1a3154";
        ctx.textAlign = "center";
        ctx.font =
          "600 " +
          Math.min(h * 0.44, Math.max(15, 11 / scale)) +
          "px Microsoft YaHei, sans-serif";
        ctx.textBaseline = "middle";
        ctx.fillText(text, w / 2, h / 2 + 1, w - 16);
      }
      ctx.restore();
      if (key === selection) {
        ctx.strokeStyle = "#008a82";
        ctx.lineWidth = 2 / scale;
        ctx.strokeRect(x - 3, y - 3, w + 6, h + 6);
        ctx.fillStyle = "#008a82";
        ctx.fillRect(x + w - 5, y + h - 5, 10, 10);
      }
    }
    for (const [name, c] of cursors) {
      if (Date.now() - c.time > 3500) {
        cursors.delete(name);
        continue;
      }
      ctx.fillStyle = "#cf476f";
      ctx.font = "bold 15px sans-serif";
      ctx.fillText("↖ " + name, c.x, c.y);
    }
    $("#zoom").textContent = Math.round(scale * 100) + "%";
  }
  function resize() {
    canvas.width = canvas.clientWidth * devicePixelRatio;
    canvas.height = canvas.clientHeight * devicePixelRatio;
    draw();
  }
  new ResizeObserver(resize).observe(canvas);
  function refresh() {
    const s = map.get(selection);
    $("#props").hidden = !s || !writable();
    if (s && document.activeElement !== $("#label")) {
      $("#label").value = s.text;
      $("#label").hidden = s.type === "arrow";
      $("#color").value = s.color;
    }
    shapes.replaceChildren(new Option("图形 (" + map.size + ")", ""));
    for (const [k, x] of map) shapes.add(new Option(x.text || "箭头", k));
    shapes.value = selection || "";
    $("#undo").disabled = !writable() || !undo.canUndo();
    $("#redo").disabled = !writable() || !undo.canRedo();
    draw();
  }
  map.observe(() => queueMicrotask(refresh));
  function fit() {
    const a = [...map.values()];
    if (!a.length) {
      scale = 1;
      ox = oy = 0;
      draw();
      return;
    }
    const xs = a.flatMap((s) => [s.x, s.x + s.w]),
      ys = a.flatMap((s) => [s.y, s.y + s.h]),
      left = Math.min(...xs),
      top = Math.min(...ys),
      w = Math.max(...xs) - left,
      h = Math.max(...ys) - top;
    scale = Math.max(
      0.05,
      Math.min(
        1.4,
        (canvas.clientWidth - (canvas.clientWidth > 710 ? 130 : 26)) / (w || 1),
        (canvas.clientHeight - 170) / (h || 1),
      ),
    );
    ox =
      (canvas.clientWidth - w * scale) / 2 -
      left * scale +
      (canvas.clientWidth > 710 ? 40 : 0);
    oy = (canvas.clientHeight - h * scale) / 2 - top * scale;
    draw();
  }
  function zoom(
    by,
    p = { x: canvas.clientWidth / 2, y: canvas.clientHeight / 2 },
  ) {
    const anchor = world(p);
    scale = Math.min(5, Math.max(0.05, scale * by));
    ox = p.x - anchor.x * scale;
    oy = p.y - anchor.y * scale;
    draw();
  }
  function hit(p) {
    for (const [k, s] of [...map.entries()].sort(([a], [b]) =>
      b.localeCompare(a),
    )) {
      const x = p.x - s.x,
        y = p.y - s.y,
        t = Math.max(
          0,
          Math.min(1, (x * s.w + y * s.h) / (s.w * s.w + s.h * s.h || 1)),
        );
      if (
        s.type === "arrow"
          ? Math.hypot(x - t * s.w, y - t * s.h) < 10 / scale
          : x >= 0 && x <= s.w && y >= 0 && y <= s.h
      )
        return k;
    }
  }
  function choose(t) {
    tool = t;
    document
      .querySelectorAll("[data-tool]")
      .forEach((b) => b.classList.toggle("on", b.dataset.tool === t));
    canvas.style.cursor =
      t === "pan" ? "grab" : t === "select" ? "default" : "crosshair";
  }
  document
    .querySelectorAll("[data-tool]")
    .forEach((b) => (b.onclick = () => choose(b.dataset.tool)));
  const fingers = new Map();
  const distance = () => {
    const [a, b] = [...fingers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  let pinch = 0,
    last = 0;
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    const pos = position(e),
      p = world(pos);
    fingers.set(e.pointerId, pos);
    if (fingers.size > 1) {
      drag = null;
      pinch = distance();
      return;
    }
    if (space || tool === "pan" || e.button === 1) {
      drag = { mode: "pan", pos, ox, oy };
      return;
    }
    if (tool === "select") {
      const prev = map.get(selection),
        resize =
          prev &&
          Math.hypot(p.x - prev.x - prev.w, p.y - prev.y - prev.h) < 12 / scale;
      if (!resize) selection = hit(p);
      const s = map.get(selection);
      if (s && writable())
        drag = {
          id: selection,
          mode: resize ? "resize" : "move",
          s,
          p,
          preview: s,
        };
      else if (!s) drag = { mode: "pan", pos, ox, oy };
      refresh();
    } else if (writable() && map.size < 500) {
      selection = null;
      const s = {
        ...p,
        type: tool,
        w: tool === "arrow" ? 110 : 170,
        h: tool === "arrow" ? 0 : 80,
        color: { rect: "#dceaff", note: "#ffeba8", arrow: "#008a82" }[tool],
        text: { rect: "矩形", note: "便签", arrow: "" }[tool],
      };
      drag = { mode: "add", p, preview: s };
      draw();
    }
  };
  canvas.onpointermove = (e) => {
    const pos = position(e),
      p = world(pos);
    if (fingers.has(e.pointerId)) fingers.set(e.pointerId, pos);
    if (fingers.size > 1) {
      const d = distance();
      if (pinch) zoom(d / pinch, pos);
      pinch = d;
      return;
    }
    if (connected && ws.readyState === 1 && Date.now() - last > 55) {
      last = Date.now();
      ws.send(JSON.stringify({ type: "cursor", ...p }));
    }
    if (!drag) return;
    if (drag.mode === "pan") {
      ox = drag.ox + pos.x - drag.pos.x;
      oy = drag.oy + pos.y - drag.pos.y;
    } else {
      const { s, mode } = drag,
        dx = p.x - drag.p.x,
        dy = p.y - drag.p.y;
      if (mode === "move") drag.preview = { ...s, x: s.x + dx, y: s.y + dy };
      else if (mode === "resize" || Math.hypot(dx, dy) > 8) {
        const base = s || drag.preview,
          w = (s?.w || 0) + dx,
          h = (s?.h || 0) + dy;
        drag.preview = {
          ...base,
          w: base.type === "arrow" ? w : Math.max(50, w),
          h: base.type === "arrow" ? h : Math.max(40, h),
        };
      }
    }
    draw();
  };
  canvas.onpointerup = (e) => {
    fingers.delete(e.pointerId);
    if (drag && writable()) {
      if (drag.mode === "add") {
        selection = crypto.randomUUID();
        map.set(selection, drag.preview);
        choose("select");
      } else if (
        drag.id &&
        map.get(drag.id) === drag.s &&
        drag.preview !== drag.s
      )
        map.set(drag.id, drag.preview);
    }
    drag = null;
    refresh();
  };
  canvas.onpointercancel = (e) => {
    fingers.delete(e.pointerId);
    drag = null;
    draw();
  };
  canvas.onwheel = (e) => {
    e.preventDefault();
    zoom(Math.exp(-e.deltaY * 0.001), position(e));
  };
  function change(fields) {
    if (writable() && map.has(selection))
      map.set(selection, { ...map.get(selection), ...fields });
  }
  $("#label").onchange = (e) => change({ text: e.target.value });
  $("#color").onchange = (e) => change({ color: e.target.value });
  $("#del").onclick = () => {
    if (writable() && selection) map.delete(selection);
  };
  $("#undo").onclick = () => undo.undo();
  $("#redo").onclick = () => undo.redo();
  $("#fit").onclick = fit;
  $("#plus").onclick = () => zoom(1.2);
  $("#minus").onclick = () => zoom(1 / 1.2);
  shapes.onchange = () => {
    selection = shapes.value;
    refresh();
  };
  window.onkeydown = (e) => {
    if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || dlg.open) return;
    if (e.code === "Space") {
      space = true;
      e.preventDefault();
    }
    if (e.key === "Escape") {
      drag = null;
      selection = null;
      choose("select");
      refresh();
    }
    if (!writable()) return;
    if (e.key === "Delete") $("#del").click();
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
      e.preventDefault();
      $(e.shiftKey ? "#redo" : "#undo").click();
    }
    const s = map.get(selection);
    if (s && e.key.startsWith("Arrow")) {
      e.preventDefault();
      change({
        x: s.x + (e.key === "ArrowRight") - (e.key === "ArrowLeft"),
        y: s.y + (e.key === "ArrowDown") - (e.key === "ArrowUp"),
      });
    }
  };
  window.onkeyup = (e) => {
    if (e.code === "Space") space = false;
  };
  setInterval(() => {
    if (cursors.size) draw();
  }, 1000);
  choose(tool);
  status();
  connect();
}
