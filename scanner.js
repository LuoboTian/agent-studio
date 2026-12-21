// Same limits and classification for browser handles, folder inputs and the local server.
const ProjectScan = (() => {
  const groups = ["Docs", "Memory", "Spec", "Tickets"];
  const limits = {
    entries: 60000,
    files: 1200,
    single: 512 * 1024,
    total: 12 * 1024 * 1024,
  };
  const skip =
    /^(?:node_modules|vendor|dist|out|build|target|coverage|Pods|DerivedData|__pycache__|venv|env|secrets?|credentials?|private[-_]keys?|keys?|certs?|backups?|logs?)$/i;
  const hidden = new Set([
    ".agent-studio",
    ".specify",
    ".github",
    ".agents",
    ".claude",
    ".codex",
    ".kiro",
  ]);
  const denied = (name) =>
    !name ||
    (name.startsWith(".") && !hidden.has(name)) ||
    skip.test(name) ||
    /[\\/\0]/.test(name) ||
    /(^|[._-])(secrets?|credentials?|tokens?|passwords?|private[-_]?key|id_rsa|auth|api[-_]?key|env)([._-]|$)/i.test(
      name,
    );
  function classify(path) {
    const parts = path.split("/");
    if (
      parts.some(denied) ||
      !/[.](md|mdx|markdown|txt|rst|json|jsonl|ya?ml)$/i.test(path)
    )
      return;
    const base = parts
      .pop()
      .replace(/\.[^.]+$/, "")
      .toLowerCase();
    const match = (s) =>
      /(^|[._ -])(tickets?|tasks?|issues?|todo|backlog)([._ -]|$)|工单|任务清单|任务列表/i.test(
        s,
      )
        ? "Tickets"
        : /(^|[._ -])(memory|memories)([._ -]|$)|记忆/i.test(s)
          ? "Memory"
          : /(^|[._ -])(specs?|specifications?|prds?|requirements?)([._ -]|$)|需求规格|需求文档|需求说明|需求清单/i.test(
                s,
              )
            ? "Spec"
            : null;
    const kind = match(base) || parts.reverse().map(match).find(Boolean);
    if (kind) return kind;
    if (
      /^(readme|agents|claude|changelog|contributing|roadmap|architecture|design|plan|decisions?)([._ -]|$)/.test(
        base,
      ) ||
      parts.some((n) => /^(docs?|documentation|wiki|adr|文档)$/i.test(n))
    )
      return "Docs";
  }
  async function index(name, entries) {
    const result = {
      name,
      files: [],
      skipped: 0,
      visited: 0,
      truncated: false,
    };
    let bytes = 0;
    for await (const e of entries) {
      if (
        result.visited >= limits.entries ||
        result.files.length >= limits.files
      ) {
        result.truncated = true;
        break;
      }
      result.visited++;
      if (e.error) {
        result.skipped++;
        continue;
      }
      if (!e.read) continue;
      const kind = classify(e.path);
      if (!kind) continue;
      try {
        const cap = Math.min(limits.single, limits.total - bytes);
        const file = await e.read(cap);
        if (!file || file.size > cap || file.body.includes("\0")) {
          result.skipped++;
          continue;
        }
        bytes += file.size;
        result.files.push({ path: e.path, kind, ...file });
      } catch {
        result.skipped++;
      }
    }
    result.files.sort((a, b) => a.path.localeCompare(b.path));
    return result;
  }
  return { groups, denied, classify, index, limits };
})();
if (typeof module !== "undefined") module.exports = ProjectScan;
