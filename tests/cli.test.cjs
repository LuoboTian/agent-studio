const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn, spawnSync } = require("node:child_process");
const { once } = require("node:events");
const cli = path.resolve(__dirname, "../cli.cjs");

function fixture(t) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "studio-"));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const cwd = path.join(home, "project A");
  fs.mkdirSync(cwd);
  const opts = { cwd, env: { ...process.env, HOME: home, USERPROFILE: home } };
  function run(...args) {
    const r = spawnSync(process.execPath, [cli, ...args], {
      ...opts,
      encoding: "utf8",
    });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout.trim();
  }
  async function launch(dir = ".") {
    const child = spawn(process.execPath, [cli, "start", dir], opts);
    const done = once(child, "exit");
    t.after(async () => {
      if (child.exitCode === null && !child.signalCode) child.kill();
      await done;
    });
    let output = "";
    for await (const chunk of child.stdout) {
      output += chunk;
      const url = output.match(
        /http:\/\/127\.0\.0\.1:\d+\/project.html#access=[a-f0-9]{64}/,
      );
      if (url) return { url: url[0], child, done };
    }
    assert.fail("service failed to start");
  }
  return { home, cwd, opts, run, launch };
}

test("init preserves existing content and rejects symlinks", (t) => {
  const { run, cwd, home, opts } = fixture(t);
  run("init");
  const base = path.join(cwd, ".agent-studio");
  assert.deepEqual(fs.readdirSync(base).sort(), [
    "docs",
    "memory",
    "specs",
    "tickets",
  ]);
  const doc = path.join(base, "docs", "guide.md");
  fs.writeFileSync(doc, "hello");
  run("init");
  assert.equal(fs.readFileSync(doc, "utf8"), "hello");
  const other = path.join(home, "other");
  fs.mkdirSync(other);
  fs.symlinkSync(cwd, path.join(other, ".agent-studio"), "junction");
  assert.equal(
    spawnSync(process.execPath, [cli, "init", other], opts).status,
    1,
  );
  assert.equal(fs.existsSync(path.join(cwd, "docs")), false);
});

test(
  "two isolated services, private status, read-only scan and restart",
  { timeout: 20000 },
  async (t) => {
    const { home, cwd, run, launch } = fixture(t);
    const b = path.join(home, "B");
    fs.mkdirSync(b);
    fs.writeFileSync(path.join(cwd, "README.md"), "AS-1001");
    assert.match(run("doctor"), /未运行/);
    const [one, two] = await Promise.all([launch(), launch(b)]);
    assert.notEqual(one.url, two.url);
    assert.equal(run("dashboard", "--url"), one.url);
    assert.equal(run("dashboard", b, "--url"), two.url);
    assert.ok(run("start").includes(one.url));
    const status = run("status");
    assert.match(status, /运行中/);
    assert.doesNotMatch(status, /[a-f0-9]{64}/);
    const { origin, hash } = new URL(one.url);
    const headers = { Authorization: "Bearer " + hash.slice(8) };
    assert.equal((await fetch(origin + "/index.json")).status, 403);
    assert.equal(
      (await fetch(new URL(two.url).origin + "/index.json", { headers }))
        .status,
      403,
    );
    const data = await (
      await fetch(origin + "/index.json", { headers })
    ).json();
    assert.equal(data.files.length, 1);
    assert.deepEqual(fs.readdirSync(cwd), ["README.md"]);
    one.child.kill("SIGKILL");
    await one.done;
    const next = await launch();
    assert.notEqual(next.url, one.url);
    next.child.kill();
    await next.done;
    assert.match(run("status"), /未运行/);
    assert.match(run("status", b), /运行中/);
  },
);
