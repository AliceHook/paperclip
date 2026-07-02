#!/usr/bin/env node
// Usage: node pc.mjs <method> <path> [bodyPath]
// Uses env PAPERCLIP_API_URL, PAPERCLIP_API_KEY, PAPERCLIP_RUN_ID
import { readFileSync } from "node:fs";
const [, , method = "GET", path, bodyPath] = process.argv;
const base = process.env.PAPERCLIP_API_URL;
const key = process.env.PAPERCLIP_API_KEY;
const run = process.env.PAPERCLIP_RUN_ID;
if (!base || !key) {
  console.error("Missing PAPERCLIP_API_URL or PAPERCLIP_API_KEY");
  process.exit(1);
}
const headers = {
  Authorization: `Bearer ${key}`,
  "Content-Type": "application/json",
};
if (run) headers["X-Paperclip-Run-Id"] = run;
let body;
if (bodyPath && method !== "GET") {
  body = readFileSync(bodyPath, "utf8");
}
const res = await fetch(`${base}${path}`, { method, headers, body });
const txt = await res.text();
console.log(`[${res.status}]`);
console.log(txt);
