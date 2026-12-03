export function Raw({ text }: { readonly text: string | null }) {
  if (text === null) return null;
  return (
    <details className="raw small muted">
      <summary>raw</summary>
      <code>{text}</code>
    </details>
  );
}
