// Demo-only records live alongside the board in its per-project browser store.
let selected,
  roleScope = "全部岗位",
  tab = 0,
  query = "",
  archived = false;
const providers = ["GitHub Issues", "Jira"];
const remoteIDs = ["#128", "APP-672"];
const types = ["产品需求", "交互设计", "测试报告", "技术决策", "发布说明"];
const scope = ["项目全员", "当前需求", "iOS 研发", "测试工程师", "SRE"];
const anchor = (i) => prefix + "-" + (base + i);
const opt = (items, value) =>
  items
    .map(
      (v) =>
        "<option " + (v === value ? "selected" : "") + ">" + v + "</option>",
    )
    .join("");
const btn = (label, fn, c = "outline") =>
  `<button class="${c}" onclick="${fn}">${label}</button>`;
const chip = (text, state = "run") =>
  `<span class="badge ${state}">${text}</span>`;
function prepare() {
  if (data.space) return;
  data.space = {
    folder: examples.folder,
    connected: providers.map((name) => name === "GitHub Issues"),
    records: [],
  };
  const add = (i, kind, category, name, body, source) =>
    data.space.records.push({
      id: anchor(i),
      kind,
      category,
      name,
      body,
      source,
      version: 1,
    });
  const completed = get(anchor(7));
  add(7, 0, types[0], completed.title + " · 验收标准", examples.goal, "PRD.md");
  add(
    7,
    0,
    types[1],
    completed.title + " · 交互规范",
    examples.ui,
    "design.md",
  );
  add(7, 0, types[2], completed.title + " · 回归记录", examples.tests, "qa.md");
  add(
    7,
    0,
    types[4],
    completed.title + " · 发布说明",
    completed.task + "。通过回归与审批后发布，完成线上观察。",
    "release.md",
  );
  add(7, 1, scope[0], "保留已确认的交互约定", examples.rule, "设计评审");
  add(
    0,
    0,
    types[0],
    get(anchor(0)).title + " · 统计口径",
    examples.note,
    "PRD.md",
  );
  add(0, 1, scope[1], "统计周期与跨日计算", examples.note, "产品评审");
  add(
    3,
    1,
    scope[4],
    "灰度异常处理",
    "错误率超过 1% 时暂停扩大发布，回滚后重新验收。",
    "故障复盘",
  );
  add(
    1,
    0,
    types[3],
    "接口访问控制",
    "服务端逐次校验成员权限，权限撤销后立即失效。",
    "ADR-001.md",
  );
  completed.external = "GitHub Issues #92";
}
const related = (id, kind) =>
  data.space.records.filter((r) => r.id === id && r.kind === kind && !r.off);
function refs(t) {
  const num = Number(t.id.split("-").pop()) - base;
  const rev = t.revision || 1;
  return [
    t.external || "本地提出",
    "feature/" + t.id.toLowerCase(),
    "PR #" + (42 + num * 10 + rev - 1),
    (0xa32cde1 + num * 453 + rev).toString(16),
    "CI-" + (430 + num * 10 + rev),
    examples.version + "." + (80 + num * 10 + rev),
    t.id + "-TC01",
    t.id + "-RUN-" + rev,
  ];
}
function searchable(t) {
  const a = refs(t);
  return [
    t.id,
    t.title,
    ...tickets(t).map((k) => fullID(t, k) + " " + k.name),
    a[0],
    a[7],
    ...(t.stage >= 2 ? a.slice(1, 4) : []),
    ...(t.stage >= 3 ? [a[4], a[6]] : []),
    ...(t.stage >= 4 ? [a[5]] : []),
    ...data.space.records
      .filter((r) => r.id === t.id && !r.off)
      .map((r) => r.name),
  ]
    .join(" ")
    .toLowerCase();
}
function lookup() {
  show(
    '<h1>搜索需求与交付记录</h1><p>输入需求或工单编号、外部引用、提交 SHA、PR 或文档名</p><input id="lookup" type="search" placeholder="例如 ' +
      anchor(7) +
      ' 或 #92"><div id="hits"></div>',
  );
  const input = $("#lookup");
  input.focus();
  input.oninput = () => {
    const matches = data.tasks.filter((t) =>
      searchable(t).includes(input.value.trim().toLowerCase()),
    );
    $("#hits").innerHTML =
      matches
        .map((t) => {
          const k = tickets(t).find(
            (k) =>
              fullID(t, k).toLowerCase() === input.value.trim().toLowerCase(),
          );
          const action = k
            ? "openTickets('" + t.id + "'," + k.no + ")"
            : "trace('" + t.id + "')";
          return `<button class="entry" onclick="${action}"><span><code>${t.id} · ${refs(t)[0]}</code><br>${t.title}</span>${badge(t)}</button>`;
        })
        .join("") || "<p>没有关联的需求</p>";
  };
  input.oninput();
}
document.addEventListener("keydown", (e) => {
  if (!dialog.open && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
    e.preventDefault();
    lookup();
  }
});
function trace(id) {
  dialog.close();
  selected = id;
  tab = 0;
  go(5);
  window.scrollTo(0, 0);
}
function workspace() {
  const intro = [
    "按需求 ID 串联每次交接、交付物和发布结果。",
    "按需求管理文档，修改保留版本历史。",
    "按来源与适用范围管理长期约定，停用后不再加入上下文。",
    "选择真实文件夹进入独立只读工作区，或使用下方的模拟项目。",
    "使用虚构工单预览只读同步，不访问网络或写回外部系统。",
  ][page - 5];
  const action =
    page === 5
      ? btn("项目接入", "go(8)")
      : page < 8
        ? btn(
            "+ 新增" + (page === 6 ? "文档" : "记忆"),
            "editRecord(-1)",
            "primary",
          )
        : page === 8
          ? `<a class="localLink" href="project.html">选择本地文件夹 →</a> ${btn("模拟接入项目", "connect()")}`
          : "";
  $("main").innerHTML =
    `<div class="heading"><div><h1>${pages[page]}</h1><p>${intro}</p></div><div class="end">${action}</div></div><div id="panel"></div>`;
  if (page === 5) drawTrace();
  else if (page < 8) library();
  else if (page === 8) projectPage();
  else integrations();
}
function drawTrace() {
  const t = get(selected);
  const [origin, branch, pr, sha, ci, version, test, run] = refs(t);
  const docs = related(t.id, 0),
    mem = related(t.id, 1);
  const stages = [
    [
      "需求提出",
      "PM",
      origin + " · " + t.title,
      docs.find((r) => r.category === types[0])?.body || t.task,
    ],
    [
      "方案与确认",
      "UI",
      t.stage > 1 ? "已确认交互方案" : summary(t),
      docs.find((r) => r.category === types[1])?.body ||
        "确认交互范围和验收标准。",
    ],
    [
      "并行开发",
      [...new Set(jobs(t, 2).map((j) => j[0]))].join(" / "),
      branch + " · " + pr,
      sha + " · " + t.task,
    ],
    [
      "测试验收",
      "QA / UI",
      test + " · " + ci + (t.stage > 3 ? " 通过" : " 运行中"),
      docs.find((r) => r.category === types[2])?.body || "功能回归及视觉验收。",
    ],
    [
      "发布上线",
      jobs(t, 4)[0][0],
      "构建 " + version + " · " + (t.stage > 4 ? "已上线" : summary(t)),
      t.stage > 4
        ? "发布授权已通过，构建与提交 " + sha + " 已关联。"
        : "审批通过后部署，异常时暂停并回滚。",
    ],
    [
      "上线观察",
      t.server ? "SRE" : "QA",
      t.stage === 6 ? "观察完成 · 已关闭" : "验证线上版本",
      t.server ? "检查错误率与 P95 延迟。" : "核对发布版本与关键路径。",
    ],
  ];
  const time = (i) =>
    data.events.find(
      (e) =>
        e.id === t.id &&
        e.stage === i &&
        !/^(保存|停用|恢复|解除关联)/.test(e.msg),
    )?.stamp || "";
  const timeline = stages
    .map(([name, owner, title, body], i) => {
      const future = t.stage < i,
        past = t.stage > i;
      return `<div class="milestone ${past ? "passed" : future ? "future" : t.state}"><div class="line"><h3>${name}</h3><small>${owner}</small><small class="end">${future ? "待开始" : time(i)}</small>${past ? chip("已通过", "done") : future ? "" : badge(t)}</div>${future ? "" : '<div class="evidence">' + title + "</div><p>" + body + "</p>"}</div>`;
    })
    .join("");
  const logs = data.events
    .filter((e) => e.id === t.id)
    .map(
      (e) =>
        '<div class="entry"><time>' +
        e.stamp +
        "</time><span><code>" +
        (e.run || t.id) +
        "</code><br>" +
        e.msg +
        "</span></div>",
    )
    .join("");
  const context = [
    ...docs,
    ...data.space.records.filter(
      (r) =>
        r.kind &&
        !r.off &&
        (r.category === scope[0] ||
          (r.id === t.id &&
            (r.category === scope[1] ||
              roleScope === "全部岗位" ||
              roleScope === r.category))),
    ),
  ];
  $("#panel").innerHTML =
    `<div class="traceTop"><select aria-label="选择需求" onchange="trace(this.value)">${data.tasks.map((x) => '<option value="' + x.id + '" ' + (t === x ? "selected" : "") + ">" + x.id + "　" + x.title + "</option>").join("")}</select>${badge(t)}${btn("Spec 与工单", "openTickets(selected)")}${btn("流转操作", "detail(selected)")}</div>
 <div class="split"><div><div class="tabs">${["交付链路", "事件日志", "上下文预览"].map((n, i) => btn(n, "tab=" + i + ";drawTrace()", tab === i ? "active" : "")).join("")}</div>
 ${[timeline, logs, '<label>岗位　<select onchange="roleScope=this.value;drawTrace()">' + opt(["全部岗位", "产品经理", "设计师", ...scope.slice(2)], roleScope) + "</select></label><p>包含本需求文档、项目全员记忆和符合岗位范围的需求记忆。</p>" + (context.map((r) => recordRow(r, true)).join("") || "<p>暂无相关资料</p>")][tab]}</div>
 <div class="rail"><h2>追踪标识</h2><p>需求 ID　${t.id}</p><p>来源　${origin}</p><p>执行批次　${run}</p>${t.stage >= 3 ? "<p>变更　" + pr + " · " + sha + "</p>" : ""}${t.stage >= 4 ? "<p>构建　" + version + "</p>" : ""}
 <h2>关联文档 · ${docs.length}</h2>${docs.map((r) => recordRow(r, true)).join("") || "<p>暂无文档</p>"}${btn("+ 关联新文档", "editRecord(-1,0)", "link")}
 <h2>需求记忆 · ${mem.length}</h2>${mem.map((r) => recordRow(r, true)).join("")}${btn("+ 记录约定", "editRecord(-1,1)", "link")}</div></div>`;
}
function recordRow(r, compact = false) {
  const i = data.space.records.indexOf(r);
  return `<button class="entry doc" onclick="readRecord(${i})"><span><small>${r.id}　·　${r.category}　·　v${r.version}</small><h3>${r.name}</h3>${compact ? "" : "<p>" + r.body + "</p>"}</span>${r.off ? chip("已停用", "done") : icon(6)}</button>`;
}
function library() {
  $("#panel").innerHTML =
    `<div class="tabs">${btn("使用中", "archived=false;library()", !archived ? "active" : "")}${btn("已停用", "archived=true;library()", archived ? "active" : "")}<input type="search" placeholder="搜索 ID、标题或正文" oninput="query=this.value;records()"></div><div id="records"></div>`;
  $("#panel input").value = query;
  records();
}
function records() {
  const rows = data.space.records.filter(
    (r) =>
      r.kind === page - 6 &&
      !!r.off === archived &&
      (r.id + r.name + r.body + r.category + r.source)
        .toLowerCase()
        .includes(query.toLowerCase().trim()),
  );
  $("#records").innerHTML =
    rows.map((r) => recordRow(r)).join("") ||
    '<div class="empty">没有匹配的资料</div>';
}
function readRecord(i) {
  const r = data.space.records[i];
  show(
    `<h1>${r.name}</h1><p>${r.category} · v${r.version} · ${r.off ? "已停用" : "使用中"}</p><h2>来源</h2><p>${r.source}</p>${btn(r.id + " · " + get(r.id).title + " →", "trace('" + r.id + "')", "link")}<h2>${r.kind ? "记忆内容" : "正文"}</h2><div class="bodycopy">${r.body}</div>${(r.history || []).map((h, j) => "<details><summary>v" + (r.version - j - 1) + " · " + h.name + "</summary><p>" + h.id + " · " + h.category + " · " + h.source + '</p><div class="bodycopy">' + h.body + "</div></details>").join("")}`,
    btn(r.off ? "恢复使用" : "停用", "toggleRecord(" + i + ")") +
      btn("编辑", "editRecord(" + i + ")", "primary"),
  );
}
function toggleRecord(i) {
  const r = data.space.records[i];
  r.off = !r.off;
  log(get(r.id), (r.off ? "停用" : "恢复") + " · " + r.name);
  save();
  dialog.close();
}
function editRecord(i, kind = page - 6) {
  const r = data.space.records[i] || { kind, id: selected };
  const fields = r.kind ? scope : types;
  show(`<h1>${i < 0 ? "新增" : "编辑"}${r.kind ? "记忆" : "文档"}</h1><form>
 <label>标题<input required maxlength="60" name="heading"></label><label>关联需求<select name="task">${data.tasks.map((t) => '<option value="' + t.id + '" ' + (t.id === r.id ? "selected" : "") + ">" + t.id + " · " + t.title + "</option>").join("")}</select></label>
 <label>${r.kind ? "适用范围" : "文档类型"}<select name="category">${opt(fields, r.category)}</select></label>
 <label>来源<input required name="origin" maxlength="80"></label><label>正文<textarea required rows="6" name="body"></textarea></label>
 <button class="primary">保存到本地</button></form>`);
  const f = $("dialog form");
  for (const [field, val] of Object.entries({
    heading: r.name || "",
    origin: r.source || "手动录入",
    body: r.body || "",
  })) {
    const el = f.elements[field];
    el.value = val
      .replaceAll("&lt;", "<")
      .replaceAll("&gt;", ">")
      .replaceAll("&amp;", "&");
    el.pattern = ".*\\S.*";
  }
  f.onsubmit = (e) => {
    e.preventDefault();
    const v = Object.fromEntries(
      [...new FormData(f)].map(([k, x]) => [k, escapeText(x.trim())]),
    );
    if (!v.body) return;
    const { history = [], ...prev } = r;
    if (i >= 0 && r.id !== v.task) log(get(r.id), "解除关联 · " + r.name);
    const updated = {
      ...r,
      name: v.heading,
      source: v.origin,
      body: v.body,
      id: v.task,
      category: v.category,
      version: (r.version || 0) + 1,
      history: i < 0 ? [] : [prev, ...history],
    };
    if (i < 0) i = data.space.records.length;
    data.space.records[i] = updated;
    log(get(updated.id), "保存 v" + updated.version + " · " + updated.name);
    archived = !!updated.off;
    query = "";
    save();
    readRecord(i);
  };
}
function projectPage() {
  const s = data.space;
  $("#panel").innerHTML =
    `<section class="source"><div class="line"><h2>${project}</h2>${chip("已接入 · 模拟")}</div><p>项目目录　${s.folder}/　 ·　 iOS / SwiftUI　 ·　 ${prefix} 编号</p><p>${s.config ? "接入配置已保存 · " + s.config : "预置演示项目 · 可重新模拟接入"}</p></section>
 <h2>已识别的资源</h2>
 ${[
   ["需求与版本", data.tasks.length + " 条需求", 0],
   [
     "docs/ · 项目文档",
     s.records.filter((r) => !r.kind && !r.off).length + " 份使用中",
     6,
   ],
   [
     "Memory · 本地记忆",
     s.records.filter((r) => r.kind && !r.off).length + " 条使用中",
     7,
   ],
   ["只读连接", s.connected.filter(Boolean).length + " 个外部系统", 9],
 ]
   .map(
     ([name, count, n]) =>
       `<button class="entry" onclick="go(${n})"><span>${name}</span>${count}${icon(6)}</button>`,
   )
   .join("")}
 <details><summary>AGENTS.md · 模拟项目规则</summary><p>先确认设计，再开发。每次提测关联需求 ID 与提交 SHA，验收通过后申请发布授权。</p></details>`;
}
function connect(step = 0, folder = "", source = "本地") {
  const intro = ["选择项目", "识别资源", "确认接入"][step];
  show(
    `<h1>${step + 1} / 3　${intro}</h1><p>只使用内置样例，不读取电脑文件。重新接入不会覆盖已有需求。</p>` +
      (step === 0
        ? `<form><label>模拟项目目录<select>${opt([examples.folder, "projects/" + examples.folder], data.space.folder)}</select></label><label>关联需求来源<select>${opt(["本地", ...providers], source)}</select></label></form>`
        : `<h2>${project}</h2><p>${folder}/ · ${source}</p><div class="work">SwiftUI / iOS　·　develop</div><div class="work">AGENTS.md　·　研发规范</div><div class="work">docs/　·　产品、设计与测试</div><div class="work">Memory　·　保留本地记忆</div><p>${step === 1 ? "已识别模拟资源，可继续确认。" : "沿用 " + prefix + " 编号，保留外部工单号供检索。外部来源可在「外部系统」预览导入。"}</p>`),
    (step
      ? btn("上一步", `connect(${step - 1},'${folder}','${source}')`)
      : "") +
      btn(
        ["模拟扫描", "下一步", "确认接入"][step],
        step === 0
          ? "connect(1,dialog.querySelectorAll('select')[0].value,dialog.querySelectorAll('select')[1].value)"
          : step === 1
            ? `connect(2,'${folder}','${source}')`
            : `attach('${folder}','${source}')`,
        "primary",
      ),
  );
}
function attach(folder, source) {
  const s = data.space;
  s.folder = folder;
  s.config = source;
  if (source !== "本地") s.connected[providers.indexOf(source)] = true;
  dialog.close();
  save();
  toast("已保存模拟项目配置");
}
function integrations() {
  $("#panel").innerHTML = providers
    .map((name, i) => {
      const on = data.space.connected[i];
      const imported = data.tasks.filter((t) =>
        t.external?.startsWith(name + " "),
      );
      return `<section class="source"><div class="line"><h2>${name}</h2>${chip(on ? "模拟已连接" : "未连接", on ? "run" : "done")}<div class="end">${btn(on ? "预览同步" : "模拟连接", "syncPreview(" + i + ")", "primary")}</div></div>
 <p>外部编号 ${remoteIDs[i]}　·　保留原始编号，按来源及工单号去重</p>
 ${imported.map((t) => btn(t.external + " → " + t.id + " · " + t.title, "trace('" + t.id + "')", "link")).join("")}
 ${on ? "<div>" + btn("断开连接", "disconnect(" + i + ")", "link") + "</div>" : ""}</section>`;
    })
    .join("");
}
function disconnect(i) {
  data.space.connected[i] = false;
  save();
  toast("已断开模拟连接，保留历史关联");
}
function importedTask(i) {
  return data.tasks.find(
    (t) => t.external === providers[i] + " " + remoteIDs[i],
  );
}
function syncPreview(i) {
  const t = importedTask(i);
  show(
    `<h1>${providers[i]} · 只读接入</h1><p>模拟空间 / ${project} · 无需账号或密钥</p><h2>字段映射</h2><p>工单编号 → 外部引用　　标题 → 需求名称</p><p>待处理 → 需求分析　　负责人 → PM</p><h2>同步预览</h2><div class="work">${remoteIDs[i]} · ${examples.incoming[i]}</div><p>${t ? "已关联 " + t.id + "，重复同步将跳过。" : "将新增 1 条需求，分配 " + anchor(data.tasks.length) + "。"}</p>`,
    btn(
      t ? "确认同步 · 跳过重复" : "确认连接并导入",
      "syncTask(" + i + ")",
      "primary",
    ),
  );
}
function syncTask(i) {
  let t = importedTask(i);
  data.space.connected[i] = true;
  if (!t) {
    t = {
      id: anchor(data.tasks.length),
      title: examples.incoming[i],
      state: "run",
      stage: 0,
      task: "完成客户端开发",

      external: providers[i] + " " + remoteIDs[i],
    };
    data.tasks.unshift(t);
    log(t, "导入 " + t.external + " · PM 开始需求分析");
  }
  save();
  trace(t.id);
}
