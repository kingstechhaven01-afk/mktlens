import { Suspense } from "react";
import { Chat } from "./Chat";

export default function Assistant() {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Ask MktLens</h1>
      <p className="text-sm text-muted">Ask anything in plain words: “What is P/E, like I’m five?”, “Big cap vs small cap?”, “Dig into why a stock fell this week.” Answers show their sources and dates.</p>
      <Suspense><Chat /></Suspense>
    </div>
  );
}
