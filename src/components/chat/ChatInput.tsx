import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowUp, Square } from "lucide-react";
import { cn } from "../m3/cn";
import chatbotLogo from "../../assets/chatbot-logo.svg";

interface ChatInputProps {
  onSendMessage: (message: string) => void;
  isLoading: boolean;
  onStopGeneration?: () => void;
  placeholder?: string;
  autoFocus?: boolean;
  onExpand?: (draft?: string) => void;
  expandDisabled?: boolean;
  onDraftChange?: (text: string) => void;
  onClose?: () => void;
  onLogoClick?: () => void;
  isFloating?: boolean;
  className?: string;
  draft?: { text: string; nonce: number } | null;
}

const MAX_TEXTAREA = 160;

/**
 * 떠 있는 입력 알약. 전체 화면에서는 화면 맨 아래에 붙고, 뒤로 지나가는 답변은
 * 아래쪽 면 그라데이션과 블러에 가려 안내 문구와 겹치지 않는다.
 * 자기 높이를 --composer-h로 알려 본문 아래 여백과 스낵바 위치가 따라오게 한다.
 */
export const ChatInput: React.FC<ChatInputProps> = ({
  onSendMessage,
  isLoading,
  onStopGeneration,
  placeholder = "챗불이 에이전트에게 물어보기",
  autoFocus = true,
  onExpand,
  expandDisabled = false,
  onDraftChange,
  onClose,
  onLogoClick,
  isFloating = false,
  className = "",
  draft = null,
}) => {
  const [input, setInput] = useState("");
  const [isFocused, setIsFocused] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  // 처음 열 때만 포커스한다. 답변이 끝날 때마다 키보드가 다시 올라오지 않게 하기 위해서다.
  useEffect(() => {
    if (!autoFocus) return;
    // 터치 기기에서 자동 포커스는 키보드가 화면 절반을 덮으므로 하지 않는다
    if (window.matchMedia("(pointer: coarse)").matches) return;
    const t = setTimeout(() => textareaRef.current?.focus(), 100);
    return () => clearTimeout(t);
  }, []);

  useLayoutEffect(() => {
    if (isFloating || !rootRef.current) return;
    const el = rootRef.current;
    const root = document.documentElement;
    const ro = new ResizeObserver(() => root.style.setProperty("--composer-h", `${el.offsetHeight}px`));
    ro.observe(el);
    return () => ro.disconnect();
  }, [isFloating]);

  const resize = () => {
    const ta = textareaRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = `${Math.min(ta.scrollHeight, MAX_TEXTAREA)}px`;
  };

  useEffect(() => {
    if (!draft) return;
    setInput(draft.text);
    const frameId = requestAnimationFrame(() => {
      resize();
      const ta = textareaRef.current;
      if (!ta) return;
      ta.focus();
      const end = draft.text.length;
      ta.setSelectionRange(end, end);
    });
    return () => cancelAnimationFrame(frameId);
  }, [draft?.nonce]);

  const send = () => {
    const text = input.trim();
    if (!text || isLoading) return;
    onSendMessage(text);
    setInput("");
    onDraftChange?.("");
    requestAnimationFrame(resize);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send();
    }
  };

  // 플로팅 알약 끌기: 위로 끌면 펼치기, 아래로 끌면 닫기
  const dragStartY = useRef(0);
  const dragging = useRef(false);
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("textarea, button, a, input")) return;
    dragStartY.current = e.clientY;
    dragging.current = true;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* 일부 웹뷰는 포인터 캡처를 지원하지 않는다 */
    }
  };
  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging.current) return;
    dragging.current = false;
    const dy = e.clientY - dragStartY.current;
    if (dy < -30 && onExpand && !expandDisabled) onExpand(input.trim());
    else if (dy > 35 && onClose) onClose();
    else textareaRef.current?.focus();
  };

  const canSend = input.trim().length > 0;
  const logoAction = onLogoClick ?? onExpand;
  const isLogoExpandOnly = !onLogoClick && Boolean(onExpand);
  const logoDisabled = isLogoExpandOnly && Boolean(expandDisabled);

  const pill = (
    <div
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      className={cn(
        // 플로팅(iframe)에서는 블러가 호스트 화면에 닿지 않아 뒤 글자가 비친다. 불투명하게 칠한다.
        isFloating ? "bg-surface-container-high" : "surface-float",
        "flex min-h-14 cursor-text items-end gap-1 rounded-shape-xl p-2 shadow-elev-2 transition-shadow duration-short-4 ease-standard",
        isFocused && "shadow-elev-3 outline outline-2 -outline-offset-2 outline-primary/50",
      )}
    >
      {logoAction ? (
        <button
          type="button"
          disabled={logoDisabled}
          onClick={(e) => {
            e.stopPropagation();
            if (logoDisabled) return;
            if (onLogoClick) onLogoClick();
            else onExpand?.(input.trim());
          }}
          aria-label="전체 화면으로 펼치기"
          title="전체 화면으로 펼치기"
          className="state-layer flex h-10 w-10 shrink-0 items-center justify-center rounded-full disabled:cursor-not-allowed disabled:opacity-45"
        >
          <img src={chatbotLogo} alt="" className="h-7 w-7" />
        </button>
      ) : (
        <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center">
          <img src={chatbotLogo} alt="" className="h-7 w-7" />
        </span>
      )}

      <textarea
        ref={textareaRef}
        rows={1}
        value={input}
        aria-label="질문 입력"
        onChange={(e) => {
          setInput(e.target.value);
          onDraftChange?.(e.target.value);
          resize();
        }}
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
        onKeyDown={handleKeyDown}
        placeholder={isLoading ? "답변을 만들고 있어요…" : placeholder}
        enterKeyHint="send"
        className="min-h-10 flex-1 resize-none self-center bg-transparent px-1 py-2 text-body-lg text-on-surface outline-none placeholder:text-on-surface-variant"
        style={{ maxHeight: MAX_TEXTAREA }}
      />

      <button
        type="button"
        onClick={() => (isLoading ? onStopGeneration?.() : send())}
        disabled={!isLoading && !canSend}
        aria-label={isLoading ? "답변 중지" : "보내기"}
        title={isLoading ? "답변 중지" : "보내기"}
        className={cn(
          "state-layer relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-colors duration-medium-2 ease-emphasized",
          isLoading
            ? "bg-secondary-container text-on-secondary-container"
            : canSend
              ? "bg-primary text-on-primary"
              : "bg-on-surface/10 text-on-surface/40",
        )}
      >
        <ArrowUp
          className={cn(
            "absolute h-5 w-5 transition-all duration-medium-2 ease-emphasized",
            isLoading ? "rotate-90 scale-50 opacity-0" : "opacity-100",
          )}
          strokeWidth={2.5}
        />
        <Square
          className={cn(
            "absolute h-4 w-4 transition-all duration-medium-2 ease-emphasized",
            isLoading ? "opacity-100" : "-rotate-90 scale-50 opacity-0",
          )}
          fill="currentColor"
        />
      </button>
    </div>
  );

  if (isFloating) {
    return (
      <div className={cn("pointer-events-auto relative z-20 mx-auto w-full max-w-xl", className)}>
        {pill}
        {isFocused && (
          <p className="mt-1.5 px-2 text-center text-body-sm text-on-surface-variant">
            비밀번호·주민등록번호 같은 민감한 정보는 입력하지 마세요.
          </p>
        )}
      </div>
    );
  }

  return (
    <div
      ref={rootRef}
      className={cn(
        "pointer-events-none absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-surface from-40% to-transparent px-3 pt-8 medium:px-4",
        className,
      )}
      style={{ paddingBottom: "calc(8px + var(--native-safe-area-inset-bottom, env(safe-area-inset-bottom, 0px)))" }}
    >
      <div className="pointer-events-auto mx-auto w-full max-w-reading">
        {pill}
        <p className="px-2 pt-2 text-center text-body-sm text-on-surface-variant">
          비밀번호·주민등록번호 같은 민감한 정보는 입력하지 마세요.
        </p>
      </div>
    </div>
  );
};
