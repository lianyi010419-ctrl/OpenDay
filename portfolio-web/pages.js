import { existsSync } from "node:fs";
const projects = [
  {
    slug: "teamflow",
    name: "TeamFlow",
    title: "多租户协同审批",
    tags: ["Vue 3", "Pinia", "SQLite"],
    summary: "从一张场地申请开始，跟踪跨组织的角色变化与审批记录。",
    problem:
      "同一个人在星桥是申请人，在远山是审批人。两人同时处理同一张申请时，系统只能接受一个决定。",
    solution:
      "Vue 和 Pinia 管理当前组织。每次请求都重新检查成员身份。SQLite 事务将版本更新、操作日志与幂等回执一起提交。",
    proof:
      "用林青进入星桥社团，创建并提交申请。在另一浏览器登录许澄，从待我审批打开它。处理后回到林青的申请详情查看记录。",
    limit: "审批仅代表组织同意，不锁定场地。当前数据库适用于单进程部署。",
    source: "teamflow/api.js",
  },
  {
    slug: "doclens",
    name: "DocLens",
    title: "私人知识库问答",
    tags: ["Node.js", "Node IPC", "SQLite"],
    summary: "将开放日手册变成可查询的资料库，沿着引用回到原文。",
    problem:
      "参观结束与停止入场是两个不同的时间。用户需要知道答案来自手册的哪一节。",
    solution:
      "解析子进程读取本地文件。服务端先校验知识库所有权，再按段匹配关键词。配置模型后，可选择把匹配段落交给模型生成带编号的答案。",
    proof:
      "用林青打开星桥开放日，输入“下午最迟几点能入场？”，点击 S02 核对 15:30 和 16:30 的区别。再询问午餐价格，观察无匹配提示。",
    limit:
      "本地采用词组匹配，可能漏掉同义表达。没有 OCR，模型给出的结论需要人工核对。",
    source: "doclens/api.js",
  },
  {
    slug: "boardroom",
    name: "Boardroom",
    title: "实时协作白板",
    tags: ["Yjs", "WebSocket", "Canvas"],
    summary: "与同伴一起规划签到台、展区和无障碍路线，断线后继续编辑。",
    problem:
      "一位同伴断线时移动签到台，另一位新增路线。重连后如何保留两项修改？",
    solution:
      "图形作为 Y.Map 条目保存。客户端拖动结束才写入，服务端校验后保存更新和完整状态，再向房间广播。",
    proof:
      "使用两个独立浏览器分别登录林青、许澄。进入同一白板，移动不同对象，再刷新核对结果。周言只有查看权限。",
    limit:
      "每板最多 500 个图形。同一对象并发修改按整个图形合并，离线期间请勿清除浏览器数据。",
    source: "boardroom/api.js",
  },
];
const e = (v) =>
  String(v)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll('"', "&quot;");
const name = e(process.env.PROFILE_NAME || "开放日"),
  email = e(process.env.PROFILE_EMAIL || "");
const resume = existsSync("public/resume.pdf")
  ? '<a href="/resume.pdf">简历 PDF ↗</a>'
  : "";
const arrow =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6"/></svg>';
const launch =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19 18 6M6 6h12v12"/></svg>';
function layout(title, body) {
  const home = title === "全栈开发作品集";
  const current = projects.some((p) => p.name === title)
    ? "项目"
    : title === "并发审批"
      ? "技术文章"
      : title;
  const nav = [
    ["/", "首页", "全栈开发作品集"],
    ["/projects", "项目", "项目"],
    ["/blog", "文章", "技术文章"],
    ["/about", "关于", "关于"],
  ];
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="description" content="以社团开放日为场景的全栈开发作品集"><title>${title} · ${name}</title><link rel="icon" href="/brand.svg"><script src="/theme.js"></script><link rel="stylesheet" href="/site.css">${home ? '<link rel="stylesheet" href="/variants.css">' : ""}<link rel="stylesheet" href="/portfolio.css"><script type="module" src="/portfolio.js"></script></head>
 <body class="${home ? "fusion" : "interior"}"><a class="skip" href="#main">跳至正文</a>
 <header><div class="bar"><a class="brand" href="/"><i aria-hidden="true"></i>${process.env.PROFILE_NAME ? name : "OpenDay"}</a>
 <nav>${nav.map(([path, text, id]) => `<a href="${path}" ${current === id ? 'aria-current="page"' : ""}>${text}</a>`).join("")}${resume}</nav>
 <div class="utility"><button id="theme" aria-label="切换明暗主题"><svg viewBox="0 0 24 24"><g class="sun"><circle cx="12" cy="12" r="4"/><path d="M12 1v2m0 18v2M1 12h2m18 0h2M4 4l1.5 1.5m13 13L20 20M4 20l1.5-1.5m13-13L20 4"/></g><path class="moon" d="M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10Z"/></svg></button>
 <details><summary>进入工作区 ${launch}</summary><div class="menu">${projects.map((p) => `<a href="/${p.slug}/"><img src="/${p.slug}-mark.svg" width="32" alt=""><span>${p.name}<small>${p.title}</small></span>${launch}</a>`).join("")}</div></details></div></div></header>
 <main id="main">${body}</main><footer><span>© ${name} · 全栈开发作品集</span><a href="/about">关于与联系 ${launch}</a></footer></body></html>`;
}
const demos = {
  teamflow:
    '<div class="mini flow"><strong>场地申请 · 多功能厅</strong><div><span>提交申请</span><span>社团审核</span><span>已通过</span></div></div>',
  doclens:
    '<div class="mini chat"><span>下午最迟几点能入场？</span><strong>最晚入场时间为 15:30。<em>S02</em></strong></div>',
  boardroom:
    '<div class="mini sketch"><span>签到台</span><svg viewBox="0 0 96 48"><path pathLength="1" d="M4 36 Q52 48 52 25 T91 12 M80 4 L91 12 80 20"/></svg><span>展区</span><i>林青</i><i>许澄</i></div>',
};
function cards(items) {
  return (
    '<div class="cards">' +
    items
      .map(
        (
          p,
        ) => `<article class="${p.slug}"><a class="cover demo" href="/projects/${p.slug}" aria-label="查看${p.title}项目"><small>0${projects.indexOf(p) + 1}　/　${["活动筹备", "资料咨询", "场地规划"][projects.indexOf(p)]}</small>${demos[p.slug]}</a>
 <div class="info"><a class="card-name" href="/projects/${p.slug}"><img src="/${p.slug}-mark.svg" width="38" alt=""><h2>${p.name}</h2>${launch}</a>
 <b>${p.title}</b><p>${p.summary}</p><div class="tags">${p.tags.map((t) => `<a href="/projects?tag=${encodeURIComponent(t)}">${t}</a>`).join("")}</div>
 <a class="launch" href="/${p.slug}/">打开应用 ${arrow}</a></div></article>`,
      )
      .join("") +
    "</div>"
  );
}
const post = `<a class="post" href="/blog/approval"><small>工程笔记　/　SQLite</small><h2>两个人同时点了通过，会发生什么？ ${launch}</h2></a>`;
export default function portfolio(app) {
  app.get("/", (_, res) =>
    res.send(
      layout(
        "全栈开发作品集",
        `
<section class="hero">
<div class="collection-title"><h1>开放日协作工具</h1><a href="#lab">试用互动演示 ↓</a></div>
<div class="spread" id="collection">
<div class="catalog"><div class="index">${projects.map((p, i) => `<button data-project="${p.slug}" aria-pressed="${i === 0}"><small>0${i + 1}</small><strong>${p.name}</strong><span>${p.title}</span></button>`).join("")}</div>
<p class="project-description" aria-live="polite">${projects[0].summary}</p></div>
<div class="screen"><div class="line"><b>${projects[0].title}</b><a href="/teamflow/">进入应用 ↗</a></div>
<img src="/teamflow.png" alt="TeamFlow 应用界面" fetchpriority="high">
<div class="caption"><code>${projects[0].tags.join(" · ")}</code><a href="/projects/teamflow">项目详情 ↗</a></div></div>
</div></section>
<section id="projects"><div class="line"><h2>全部作品 <sup>03</sup></h2><a href="/projects">技术标签筛选 ↗</a></div>
<div class="grid">${projects.map((p) => `<a href="/projects/${p.slug}" data-slug="${p.slug}"><figure><img src="/${p.slug}.png" alt="${p.title}预览"></figure><div class="line"><strong>${p.name}</strong>↗</div><b>${p.title}</b><p>${p.summary}</p><code>${p.tags.join(" · ")}</code></a>`).join("")}</div></section>`,
      ),
    ),
  );
  app.get("/projects", (req, res) => {
    const tag = req.query.tag,
      items = projects.filter((p) => !tag || p.tags.includes(tag));
    res.send(
      layout(
        "项目",
        '<h1>项目索引</h1><p>本地可运行 · 点击技术标签筛选</p><div class="tags"><a class="' +
          (!tag ? "selected" : "") +
          '" href="/projects">全部</a>' +
          [...new Set(projects.flatMap((p) => p.tags))]
            .map(
              (t) =>
                '<a class="' +
                (t === tag ? "selected" : "") +
                '" href="?tag=' +
                encodeURIComponent(t) +
                '">' +
                t +
                "</a>",
            )
            .join("") +
          "</div>" +
          (items.length
            ? cards(items)
            : "<p>暂无匹配项目，点击全部清空筛选。</p>"),
      ),
    );
  });
  for (const p of projects)
    app.get("/projects/" + p.slug, (_, res) =>
      res.send(
        layout(
          p.name,
          `<section class="reading"><a href="/projects">← 项目索引</a><h1>${p.name}</h1><p>${p.summary}</p><a class="cta" href="/${p.slug}/">运行应用 ↗</a><img class="cover real" src="/${p.slug}.png" alt="本地实测界面"><h2>需要解决的问题</h2><p>${p.problem}</p><h2>实现方式</h2><p>${p.solution}</p><h2>本地复现</h2><p>${p.proof}</p><p>源码入口　<code>${p.source}</code></p><h2>当前限制</h2><p>${p.limit}</p></section>`,
        ),
      ),
    );
  app.get("/blog", (_, res) =>
    res.send(layout("技术文章", "<h1>技术文章</h1>" + post)),
  );
  app.get("/blog/approval", (_, res) =>
    res.send(
      layout(
        "并发审批",
        `<section class="reading"><a href="/blog">← 技术文章</a><h1>两个人同时点了通过，会发生什么？</h1><small>2026-12-17 · TeamFlow</small><p><a href="#version">版本检查</a>　<a href="#retry">重试</a>　<a href="#check">复现</a></p><h2 id="version">让版本号参与写入</h2><p>许澄和周言都看到了版本 1 的待审申请。许澄先通过，申请变成版本 2。周言仍带着版本 1 提交驳回时，服务端会拒绝这次操作并返回 409。</p><pre>UPDATE requests SET status=?, version=?
WHERE tid=? AND id=? AND version=?</pre><button onclick="navigator.clipboard.writeText(document.querySelector('pre').textContent).then(()=>this.textContent='已复制')">复制 SQL</button><p>在单进程版本中，BEGIN IMMEDIATE 先取得写事务。服务端重新读取成员角色和申请，再检查版本。只有更新成功，才写同一版本的审计记录。任一步骤失败，事务回滚。</p><h2 id="retry">同一次操作的网络重试</h2><p>如果提交已经成功，但响应在途中丢失，客户端可以用原来的幂等键重试。服务端在授权后查询回执，并比对请求摘要。相同请求返回原结果，换了决定再用旧键则报冲突。</p><h2 id="check">本地复现</h2><p>从两个独立浏览器打开同一张待审批申请，分别用许澄和周言登录。先后提交决定，观察第二个窗口里的最新版本和备注，再核对时间线只有一次决定。</p><a href="/projects/teamflow">阅读项目案例 →</a></section>`,
      ),
    ),
  );
  app.get("/about", (_, res) =>
    res.send(
      layout(
        "关于",
        `<section class="reading"><h1>关于我</h1><p>全栈开发方向 · 关注权限边界、数据一致性和实时交互。</p><p>这个作品集围绕虚构的社团开放日构建。你可以从 <a href="/projects/teamflow">TeamFlow 的审批事务</a>、<a href="/projects/doclens">DocLens 的文档检索</a> 和 <a href="/projects/boardroom">Boardroom 的协同编辑</a> 查看实现与复现步骤。</p>${email ? '<a href="mailto:' + email + '">' + email + "</a>" : "<small>本地展示版 · 尚未填写个人联系方式</small>"} ${resume}</section>`,
      ),
    ),
  );
  app.get("/robots.txt", (_, res) =>
    res
      .type("text")
      .send(
        "User-agent: *\nDisallow: /api/\nDisallow: /teamflow/\nDisallow: /boardroom/\nDisallow: /doclens/",
      ),
  );
  app.get("/sitemap.xml", (_, res) =>
    res
      .type("xml")
      .send(
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
          [
            "/",
            "/projects",
            "/blog",
            "/blog/approval",
            "/about",
            ...projects.map((p) => "/projects/" + p.slug),
          ]
            .map(
              (url) =>
                "<url><loc>" +
                e(
                  process.env.ORIGIN ||
                    "http://localhost:" + (process.env.PORT || 3000),
                ) +
                url +
                "</loc></url>",
            )
            .join("") +
          "</urlset>",
      ),
  );
  app.use((_, res) =>
    res
      .status(404)
      .send(layout("404", '<h1>404</h1><a href="/">返回首页 →</a>')),
  );
}
