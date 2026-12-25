import { useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react';
import { convertRomajiToHiragana, createTelexKeyReader } from '../utils/romajiInput';

/**
 * Ô gõ romaji → kana mà vẫn chạy khi bật Telex: ô giữ nguyên chữ người học gõ (bộ gõ Telex
 * đếm chữ trong ô để xoá/gõ lại, nên không được ghi kana đè lên), kana tính từ các phím đã bấm.
 */
export function useRomajiField() {
  const [raw, setRaw] = useState('');
  const [keys, setKeys] = useState('');
  const reader = useRef(createTelexKeyReader());
  const keyAt = useRef(0);
  const set = (v: string) => { setRaw(v); setKeys(v); reader.current = createTelexKeyReader(); };
  const props = {
    value: raw,
    onKeyDown: (e: KeyboardEvent) => { keyAt.current = e.timeStamp; },
    onChange: (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      const v = e.target.value;
      // Giờ của phím (hệ điều hành ghi) cho biết bộ gõ đang xoá rồi gõ lại trong cùng một lần bấm; dán chữ thì không có phím.
      const at = e.timeStamp - keyAt.current < 1000 ? keyAt.current : e.timeStamp;
      setRaw(v);
      setKeys(reader.current(v, at, e.target.selectionStart));
    },
  };
  /** Kana để hiện dưới ô khi người học đang gõ romaji. */
  const preview = /[a-z\u00c0-\u1ef9]/i.test(raw) ? convertRomajiToHiragana(keys) : '';
  return { text: keys, set, props, preview };
}
