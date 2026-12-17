// ======================= CONFIG (sirf ye section edit karo) =======================
const CONFIG = {
  pageName: "BYAL",                                        // tumhare page / brand ka naam
  niche: "digital services: Google Ads, websites and landing pages, tracking and analytics, local SEO and Google Business Profile, WhatsApp bots, AI automation, custom business software",                                    // tum kya karte ho
  audience: "small business owners in India",                 // kiske liye likhna hai
  language: "Hinglish (Hindi written in Roman letters, mixed with everyday English)",                                 // ya "Hinglish"
  tone: "simple, human, direct, no motivational gyaan",       // kaise bolna hai
  topics: "daily work, customer problems, tips, lessons, behind the scenes",
  topicsToAvoid: "politics, fake income claims, religion, personal life",
  // Har draft in me se ek alag angle pe banta hai
  angles: ["lesson learned", "a mistake I made", "behind the scenes", "a customer problem",
    "one simple tip", "my honest opinion", "a small progress update", "a question for the audience",
    "a myth versus reality point", "what I would do differently"],
};
const GEMINI_MODEL = "gemini-flash-latest";
const GEMINI_FALLBACK_MODEL = "gemini-flash-lite-latest"; // jab upar wala slow ya down ho
const ACTIVE_START_HOUR_IST = 8;  // is ghante se drafts shuru (IST)
const ACTIVE_END_HOUR_IST = 22;   // is ghante se band (IST). 24/7 ke liye 0 aur 24
// =================================================================================

const FAIL = "kuch gadbad ho gayi, dobara /post try karo";
const HELP = `XGrow commands:
/post - abhi ek naya draft
/help - ye message
Koi bhi text bhejo - tumhari rough baat ka X post ban jayega
Photo bhejo (caption optional) - photo dekh ke post banega
"Open in X" se post kholo, apni photo lagao, post karo.`;

const SECRET_NAMES = ["TELEGRAM_BOT_TOKEN", "GEMINI_API_KEY", "WEBHOOK_SECRET", "ALLOWED_CHAT_ID"];

function logError(where, e, env) {
  let msg = String(e?.message || e);
  for (const k of SECRET_NAMES.slice(0, 3)) if (env[k]) msg = msg.split(env[k]).join("***");
  console.error(where, msg);
}

async function tg(env, method, body) {
  const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
  });
  const data = await r.json();
  if (!data.ok) throw new Error(`Telegram ${method}: ${r.status} ${data.description || ""}`);
  return data.result;
}

async function say(env, chatId, text) {
  try { await tg(env, "sendMessage", { chat_id: chatId, text }); } catch (e) { logError("say", e, env); }
}

// waitUntil gets ~30s after the response, so both attempts must fit in that.
async function gemini(env, parts) {
  const tries = [[GEMINI_MODEL, 10000], [GEMINI_FALLBACK_MODEL, 8000], [GEMINI_FALLBACK_MODEL, 8000]];
  let last;
  for (const [model, ms] of tries) {
    try { return await callGemini(env, parts, model, ms); } catch (e) { logError(model, e, env); last = e; }
  }
  throw last;
}

async function callGemini(env, parts, model, ms) {
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
    body: JSON.stringify({
      contents: [{ role: "user", parts }],
      generationConfig: { responseMimeType: "application/json", thinkingConfig: { thinkingLevel: "low" } },
    }),
    signal: AbortSignal.timeout(ms),
  });
  if (!r.ok) throw new Error(`Gemini HTTP ${r.status}`);
  const data = await r.json();
  const text = (data.candidates?.[0]?.content?.parts || []).filter(p => !p.thought).map(p => p.text || "").join("");
  if (!text.trim()) throw new Error("Gemini empty or blocked");
  return text;
}

export function parseJson(text) {
  const clean = text.replace(/```(?:json)?/gi, "").trim();
  try {
    return JSON.parse(clean.slice(clean.indexOf("{"), clean.lastIndexOf("}") + 1));
  } catch {
    if (/[{}]/.test(clean)) throw new Error("Gemini returned broken JSON");
    return { post: clean };
  }
}

export function trimTo280(s) {
  if (s.length <= 280) return s;
  const cut = s.slice(0, 281);
  const at = Math.max(cut.lastIndexOf(" "), cut.lastIndexOf("\n"));
  return (at > 0 ? cut.slice(0, at) : s.slice(0, 280)).trimEnd();
}

function prompt(angle, task) {
  return `You write one X (Twitter) post for "${CONFIG.pageName}".
Niche: ${CONFIG.niche}
Audience: ${CONFIG.audience}
Language: ${CONFIG.language}
Tone: ${CONFIG.tone}
Topics: ${CONFIG.topics}
Never write about: ${CONFIG.topicsToAvoid}
Angle: ${angle}

Task: ${task}

Rules:
- Max 260 characters, ideally 140-220. Hook on the first line. Simple human language.
- At most 1 hashtag (only if natural). At most 1 emoji, preferably none.
- Never use: game changer, unlock, delve, revolutionize, in today's fast-paced world.
- Never invent facts, numbers, prices, results, customers, locations or offers. No income claims, fake results or fake urgency. If a first-person angle would need an event you were not told about, write it as a general observation.
- Add one practical photo idea I can shoot on my phone in 1 minute (real photo, no stock).
Return only JSON: {"post": "...", "image_idea": "...", "angle": "..."}`;
}

async function draft(env, chatId, task, extraParts = []) {
  try {
    const angle = CONFIG.angles[Math.floor(Math.random() * CONFIG.angles.length)];
    const out = parseJson(await gemini(env, [{ text: prompt(angle, task) }, ...extraParts]));
    let post = String(out.post || "").trim();
    if (!post) throw new Error("Gemini returned no post");
    if (post.length > 280) {
      try {
        const short = parseJson(await gemini(env, [{ text:
          `Shorten this X post to under 260 characters. Same language and meaning, add nothing. Return only JSON {"post": "..."}\n\n${post}` }]));
        post = String(short.post || "").trim() || post;
      } catch (e) { logError("shorten", e, env); }
      post = trimTo280(post);
    }
    await tg(env, "sendMessage", {
      chat_id: chatId,
      text: `Draft ready (${out.angle || angle})\n\nPost:\n${post}\n\nPhoto idea: ${out.image_idea || "-"}\nCharacters: ${post.length}/280`,
      reply_markup: { inline_keyboard: [[
        { text: "Open in X", url: `https://x.com/intent/post?text=${encodeURIComponent(post.toWellFormed())}` },
        { text: "New draft", callback_data: "new_post" },
      ]] },
    });
  } catch (e) {
    logError("draft", e, env);
    await say(env, chatId, FAIL);
  }
}

export function toBase64(bytes) {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

export function mimeOf(b) {
  if (b[0] === 0x89 && b[1] === 0x50) return "image/png";
  if (b[0] === 0x52 && b[1] === 0x49 && b[8] === 0x57 && b[9] === 0x45) return "image/webp";
  return "image/jpeg";
}

async function photoDraft(env, chatId, msg) {
  let part;
  try {
    const file = await tg(env, "getFile", { file_id: msg.photo[msg.photo.length - 1].file_id });
    const r = await fetch(`https://api.telegram.org/file/bot${env.TELEGRAM_BOT_TOKEN}/${file.file_path}`, { signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw new Error(`photo download HTTP ${r.status}`);
    const bytes = new Uint8Array(await r.arrayBuffer());
    part = { inline_data: { mime_type: mimeOf(bytes), data: toBase64(bytes) } };
  } catch (e) {
    logError("photo", e, env);
    return say(env, chatId, FAIL);
  }
  await draft(env, chatId,
    `Write the post from the attached photo${msg.caption ? ` and this caption: ${msg.caption}` : ""}. Describe ONLY what is visible in the photo or stated in the caption. Do not invent a location, price or offer.`, [part]);
}

async function handle(update, env) {
  const cb = update.callback_query;
  const msg = cb ? cb.message : update.message;
  if (cb) {
    try { await tg(env, "answerCallbackQuery", { callback_query_id: cb.id }); } catch (e) { logError("callback", e, env); }
  }
  const chatId = msg?.chat?.id;
  if (chatId === undefined) return;

  const text = (msg.text || "").trim();
  const cmd = !cb && text.startsWith("/") ? text.split(/[\s@]/)[0].toLowerCase() : "";
  const allowed = String(env.ALLOWED_CHAT_ID || "").trim();

  if (!allowed) {
    // Until the chat is locked, nobody can spend the Gemini key.
    return say(env, chatId, `Tumhara Chat ID: ${chatId}\n\nCloudflare > Workers > apna worker > Settings > Variables and Secrets > Add > Type: Secret, Name: ALLOWED_CHAT_ID, Value: ${chatId}\nSave karke /start dobara bhejo.`);
  }
  if (String(chatId) !== allowed) return say(env, chatId, "Sorry, ye private bot hai.");

  if (cb) return cb.data === "new_post" ? draft(env, chatId, "Write a fresh post on one of the topics.") : undefined;
  if (cmd === "/start") return say(env, chatId, `XGrow ready hai.\n\n${HELP}`);
  if (cmd === "/help") return say(env, chatId, HELP);
  if (cmd === "/post") return draft(env, chatId, "Write a fresh post on one of the topics.");
  if (cmd) return say(env, chatId, HELP);
  if (msg.photo?.length) return photoDraft(env, chatId, msg);
  if (text) return draft(env, chatId, `Turn this rough thought into a polished post, using only what it says. Do not add clients, people, causes or outcomes that are not in it:\n${text}`);
  return say(env, chatId, HELP);
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/") return new Response("XGrow bot is running");
    if (request.method === "GET" && url.pathname === "/setup") {
      const missing = SECRET_NAMES.slice(0, 3).filter(k => !env[k]);
      if (missing.length) return Response.json({ ok: false, missing }, { status: 500 });
      try {
        await tg(env, "setWebhook", { url: `${url.origin}/webhook`, secret_token: env.WEBHOOK_SECRET, allowed_updates: ["message", "callback_query"] });
        return Response.json({ ok: true, webhook: `${url.origin}/webhook`, chatLocked: !!env.ALLOWED_CHAT_ID });
      } catch (e) {
        logError("setup", e, env);
        return Response.json({ ok: false, error: "setWebhook failed, TELEGRAM_BOT_TOKEN check karo" }, { status: 502 });
      }
    }
    if (request.method === "POST" && url.pathname === "/webhook") {
      if (!env.WEBHOOK_SECRET || request.headers.get("X-Telegram-Bot-Api-Secret-Token") !== env.WEBHOOK_SECRET)
        return new Response("Forbidden", { status: 403 });
      const update = await request.json().catch(() => null);
      if (update) ctx.waitUntil(handle(update, env).catch(e => logError("handle", e, env)));
      return new Response("ok");
    }
    return new Response("Not found", { status: 404 });
  },

  async scheduled(event, env, ctx) {
    const hour = new Date(event.scheduledTime + 330 * 60000).getUTCHours();
    if (hour < ACTIVE_START_HOUR_IST || hour >= ACTIVE_END_HOUR_IST) return;
    const chatId = String(env.ALLOWED_CHAT_ID || "").trim();
    if (!chatId) return console.log("ALLOWED_CHAT_ID empty, skipping");
    ctx.waitUntil(draft(env, chatId, "Write a fresh post on one of the topics."));
  },
};
