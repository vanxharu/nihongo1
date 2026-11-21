// Lời giải soạn sẵn cho 13 đề giấy N4: public/exam-explanations/<examId>.json, tải khi xem kết quả.
// Dạng giống examExplanations.json: { [questionId]: { e: giải thích chung, o: [lý do từng phương án] } }.
export interface PaperExplanation { e: string; o: string[] }

const cache = new Map<string, Promise<Record<string, PaperExplanation>>>();

export function loadPaperExplanations(examId: string): Promise<Record<string, PaperExplanation>> {
  if (!cache.has(examId)) {
    cache.set(examId, fetch(`/exam-explanations/${examId}.json`)
      .then(r => (r.ok ? r.json() : {}))
      .catch(() => ({})));
  }
  return cache.get(examId)!;
}
