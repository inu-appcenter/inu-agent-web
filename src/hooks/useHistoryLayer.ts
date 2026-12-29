import { useEffect, useRef } from "react";

const closingLayers = new Set<string>();
let drainScheduled = false;

/** 다른 라우트(예: 통합 검색)가 layer를 교체하며 열릴 때 대기 중인 history.back()을 취소한다 */
export function cancelPendingLayerBack(layerKey?: string) {
  if (layerKey) {
    closingLayers.delete(layerKey);
    return;
  }
  closingLayers.clear();
}

/**
 * 닫히는 레이어가 1개 이상 쌓였을 때, 현재 history.state.layer가 closingLayers에 속하면
 * popstate를 기다리지 않고 한 번씩 되돌려 잔류 스택(session + drawer 동시 종료 등)을 정리한다.
 */
function scheduleDrainClosingLayers() {
  if (drainScheduled) return;
  drainScheduled = true;
  queueMicrotask(() => {
    drainScheduled = false;
    if (closingLayers.size === 0) return;
    const st = window.history.state as { layer?: string; campusSearch?: string } | null;
    const currentLayer = st?.layer;
    // 통합 검색이 기존 레이어를 교체하며 열린 경우(st.campusSearch && !st.layer)에만 뒤로가기를 생략한다.
    // 검색 위에 열린 모달(drawer/settings)이 닫힐 때는 st.layer === key이므로 정상적으로 back()해야 한다.
    if (st?.campusSearch && !currentLayer) {
      closingLayers.clear();
      return;
    }
    if (!currentLayer || !closingLayers.has(currentLayer)) {
      closingLayers.clear();
      return;
    }
    // 아직 닫혀야 할 레이어가 더 있으면 popstate 뒤 연쇄로 나머지 하나도 정리한다
    closingLayers.delete(currentLayer);
    if (closingLayers.size > 0) {
      const onDrainPop = () => {
        window.removeEventListener("popstate", onDrainPop);
        scheduleDrainClosingLayers();
      };
      window.addEventListener("popstate", onDrainPop);
    }
    window.history.back();
  });
}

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
        scheduleDrainClosingLayers();
      }
      return;
    }

    const st = window.history.state as { layer?: string; campusSearch?: string } | null;
    const currentLayer = st?.layer;
    if (currentLayer && closingLayers.has(currentLayer)) {
      closingLayers.delete(currentLayer);
      window.history.replaceState({ ...(window.history.state ?? {}), layer: key }, "");
    } else if (st?.campusSearch) {
      window.history.pushState({ ...(window.history.state ?? {}), layer: key }, "");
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
