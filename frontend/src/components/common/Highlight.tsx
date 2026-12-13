/** Marks the first case-insensitive match of `query` inside `text`. */
export function Highlight({ text, query }: { text: string; query?: string | undefined }) {
  const q = query?.trim();
  const at = q ? text.toLowerCase().indexOf(q.toLowerCase()) : -1;
  if (!q || at < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, at)}
      <mark className="rounded-sm bg-[#ffe36e] px-0.5 text-[#0b0c0d]">{text.slice(at, at + q.length)}</mark>
      {text.slice(at + q.length)}
    </>
  );
}
