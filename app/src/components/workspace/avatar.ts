export function initials(label: string): string {
  const words = label.trim().split(/\s+/).filter((word) => word.length > 0);
  const letters = words.length > 1 ? `${words[0]?.[0] ?? ""}${words[1]?.[0] ?? ""}` : label.trim().slice(0, 2);
  return letters.toUpperCase();
}

export function addressGradient(address: string): string {
  const hue = (start: number) => Number.parseInt(address.slice(start, start + 4), 16) % 360;
  return `linear-gradient(135deg, hsl(${hue(2).toString()} 55% 60%), hsl(${hue(38).toString()} 50% 40%))`;
}
