export function playground(projects) {
  const $ = (selector) => document.querySelector(selector);
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const tabs = projects
    .map((p, i) => '<button data-p="' + i + '">' + p.name + "</button>")
    .join("");
  $("main").insertAdjacentHTML(
    "beforeend",
    `
<section id="lab"><small>PLAYGROUND　/　本地演示</small><h2>试一试，协作如何发生</h2>
<div class="picker">${tabs.replaceAll("data-p", "data-demo")}</div>
<div class="sandbox"><div><h3></h3><p></p><a class="full"></a></div><div class="example"></div></div></section>
<section id="notes"><small>ENGINEERING　/　工程笔记</small><h2>三个实现细节</h2>
${[
  [
    "两人同时审批，哪次操作生效？",
    "审批请求携带当前版本号。第一位审批人成功提交后，版本随之更新。第二个请求仍携带旧版本，服务器会返回 409，提示重新读取申请。",
    "/blog/approval",
  ],
  [
    "为什么要区分停止入场和参观结束？",
    "同一份手册里有两个时间。DocLens 先按词组检索匹配段落，再把引用编号交给读者核对。没有匹配内容时，会提示资料不足。",
    "/projects/doclens",
  ],
  [
    "断线时移动的图形，重连后如何保留？",
    "白板把图形保存在 Y.Map 中，拖动结束后才写入位置变化。重连时同步差异，让不同图形上的修改都能保留下来。",
    "/projects/boardroom",
  ],
]
  .map(
    ([q, a, url], i) =>
      "<details><summary>0" +
      (i + 1) +
      "　" +
      q +
      "</summary><p>" +
      a +
      '</p><a href="' +
      url +
      '">继续阅读 ↗</a></details>',
  )
  .join("")}
</section><section id="about"><small>ABOUT　/　关于开发</small><h2>一场开放日，三个协作场景</h2><p>我用社团开放日串起了三个全栈项目。它们共用一个 Node.js 服务和登录会话，分别用来验证组织权限、文档检索和实时协作。演示中的组织与资料均为虚构。</p><a class="cta" href="/about">关于与联系 ↗</a></section>`,
  );
  const example = $(".example");
  let mapObserver;
  function demo(i) {
    mapObserver?.disconnect();
    const p = projects[i];
    document
      .querySelectorAll("[data-demo]")
      .forEach((b) => b.setAttribute("aria-pressed", +b.dataset.demo === i));
    $(".sandbox h3").textContent = p.name;
    $(".sandbox p").textContent = [
      "模拟一张场地申请。提交后，以审批人身份决定是否通过。",
      "选择一个问题，看看手册如何支持答案。",
      "把签到台拖到合适的位置，也可以先点签到台，再用方向键移动。",
    ][i];
    $(".full").href = "/" + p.slug + "/";
    $(".full").textContent = "打开完整应用 ↗";
    if (i === 0) {
      let state = 0;
      const update = () => {
        example.innerHTML =
          '<strong>多功能厅 · 场地申请</strong><p role="status">' +
          ["草稿", "已提交，等待审批", "已通过", "已驳回"][state] +
          "</p>" +
          (state === 1
            ? "<button>通过</button> <button>驳回</button>"
            : "<button>" + (state ? "重新演示" : "提交申请") + "</button>");
        example.querySelectorAll("button").forEach(
          (b, k) =>
            (b.onclick = () => {
              state = state === 1 ? 2 + k : state ? 0 : 1;
              update();
            }),
        );
      };
      update();
    } else if (i === 1) {
      example.innerHTML =
        '<button>最晚几点入场？</button> <button>午餐多少钱？</button><p role="status">请选择问题</p>';
      example
        .querySelectorAll("button")
        .forEach(
          (b, k) =>
            (b.onclick = () =>
              (example.querySelector("p").innerHTML = k
                ? "手册里没有午餐价格信息。"
                : "最晚 15:30 入场。<br>引用 S02　15:30 停止入场，16:30 参观结束。")),
        );
    } else {
      example.innerHTML =
        '<div class="map"><span>展区</span><button>签到台</button></div>';
      const map = $(".map"),
        b = $(".map button");
      function move(x, y) {
        b.style.left =
          Math.max(0, Math.min(map.clientWidth - b.offsetWidth, x)) + "px";
        b.style.top =
          Math.max(0, Math.min(map.clientHeight - b.offsetHeight, y)) + "px";
      }
      b.onpointerdown = (e) => b.setPointerCapture(e.pointerId);
      b.onpointermove = (e) => {
        if (b.hasPointerCapture(e.pointerId)) {
          const r = map.getBoundingClientRect();
          move(
            e.clientX - r.left - b.offsetWidth / 2,
            e.clientY - r.top - b.offsetHeight / 2,
          );
        }
      };
      b.onkeydown = (e) => {
        if (e.key.startsWith("Arrow")) {
          e.preventDefault();
          e.stopPropagation();
          move(
            b.offsetLeft + ({ ArrowRight: 10, ArrowLeft: -10 }[e.key] || 0),
            b.offsetTop + ({ ArrowDown: 10, ArrowUp: -10 }[e.key] || 0),
          );
        }
      };
      mapObserver = new ResizeObserver(() => move(b.offsetLeft, b.offsetTop));
      mapObserver.observe(map);
    }
    if (!reduce.matches)
      example.animate([{ opacity: 0.2, translate: "0 10px" }, {}], {
        duration: 280,
      });
  }
  document
    .querySelectorAll("[data-demo]")
    .forEach((b) => (b.onclick = () => demo(+b.dataset.demo)));
  demo(0);
}
export function observePanels(selector) {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const panels = document.querySelectorAll(selector);
  const active = new WeakMap();
  const shown = new WeakSet();
  let lastScroll = scrollY;
  const reveal = new IntersectionObserver(
    (entries) => {
      const direction = scrollY < lastScroll ? -1 : 1;
      lastScroll = scrollY;
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting) {
          shown.delete(target);
          active.get(target)?.cancel();
          continue;
        }
        if (shown.has(target) || reduce.matches) continue;
        shown.add(target);

        const order =
          target.matches(".grid a") && innerWidth > 790
            ? Array.from(target.parentElement.children).indexOf(target)
            : 0;
        active.set(
          target,
          target.animate(
            [
              {
                opacity: 0.35,
                translate: "0 " + direction * 34 + "px",
                scale: 0.973,
              },
              {
                opacity: 1,
                translate: "0 " + direction * -2 + "px",
                scale: 1.002,
                offset: 0.78,
              },
              { opacity: 1, translate: "0 0", scale: 1 },
            ],
            {
              duration: 520,
              delay: order * 65,
              easing: "cubic-bezier(.2,.65,.32,1)",
              fill: "backwards",
            },
          ),
        );
      }
    },
    { rootMargin: "-65px 0px -16px" },
  );
  panels.forEach((panel) => reveal.observe(panel));
  reduce.addEventListener("change", () =>
    panels.forEach((panel) => active.get(panel)?.cancel()),
  );
}
