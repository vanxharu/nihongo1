import { useEffect, useRef } from 'react';

/**
 * Giữ hàng nút (Gợi ý, Kiểm tra) hiện trên bàn phím điện thoại: trình duyệt chỉ cuộn ô đang gõ vào tầm nhìn,
 * nên nút ngay dưới ô bị bàn phím che. Khi bàn phím mở (khung nhìn co lại), cuộn hàng nút lên vừa đủ.
 */
export function useKeepAboveKeyboard<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    let timer = 0;
    const onResize = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        const el = ref.current;
        const typing = document.activeElement?.matches('input, textarea');
        if (el && typing && el.getBoundingClientRect().bottom > vv.offsetTop + vv.height) el.scrollIntoView({ block: 'end', behavior: 'smooth' });
      }, 150); // đợi bàn phím mở xong
    };
    vv.addEventListener('resize', onResize);
    return () => { vv.removeEventListener('resize', onResize); window.clearTimeout(timer); };
  }, []);
  return ref;
}
