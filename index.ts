import Anthropic from "@anthropic-ai/sdk";

const MODEL = "anthropic-claude-bedrock4.5-haiku";
const SYSTEM_PROMPT =
  "You are a warm, sharp, concise assistant. Answer helpfully and directly. " +
  "Use plain language, and format with short paragraphs or bullet lists when it aids clarity. " +
  "If you are unsure, say so rather than guessing.";

const ai = new Anthropic({
  baseURL: process.env.SANTAI_AI_BASE_URL,
  apiKey: process.env.SANTAI_AI_TOKEN || "placeholder",
});

const publicDir = `${import.meta.dir}/public`;

const MIME: Record<string, string> = {
  html: "text/html; charset=utf-8",
  css: "text/css; charset=utf-8",
  js: "text/javascript; charset=utf-8",
  svg: "image/svg+xml",
  ico: "image/x-icon",
};

type ClientMsg = { role: "user" | "assistant"; content: string };

async function handleChat(req: Request): Promise<Response> {
  let body: { messages?: ClientMsg[] };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const messages = (body.messages || [])
    .filter(
      (m) =>
        m &&
        (m.role === "user" || m.role === "assistant") &&
        typeof m.content === "string" &&
        m.content.trim().length > 0
    )
    .slice(-20); // keep the last 20 turns for context

  if (messages.length === 0) {
    return Response.json({ error: "No message provided." }, { status: 400 });
  }

  if (!process.env.SANTAI_AI_TOKEN) {
    return Response.json(
      { error: "AI is not configured in this environment." },
      { status: 503 }
    );
  }

  try {
    const msg = await ai.messages.create({
      model: MODEL,
      max_tokens: 2048,
      system: SYSTEM_PROMPT,
      messages: messages.map((m) => ({ role: m.role, content: m.content })),
    });
    const text = msg.content
      .map((b) => (b.type === "text" ? b.text : ""))
      .join("")
      .trim();
    return Response.json({ reply: text || "(no response)" });
  } catch (err) {
    console.error("AI error:", err);
    return Response.json(
      { error: "The model failed to respond. Please try again." },
      { status: 502 }
    );
  }
}

export default {
  port: process.env.PORT || 3000,
  async fetch(req: Request): Promise<Response> {
    const { pathname } = new URL(req.url);

    if (pathname === "/api/chat" && req.method === "POST") {
      return handleChat(req);
    }

    // Static files
    const rel = pathname === "/" ? "/index.html" : pathname;
    const filePath = `${publicDir}${rel}`;
    const file = Bun.file(filePath);
    if (await file.exists()) {
      const ext = rel.split(".").pop() || "";
      return new Response(file, {
        headers: { "content-type": MIME[ext] || "application/octet-stream" },
      });
    }

    return new Response("Not found", { status: 404 });
  },
};
