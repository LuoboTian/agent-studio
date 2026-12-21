"use strict";
const el = (id) => document.getElementById(id);
const local =
  location.hostname === "127.0.0.1" && location.hash.startsWith("#access=");
const access = local ? location.hash.slice(8) : "";
let root = null,
  files = [],
  filter = "全部",
  current = null,
  revision = 0;
const notice = (text) => (el("status").textContent = text);
const readFile = async (file, cap) =>
  file.size <= cap ? { size: file.size, body: await file.text() } : null;
async function* walk(dir, prefix = "") {
  for await (const item of dir.values()) {
    const path = prefix + item.name;
    if (ProjectScan.denied(item.name)) continue;
    if (item.kind === "directory") {
      yield { path };
      try {
        yield* walk(item, path + "/");
      } catch {
        yield { error: true };
      }
    } else
      yield { path, read: async (cap) => readFile(await item.getFile(), cap) };
  }
}
function* listed(list) {
  for (const file of list)
    yield {
      path: file.webkitRelativePath.split("/").slice(1).join("/"),
      read: (cap) => readFile(file, cap),
    };
}
function button(label, click) {
  const b = document.createElement("button");
  b.textContent = label;
  b.onclick = click;
  return b;
}
function reset() {
  revision++;
  root = null;
  files = [];
  current = null;
  el("reader").hidden = true;
  el("welcome").hidden = false;
  el("clear").hidden = el("reload").hidden = true;
  el("projectName").textContent = "打开本地项目";
  for (const id of [
    "items",
    "filters",
    "preview",
    "path",
    "filename",
    "size",
    "related",
  ])
    el(id).replaceChildren();
  el("search").value = el("folder").value = "";
  notice("已清除当前项目，请重新选择目录。");
}
async function scan(load, handle = null) {
  const seq = ++revision;
  notice("正在读取本机文件…");
  try {
    const result = await load();
    if (seq !== revision) return;
    root = handle;
    files = result.files;
    current = null;
    filter = "全部";
    el("projectName").textContent = result.name;
    el("search").value = "";
    el("welcome").hidden = files.length > 0;
    el("reader").hidden = !files.length;
    el("reload").hidden = !(root || local);
    if (local) el("pick").hidden = true;
    el("clear").hidden = false;
    notice(
      (files.length
        ? "已识别 " + files.length + " 份资料"
        : "未找到匹配文件，请检查目录和识别规则") +
        " · 只读 · " +
        result.skipped +
        " 项超限或无法读取" +
        (result.truncated ? " · 达到扫描上限，结果不完整" : ""),
    );
    draw();
  } catch (e) {
    if (seq !== revision) return;
    reset();
    if (local) el("pick").hidden = false;
    notice(
      local
        ? "扫描失败，请检查本机进程，并使用终端提供的完整链接重试。"
        : "无法读取该目录，请检查权限或重新选择。",
    );
  }
}
async function fromServer() {
  const response = await fetch("/index.json", {
    headers: { Authorization: "Bearer " + access },
    cache: "no-store",
    redirect: "error",
    credentials: "omit",
  });
  if (!response.ok) throw Error();
  return response.json();
}
function refresh() {
  const handle = root;
  if (local) return scan(fromServer);
  if (handle)
    return scan(() => ProjectScan.index(handle.name, walk(handle)), handle);
}
async function choose() {
  if (!window.showDirectoryPicker) return el("folder").click();
  try {
    const dir = await window.showDirectoryPicker({ mode: "read" });
    await scan(() => ProjectScan.index(dir.name, walk(dir)), dir);
  } catch (e) {
    if (e.name !== "AbortError")
      notice("目录选择受限，请在独立浏览器窗口重试，或使用兼容模式。");
  }
}
function ids(file) {
  const hits = (file.path + " " + file.body.slice(0, 8192)).match(
    /\b[A-Z][A-Z0-9]{1,15}-\d+\b/g,
  );
  return [...new Set(hits || [])].slice(0, 15);
}
function draw() {
  el("filters").replaceChildren(
    ...["全部", ...ProjectScan.groups].map((k) => {
      const n =
        k === "全部" ? files.length : files.filter((f) => f.kind === k).length;
      const b = button(k + " " + n, () => {
        filter = k;
        current = null;
        draw();
      });
      b.setAttribute("aria-pressed", k === filter);
      return b;
    }),
  );
  const q = el("search").value.trim().toLowerCase();
  const rows = files.filter(
    (f) =>
      (filter === "全部" || f.kind === filter) &&
      (!q ||
        f.path.toLowerCase().includes(q) ||
        f.body.toLowerCase().includes(q)),
  );
  if (!rows.includes(current)) current = rows[0];
  const list = el("items");
  list.replaceChildren(
    ...rows.map((f) => {
      const b = button(f.path.split("/").pop(), () => {
        current = f;
        draw();
      });
      const meta = document.createElement("small");
      meta.textContent = f.kind + " · " + f.path;
      b.append(meta);
      b.setAttribute("aria-current", f === current);
      return b;
    }),
  );
  if (!rows.length) list.textContent = "没有匹配的资料";
  el("filename").textContent =
    current?.path.split("/").pop() || "请选择其他分类或关键词";
  el("size").textContent = current
    ? current.size < 1024
      ? current.size + " B"
      : (current.size / 1024).toFixed(1) + " KiB"
    : "";
  el("path").textContent = current?.path || "";
  el("preview").textContent = current?.body || "";
  el("preview").scrollTop = 0;
  el("related").replaceChildren(
    ...(current ? ids(current) : []).map((id) =>
      button("查找 " + id, () => {
        filter = "全部";
        el("search").value = id;
        draw();
      }),
    ),
  );
}
el("folder").onchange = (e) => {
  const list = Array.from(e.target.files);
  e.target.value = "";
  if (list.length)
    scan(() =>
      ProjectScan.index(list[0].webkitRelativePath.split("/")[0], listed(list)),
    );
};
el("search").oninput = draw;
el("clear").onclick = reset;
el("home").onclick = () => {
  reset();
  location.replace("./index.html");
};
el("pick").onclick = choose;
el("alternate").onclick = () => el("folder").click();
el("reload").onclick = refresh;
window.addEventListener("pagehide", reset);
if (local) {
  el("mode").textContent = "本地 Daemon · 只读";
  el("home").hidden = el("daemon").hidden = el("fallback").hidden = true;
  el("pick").textContent = "从本机载入";
  el("pick").onclick = refresh;
  el("reload").hidden = true;
  el("pick").hidden = true;
  el("clear").onclick = () => {
    reset();
    el("pick").hidden = false;
    notice("已移除页面数据。停止本机服务请在终端按 Ctrl+C。");
  };
  refresh();
}
