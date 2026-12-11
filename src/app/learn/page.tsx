import Link from "next/link";
import { GLOSSARY } from "@/lib/glossary";

export default function Learn() {
  return (
    <div className="space-y-4">
      <h1 className="page-title">Learn the words</h1>
      <p className="text-sm text-muted">Each term is explained twice: once very simply, then properly. Want more? <Link prefetch={false} href="/assistant" className="text-accent">Ask MktLens</Link>.</p>
      <div className="grid md:grid-cols-2 gap-3">
        {GLOSSARY.map((g) => (
          <div key={g.term} id={g.term.toLowerCase().replace(/[^a-z]+/g, "-")} className="card space-y-2">
            <h2 className="font-medium text-accent">{g.term}</h2>
            <p className="text-sm"><span className="text-muted">Simply: </span>{g.kid}</p>
            <p className="text-sm"><span className="text-muted">Properly: </span>{g.pro}</p>
            <Link prefetch={false} href={`/assistant?q=${encodeURIComponent(`Explain ${g.term} with a Nigerian stock example.`)}`} className="text-xs text-accent">Ask with an NGX example →</Link>
          </div>
        ))}
      </div>
    </div>
  );
}
