// Kept apart from japaneseUtils (~280 KB with its furigana tables) so light screens can use it.
/**
 * Intelligently cleans raw Japanese vocabulary strings by parsing out bracketed collocations,
 * polite variants, and honorific brackets to ensure clean, accurate display and audio pronunciation.
 */
export function cleanVocabSymbols(str: string): string {
  if (!str) return '';
  let text = str.trim();

  // Pattern 1: Collocations with tildes inside brackets, e.g. "吸います［たばこを～］", "吸います〈〜〉" -> "吸います"
  const colMatch = text.match(/^([^［\[（(「〈《〔【〖『]+)[［\[（(「〈《〔【〖『]([^］\]））」〉》〕】〗』]*[～~〜〰][^］\]））」〉》〕】〗』]*)[］\]））」〉》〕】〗』]/);
  if (colMatch) {
    text = colMatch[1].trim();
  }

  // Pattern 2: Optional honorific prefix [お], [ご], 〈お〉, etc., e.g. "［お］土産" -> "お土産", "〈お〉金" -> "お金"
  text = text.replace(/[［\[「〈《〔【〖『]お[］\]」〉》〕】〗』]/g, 'お').replace(/[［\[「〈《〔【〖『]ご[］\]」〉》〕】〗』]/g, 'ご');

  // Pattern 3: Brackets around complete polite phrases, e.g. "［どうぞ］よろしく［お願いします］" -> "どうぞよろしくお願いします"
  text = text.replace(/[［\[「〈《〔【〖『](どうぞ|ご|お|どうも)[］\]」〉》〕】〗』]/g, '$1');
  text = text.replace(/[［\[「〈《〔【〖『](お願いします|ございます|ください)[］\]」〉》〕】〗』]/g, '$1');

  // Pattern 4: Alternative/polite forms, suru notation or readings in brackets:
  // e.g. "入学〈する〉" -> "入学", "ねぼう〈する〉" -> "ねぼう", "あの 人（あの 方）" -> "あの人", "大丈夫「な」" -> "大丈夫"
  const parenMatch = text.match(/^([^（(［\[「〈《〔【〖『]+)[（(［\[「〈《〔【〖『]([^）)］\]」〉》〕】〗』]+)[）)］\]」〉》〕】〗』]/);
  if (parenMatch) {
    text = parenMatch[1].trim();
  }

  // Pattern 5: Slash-separated words, take the first primary word: e.g. "IMC／パワー電気／ブラジルエアー" -> "IMC"
  if (text.includes('／') || text.includes('/')) {
    const parts = text.split(/[／\/]/).map(s => s.trim()).filter(Boolean);
    if (parts.length > 0) {
      text = parts[0];
    }
  }

  // Strip remaining solitary bracket markers, angle brackets, or stray tildes
  let cleaned = text.replace(/[\[\]［］()（）{}＜＞<>「」〈〉《》〔〕【】〖〗『』~～〜〰]/g, '');
  cleaned = cleaned.replace(/^ー/, '');
  // Collapse spaces between Japanese characters (e.g. "あの 人" -> "あの人")
  cleaned = cleaned.replace(/([\u3040-\u30ff\u4e00-\u9faf])\s+([\u3040-\u30ff\u4e00-\u9faf])/g, '$1$2');
  return cleaned.replace(/\s+/g, ' ').trim();
}
