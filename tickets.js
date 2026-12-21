// A ticket owns its dependencies and completion. A role may appear more than once.
const shortID = (n) => "T" + String(n).padStart(2, "0");
const fullID = (t, k) => t.id + "-" + shortID(k.no);
function tickets(t) {
  if (t.tickets) return t.tickets;
  const rows = [];
  function add(stage, role, name, deps, check, artifact) {
    const no = rows.length;
    rows.push({ no, stage, role, name, deps, check, artifact });
    return no;
  }
  add(
    0,
    "PM",
    "明确范围与验收标准",
    [],
    "确认目标、范围和可验证的验收条件。",
    "需求规格 Spec",
  );
  const weekly = t.id === anchor(0);
  add(
    1,
    "UI",
    weekly ? "设计周报页面及交互原型" : "设计" + t.title + "交互原型",
    [0],
    t.hint && !t.server ? t.hint : "覆盖正常、空数据和异常状态。",
    "交互原型与标注",
  );
  if (weekly) {
    add(2, "iOS", t.task, [0], examples.note, "统计模块与单元测试");
    add(
      2,
      "iOS",
      "实现周报趋势图组件",
      [1, 2],
      "图表与每日统计一致，缺失数据不绘制为零。",
      "趋势图组件",
    );
    add(
      2,
      "iOS",
      "实现历史周报切换",
      [1],
      "跨月切换周次后，日期范围与统计同步更新。",
      "周选择器",
    );
    add(
      2,
      "iOS",
      "生成周报分享图片",
      [3, 4],
      "图片对应所选周，隐藏个人标识。",
      "分享图片样例",
    );
    add(
      2,
      "QA",
      "编写统计逻辑测试用例",
      [0],
      "覆盖空记录、跨日和周边界。",
      "边界用例集",
    );
    add(
      3,
      "QA",
      "验证跨日统计与周报分享",
      [2, 5, 6],
      examples.note + " 分享内容与当周一致。",
      "回归报告",
    );
    add(
      3,
      "UI",
      "验收周报设计还原度",
      [3, 4, 5],
      "核对趋势图刻度、历史周次与分享预览。",
      "视觉验收记录",
    );
  } else if (t.plan) {
    const dev = t.plan.map((step) =>
      add(2, step.role, step.title, step.deps, step.check, step.artifact),
    );
    const qa = add(
      2,
      "QA",
      "编写验收用例",
      [0],
      "逐条覆盖 Spec 中的验收条件。",
      "用例集",
    );
    add(
      3,
      "QA",
      "逐项验证 Spec",
      [...dev, qa],
      t.plan.map((x) => x.check).join(" / "),
      "验收报告",
    );
    add(3, "UI", "核对界面与设计稿", dev, "检查关键状态与交互。", "截图对照");
  } else {
    const client = add(
      2,
      "iOS",
      t.task,
      [1],
      "实现已确认的交互，既有记录仍可读取。",
      "代码与自测记录",
    );
    const dev = [client];
    if (t.server)
      dev.push(
        add(
          2,
          "BE",
          "实现接口与鉴权",
          [0],
          "校验权限与异常响应。",
          "接口与测试记录",
        ),
      );
    const qa = add(
      2,
      "QA",
      "准备边界测试用例",
      [0],
      "覆盖空状态和异常输入。",
      "用例清单",
    );
    add(
      3,
      "QA",
      "执行功能回归",
      [...dev, qa],
      "所有必测场景通过。",
      "回归报告",
    );
    add(
      3,
      "UI",
      "核对设计还原度",
      [client],
      "视觉与已确认稿一致。",
      "截图对照",
    );
  }
  const web = t.plan?.some((x) => x.role === "Web");
  const release = add(
    4,
    t.server ? "SRE" : web ? "Web" : "APP",
    t.server
      ? "灰度部署并检查错误率"
      : web
        ? "模拟发布 Web 版本"
        : "提交审核并模拟上线",
    rows.filter((k) => k.stage === 3).map((k) => k.no),
    "发布获批且构建与验收记录一致。",
    "发布记录",
  );
  add(
    5,
    t.server ? "SRE" : "QA",
    t.server ? "观察延迟与错误率" : "验证线上版本",
    [release],
    "关键路径通过，无阻断告警。",
    "观察报告",
  );
  for (const k of rows)
    k.done =
      k.stage < t.stage ||
      (k.stage === t.stage &&
        ((t.stage === 1 && t.state === "wait") ||
          t.finished?.includes(k.role)));
  t.tickets = rows;
  delete t.finished;
  return rows;
}
function pending(t, k) {
  return k.deps.filter((n) => !tickets(t)[n].done);
}
function statusOf(t, k) {
  if (k.done) return "已完成";
  if (k.stage === t.stage && t.state === "stop") return "阻塞";
  if (k.stage === t.stage && t.state === "wait") return "待审批";
  if (pending(t, k).length) return "等依赖";
  return k.stage === t.stage ? "执行中" : "等阶段";
}
function active(t) {
  return jobs(t).filter(([, , n]) => statusOf(t, tickets(t)[n]) === "执行中");
}
function jobs(t, stage = t.stage) {
  return tickets(t)
    .filter((k) => k.stage === stage)
    .map((k) => [k.role, k.name, k.no]);
}
function team(t) {
  const running = active(t);
  return [...new Set(running.map((a) => a[0]))]
    .map((r) => {
      const count = running.filter((a) => a[0] === r).length;
      return r + (count > 1 ? " ×" + count : "");
    })
    .join(" + ");
}
function reopen(t, stage) {
  for (const k of tickets(t)) if (k.stage >= stage) k.done = false;
  t.stage = stage;
  t.state = "run";
  t.revision = (t.revision || 1) + 1;
}
let focusID,
  ticketFilter = "全部";
function openTickets(id, no) {
  dialog.close();
  focusID = id;
  ticketFilter = "全部";
  go(10);
  window.scrollTo(0, 0);
  if (no != null) ticketInfo(no);
}
const ticketBadge = (t, k) => {
  const state = statusOf(t, k);
  return chip(
    state,
    state === "执行中"
      ? "run"
      : state === "阻塞"
        ? "stop"
        : state === "待审批"
          ? "wait"
          : "done",
  );
};
function ticketPage() {
  const t = get(focusID) || get(anchor(0));
  focusID = t.id;
  const rows = tickets(t);
  const completed = rows.filter((k) => k.done).length;
  const ready = active(t);
  const spec = related(t.id, 0).find((r) => r.category === types[0]);
  const controls =
    t.state === "run"
      ? btn(icon(9) + " 推进一轮", "finishRound()", "primary")
      : t.state === "done"
        ? chip("已完成")
        : btn(
            t.state === "stop" ? "处理阻塞" : "处理审批",
            "detail(focusID)",
            "primary",
          );
  const options = data.tasks
    .map(
      (x) =>
        `<option value="${x.id}" ${x === t ? "selected" : ""}>${x.id}　${x.title}</option>`,
    )
    .join("");
  const filters = ["全部", "执行中", "等待中", "已完成"];
  const subset = rows.filter(
    (k) =>
      ticketFilter === "全部" ||
      (ticketFilter === "等待中"
        ? !k.done && statusOf(t, k) !== "执行中"
        : statusOf(t, k) === ticketFilter),
  );
  $("main").innerHTML =
    `<div class="heading"><h1>需求工单</h1><select class="reqPick" aria-label="选择需求" onchange="openTickets(this.value)">${options}</select><div class="tools end">${btn("+ 新建 Spec", "createTask()")}${btn("全链路追踪", "trace(focusID)")}${controls}</div></div>
 <section class="specbox"><div class="line"><h2>Spec · ${t.title}</h2>${chip(phases[t.stage] || "已关闭", "done")}${btn("导出 Markdown", "exportPlan()", "link end")}${btn("查看规格 →", "specInfo()", "link")}</div><p class="specText">${spec?.body || t.task}</p>
 <div class="tally"><b>${completed} / ${rows.length} 已完成</b><progress value="${completed}" max="${rows.length}"></progress><b>${ready.length} 项执行中</b><small>${rows.length - completed - ready.length} 项等待</small></div></section>
 ${lanes(t)}<div class="line"><h2>Tickets</h2><small>按阶段分组</small>${t.state === "run" ? btn("+ 新增工单", "newTicket()", "outline end") : ""}</div>
 <div class="tabs">${filters.map((x) => btn(x, "ticketFilter='" + x + "';ticketPage()", x === ticketFilter ? "active" : "")).join("")}</div>
 <div class="ticketlist">${
   phases
     .map((phase, i) => {
       const group = subset.filter((k) => k.stage === i);
       if (!group.length) return "";
       return (
         '<div class="group">' +
         phase +
         "　" +
         group.length +
         (i === t.stage ? "　·　当前阶段" : "") +
         "</div>" +
         group
           .map((k) => {
             const deps = k.deps
               .map(
                 (n) =>
                   '<code class="' +
                   (rows[n].done ? "fulfilled" : "") +
                   '">' +
                   shortID(n) +
                   "</code>",
               )
               .join(" ");
             return `<button class="ticket" onclick="ticketInfo(${k.no})"><code>${fullID(t, k)}</code><strong>${k.name}</strong><span>${avatar(k.role)} ${roles[k.role][0]}</span><span class="deps">${deps ? "依赖 " + deps : "无前置工单"}</span>${ticketBadge(t, k)}${icon(6, 14)}</button>`;
           })
           .join("")
       );
     })
     .join("") || '<div class="empty">此状态下暂无工单</div>'
 }</div>`;
}
function specInfo() {
  const t = get(focusID),
    spec = related(t.id, 0).find((r) => r.category === types[0]);
  show(
    `<code>${t.id} / Spec</code><h1>${t.title}</h1><h2>目标与规则</h2><p class="specText">${spec?.body || t.task}</p><h2>范围</h2><p>${t.server ? "客户端及服务端，包含灰度部署和观察。" : "仅客户端，无需后端部署。"}</p><h2>验收条件</h2>${tickets(
      t,
    )
      .filter((k) => [2, 3].includes(k.stage))
      .map(
        (k) =>
          '<button class="entry" onclick="ticketInfo(' +
          k.no +
          ')"><code>' +
          shortID(k.no) +
          "</code><span>" +
          k.check +
          "</span></button>",
      )
      .join("")}`,
    spec
      ? btn(
          "查看原文与版本",
          "readRecord(" + data.space.records.indexOf(spec) + ")",
        )
      : btn("补充需求文档", "selected=focusID;editRecord(-1,0)"),
  );
}
function finishRound(no) {
  const t = get(focusID);
  if (t.state !== "run") return;
  const before = active(t);
  if (no != null && !before.some((a) => a[2] === no)) return;
  change(t, "finish", no);
  save();
  dialog.close();
  const after = active(t)
    .map((a) => a[2])
    .filter((n) => !before.some((a) => a[2] === n));
  toast(
    "完成 " +
      (no == null ? before.length : 1) +
      " 项" +
      (after.length
        ? " · 已启动 " + after.map(shortID).join("、")
        : " · " + summary(t)),
  );
}
function ticketInfo(n) {
  const t = get(focusID),
    rows = tickets(t),
    k = rows[n];
  const links = (list) =>
    list
      .map(
        (x) =>
          `<button class="entry" onclick="ticketInfo(${x.no})"><code>${shortID(x.no)}</code><span>${x.name}</span>${ticketBadge(t, x)}</button>`,
      )
      .join("") || "<p>无</p>";
  const history = data.events.filter(
    (e) => e.id === t.id && e.msg.includes(fullID(t, k)),
  );
  const running = statusOf(t, k) === "执行中";
  const actions = running
    ? btn("模拟完成工单", "finishRound(" + n + ")", "primary")
    : btn("返回工单列表", "dialog.close()");
  show(
    `<code>${fullID(t, k)}</code><h1>${k.name}</h1><p>${phases[k.stage]}　·　${k.role} / ${roles[k.role][0]}　${ticketBadge(t, k)}</p>
 <h2>验收条件</h2><p>${k.check}</p><h2>${k.done ? "模拟交付物" : "预期交付物"}</h2><p>${k.artifact}</p>
 <h2>前置工单</h2>${links(k.deps.map((i) => rows[i]))}
 <h2>后续工单</h2>${links(rows.filter((x) => x.deps.includes(n)))}
 <h2>执行记录</h2>${history.map((e) => "<p>" + e.stamp + " · " + e.run + "<br>" + e.msg + "</p>").join("") || "<p>" + (k.done ? "示例历史工单已完成" : running ? "当前正在模拟执行" : statusOf(t, k) === "等阶段" ? "前置已完成，等待进入相应阶段。" : "尚未完成") + "</p>"}`,
    (running && t.stage === 3 ? btn("退回研发", "returnWork(" + n + ")") : "") +
      actions,
  );
}
function returnWork(n) {
  const t = get(focusID);
  show(
    '<h1>退回研发</h1><p>开发及后续工单将重新执行，先前的执行记录保留。</p><form><label>验收未通过的原因<textarea required maxlength="200" rows="4"></textarea></label><button class="primary">确认退回</button></form>',
  );
  $("dialog form").onsubmit = (e) => {
    e.preventDefault();
    const reason = escapeText($("dialog textarea").value.trim());
    if (!reason) return;
    log(t, fullID(t, tickets(t)[n]) + " 验收退回 · " + reason);
    reopen(t, 2);
    log(t, "重新开发并复验");
    ticketFilter = "全部";
    save();
    dialog.close();
  };
}
function newTicket() {
  const t = get(focusID),
    rows = tickets(t);
  const choices = rows.filter((k) => k.stage === t.stage && !k.done);
  show(`<h1>新增工单</h1><p>${t.id}　·　${phases[t.stage]}阶段</p><form><label>工作内容<input required maxlength="50" name="task"></label><label>负责岗位<select name="role">${Object.entries(
    roles,
  )
    .map(
      ([r, v]) => '<option value="' + r + '">' + r + " · " + v[0] + "</option>",
    )
    .join("")}</select></label>
 <label>前置工单<select name="dep"><option value="">本阶段立即执行</option>${choices.map((k) => '<option value="' + k.no + '">' + shortID(k.no) + " · " + k.name + "</option>").join("")}</select></label>
 <label>验收条件<textarea name="check" required maxlength="200"></textarea></label><label>预期交付物<input name="artifact" required maxlength="50"></label><button class="primary">创建工单</button></form>`);
  $("dialog form").onsubmit = (e) => {
    e.preventDefault();
    const v = Object.fromEntries(
      [...new FormData(e.target)].map(([key, value]) => [
        key,
        escapeText(value.trim()),
      ]),
    );
    if (!v.task || !v.check || !v.artifact) return;
    const k = {
      no: rows.length,
      role: v.role,
      stage: t.stage,
      name: v.task,
      deps: v.dep === "" ? [] : [Number(v.dep)],
      check: v.check,
      artifact: v.artifact,
      done: false,
    };
    rows.push(k);
    log(t, fullID(t, k) + " 新建 · " + k.name);
    ticketFilter = "全部";
    save();
    dialog.close();
  };
}

// Simulate dependency levels without mutating the live queue.
function lanes(t) {
  if (t.state !== "run") return "";
  const all = tickets(t),
    cleared = new Set(all.filter((k) => k.done).map((k) => k.no));
  let remaining = all.filter((k) => !k.done && k.stage === t.stage);
  const rounds = [];
  while (remaining.length) {
    const next = remaining.filter((k) => k.deps.every((d) => cleared.has(d)));
    if (!next.length) break;
    rounds.push(next);
    next.forEach((k) => cleared.add(k.no));
    remaining = remaining.filter((k) => !cleared.has(k.no));
  }
  return (
    '<div class="lanes">' +
    rounds
      .map(
        (group, i) =>
          "<section><h3>" +
          (i
            ? "第 " + (i + 1) + " 轮"
            : group.length > 1
              ? "当前并行"
              : "当前执行") +
          " · " +
          group.length +
          "</h3>" +
          group
            .map(
              (k) =>
                '<button onclick="ticketInfo(' +
                k.no +
                ')"><code>' +
                shortID(k.no) +
                "</code><span>" +
                k.name +
                "</span><small>" +
                k.role +
                "</small></button>",
            )
            .join("") +
          "</section>",
      )
      .join("<i>→</i>") +
    "</div>"
  );
}
