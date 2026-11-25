/* Empty pages for routes whose content later briefs build. One sentence and nothing else (DESIGN.md "States"). */
export function Placeholder({ title, line }: { title: string; line: string }) {
  return (
    <section className="flex-1 px-4 py-3 md:px-6">
      <h1 className="text-lg font-semibold">{title}</h1>
      <p className="mt-2 max-w-prose text-sm text-muted">{line}</p>
    </section>
  );
}
