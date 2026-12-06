import { useEffect, useRef } from "react";

/**
 * 드로어·설정처럼 화면 위에 겹치는 층을 브라우저 history 한 칸으로 다룬다.
 * 열리면 history에 한 칸 쌓고, 뒤로가기(안드로이드 하드웨어 버튼 포함)를 누르면 닫는다.
 * UI로 닫으면 쌓아 둔 칸을 되돌려 history가 늘어나지 않게 한다.
 */
export function useHistoryLayer(open: boolean, onClose: () => void, key: string) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const pushedRef = useRef(false);

  useEffect(() => {
    if (!open) {
      if (pushedRef.current) {
        pushedRef.current = false;
        if ((window.history.state as { layer?: string } | null)?.layer === key) {
          window.history.back();
        }
      }
      return;
    }

    window.history.pushState({ ...(window.history.state ?? {}), layer: key }, "");
    pushedRef.current = true;

    const onPop = () => {
      if (!pushedRef.current) return;
      pushedRef.current = false;
      onCloseRef.current();
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [open, key]);
}
