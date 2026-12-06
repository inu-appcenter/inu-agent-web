import React, { useRef, useLayoutEffect, useCallback } from "react";
import { Maximize2, X } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { AIState, ChatMessage } from "../../types/agent";
import { MessageBubble } from "../chat/MessageBubble";
import { ChatInput } from "../chat/ChatInput";
import { IconButton } from "../m3/IconButton";

interface FloatingOverlayViewProps {
  aiState: AIState;
  setAiState: (state: AIState) => void;
  messages: ChatMessage[];
  currentMessage?: ChatMessage;
  recognizedText: string;
  setRecognizedText: (text: string) => void;
  onSendMessage: (text: string) => void;
  onConfirmTask?: (approved: boolean) => void;
  onClose: () => void;
  onExpand: () => void;
  /** 전체 화면에서 되돌아올 때 쓴다. 전체 화면은 App이 따로 그리므로 여기서는 쓰지 않는다. */
  onCollapse: () => void;
  onRetry?: () => void;
}

/** M3 emphasized-decelerate */
const EASE_DECEL = [0.05, 0.7, 0.1, 1] as const;

/**
 * 앱·포털 화면 위에 뜨는 작은 챗불이 에이전트.
 * 아래에 입력 알약, 대화가 시작되면 그 위에 답변 시트가 뜬다.
 * 시트는 손잡이를 위로 끌거나 펼치기 버튼으로 전체 화면이 되고, 아래로 끌거나 바깥을 누르면 닫힌다.
 * 전체 화면(expanded)은 App이 일반 화면으로 그린다.
 */
export const FloatingOverlayView: React.FC<FloatingOverlayViewProps> = ({
  aiState,
  setAiState,
  messages,
  currentMessage,
  setRecognizedText,
  onSendMessage,
  onConfirmTask,
  onClose,
  onExpand,
  onRetry,
}) => {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const prevMsgLengthRef = useRef(messages.length);

  const handleRetryAction = useCallback(
    (q?: string, lastUserQuery?: string) => {
      if (onRetry) {
        onRetry();
      } else {
        const queryToSend = q || lastUserQuery;
        if (queryToSend) onSendMessage(queryToSend);
      }
    },
    [onRetry, onSendMessage],
  );

  const handleConfirmPayloadAction = useCallback(
    (payload: Record<string, any>) => {
      if (payload?.roomName) {
        onSendMessage(`${payload.roomName} ${payload.seatNo ? payload.seatNo + "번 " : ""}좌석 배정 신청을 진행해줘`);
      }
    },
    [onSendMessage],
  );

  // 새 질문을 보내면 그 질문이 시트 맨 위에 오도록 맞춘다
  useLayoutEffect(() => {
    if (messages.length > prevMsgLengthRef.current) {
      const lastUserMsg = [...messages].reverse().find((m) => m.role === "user");
      const container = scrollContainerRef.current;
      const targetEl = lastUserMsg && document.getElementById(`floating-msg-${lastUserMsg.id}`);
      if (container && targetEl) {
        const offset = targetEl.getBoundingClientRect().top - container.getBoundingClientRect().top;
        container.scrollTop = Math.max(0, container.scrollTop + offset - 8);
      }
    }
    prevMsgLengthRef.current = messages.length;
  }, [messages.length]);

  const sheetOpen = (aiState === "answering" || aiState === "thinking") && messages.length > 0;
  const isGenerating = Boolean(currentMessage?.isStreaming || aiState === "thinking");

  // 손잡이 끌기: 위로 → 전체 화면, 아래로 → 닫기, 짧게 누르기 → 전체 화면
  const dragStartY = useRef(0);
  const dragging = useRef(false);
  const onHandleDown = (e: React.PointerEvent<HTMLDivElement>) => {
    dragStartY.current = e.clientY;
    dragging.current = true;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* 일부 웹뷰는 포인터 캡처를 지원하지 않는다 */
    }
  };
  const onHandleUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging.current) return;
    dragging.current = false;
    const dy = e.clientY - dragStartY.current;
    if (dy < -35) onExpand();
    else if (dy > 40) onClose();
    else if (Math.abs(dy) < 6) onExpand();
  };

  const handleMessageSubmit = (text: string) => {
    setRecognizedText(text);
    setAiState("answering");
    onSendMessage(text);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: EASE_DECEL }}
      className="fixed inset-0 flex h-full w-full select-none flex-col justify-end gap-3 px-3"
      style={{ paddingBottom: "calc(12px + var(--native-safe-area-inset-bottom, env(safe-area-inset-bottom, 0px)))" }}
    >
      {/* 바깥을 누르면 닫힌다. 시트가 열려 있으면 뒤 화면을 살짝 어둡게 해 시트에 눈이 가게 한다. */}
      <div
        aria-hidden
        onClick={onClose}
        className={`absolute inset-0 transition-colors duration-medium-2 ease-standard ${
          sheetOpen ? "bg-scrim/20" : "bg-transparent"
        }`}
      />

      <AnimatePresence>
        {sheetOpen && (
          <motion.section
            aria-label="챗불이 에이전트 답변"
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16, transition: { duration: 0.15 } }}
            transition={{ duration: 0.4, ease: EASE_DECEL }}
            className="relative mx-auto flex max-h-[calc(100dvh-120px)] w-full max-w-xl flex-col overflow-hidden rounded-shape-xl bg-surface-container-low/95 text-on-surface shadow-elev-3 backdrop-blur-xl"
          >
            <header className="shrink-0">
              <div
                onPointerDown={onHandleDown}
                onPointerUp={onHandleUp}
                className="flex h-6 cursor-grab touch-none items-end justify-center active:cursor-grabbing"
              >
                <span aria-hidden className="h-1 w-8 rounded-full bg-on-surface-variant/40" />
              </div>
              <div className="flex items-center gap-1 pl-5 pr-1">
                <h2 className="flex-1 truncate text-title-sm text-on-surface-variant">챗불이 에이전트</h2>
                <IconButton label="전체 화면으로 보기" size="sm" onClick={onExpand}>
                  <Maximize2 className="h-5 w-5" />
                </IconButton>
                <IconButton label="닫기" size="sm" onClick={onClose}>
                  <X className="h-5 w-5" />
                </IconButton>
              </div>
            </header>

            <div
              ref={scrollContainerRef}
              className="flex-1 select-text overflow-y-auto overscroll-contain px-5 pb-2 pt-2"
            >
              {messages.map((msg, idx) => {
                const lastUserQuery = messages
                  .slice(0, idx)
                  .reverse()
                  .find((m) => m.role === "user")?.content;
                return (
                  <div key={msg.id} id={`floating-msg-${msg.id}`}>
                    <MessageBubble
                      message={msg}
                      lastUserQuery={lastUserQuery}
                      onRetry={(q) => handleRetryAction(q, lastUserQuery)}
                      onChipClick={onSendMessage}
                      onConfirmAction={handleConfirmPayloadAction}
                      isTaskActive={idx === messages.length - 1 && !msg.isStreaming}
                      onConfirmTask={onConfirmTask}
                    />
                  </div>
                );
              })}
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      <ChatInput
        onSendMessage={handleMessageSubmit}
        isLoading={isGenerating}
        onStopGeneration={() => setAiState("listening")}
        placeholder="챗불이 에이전트에게 물어보기"
        autoFocus={true}
        onExpand={onExpand}
        onClose={onClose}
        isFloating={true}
      />
    </motion.div>
  );
};
