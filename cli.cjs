#!/usr/bin/env node
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { createHash } = require("node:crypto");
const { execFile } = require("node:child_process");
const { promisify } = require("node:util");
const { projectRoot, start, link } = require("./daemon.cjs");
const { version } = require("./package.json");

const help = `Agent Studio v${version} · Node.js 22+
用法  agent-studio <命令> [项目目录]   默认当前目录
  init               创建 .agent-studio 下的 docs、memory、specs、tickets
  start [--open]     前台运行只读服务，--open 自动打开面板
  status             查询当前项目的服务状态
  dashboard [--url]  打开已运行的项目，--url 仅打印私密链接
  doctor             检查本机环境、项目和服务
  --version          显示版本`;

function ensureDirectory(dir) {
  try {
    fs.mkdirSync(dir, { mode: 0o700 });
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
  }
  const info = fs.lstatSync(dir);
  if (!info.isDirectory())
    throw Error(`需要真实目录，拒绝文件或符号链接 ${dir}`);
  return info;
}

// Keep access links outside projects and out of the document index.
function sessionPath(root) {
  const dir = path.join(os.homedir(), ".agent-studio-runtime");
  const info = ensureDirectory(dir);
  if (process.getuid && (info.uid !== process.getuid() || info.mode & 0o077))
    throw Error(
      "请检查 ~/.agent-studio-runtime 所有者及权限，仅允许本人访问。",
    );
  const id = createHash("sha256").update(root).digest("hex");
  return path.join(dir, id + ".json");
}

async function current(file, recover) {
  let session;
  try {
    session = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
  const { port, instance, key, pid } = session;
  if (
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535 ||
    !/^[a-f0-9]{32}$/.test(instance) ||
    !/^[a-f0-9]{64}$/.test(key) ||
    !Number.isSafeInteger(pid) ||
    pid <= 0
  )
    throw Error("本机服务记录无效。");
  try {
    process.kill(pid, 0);
  } catch (error) {
    if (error.code === "ESRCH") {
      if (
        recover &&
        JSON.parse(fs.readFileSync(file, "utf8")).instance === instance
      )
        fs.unlinkSync(file);
      return null;
    }
    throw error;
  }
  // Check the instance before exposing a link. Never send the key on probes.
  try {
    const response = await fetch(`http://127.0.0.1:${port}/health`, {
      redirect: "error",
      signal: AbortSignal.timeout(2000),
    });
    if (response.ok && (await response.text()) === instance) return session;
  } catch {}
  throw Error("服务进程存在但未通过健康检查，请确认原终端状态。");
}

async function openPanel(session) {
  const url = link(session);
  const [cmd, ...args] =
    process.platform === "darwin"
      ? ["open", url]
      : process.platform === "win32"
        ? ["rundll32.exe", "url.dll,FileProtocolHandler", url]
        : ["xdg-open", url];
  try {
    await promisify(execFile)(cmd, args);
  } catch {
    console.error("无法打开浏览器，请手动打开以下私密链接。");
    console.log(url);
  }
}

async function serve(root, file, autoOpen) {
  const { server, session } = await start(root);
  const temp = file + "." + session.instance;
  try {
    fs.writeFileSync(temp, JSON.stringify({ ...session, pid: process.pid }), {
      flag: "wx",
      mode: 0o600,
    });
    // Publish only complete records, without replacing another concurrent start.
    fs.linkSync(temp, file);
  } catch (error) {
    server.close();
    if (error.code === "EEXIST")
      throw Error("项目正在启动，请运行 agent-studio status");
    throw error;
  } finally {
    fs.rmSync(temp, { force: true });
  }
  process.on("exit", () => {
    try {
      if (
        JSON.parse(fs.readFileSync(file, "utf8")).instance === session.instance
      )
        fs.unlinkSync(file);
    } catch {}
  });
  for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) {
    process.once(signal, () => {
      server.close();
      server.closeAllConnections();
    });
  }
  console.log(
    "Agent Studio v" + version + " · 本机只读 · Ctrl+C 停止。请勿分享链接。",
  );
  console.log(link(session));
  if (autoOpen) await openPanel(session);
}

async function main([command, ...args]) {
  if (!command || ["help", "--help", "-h"].includes(command))
    return console.log(help);
  if (["--version", "-v"].includes(command)) return console.log(version);
  if (Number(process.versions.node.split(".")[0]) < 22)
    throw Error("需要 Node.js 22+");
  const options = {
    start: "--open",
    dashboard: "--url",
    init: "",
    doctor: "",
    status: "",
  };
  if (!Object.hasOwn(options, command)) throw Error(help);
  const flag = options[command];
  const enabled = flag && args.includes(flag);
  if (enabled) args.splice(args.indexOf(flag), 1);
  if (args.length > 1 || args[0]?.startsWith("-")) throw Error(help);
  const root = await projectRoot(args[0] || ".");
  fs.accessSync(root, fs.constants.R_OK | fs.constants.X_OK);
  const base = path.join(root, ".agent-studio");
  if (command === "init") {
    ensureDirectory(base);
    for (const name of ["docs", "memory", "specs", "tickets"])
      ensureDirectory(path.join(base, name));
    console.log(
      "已准备好 .agent-studio/{docs,memory,specs,tickets}，已有内容保留。",
    );
    return;
  }
  const file = sessionPath(root);
  const session = await current(file, command === "start");
  if (command === "doctor") {
    fs.accessSync(path.dirname(file), fs.constants.W_OK);
    for (const asset of require("./package.json").files)
      fs.accessSync(path.join(__dirname, asset), fs.constants.R_OK);
    console.log(`Node.js ${process.version} · 服务文件可读 · 会话目录可写`);
    console.log("项目可读", root);
  }
  if (command === "doctor" || command === "status")
    return console.log(
      session
        ? `运行中 · PID ${session.pid} · 127.0.0.1:${session.port}`
        : "未运行",
    );
  if (command === "dashboard") {
    if (!session) throw Error("请先运行 agent-studio start");
    return enabled ? console.log(link(session)) : openPanel(session);
  }
  if (session) {
    console.log("已运行，请勿分享链接。");
    return enabled ? openPanel(session) : console.log(link(session));
  }
  await serve(root, file, enabled);
}

main(process.argv.slice(2)).catch((error) => {
  console.error("Agent Studio ·", error.message);
  process.exitCode = 1;
});
