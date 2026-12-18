import { api, esc, logout } from "/api.js";
const $ = (s) => document.querySelector(s),
  lib = $("#lib"),
  msg = $("#messages"),
  form = $("form"),
  dlg = $("dialog");
let timer,
  ctrl,
  busy = false,
  ready = false;
const path = () => "/libraries/" + lib.value;
$("#user").textContent = (await api("/me")).name;
$("#user").dataset.initial = $("#user").textContent.slice(-1);
$("#exit").onclick = logout;
window.onunhandledrejection = (e) => {
  if (e.reason.name !== "AbortError")
    $("output").textContent = e.reason.message;
};
async function init(id) {
  const r = await api("/libraries");
  if (r.generate)
    $("#mode").innerHTML =
      '<label><input type="checkbox"> 使用模型生成（发送问题与片段至配置的模型）</label>';
  lib.innerHTML = r.items
    .map((x) => '<option value="' + x.id + '">' + esc(x.title) + "</option>")
    .join("");
  if (id) lib.value = id;
  change();
}
$("#create").onclick = async () => {
  let title = prompt("知识库名称");
  if (title?.trim()) init((await api("/libraries", { title })).id);
};
const toggleFiles = (open) => {
  $("#manage").setAttribute("aria-expanded", String(open));
  $("#manage").textContent = open ? "收起文档" : "管理文档";
  $("#documents").classList.toggle("expanded", open);
};
$("#manage").onclick = () =>
  toggleFiles(!$("#documents").classList.contains("expanded"));
lib.onchange = change;
function change() {
  ctrl?.abort();
  dlg.close();
  clearTimeout(timer);
  ready = false;
  busy = false;
  buttons();
  $("#files").replaceChildren();
  $("output").textContent = "";
  $("#title").textContent = lib.selectedOptions[0]?.text || "请先新建知识库";
  $("#upload").disabled = !lib.value;
  $("#file-count").textContent = "";
  msg.innerHTML =
    '<div class="intro"><img src="/doclens-mark.svg" width="60" alt=""><h2>想从资料里了解什么？</h2><p class="muted">提问后，点击引用就能回到原文。</p></div>';
  if (lib.value === "1")
    for (const text of [
      "下午最迟几点能入场？",
      "志愿者在哪里报到？",
      "雨天讲座改到哪里？",
    ]) {
      const choice = document.createElement("button");
      choice.textContent = text;
      choice.onclick = () => {
        $(".ask input").value = text;
        form.requestSubmit();
      };
      $(".intro").append(choice);
    }
  buttons();
  if (lib.value) files();
}
function buttons() {
  form.querySelector("button").disabled = !ready || busy;
  document
    .querySelectorAll(".intro button")
    .forEach((b) => (b.disabled = !ready || busy));
  $(".ask input").disabled = !ready;
  $(".ask input").placeholder = ready
    ? "输入问题，查找原文…"
    : "导入可检索资料后即可提问";
  $("#stop").hidden = !busy;
}
let requestNumber = 0;
async function files(retries = 0) {
  clearTimeout(timer);
  const p = path(),
    n = ++requestNumber;
  let items;
  try {
    ({ items } = await api(p + "/files"));
  } catch (err) {
    if (p !== path() || n !== requestNumber) return;
    if (retries < 3 && (!err.status || err.status >= 500)) {
      timer = setTimeout(() => files(retries + 1), 1000 * 2 ** retries);
      return;
    }
    const retry = document.createElement("button");
    retry.textContent = "读取失败，点击刷新资料";
    retry.onclick = () => files();
    $("#files").replaceChildren(retry);
    return;
  }
  if (path() !== p || n !== requestNumber) return;
  ready = items.some((i) => i.state === "READY");
  buttons();
  $("#files").replaceChildren();
  $("#file-count").textContent = items.length;
  if (!items.length) toggleFiles(true);
  if (!items.length)
    $("#files").innerHTML = '<p class="muted">尚未导入文档</p>';
  for (const f of items) {
    const div = document.createElement("div");
    div.className = "file";
    div.dataset.state = f.state;
    div.dataset.ext = f.title.split(".").pop().toUpperCase();
    const state = {
      READY: "可检索",
      PROCESSING: "解析中",
      QUEUED: "等待中",
      NEEDS_OCR: "需要 OCR",
      FAILED: "解析失败",
    }[f.state];
    div.innerHTML =
      "<button>" +
      esc(f.title) +
      '</button><div class="row"><small>' +
      state +
      '</small><button class="danger push">删除</button></div>';
    div.firstChild.onclick = () => source(f);
    const url = p + "/files/" + f.id;
    div.querySelector(".danger").onclick = async () => {
      if (confirm("永久删除这份资料？")) {
        await api(url, {}, "DELETE");
        change();
      }
    };
    if (f.state === "FAILED") {
      const retry = document.createElement("button");
      retry.textContent = "重试";
      retry.onclick = async () => {
        await api(url + "/retry", {});
        files();
      };
      div.append(retry);
    }
    $("#files").append(div);
  }
  if (items.some((i) => ["PROCESSING", "QUEUED"].includes(i.state)))
    timer = setTimeout(files, document.hidden ? 8000 : 2000);
}
for (const ev of ["dragenter", "dragleave", "drop"])
  $("#upload").addEventListener(ev, () =>
    $(".drop").classList.toggle("drag", ev === "dragenter"),
  );
$("#upload").onchange = async (e) => {
  const p = path(),
    arr = Array.from(e.target.files);
  e.target.value = "";
  for (const file of arr) {
    const b = new FormData();
    b.append("file", file);
    try {
      await api(p + "/files", b);
      if (p === path()) files();
    } catch (err) {
      $("output").textContent = err.message;
    }
  }
};
async function source(f) {
  const p = path(),
    d = await api(p + "/files/" + f.id);
  if (p !== path()) return;
  $("dialog h3").textContent = d.title;
  const text = d.body || "暂无正文",
    i = f.text ? text.indexOf(f.text) : -1;
  $("dialog pre").innerHTML =
    i < 0
      ? esc(text)
      : esc(text.slice(0, i)) +
        "<mark>" +
        esc(f.text) +
        "</mark>" +
        esc(text.slice(i + f.text.length));
  dlg.showModal();
  dlg.scrollTop = 0;
  $("mark")?.scrollIntoView({ block: "center" });
}
$("#stop").onclick = () => ctrl?.abort();
form.onsubmit = async (e) => {
  e.preventDefault();
  if (!ready || busy) return;
  const question = $(".ask input").value.trim();
  if (!question) return;
  ctrl = new AbortController();
  const { signal } = ctrl;
  busy = true;
  buttons();
  $("output").textContent = "正在检索…";
  try {
    const r = await api(
      path() + "/ask",
      { question, generate: !!$("#mode input")?.checked },
      "POST",
      signal,
    );
    if (signal.aborted) return;
    $(".intro")?.remove();
    $(".ask input").value = "";
    const box = document.createElement("div");
    box.innerHTML =
      '<div class="query">' +
      esc(question) +
      '</div><div class="reply"><img alt="" width="26" src="/doclens-mark.svg"> DocLens</div><pre>' +
      esc(r.answer) +
      "</pre>";
    r.sources.forEach((s, i) => {
      const b = document.createElement("button");
      b.className = "source";
      b.innerHTML =
        "<b>[" +
        (i + 1) +
        "] " +
        esc(s.title) +
        " · 段 " +
        s.index +
        " ↗</b><br>" +
        esc(s.text);
      b.onclick = () => source(s);
      box.append(b);
    });
    msg.append(box);
    box.scrollIntoView({ block: "nearest" });
  } finally {
    if (ctrl.signal === signal) {
      busy = false;
      buttons();
      $("output").textContent = "";
    }
  }
};
init();
