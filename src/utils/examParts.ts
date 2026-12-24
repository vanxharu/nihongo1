type Part = { id: string; sections: string[] };

/** Phần thi để chuyển sang khi phần đang mở đã hết giờ: phần vừa làm dở, rồi các phần đứng sau, rồi các phần đứng trước. */
export function nextExamPart<P extends Part>(parts: P[], times: Record<string, number>, sections: Set<string>, active: string, working: string | null): P | undefined {
  const at = parts.findIndex(p => p.id === active);
  return [...parts.filter(p => p.id === working), ...parts.slice(at + 1), ...parts.slice(0, at)]
    .find(p => (times[p.id] ?? 0) > 0 && p.sections.some(s => sections.has(s)));
}
