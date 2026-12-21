const $ = (s) => document.querySelector(s);
const dialog = $("dialog");
const phases = ["需求", "设计", "开发", "验收", "发布", "观察"];
const icons = [
  "M3 4h7v16H3zM14 4h7v6h-7zM14 14h7v6h-7z",
  "M4 4h16v16H4zM8 11l3 3 5-5",
  "M3 6h18M3 12h12M3 18h16",
  "M3 20v-2a6 5 0 0 1 12 0v2M9 4a3.5 3.5 0 1 0 .01 0M16 5q6 3 0 6M17 14q4 1 4 6",
  "M2 12h5l3-8 4 16 3-8h5",
  "M5 12l4 4L19 6",
  "M9 6l6 6-6 6",
  "M5 5l14 14M19 5L5 19",
  "M12 4v16M4 12h16",
  "M4 5l10 7-10 7zM19 5v14",
  "M4 6h16M4 12h16M4 18h16M8 4v4M15 10v4M10 16v4",
  "M4 4v16M12 4v10M20 4v13",
];
icons.push(
  "M3 6h6v5H3zM15 13h6v5h-6zM9 8h3v8h3",
  "M5 3h10l4 4v14H5zM14 3v5h5M9 12h6M9 16h5",
  "M5 3h14v18H5zM9 3v18M13 8h3M13 12h3",
  "M2 6h8l2 3h10v11H2zM12 11v6M9 14h6",
  "M10 14l4-4M7 11l-2 2a4 4 0 0 0 6 6l2-2M17 13l2-2a4 4 0 0 0-6-6l-2 2",
);
function icon(i, w = 17) {
  return (
    '<svg aria-hidden="true" width="' +
    w +
    '" height="' +
    w +
    '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="' +
    icons[i] +
    '"/></svg>'
  );
}
const pages = [
  "需求看板",
  "待我审批",
  "流转日志",
  "Agent 负载",
  "运维 SRE",
  "全链路追踪",
  "项目文档",
  "项目记忆",
  "项目接入",
  "外部系统",
];
const states = {
  all: "全部需求",
  run: "并行中",
  wait: "待审批",
  stop: "已阻塞",
  done: "已完成",
};
const roles = {
  PM: ["产品经理", "#fcead2"],
  UI: ["设计师", "#f8e1ea"],
  iOS: ["客户端研发", "#daebfb"],
  BE: ["后端研发", "#e3e7f8"],
  QA: ["测试工程师", "#d7f3e8"],
  SRE: ["可靠性工程师", "#ffebd9"],
  APP: ["应用发布", "#e8eced"],
};
const avatar = (r) =>
  '<b class="avatar" style="--t:' + roles[r][1] + '">' + r + "</b>";
const escapeText = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
const key = "studio-demo-v2-" + prefix;
let page = location.hash === "#trace" ? 5 : 0,
  filter = "all",
  view = 0,
  search = "",
  timer,
  data;
function jobs(t, n = t.stage) {
  return (
    [
      [["PM", "确定范围和验收标准"]],
      [["UI", t.hint && !t.server ? t.hint : "完成交互原型"]],
      [
        ["iOS", t.task],
        ...(t.server ? [["BE", "实现接口与鉴权"]] : []),
        ["QA", "准备边界测试用例"],
      ],
      [
        ["QA", "功能回归"],
        ["UI", "核对设计还原度"],
      ],
      t.server
        ? [["SRE", "灰度部署并检查错误率"]]
        : [["APP", "提交审核并模拟上线"]],
      t.server ? [["SRE", "观察延迟与错误率"]] : [["QA", "验证线上版本"]],
    ][n] || []
  );
}
const active = (t) => jobs(t).filter(([r]) => !t.finished.includes(r));
function init() {
  const tasks = seed.map(([title, stage, state, task, server, hint], i) => ({
    id: prefix + "-" + (base + i),
    title,
    stage,
    state,
    task,
    server,
    hint,
    finished: [],
  }));
  data = { tasks, events: [], clock: 540 };
  for (let n = 0; n <= 6; n++)
    for (const t of tasks)
      if (t.stage >= n)
        log(
          t,
          n === 6
            ? "观察完成，关闭需求"
            : "进入" +
                phases[n] +
                "阶段 · " +
                jobs(t, n)
                  .map((a) => a[0])
                  .join(" / "),
          n,
        );
  for (const t of [...tasks].reverse())
    if (t.state !== "done") log(t, summary(t));
}
try {
  data = JSON.parse(localStorage.getItem(key));
} catch {}
if (!data) init();
function log(t, msg, stage = t.stage) {
  const m = (data.clock += 5);
  const stamp =
    (m >= 1440 ? "第" + (1 + Math.floor(m / 1440)) + "天 " : "") +
    new Date(m * 60000).toISOString().slice(11, 16);
  data.events.unshift({ id: t.id, msg, stamp, stage, run: refs(t)[7] });
}
function summary(t) {
  if (t.state === "wait")
    return t.stage === 1 ? t.hint || "等待设计确认" : "等待发布授权";
  if (t.state === "stop") return t.hint || "等待回滚";
  if (t.state === "done") return "已完成观察";
  return (
    active(t)
      .map((a) => a[0])
      .join(" + ") +
    " · " +
    (t.stage === 2 && active(t).length === jobs(t).length
      ? "并行开发与测试准备"
      : active(t)[0][1])
  );
}
function next(t) {
  t.finished = [];
  t.stage++;
  t.state = t.stage === 6 ? "done" : t.stage === 4 ? "wait" : "run";
  log(t, (phases[t.stage] || "已完成") + " · " + summary(t));
}
function change(t, action, role) {
  if (action === "rollback") {
    log(t, "停止发布 · " + refs(t).slice(2, 6).join(" / "));
    t.stage = 2;
    t.finished = [];
    t.state = "run";
    t.revision = (t.revision || 1) + 1;
    log(t, "SRE 回滚至上一稳定版本，交由研发修复并重新验收");
  } else if (action === "reject") {
    if (t.stage === 4) log(t, "退回构建 · " + refs(t).slice(2, 6).join(" / "));
    t.stage = t.stage === 1 ? 1 : 2;
    t.state = "run";
    t.finished = [];
    t.revision = (t.revision || 1) + 1;
    log(t, "审批退回，重新进入" + phases[t.stage]);
  } else if (action === "approve") {
    log(t, "负责人批准" + phases[t.stage]);
    if (t.stage === 1) next(t);
    else t.state = "run";
  } else if (t.state === "run") {
    for (const [r, task] of active(t))
      if (!role || role === r) {
        t.finished.push(r);
        log(t, r + " 已完成 · " + task);
      }
    if (!active(t).length) {
      if (t.stage === 1) {
        t.state = "wait";
        log(t, "已提交原型，等待设计确认");
      } else next(t);
    }
  }
}
const get = (id) => data.tasks.find((t) => t.id === id);
const count = (s) =>
  data.tasks.filter((t) => s === "all" || s === t.state).length;
const badge = (t, label = states[t.state]) =>
  '<span class="badge ' + t.state + '"><i class="dot"></i>' + label + "</span>";
function toast(msg) {
  clearTimeout(timer);
  $("#toast").textContent = msg;
  timer = setTimeout(() => ($("#toast").textContent = ""), 3000);
}
function save() {
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch {
    toast("浏览器无法保存，当前操作仅在本页生效");
  }
  render();
}
function advance() {
  const batch = data.tasks.filter((t) => t.state === "run");
  batch.forEach((t) => change(t, "finish"));
  save();
  toast("本轮并行推进 " + batch.length + " 条需求，审批和阻塞项保留原状态");
}
function go(n) {
  page = n;
  query = "";
  archived = false;
  filter = "all";
  search = "";
  render();
}
function render() {
  prepare();
  if (!get(selected)) selected = prefix + "-" + (base + 7);

  $("nav").innerHTML = pages
    .map(
      (p, i) =>
        (i === 0
          ? "<label>项目工作台</label>"
          : i === 5
            ? "<label>追踪与知识</label>"
            : i === 8
              ? "<label>项目设置</label>"
              : i === 3
                ? "<label>团队与服务</label>"
                : "") +
        '<button class="' +
        (i === page ? "active" : "") +
        '" onclick="go(' +
        i +
        ')">' +
        icon(i < 5 ? i : i + 7) +
        p +
        (i === 1 ? "<b>" + count("wait") + "</b>" : "") +
        "</button>",
    )
    .join("");
  if (page >= 5) return workspace();
  const intro = [
    count("run") +
      " 条需求正在并行推进，" +
      count("wait") +
      " 条等待审批，" +
      count("stop") +
      " 条阻塞。",
    "仅模拟设计确认和发布授权，操作会写入流转日志。",
    "按模拟时间倒序排列，点击事件查看完整需求。",
    "同一岗位可分配给多个需求，按当前未完成的任务统计。",
    "后端研发负责接口与修复，SRE 负责灰度部署、监控和回滚。",
  ];
  $("main").innerHTML =
    '<div class="heading"><div><h1>' +
    pages[page] +
    "</h1><p>" +
    intro[page] +
    "</p></div>" +
    (page === 0
      ? '<div class="tools end"><button class="outline" onclick="createTask()">' +
        icon(8) +
        '新建需求</button><button class="primary" onclick="advance()" ' +
        (count("run") ? "" : "disabled") +
        ">" +
        icon(9) +
        "并行推进一轮</button></div>"
      : "") +
    '</div><div id="content"></div>';
  const box = $("#content");
  if (!page) {
    box.innerHTML =
      '<div class="metric">' +
      Object.keys(states)
        .map(
          (s) =>
            "<button onclick=\"choose('" +
            s +
            '\')" data-s="' +
            s +
            '">' +
            states[s] +
            '<strong style="color:var(--fg)" class="' +
            s +
            '">' +
            count(s) +
            "</strong></button>",
        )
        .join("") +
      "</div>" +
      '<div class="tabs"><button onclick="view=0;list()">' +
      icon(10) +
      '流转矩阵</button><button onclick="view=1;list()">' +
      icon(11) +
      '阶段看板</button><input aria-label="搜索需求" type="search" placeholder="搜索名称或编号" oninput="search=this.value;list()"><select aria-label="筛选状态" onchange="choose(this.value)">' +
      Object.entries(states)
        .map(([s, v]) => '<option value="' + s + '">' + v + "</option>")
        .join("") +
      '</select></div><div id="tasks"></div>';
    $(".tabs input").value = search;
    list();
    box.insertAdjacentHTML(
      "beforeend",
      '<div class="columns"><section><div class="line"><h2>最近流转</h2><button class="end" onclick="go(2)">全部日志 ' +
        icon(6, 14) +
        "</button></div>" +
        events(data.events.slice(0, 4)) +
        '</section><section><div class="line"><h2>并行负载</h2><button class="end" onclick="go(3)">全部岗位 ' +
        icon(6, 14) +
        "</button></div>" +
        loadRows(true) +
        "</section></div>",
    );
  } else {
    const waiting = data.tasks.filter((t) => t.state === "wait");
    const servers = data.tasks.filter((t) => t.server);
    box.innerHTML =
      "<br>" +
      [
        null,
        waiting.map(item).join("") || "<p>审批已处理完毕</p>",
        events(data.events),
        loadRows(false),
        "<h2>云服务变更 · 模拟环境</h2><p>灰度错误率超过 1% 时暂停发布，可在需求详情模拟回滚。所有指标均为虚构。</p>" +
          servers.map(item).join("") +
          "<br><h2>运维事件</h2>" +
          events(
            data.events.filter(
              (e) => get(e.id).server && /SRE|灰度|观察/.test(e.msg),
            ),
          ),
      ][page];
  }
}
function choose(s) {
  filter = s;
  list();
}
const openAttr = (t) => "onclick=\"detail('" + t.id + "')\"";
function item(t) {
  return (
    '<button class="entry" ' +
    openAttr(t) +
    "><code>" +
    t.id +
    "</code><span>" +
    t.title +
    "<p>" +
    summary(t) +
    "</p></span>" +
    badge(t) +
    icon(6) +
    "</button>"
  );
}
function events(rows) {
  return (
    rows
      .map(
        (e) =>
          '<button class="entry" ' +
          openAttr(e) +
          "><time>" +
          e.stamp +
          "</time><span>" +
          get(e.id).title +
          "<p>" +
          e.msg +
          "</p></span>" +
          icon(6, 14) +
          "</button>",
      )
      .join("") || "<p>暂无记录</p>"
  );
}
function loadRows(short) {
  const rows = Object.keys(roles)
    .map((r) => [
      r,
      data.tasks.filter(
        (t) => t.state === "run" && active(t).some((a) => a[0] === r),
      ),
    ])
    .sort((a, b) => b[1].length - a[1].length);
  return rows
    .slice(0, short ? 4 : rows.length)
    .map(
      ([r, ts]) =>
        '<div class="entry">' +
        avatar(r) +
        "<span>" +
        roles[r][0] +
        "<p>" +
        (ts
          .map(
            (t) =>
              '<button style="padding:0 6px 0 0;text-decoration:underline" ' +
              openAttr(t) +
              ">" +
              t.title +
              "</button>",
          )
          .join("") || "空闲") +
        "</p></span>" +
        ts.length +
        " 项</div>",
    )
    .join("");
}
function list() {
  const ts = data.tasks.filter(
    (t) =>
      (filter === "all" || filter === t.state) &&
      searchable(t).includes(search.trim().toLowerCase()),
  );
  $(".tabs select").value = filter;
  document
    .querySelectorAll(".tabs button")
    .forEach((b, i) => b.classList.toggle("active", view === i));
  document
    .querySelectorAll(".metric button")
    .forEach((b) => b.classList.toggle("selected", b.dataset.s === filter));
  $("#tasks").innerHTML = !ts.length
    ? '<div class="empty">没有匹配的需求 <button class="outline" onclick="go(0)">清空筛选</button></div>'
    : view
      ? '<div class="board">' +
        [...phases, "完成"]
          .map((name, i) => {
            const group = ts.filter((t) => t.stage === i);
            return (
              "<section><h3>" +
              name +
              "　" +
              group.length +
              "</h3>" +
              group
                .map(
                  (t) =>
                    '<button class="tile" ' +
                    openAttr(t) +
                    "><code>" +
                    t.id +
                    "</code><b>" +
                    t.title +
                    "</b>" +
                    badge(t) +
                    "<p>" +
                    summary(t) +
                    "</p></button>",
                )
                .join("") +
              "</section>"
            );
          })
          .join("") +
        "</div>"
      : '<div class="legend"><span><i class="dot" style="color:teal"></i>已通过</span><span>空心节点为待开始</span><span class="end">点击需求查看流转详情</span></div><div class="grid"><div class="track head"><span>需求名称 · ' +
        ts.length +
        "</span>" +
        phases.map((s) => "<span>" + s + "</span>").join("") +
        "<span>当前任务</span></div>" +
        ts.map(track).join("") +
        "</div>";
}
function track(t) {
  return (
    '<button class="track" ' +
    openAttr(t) +
    '><span class="desc">' +
    t.title +
    "<code>" +
    t.id +
    "</code></span>" +
    phases
      .map((name, n) => {
        const past = n < t.stage,
          now = n === t.stage;
        return (
          '<span class="node ' +
          (past ? "past" : now ? "current " + t.state : "") +
          '">' +
          (now
            ? badge(t, t.state === "run" ? "进行中" : states[t.state])
            : '<i class="point">' + (past ? icon(5, 14) : "") + "</i>") +
          "<em>" +
          name +
          "</em></span>"
        );
      })
      .join("") +
    '<span class="note">' +
    (t.state === "done"
      ? badge(t)
      : t.state === "run"
        ? active(t)
            .map((a) => a[0])
            .join(" + ")
        : t.state === "stop"
          ? "SRE · 错误率超标"
          : t.stage === 1
            ? "等待设计确认"
            : "等待发布授权") +
    icon(6, 15) +
    "</span></button>"
  );
}
function show(html, actions = "") {
  dialog.innerHTML =
    '<article><div class="row"><small>' +
    project +
    '　/　模拟数据</small><button class="end" aria-label="关闭" onclick="dialog.close()">' +
    icon(7) +
    "</button></div>" +
    html +
    "</article>" +
    (actions ? '<div class="actions">' + actions + "</div>" : "");
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}
dialog.onclick = (e) => {
  if (e.clientX < dialog.getBoundingClientRect().left && e.detail)
    dialog.close();
};
function detail(id) {
  const t = get(id);
  const act = (action, label, role = "", cls = "primary") =>
    '<button class="' +
    cls +
    '" onclick="apply(\'' +
    id +
    "','" +
    action +
    "','" +
    role +
    "')\">" +
    label +
    "</button>";
  const steps = phases
    .map((name, i) => {
      const now = i === t.stage,
        pass = i < t.stage;
      const tasks = jobs(t, i)
        .map(([r, task]) => {
          const done = pass || (now && t.finished.includes(r));
          return (
            '<div class="work"><span>' +
            r +
            " · " +
            task +
            "</span>" +
            (done
              ? "已完成"
              : now && t.state === "run"
                ? act("finish", "完成", r, "outline")
                : now
                  ? states[t.state]
                  : "待开始") +
            "</div>"
          );
        })
        .join("");
      return (
        '<div class="step ' +
        (now ? "now " + t.state : pass ? "pass" : "") +
        '"><b>' +
        name +
        "</b>　" +
        (pass ? "已通过" : now ? badge(t) : "待开始") +
        (now
          ? tasks
          : "<p>" +
            jobs(t, i)
              .map((a) => a.join(" · "))
              .join("，") +
            "</p>") +
        "</div>"
      );
    })
    .join("");
  const info = t.server
    ? "<h2>SRE · 灰度监控</h2><p>" +
      (t.state === "stop"
        ? "错误率 3.6% ＞ 1% 阈值，P95 延迟 820 ms。已停止扩大发布。回滚后重新开发、验收和审批。"
        : t.stage < 4 || t.state === "wait"
          ? "尚未部署，等待验收与授权。"
          : "错误率 0.2% · P95 延迟 148 ms，未触发告警。") +
      "</p>"
    : "";
  const history = data.events
    .filter((e) => e.id === id)
    .map(
      (e) =>
        '<div class="entry"><time>' +
        e.stamp +
        "</time><span>" +
        e.msg +
        "</span></div>",
    )
    .join("");
  show(
    "<code>" +
      id +
      "</code><h1>" +
      t.title +
      "</h1><p>" +
      summary(t) +
      '</p><button class="outline jump" onclick="trace(\'' +
      id +
      "')\">查看全链路与关联资料 →</button>" +
      info +
      "<h2>需求流转 · " +
      t.stage +
      " / 6</h2>" +
      steps +
      "<h2>流转日志</h2>" +
      history,
    t.state === "run"
      ? act("finish", "完成本阶段任务")
      : t.state === "wait"
        ? act("reject", "退回修改", "", "outline") +
          act("approve", t.stage === 1 ? "确认设计" : "模拟批准发布")
        : t.state === "stop"
          ? act("rollback", "模拟回滚并退回研发")
          : '<button class="outline" onclick="dialog.close()">关闭</button>',
  );
}
function apply(id, action, role) {
  change(get(id), action, role);
  save();
  detail(id);
}
function resetDemo() {
  show(
    "<h1>恢复初始演示？</h1><p>将清除本项目的模拟操作和新增需求。</p>",
    '<button onclick="dialog.close()">取消</button><button class="primary" onclick="dialog.close();init();page=0;view=0;filter=\'all\';search=\'\';save()">确认重置</button>',
  );
}
function createTask() {
  show(
    '<h1>新建模拟需求</h1><form><label>需求名称<input required maxlength="24" placeholder="填写需求名称" autofocus></label><label>涉及范围<select><option>仅客户端</option><option>客户端 + 后端 + SRE</option></select></label><button class="primary">加入需求分析</button></form>',
  );
  $("form").onsubmit = (e) => {
    e.preventDefault();
    const name = $("form input").value.trim();
    if (!name) return;
    const t = {
      id: prefix + "-" + (base + data.tasks.length),
      title: escapeText(name),
      server: !!$("form select").selectedIndex,
      stage: 0,
      state: "run",
      task: "完成客户端开发",
      finished: [],
    };
    data.tasks.unshift(t);
    log(t, "PM 开始需求分析");
    search = "";
    filter = "all";
    save();
    detail(t.id);
  };
}
render();
