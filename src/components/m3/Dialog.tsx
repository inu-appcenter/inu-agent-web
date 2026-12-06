import React, { useEffect, useRef } from "react";
import { cn } from "./cn";

interface DialogProps {
  open: boolean;
  onClose: () => void;
  /** 화면 읽기 프로그램이 읽을 제목 id */
  labelledBy: string;
  /** compact 화면에서 전체 화면 시트로 띄운다(설정처럼 내용이 긴 경우) */
  fullscreenOnCompact?: boolean;
  className?: string;
  children: React.ReactNode;
}

/**
 * M3 dialog. 네이티브 <dialog>의 showModal을 써서 포커스 가두기, Esc 닫기,
 * 배경 inert 처리를 브라우저에 맡긴다.
 */
export const Dialog: React.FC<DialogProps> = ({
  open,
  onClose,
  labelledBy,
  fullscreenOnCompact = false,
  className,
  children,
}) => {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={labelledBy}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        // 바깥(::backdrop) 클릭은 dialog 자신이 target이 된다
        if (e.target === ref.current) onClose();
      }}
      className={cn(
        "m3-dialog m-auto max-h-[calc(100dvh-48px)] w-[min(560px,calc(100vw-48px))] overflow-hidden rounded-shape-xl bg-surface-container-high p-0 text-on-surface shadow-elev-3",
        fullscreenOnCompact &&
          "max-medium:h-[100dvh] max-medium:max-h-none max-medium:w-screen max-medium:max-w-none max-medium:rounded-none",
        className,
      )}
    >
      {open && children}
    </dialog>
  );
};
