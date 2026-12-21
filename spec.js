// Convert explicit deliverables into a dependency graph. No model or repository access.
const workRoles = ["Web", "iOS", "Android", "Harmony", "BE"];
function createTask() {
  show(`<h1>Spec → Tickets</h1><p>仅在浏览器内模拟。请使用脱敏需求，不要粘贴凭证或内部资料。</p>
 <form id="specForm">
 <label>需求名称<input name="title" maxlength="60" required placeholder="例如：报告导出"></label>
 <label>目标与范围<textarea name="goal" required maxlength="1500" rows="3" placeholder="谁需要这个功能？要解决什么问题？"></textarea></label>
 <label>交付项 · 每行一张研发工单<textarea name="items" required maxlength="2000" rows="4" placeholder="实现导出接口&#10;增加下载按钮"></textarea></label>
 <label>验收条件<textarea name="criteria" required rows="3" maxlength="1500" placeholder="例如：无权限时不生成文件"></textarea></label>
 <div class="line"><button type="button" id="sample" class="outline">填入示例</button><button class="primary">预览工单 →</button></div>
 </form>`);
  const form = $("#specForm");
  const fields = form.elements;
  $("#sample").onclick = () => {
    fields.title.value = "报告导出";
    fields.goal.value = "成员可以下载当前筛选范围内的报告。";
    fields.items.value = "实现导出接口\n增加下载入口\n联调下载流程";
    fields.criteria.value = "导出范围与筛选结果一致。无权限的成员无法下载。";
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    const input = Object.fromEntries(
      [...new FormData(form)].map(([k, v]) => [k, escapeText(v.trim())]),
    );
    const tasks = input.items
      .split(/\n/)
      .map((x) => x.trim())
      .filter(Boolean);
    if (
      !input.title ||
      !input.goal ||
      !input.criteria ||
      !tasks.length ||
      tasks.length > 40
    ) {
      let err = form.querySelector("[role=alert]");
      if (!err) {
        err = document.createElement("p");
        err.role = "alert";
        form.prepend(err);
      }
      err.textContent = "请完整填写规格，并提供 1 至 40 条交付项。";
      err.scrollIntoView();
      return;
    }
    const plan = tasks.map((title, i) => ({
      title,
      role: /接口|服务端/.test(title) ? "BE" : "Web",
      check: input.criteria,
      artifact: "代码与自测记录",
    }));
    previewSpec(input, plan, form);
  };
}
function previewSpec(input, plan, original) {
  const id = anchor(data.tasks.length);
  show(`<code>${id} · 按模板拆分</code><h1>${input.title}</h1><p>${plan.length} 张研发工单。另配规格确认、设计、用例、功能与视觉验收、发布和观察共 7 张工单。</p>
 <form id="previewPlan">${plan
   .map(
     (step, i) => `<fieldset>
 <legend>${shortID(i + 2)} · ${step.title}</legend>
 <label>负责岗位<select name="role">${opt(workRoles, step.role)}</select></label>
 <label>前置研发工单<select multiple size="${Math.min(i + 1, 4)}" name="deps" ${i ? "" : "disabled"}>${
   i
     ? plan
         .slice(0, i)
         .map(
           (x, j) =>
             '<option value="' +
             (j + 2) +
             '">' +
             shortID(j + 2) +
             " · " +
             x.title +
             "</option>",
         )
         .join("")
     : "<option>设计确认后启动</option>"
 }</select></label>
 ${i ? "<small>不选即并行，按住 ⌘ 或 Ctrl 可多选。</small>" : ""}
 <label>验收条件<textarea name="check" rows="2" required maxlength="1500">${step.check}</textarea></label>
 <label>交付物<input name="artifact" maxlength="100" required value="代码与自测记录"></label></fieldset>`,
   )
   .join("")}
 <div class="line"><button type="button" id="backSpec" class="outline">返回规格</button><button class="primary">确认拆分并创建</button></div></form>`);
  $("#backSpec").onclick = () => {
    show("<h1>Spec → Tickets</h1>");
    $("dialog article").append(original);
  };
  const form = $("#previewPlan");
  form.onsubmit = (e) => {
    e.preventDefault();
    for (const [i, f] of [...form.querySelectorAll("fieldset")].entries()) {
      const fields = f.elements;
      const deps = [...fields.deps.selectedOptions]
        .map((o) => Number(o.value))
        .filter((n) => n >= 2 && n < i + 2);
      for (const el of [fields.check, fields.artifact]) {
        if (!el.value.trim()) {
          el.value = "";
          el.reportValidity();
          return;
        }
      }
      Object.assign(plan[i], {
        role: fields.role.value,
        deps: deps.length ? deps : [1],
        check: escapeText(fields.check.value.trim()),
        artifact: escapeText(fields.artifact.value.trim()),
      });
    }
    const t = {
      id,
      title: input.title,
      server: plan.some((x) => x.role === "BE"),
      stage: 1,
      state: "run",
      plan,
      task: input.goal,
    };
    data.tasks.unshift(t);
    data.space.records.push({
      id,
      kind: 0,
      category: types[0],
      name: input.title + " · Spec",
      body: input.goal + "\n验收条件：" + input.criteria,
      source: "Spec v1",
      version: 1,
    });
    log(t, "PM 确认 Spec · 拆分 " + tickets(t).length + " 张工单", 0);
    log(t, "开始交互设计");
    save();
    openTickets(id);
  };
}
function exportPlan() {
  const t = get(focusID);
  const spec = related(t.id, 0).find((r) => r.category === types[0]);
  const md = [
    "# " + t.id + " " + t.title,
    "> Agent Studio · 本地模拟快照",
    "## Spec",
    spec?.body || t.task,
    "## Tickets",
  ];
  for (const k of tickets(t)) {
    md.push(
      "### " + fullID(t, k) + " · " + k.name,
      [
        "阶段：" + phases[k.stage],
        "岗位：" + k.role,
        "状态：" + statusOf(t, k),
        "前置：" +
          (k.deps.map((n) => fullID(t, tickets(t)[n])).join(", ") || "无"),
        "验收：" + k.check,
        "交付：" + k.artifact,
      ]
        .map((s) => "- " + s)
        .join("\n"),
    );
  }
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([md.join("\n\n") + "\n"], { type: "text/markdown;charset=utf-8" }),
  );
  link.download = t.id + "-spec.md";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
