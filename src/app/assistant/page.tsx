import { connection } from "next/server";
import { AssistantCore } from "@/components/assistant/AssistantCore";

export default async function Assistant({ searchParams }: PageProps<"/assistant">) {
  await connection();
  const q = String((await searchParams).q ?? "");
  return (
    <div className="max-w-3xl mx-auto space-y-3">
      <AssistantCore initial={q} />
      <p className="text-xs text-muted text-center">Talk or type. Answers use your MktLens data and cite web sources with dates. Not financial advice. Press Ctrl+J on any page to call the assistant.</p>
    </div>
  );
}
