// Read the three individually mounted files before dropping privileges.
// /run/lara is tmpfs, never the persistent volume of the VPS.
const fs = require("node:fs");
const files = ["anon", "ca.crt", "login.pgpass"].map((name) => [
  name,
  fs.readFileSync("/input/" + name),
]);
process.setgroups([]);
process.setgid(1000);
process.setuid(1000);
for (const [name, value] of files) {
  fs.writeFileSync("/run/lara/" + name, value, { mode: 0o400, flag: "wx" });
  value.fill(0);
}
process.argv = [
  "node",
  "next",
  "start",
  "--hostname",
  process.env.LARA_PROXY_NETWORK === "true" ? "0.0.0.0" : "127.0.0.1",
  "--port",
  "3187",
];
require("next/dist/bin/next");
