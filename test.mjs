// Offline self-check with a mocked fetch: node test.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const src = readFileSync(new URL("./worker.js", import.meta.url), "utf8");
const m = await import("data:text/javascript," + encodeURIComponent(src));
const w = m.default;
console.error = () => {};

let calls = [], geminiText = [], geminiStatus = 200;
globalThis.fetch = async (url, init = {}) => {
  calls.push({ url, init, body: init.body && JSON.parse(init.body) });
  if (url.includes("generativelanguage"))
    return Response.json({ candidates: [{ content: { parts: [{ text: geminiText.shift() || "" }] } }] }, { status: geminiStatus });
  if (url.includes("/file/bot")) return new Response(new Uint8Array(3_000_000).fill(255));
  return Response.json({ ok: true, result: { file_path: "p.jpg" } });
};
const env = { TELEGRAM_BOT_TOKEN: "T", GEMINI_API_KEY: "G", WEBHOOK_SECRET: "S", ALLOWED_CHAT_ID: "42" };
async function hook(update, e = env, secret = "S") {
  calls = []; let p;
  const r = await w.fetch(new Request("https://x.test/webhook", { method: "POST", body: JSON.stringify(update),
    headers: { "X-Telegram-Bot-Api-Secret-Token": secret } }), e, { waitUntil: x => (p = x) });
  await p; return r.status;
}
const msg = (o, id = 42) => ({ message: { chat: { id }, ...o } });
const sent = () => calls.filter(c => c.url.includes("sendMessage")).at(-1).body;
const gem = () => calls.filter(c => c.url.includes("generativelanguage"));
const ok = '```json\n{"post":"Hello there","image_idea":"desk","angle":"one simple tip"}\n```';

assert.equal(await (await w.fetch(new Request("https://x.test/"), env)).text(), "XGrow bot is running");
let r = await w.fetch(new Request("https://x.test/setup"), {});
assert.deepEqual((await r.json()).missing, ["TELEGRAM_BOT_TOKEN", "GEMINI_API_KEY", "WEBHOOK_SECRET"]);
assert.equal(await hook(msg({ text: "/post" }), env, "wrong"), 403);

await hook(msg({ text: "/post" }, 7)); assert.equal(gem().length, 0); assert.match(sent().text, /private/);
await hook({ callback_query: { id: "1", data: "new_post", message: { chat: { id: 7 } } } }); assert.equal(gem().length, 0);
await hook(msg({ text: "/post" }), { ...env, ALLOWED_CHAT_ID: "" }); assert.equal(gem().length, 0); assert.match(sent().text, /Chat ID: 42/);

geminiText = [ok]; await hook(msg({ text: "/post" }));
assert.match(sent().text, /^Draft ready \(one simple tip\)\n\nPost:\nHello there\n\nPhoto idea: desk\nCharacters: 11\/280$/);
assert.equal(sent().reply_markup.inline_keyboard[0][0].url, "https://x.com/intent/post?text=Hello%20there");
assert.equal(sent().parse_mode, undefined);
assert.equal(gem()[0].init.headers["x-goog-api-key"], "G"); assert.ok(!gem()[0].url.includes("key="));

const long = JSON.stringify({ post: "word ".repeat(100) });
geminiText = [long, long]; await hook(msg({ text: "topic" }));
assert.equal(gem().length, 2); assert.ok(+sent().text.match(/Characters: (\d+)/)[1] <= 280);

geminiText = [ok]; await hook(msg({ photo: [{ file_id: "s" }, { file_id: "big" }] }));
assert.equal(calls.find(c => c.url.includes("getFile")).body.file_id, "big");
assert.equal(gem()[0].body.contents[0].parts[1].inline_data.data.length, 4_000_000);

geminiStatus = 500; await hook(msg({ text: "/post" }));
assert.equal(sent().text, "kuch gadbad ho gayi, dobara /post try karo");
geminiStatus = 200;

const cron = async iso => { calls = []; let p; geminiText = [ok];
  await w.scheduled({ scheduledTime: Date.parse(iso) }, env, { waitUntil: x => (p = x) }); await p; return gem().length; };
assert.equal(await cron("2026-12-17T02:30:00Z"), 1); // 08:00 IST
assert.equal(await cron("2026-12-17T16:30:00Z"), 0); // 22:00 IST
assert.equal(await cron("2026-12-17T00:30:00Z"), 0); // 06:00 IST
console.log("all checks passed");
