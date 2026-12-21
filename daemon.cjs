// Foreground local service. No upload, arbitrary path endpoint, shell or project writes.
const http = require("node:http");
const path = require("node:path");
const fs = require("node:fs/promises");
const { constants } = require("node:fs");
const { randomBytes } = require("node:crypto");
const scanner = require("./scanner.js");
async function* walk(root, dir = root) {
  if ((await fs.realpath(dir)) !== dir) throw Error();
  const entries = await fs.opendir(dir);
  for await (const item of entries) {
    const full = path.join(dir, item.name);
    const relative = path.relative(root, full).split(path.sep).join("/");
    if (item.isSymbolicLink() || scanner.denied(item.name)) {
      yield {};
      continue;
    }
    if (item.isDirectory()) {
      yield {};
      try {
        yield* walk(root, full);
      } catch {
        yield { error: true };
      }
    } else if (item.isFile()) {
      yield {
        path: relative,
        read: async (cap) => {
          if ((await fs.realpath(full)) !== full) throw Error();
          const f = await fs.open(
            full,
            constants.O_RDONLY |
              (constants.O_NOFOLLOW || 0) |
              (constants.O_NONBLOCK || 0),
          );
          try {
            const stat = await f.stat();
            if (!stat.isFile() || stat.size > cap || stat.nlink !== 1)
              return null;
            const bytes = Buffer.alloc(stat.size);
            const { bytesRead } = await f.read(bytes, 0, stat.size, 0);
            return {
              body: bytes.toString("utf8", 0, bytesRead),
              size: bytesRead,
            };
          } finally {
            await f.close();
          }
        },
      };
    } else yield {};
  }
}
async function projectRoot(dir) {
  const root = await fs.realpath(dir);
  if (!(await fs.stat(root)).isDirectory() || root === path.parse(root).root)
    throw Error("请指定有效项目目录，不能使用文件系统根目录。");
  return root;
}

async function start(root) {
  const instance = randomBytes(16).toString("hex");
  const key = randomBytes(32).toString("hex");
  const types = {
    "project.html": "text/html; charset=utf-8",
    "project.js": "text/javascript",
    "scanner.js": "text/javascript",
    "style.css": "text/css",
    "project.css": "text/css",
    "fonts/plex.woff2": "font/woff2",
  };
  const assets = new Map();
  for (const file of Object.keys(types)) {
    let body = await fs.readFile(path.join(__dirname, file));
    if (file === "project.html")
      body = body
        .toString()
        .replace("connect-src 'none'", "connect-src 'self'");
    assets.set("/" + file, { body, type: types[file] });
  }
  let busy = false;
  const server = http.createServer(async (req, res) => {
    const host = "127.0.0.1:" + server.address().port;
    const deny = (code = 403) => {
      res.writeHead(code);
      res.end();
    };
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Security-Policy", "frame-ancestors 'none'");
    res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
    if (
      req.headers.host !== host ||
      req.method !== "GET" ||
      (req.headers.origin && req.headers.origin !== "http://" + host)
    )
      return deny();
    if (req.url === "/health") {
      res.setHeader("Content-Type", "text/plain");
      return res.end(instance);
    }
    const asset = assets.get(req.url);
    if (asset) {
      res.setHeader("Content-Type", asset.type);
      return res.end(asset.body);
    }
    if (req.url !== "/index.json") return deny(404);
    if (req.headers.authorization !== "Bearer " + key) return deny();
    if (busy) return deny(409);
    busy = true;
    try {
      const result = await scanner.index(path.basename(root), walk(root));
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.end(JSON.stringify(result));
    } catch {
      deny(500);
    } finally {
      busy = false;
    }
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  return { server, session: { port: server.address().port, key, instance } };
}

function link({ port, key }) {
  return `http://127.0.0.1:${port}/project.html#access=${key}`;
}

module.exports = { projectRoot, start, link };

if (require.main === module) {
  if (process.argv.length !== 3 || process.argv[2].startsWith("-")) {
    console.error('用法：node daemon.cjs "/path/to/project"');
    process.exitCode = 1;
  } else {
    projectRoot(process.argv[2])
      .then(start)
      .then(({ session }) => {
        console.log(
          "Agent Studio · 只读本机服务。请勿分享链接。按 Ctrl+C 停止。",
        );
        console.log(link(session));
      })
      .catch(() => {
        console.error("请检查项目目录与程序文件。");
        process.exitCode = 1;
      });
  }
}
