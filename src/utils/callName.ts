/** Tên gọi trong lời chào: chữ cuối của họ tên Việt ("Nguyễn Văn An" → "An"), hoặc phần trước @ của email. */
export function callName(name?: string) {
  const words = String(name || '').split('@')[0].trim().split(/\s+/).filter(Boolean);
  return (words[words.length - 1] || '').slice(0, 20);
}
