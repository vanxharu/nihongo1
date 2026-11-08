/** Short stable hash of a sentence (FNV-1a, base 36): part of the Nghe chép voice URL, shared by client and server. */
export function lineHash(text: string) {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return (h >>> 0).toString(36);
}
