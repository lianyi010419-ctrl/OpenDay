<script setup>
import { ref, computed, nextTick } from "vue";
import { defineStore } from "pinia";
import {
  Clock3,
  CircleCheck,
  CircleX,
  Undo2,
  ChartNoAxesCombined,
  ArrowRight,
  LayoutDashboard,
  Files,
  Inbox,
  Users,
  Plus,
  ArrowUpRight,
  Layers,
  LogOut,
} from "lucide-vue-next";
import { init, use } from "echarts/core";
import { LineChart } from "echarts/charts";
import { GridComponent, TooltipComponent } from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
import { api, logout } from "../../../public/api.js";
use([GridComponent, TooltipComponent, CanvasRenderer, LineChart]);
const user = defineStore("user", {
  state: () => ({ id: null, name: "", memberships: [] }),
})();
const url = new URLSearchParams(location.search),
  tid = ref(+url.get("tid")),
  page = ref(url.get("page") || "dashboard"),
  summary = ref({}),
  list = ref([]),
  filters = ref({
    status: url.get("status") || "",
    from: url.get("from") || "",
    to: url.get("to") || "",
  }),
  cursor = ref(url.get("cursor") || ""),
  more = ref(null);
const role = computed(
    () => user.memberships.find((m) => m.tid === tid.value)?.role,
  ),
  review = computed(() => role.value !== "MEMBER");
const roles = { ADMIN: "管理员", MEMBER: "成员", REVIEWER: "审批人" },
  org = { 11: "星桥社团", 22: "远山协会" },
  states = {
    PENDING: "待审批",
    APPROVED: "已通过",
    REJECTED: "已驳回",
    WITHDRAWN: "已撤回",
    DRAFT: "草稿",
  },
  verbs = {
    edit: "编辑",
    copy: "复制为草稿",
    approve: "通过",
    reject: "驳回",
    submit: "提交",
    withdraw: "撤回",
    create: "创建",
  };
const nav = computed(() => [
  ["dashboard", "工作概览", LayoutDashboard],
  ["mine", "我的申请", Files],
  ...(review.value
    ? [
        ["inbox", "待我审批", Inbox],
        ["all", "组织申请", Layers],
      ]
    : []),
  ...(role.value === "ADMIN" ? [["members", "成员管理", Users]] : []),
]);
const count = (s) => summary.value.counts?.find((c) => c.status === s)?.n || 0;
const metrics = ["PENDING", "APPROVED", "REJECTED", "WITHDRAWN"];
const colors = ["#ed9b29", "#119473", "#df5067", "#8996a9"];
const total = computed(() => metrics.reduce((n, k) => n + count(k), 0));
const distribution = computed(() => {
  if (!total.value) return "#eef2f9";
  let pos = 0;
  return (
    "conic-gradient(" +
    metrics
      .map((k, i) => {
        const start = pos;
        pos += (count(k) * 100) / total.value;
        return colors[i] + " " + start + "% " + pos + "%";
      })
      .join(",") +
    ")"
  );
});
function byStatus(k) {
  filters.value = { status: k, from: "", to: "" };
  load(review.value ? "all" : "mine");
}
let epoch = 0,
  chart,
  controller;
const dialog = ref(),
  editing = ref(false),
  item = ref({}),
  audit = ref([]),
  comment = ref(""),
  graph = ref(),
  error = ref(""),
  busy = ref(false);
const call = (path, b, m, key) =>
  api("/tenants/" + tid.value + path, b, m, controller.signal, key);
function fail(e) {
  if (e.name !== "AbortError") error.value = e.message;
}
async function load(p = page.value, reset = false, c = "") {
  const n = ++epoch;
  controller?.abort();
  controller = new AbortController();
  dialog.value?.close();
  error.value = "";
  list.value = [];
  summary.value = {};
  chart?.dispose();
  more.value = null;
  if (reset) filters.value = { status: "", from: "", to: "" };
  try {
    const me = await api("/me", undefined, "GET", controller.signal);
    if (n !== epoch) return;
    user.$patch(me);
    if (!role.value) tid.value = user.memberships[0]?.tid;
    if (!tid.value) return;
    page.value = nav.value.some((x) => x[0] === p) ? p : "dashboard";
    cursor.value = c;
    history.replaceState(
      null,
      "",
      "?" +
        new URLSearchParams({
          tid: tid.value,
          page: page.value,
          ...filters.value,
          cursor: c,
        }),
    );
    const dash = page.value === "dashboard",
      members = page.value === "members";
    const [s, r] = await Promise.all([
      call("/summary"),
      call(
        members
          ? "/members"
          : "/requests?" +
              new URLSearchParams({
                ...filters.value,
                cursor: c,
                scope: dash ? (review.value ? "all" : "mine") : page.value,
                limit: dash ? 5 : 20,
              }),
      ),
    ]);
    if (n !== epoch) return;
    summary.value = s;
    list.value = r.items;
    more.value = r.nextCursor;
    await nextTick();
    if (graph.value && dash) {
      let days = Array.from({ length: 7 }, (_, i) =>
        new Date(Date.parse(s.today) - (6 - i) * 86400000)
          .toISOString()
          .slice(0, 10),
      );
      chart = init(graph.value);
      chart.setOption({
        grid: { top: 16, right: 24, left: 28, bottom: 24 },
        tooltip: {
          trigger: "axis",
          formatter: (params) =>
            params[0].axisValue + "　" + params[0].value + " 次提交",
        },
        xAxis: {
          type: "category",
          data: days.map((d) => d.slice(5)),
          axisLine: { show: false },
          axisTick: { show: false },
          axisLabel: { color: "#78879e" },
        },
        yAxis: {
          type: "value",
          minInterval: 1,
          axisLabel: { color: "#78879e" },
          splitLine: { lineStyle: { color: "#eef1f6" } },
        },
        series: [
          {
            type: "line",
            smooth: true,
            color: "#315fea",
            symbolSize: 8,
            lineStyle: { width: 3 },
            areaStyle: {
              color: {
                type: "linear",
                x: 0,
                y: 0,
                x2: 0,
                y2: 1,
                colorStops: [
                  { offset: 0, color: "#315fea4d" },
                  { offset: 1, color: "#315fea02" },
                ],
              },
            },
            data: days.map((d) => s.days.find((x) => x.day === d)?.n || 0),
          },
        ],
      });
    }
  } catch (e) {
    fail(e);
  }
}
window.onresize = () => {
  if (graph.value) chart?.resize();
};
async function detail(id, keep = false) {
  const n = epoch;
  try {
    const [r, a] = await Promise.all([
      call("/requests/" + id),
      call("/requests/" + id + "/audit"),
    ]);
    if (n !== epoch) return;
    item.value = r;
    audit.value = a.items;
    editing.value = false;
    if (!keep) {
      comment.value = "";
      error.value = "";
    }
    dialog.value.showModal();
  } catch (e) {
    fail(e);
  }
}
function edit(mode) {
  item.value =
    mode === "new"
      ? {}
      : { ...item.value, id: mode === "copy" ? null : item.value.id };
  editing.value = true;
  error.value = "";
  dialog.value.showModal();
}
let lastPayload, key;
async function save(action) {
  if (busy.value) return;
  const r = item.value,
    n = epoch;
  const decision = ["approve", "reject"].includes(action);
  if (action === "reject" && !comment.value.trim()) {
    error.value = "请填写驳回理由";
    return;
  }
  if (
    !editing.value &&
    !confirm(
      "确认" + verbs[action] + "申请 #" + r.id + "（v" + r.version + "）？",
    )
  )
    return;
  const path =
    "/requests" +
    (r.id ? "/" + r.id : "") +
    (editing.value ? "" : "/" + (decision ? "decision" : action));
  const body = editing.value
    ? {
        title: r.title,
        purpose: r.purpose,
        eventDate: r.eventDate,
        venue: r.venue,
        expectedVersion: r.version,
      }
    : {
        expectedVersion: r.version,
        comment: comment.value,
        decision: action.toUpperCase(),
      };
  const payload = JSON.stringify([tid.value, path, body]);
  if (payload !== lastPayload) {
    key = crypto.randomUUID();
    lastPayload = payload;
  }
  busy.value = true;
  try {
    const result = await call(
      path,
      body,
      editing.value && r.id ? "PATCH" : "POST",
      key,
    );
    lastPayload = null;
    if (n === epoch) {
      await load();
      if (action === "edit" && epoch === n + 1) await detail(result.id);
    }
  } catch (e) {
    if (e.status === 409) await detail(r.id, true);
    fail(e);
  } finally {
    busy.value = false;
  }
}
async function member(m) {
  try {
    if (confirm("确认变更 " + m.name + " 的权限？"))
      await call(
        "/members/" + m.uid,
        { ...m, expectedVersion: m.version },
        "PATCH",
      );
    await load();
  } catch (e) {
    await load();
    fail(e);
  }
}
load(page.value, false, cursor.value);
</script>
<template>
  <header>
    <strong><img :src="'/teamflow-mark.svg'" width="34" alt="" /> TeamFlow</strong
    ><a href="/">作品集 ↗</a
    ><select class="push" v-model="tid" @change="load('dashboard', true)">
      <option v-for="m in user.memberships" :value="m.tid">
        {{ org[m.tid] }}
      </option></select
    ><span class="person" :data-initial="user.name.slice(-1)"
      >{{ user.name }} · {{ roles[role] }}</span
    ><button @click="logout" aria-label="退出"><LogOut :size="17" /></button>
  </header>
  <div class="layout" v-if="role">
    <nav>
      <small>工作空间</small>
      <button
        v-for="[p, label, icon] in nav"
        :class="{ active: p === page }"
        @click="load(p, true)"
      >
        <component :is="icon" :size="18" /> {{ label }}
      </button>
      <div class="also">
        <small>其他应用</small
        ><a href="/doclens/"
          ><img width="21" :src="'/doclens-mark.svg'" alt="" />DocLens
          <ArrowUpRight :size="15" /></a
        ><a href="/boardroom/"
          ><img width="21" :src="'/boardroom-mark.svg'" alt="" />Boardroom
          <ArrowUpRight :size="15"
        /></a>
      </div>
    </nav>
    <main>
      <div class="row">
        <h1>{{ nav.find((x) => x[0] === page)?.[1] }}</h1>
        <button class="primary push" @click="edit('new')">
          <Plus :size="17" /> 新建申请
        </button>
      </div>
      <output>{{ error }}</output>
      <template v-if="page === 'dashboard'">
        <p class="muted">
          {{ org[tid] }} · {{ review ? "组织非草稿" : "个人申请" }}概况
        </p>
        <section>
          <button
            class="panel metric"
            v-for="(s, i) in metrics"
            @click="byStatus(s)"
            :key="s"
          >
            <span>{{ states[s] }}</span><b>{{ count(s) }}</b>
            <i :class="s"
              ><component
                :is="[Clock3, CircleCheck, CircleX, Undo2][i]"
                :size="21"
            /></i>
          </button>
        </section>
        <div class="charts">
          <div class="panel">
            <h3>
              <ChartNoAxesCombined :size="19" color="#315bea" /> 提交趋势
              <small class="push">近 7 天</small>
            </h3>
            <div ref="graph" style="height: 172px"></div>
          </div>
          <div class="panel">
            <h3>申请状态分布</h3>
            <div class="distribution">
              <div class="ring" :style="{ background: distribution }">
                <div>
                  <b>{{ total }}</b
                  ><small>非草稿</small>
                </div>
              </div>
              <div class="legend">
                <button v-for="(s, i) in metrics" @click="byStatus(s)">
                  <i :style="{ background: colors[i] }"></i>{{ states[s]
                  }}<strong
                    >{{
                      total ? Math.round((count(s) * 100) / total) : 0
                    }}%</strong
                  >
                </button>
              </div>
            </div>
          </div>
        </div></template
      >
      <div class="panel" v-if="page === 'members'">
        <div v-for="m in list" class="row line">
          {{ m.name }} #{{ m.uid
          }}<select class="push" v-model="m.role">
            <option v-for="(v, k) in roles" :value="k">{{ v }}</option></select
          ><label
            ><input
              type="checkbox"
              v-model="m.active"
              :true-value="1"
              :false-value="0"
            />启用</label
          ><button @click="member(m)">保存</button>
        </div>
      </div>
      <div class="panel" v-else>
        <h3 v-if="page === 'dashboard'">
          最近申请<button
            class="push link"
            @click="load(review ? 'all' : 'mine', true)"
          >
            查看全部 <ArrowRight :size="14" />
          </button>
        </h3>
        <div v-else class="row">
          <select v-if="page !== 'inbox'" v-model="filters.status">
            <option value="">所有状态</option>
            <option v-for="(v, k) in states" :value="k">{{ v }}</option></select
          >创建日期<input type="date" v-model="filters.from" />至<input
            type="date"
            v-model="filters.to"
          /><button @click="load()">查询</button
          ><button @click="load(page, true)">重置</button>
        </div>
        <div class="record muted">
          <span>申请 / 场地</span><span>申请人</span><span>活动日期</span
          ><span>状态</span>
        </div>
        <button class="record" v-for="r in list" @click="detail(r.id)">
          <span
            >{{ r.title }}<br /><small>#{{ r.id }} · {{ r.venue }}</small></span
          ><span>{{ r.name }}</span
          ><span>{{ r.eventDate }}</span
          ><span :class="r.status">● {{ states[r.status] }}</span
          ><ArrowUpRight :size="16" />
        </button>
        <p v-if="!list.length" class="muted">暂无符合条件的申请</p>
        <button v-if="cursor" @click="load()">首页</button
        ><button
          v-if="more && page !== 'dashboard'"
          @click="load(page, false, more)"
        >
          下一页
        </button>
      </div>
    </main>
  </div>
  <p v-else-if="user.id">暂无有效组织</p>
  <dialog ref="dialog">
    <button style="float: right" @click="dialog.close()">关闭</button>
    <form v-if="editing" @submit.prevent="save('edit')">
      <h2>{{ item.id ? "编辑" : "新建" }}申请</h2>
      <label>标题<input required maxlength="100" v-model="item.title" /></label
      ><label>场地<input required maxlength="100" v-model="item.venue" /></label
      ><label
        >活动日期<input
          required
          type="date"
          :min="summary.today"
          v-model="item.eventDate" /></label
      ><label
        >用途<textarea
          required
          maxlength="2000"
          v-model="item.purpose"
        ></textarea></label
      ><button class="primary" :disabled="busy">保存草稿</button>
    </form>
    <template v-else
      ><small
        >#{{ item.id }} · v{{ item.version }} · {{ states[item.status] }}</small
      >
      <h2>{{ item.title }}</h2>
      <p>{{ item.name }} · {{ item.venue }} · {{ item.eventDate }}</p>
      <pre>{{ item.purpose }}</pre>
      <textarea
        v-if="
          comment || (item.status === 'PENDING' && item.allowedActions?.length)
        "
        v-model="comment"
        maxlength="500"
        placeholder="操作备注，驳回时必填"
      ></textarea>
      <div class="row">
        <button
          v-for="a in item.allowedActions"
          :disabled="busy"
          :class="a === 'reject' ? 'danger' : 'primary'"
          @click="['edit', 'copy'].includes(a) ? edit(a) : save(a)"
        >
          {{ verbs[a] }}
        </button>
      </div>
      <h3 style="margin-top: 24px">操作记录</h3>
      <div class="line" v-for="a in audit">
        {{ a.name }} · {{ verbs[a.action.toLowerCase()] }}　<small
          >{{ a.time }} · v{{ a.version }}</small
        >
        <pre>{{ a.comment }}</pre>
      </div></template
    ><output>{{ error }}</output>
  </dialog>
</template>


