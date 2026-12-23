import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";

interface SnackbarOptions {
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  /** ms. 실행 취소가 있으면 기본 8초, 없으면 4초 */
  duration?: number;
}

interface SnackbarItem extends SnackbarOptions {
  id: number;
}

const SnackbarContext = createContext<(opts: SnackbarOptions) => void>(() => {});

export const useSnackbar = () => useContext(SnackbarContext);

/**
 * M3 snackbar. 한 번에 하나만 보이고, 새 알림이 오면 앞의 것을 바꾼다.
 * 위치는 입력 알약 바로 위(--composer-h)라 입력창을 가리지 않는다.
 */
export const SnackbarProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [item, setItem] = useState<SnackbarItem | null>(null);
  const timer = useRef<number>();

  const show = useCallback((opts: SnackbarOptions) => {
    window.clearTimeout(timer.current);
    const next = { ...opts, id: Date.now() };
    setItem(next);
    timer.current = window.setTimeout(
      () => setItem((cur) => (cur?.id === next.id ? null : cur)),
      opts.duration ?? (opts.onAction ? 8000 : 4000),
    );
  }, []);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  return (
    <SnackbarContext.Provider value={show}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed right-0 z-[60] flex justify-center px-4"
        // --nav-w: 옆에 고정된 대화 목록 너비(App이 정한다). 입력 알약과 같은 중심에 놓기 위해서다.
        style={{ left: "var(--nav-w, 0px)", bottom: "calc(var(--composer-h, 96px) + 8px)" }}
      >
        {item && (
          <div
            key={item.id}
            role="status"
            className="snackbar-in pointer-events-auto flex min-h-12 w-full max-w-[560px] items-center gap-2 rounded-shape-xs bg-inverse-surface py-1 pl-4 pr-2 text-inverse-on-surface shadow-elev-3"
          >
            <span className="flex-1 py-2 text-body-md font-medium">{item.message}</span>
            {item.actionLabel && (
              <button
                type="button"
                onClick={() => {
                  item.onAction?.();
                  setItem(null);
                }}
                className="state-layer h-10 shrink-0 rounded-full px-3 text-label-lg text-inverse-primary"
              >
                {item.actionLabel}
              </button>
            )}
          </div>
        )}
      </div>
    </SnackbarContext.Provider>
  );
};
