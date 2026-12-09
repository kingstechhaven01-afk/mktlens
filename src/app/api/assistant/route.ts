import Anthropic from "@anthropic-ai/sdk";
import { isAuthed } from "@/lib/auth";
import { SYSTEM_PROMPT, userContext } from "@/lib/assistant";

export const maxDuration = 120;

type Msg = { role: "user" | "assistant"; content: string };

export async function POST(req: Request) {
  if (!(await isAuthed())) return new Response("Not signed in", { status: 401 });
  if (!process.env.ANTHROPIC_API_KEY) return new Response("The AI assistant needs ANTHROPIC_API_KEY to be set.", { status: 503 });
  const body = (await req.json()) as { messages?: Msg[]; page?: string };
  const page = typeof body.page === "string" ? body.page.slice(0, 200) : undefined;
  const messages = (body.messages ?? [])
    .filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim())
    .slice(-20);
  if (!messages.length || messages.at(-1)!.role !== "user") return new Response("Send a question.", { status: 400 });

  const client = new Anthropic();
  const webSearch = process.env.ASSISTANT_WEB_SEARCH !== "off";
  const stream = client.beta.messages.stream({
    model: process.env.ASSISTANT_MODEL || "claude-opus-5-5",
    max_tokens: 8000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low" },
    system: [
      { type: "text", text: SYSTEM_PROMPT, cache_control: { type: "ephemeral" } },
      { type: "text", text: await userContext(page).catch((e) => { console.error("assistant context", e); return "MktLens data could not be loaded right now."; }) },
    ],
    tools: webSearch ? [{ type: "web_search_20260318", name: "web_search", max_uses: 4 }] : undefined,
    messages,
  });

  const encoder = new TextEncoder();
  const out = new ReadableStream({
    async start(controller) {
      try {
        for await (const ev of stream) {
          if (ev.type === "content_block_delta" && ev.delta.type === "text_delta") controller.enqueue(encoder.encode(ev.delta.text));
          if (ev.type === "content_block_start" && ev.content_block.type === "server_tool_use") controller.enqueue(encoder.encode("\n_(searching the web…)_\n"));
        }
        const final = await stream.finalMessage();
        if (final.stop_reason === "refusal") controller.enqueue(encoder.encode("\n\nSorry, I can't help with that request."));
      } catch (e) {
        controller.enqueue(encoder.encode(`\n\n[Error: ${e instanceof Error ? e.message : "unknown"}]`));
      }
      controller.close();
    },
  });
  return new Response(out, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
}
