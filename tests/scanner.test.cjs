const test = require("node:test");
const assert = require("node:assert/strict");
const { index, classify, limits } = require("../scanner.js");
test("classify by filename before enclosing folders", () => {
  for (const [path, kind] of Object.entries({
    "README.md": "Docs",
    "docs/guide.md": "Docs",
    ".agent-studio/memory/team.md": "Memory",
    "MEMORY.md": "Memory",
    "specs/PR-42/spec.md": "Spec",
    "docs/prd.md": "Spec",
    "docs/requirements/AS-42/tickets.yaml": "Tickets",
    "specs/tasks.md": "Tickets",
  }))
    assert.equal(classify(path), kind, path);
});
test("excluded paths never read and unreadable files do not halt scanning", async () => {
  const blocked = [
    "../docs/a.md",
    ".git/docs/a.md",
    "docs/secrets.json",
    "node_modules/tasks.md",
    "docs/.env",
    "memory/key.pem",
    "docs/token.yml",
    "docs/id_rsa.txt",
    "docs/code.js",
  ];
  let reads = 0;
  const rows = blocked.map((path) => ({
    path,
    read() {
      reads++;
    },
  }));
  rows.push(
    {
      path: "docs/large.md",
      read: async () => ({ size: limits.single + 1, body: "a" }),
    },
    {
      path: "docs/error.md",
      read: async () => {
        throw Error();
      },
    },
    { path: "AGENTS.md", read: async () => ({ size: 2, body: "ok" }) },
  );
  const result = await index("example", rows);
  assert.equal(reads, 0);
  assert.equal(result.skipped, 2);
  assert.equal(result.files.length, 1);
});
