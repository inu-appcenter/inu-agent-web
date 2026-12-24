import { useEffect, useRef } from "react";

const closingLayers = new Set<string>();

/**
 * 드로어·설정처럼 화면 위에 겹치는 층을 브라우저 history 한 칸으로 다룬다.
 * 열리면 history에 한 칸 쌓고, 뒤로가기(안드로이드 하드웨어 버튼 포함)를 누르면 닫는다.
 * 같은 렌더에서 드로어가 닫히고 설정이 열리는 경우처럼 연속 전환될 때는
 * 비동기 history.back()이 새로 열린 층을 popstate로 닫지 않도록 replaceState로 교체한다.
 */
export function useHistoryLayer(open: boolean, onClose: () => void, key: string) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const pushedRef = useRef(false);

  useEffect(() => {
    if (!open) {
      if (pushedRef.current) {
        pushedRef.current = false;
        closingLayers.add(key);
        queueMicrotask(() => {
          if (!closingLayers.has(key)) return;
          closingLayers.delete(key);
          if ((window.history.state as { layer?: string } | null)?.layer === key) {
            window.history.back();
          }
        });
      }
      return;
    }

    const currentLayer = (window.history.state as { layer?: string } | null)?.layer;
    if (currentLayer && closingLayers.has(currentLayer)) {
      closingLayers.delete(currentLayer);
      window.history.replaceState({ ...(window.history.state ?? {}), layer: key }, "");
    } else {
      window.history.pushState({ ...(window.history.state ?? {}), layer: key }, "");
    }
    pushedRef.current = true;

    const onPop = () => {
      if (!pushedRef.current) return;
      if ((window.history.state as { layer?: string } | null)?.layer === key) return;
      pushedRef.current = false;
      onCloseRef.current();
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [open, key]);
}
