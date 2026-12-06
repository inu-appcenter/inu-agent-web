import { useState, useRef, useEffect, useLayoutEffect, useMemo } from "react";
import { X } from "lucide-react";
import { useAgentStream } from "./hooks/useAgentStream";
import { useExtensionSession } from "./hooks/useExtensionSession";
import { isMobileAppEnvironment } from "./utils/navigation";
import { Sidebar } from "./components/layout/Sidebar";
import { Header } from "./components/layout/Header";
import { QuickPrompts } from "./components/chat/QuickPrompts";
import { MessageBubble } from "./components/chat/MessageBubble";
import { ChatInput } from "./components/chat/ChatInput";
import { FloatingOverlayView } from "./components/floating/FloatingOverlayView";
import ellipse2 from "./assets/ellipse2.svg";

export default function App() {
  const {
    rooms,
    currentRoom,
    currentRoomId,
    setCurrentRoomId,
    isLoading,
    isSidebarOpen,
    setIsSidebarOpen,
    createNewRoom,
    deleteRoom,
    updateRoomTitle,
    clearHistory,
    stopGeneration,
    sendMessage,
    respondToConfirmation,
    clientTenant,
    aiState,
    setAiState,
    recognizedText,
    setRecognizedText,
  } = useAgentStream();

  const [isPromptScrolled, setIsPromptScrolled] = useState(false);
  const chatAreaRef = useRef<HTMLDivElement>(null);
  const prevMsgLengthRef = useRef(currentRoom.messages.length);
  const prevRoomIdRef = useRef<string | null>(null);

  const handleChatAreaScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const top = e.currentTarget.scrollTop;
    if (top > 12) {
      if (!isPromptScrolled) setIsPromptScrolled(true);
    } else {
      if (isPromptScrolled) setIsPromptScrolled(false);
    }
  };

  useLayoutEffect(() => {
    // 대화방 전환 또는 초기 진입 시: 마지막 사용자 질문 말풍선 위치로 instant 스크롤 고정
    if (prevRoomIdRef.current !== currentRoomId) {
      prevRoomIdRef.current = currentRoomId;
      prevMsgLengthRef.current = currentRoom.messages.length;

      if (currentRoom.messages.length === 0) {
        if (chatAreaRef.current) {
          chatAreaRef.current.scrollTop = 0;
        }
        return;
      }

      // 마지막 사용자 질문 말풍선 찾기
      const lastUserMsg = [...currentRoom.messages].reverse().find((m) => m.role === "user");

      const scrollToLastQuestion = () => {
        if (!chatAreaRef.current) return;
        const container = chatAreaRef.current;
        if (lastUserMsg) {
          const targetEl = document.getElementById(`msg-${lastUserMsg.id}`);
          if (targetEl) {
            const containerRect = container.getBoundingClientRect();
            const targetRect = targetEl.getBoundingClientRect();
            const offset = targetRect.top - containerRect.top;
            // 상단 여백 16px를 두고 마지막 질문 말풍선이 화면 상단에 즉시 맞춰지도록 스크롤
            container.scrollTop = Math.max(0, container.scrollTop + offset - 16);
            return;
          }
        }
        container.scrollTop = 0;
      };

      // 렌더링 페인트 전 즉시 위치 설정 (애니메이션 없이 고정된 채 렌더링)
      scrollToLastQuestion();

      // 브라우저 렌더링 파이프라인 레이아웃 지연 보정용 즉시 1회 재보정
      const frameId = requestAnimationFrame(() => {
        scrollToLastQuestion();
      });

      return () => cancelAnimationFrame(frameId);
    }
  }, [currentRoomId, currentRoom.messages]);

  useEffect(() => {
    // 요구사항 8: 스트리밍 중 드래그다운되는 스크롤 동작 완전 제거
    // 동일한 방 내에서 사용자가 새 질문을 보냈거나 새 메시지가 추가되었을 때 1회만 스크롤
    if (prevRoomIdRef.current === currentRoomId) {
      if (currentRoom.messages.length > prevMsgLengthRef.current) {
        if (chatAreaRef.current) {
          chatAreaRef.current.scrollTo({
            top: chatAreaRef.current.scrollHeight,
            behavior: "smooth",
          });
        }
      }
    }
    prevMsgLengthRef.current = currentRoom.messages.length;
  }, [currentRoom.messages.length, currentRoomId]);

  const handleSelectRoom = (id: string) => {
    setCurrentRoomId(id);
    if (window.innerWidth <= 768) setIsSidebarOpen(false);
  };

  const handleNewChat = () => {
    createNewRoom();
    if (window.innerWidth <= 768) setIsSidebarOpen(false);
  };

  const isFloatingMode = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    return (
      params.get("mode") === "floating" ||
      (typeof window !== "undefined" && window.parent && window.parent !== window)
    );
  }, []);

  const showExtensionControls = useMemo(() => {
    if (isFloatingMode || isMobileAppEnvironment()) return false;
    const isMobileBrowser = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    return !isMobileBrowser;
  }, [isFloatingMode]);

  const extensionSession = useExtensionSession(clearHistory);

  const lastAssistantMessage = useMemo(() => {
    return [...currentRoom.messages].reverse().find((m) => m.role === "assistant");
  }, [currentRoom.messages]);

  const lastUserMessage = useMemo(() => {
    return [...currentRoom.messages].reverse().find((m) => m.role === "user");
  }, [currentRoom.messages]);

  // 플로팅 모드이고 아직 전체화면(expanded)으로 확장되지 않은 경우 플로팅 오버레이 뷰만 렌더링
  if (isFloatingMode && aiState !== "expanded") {
    return (
      <div className="fixed inset-0 w-full h-full bg-transparent overflow-hidden select-none">
        <FloatingOverlayView
          aiState={aiState}
          setAiState={setAiState}
          messages={currentRoom.messages}
          currentMessage={lastAssistantMessage}
          recognizedText={recognizedText || lastUserMessage?.content || ""}
          setRecognizedText={setRecognizedText}
          onSendMessage={sendMessage}
          onConfirmTask={respondToConfirmation}
          onClose={() => setAiState("closed")}
          onExpand={() => setAiState("expanded")}
          onCollapse={() => setAiState("answering")}
          onRetry={() => {
            if (lastUserMessage?.content) {
              sendMessage(lastUserMessage.content);
            }
          }}
        />
      </div>
    );
  }

  return (
    <div className="flex fixed inset-0 h-[100dvh] bg-gradient-to-br from-[#f0f0ff] via-[#f7f8ff] to-[#fdfdff] font-sans antialiased overflow-hidden select-none">
      {/* Floating Mode일 때 Expanded 상태 우상단 플로팅 X 버튼 */}
      {isFloatingMode && (
        <button
          onClick={() => setAiState("closed")}
          className="fixed top-2.5 right-3 z-50 p-2 rounded-full bg-white/90 backdrop-blur-md border border-slate-200/80 shadow-[0_2px_8px_rgba(0,0,0,0.08)] text-slate-600 hover:text-slate-900 active:scale-95 transition-all cursor-pointer pointer-events-auto"
          title="닫기"
        >
          <X className="w-5 h-5" />
        </button>
      )}

      {/* Mobile Drawer Overlay */}
      {isSidebarOpen && (
        <div
          onClick={() => setIsSidebarOpen(false)}
          className="fixed md:hidden inset-0 bg-black/30 backdrop-blur-xs z-40 transition-opacity"
        />
      )}

      {/* Sidebar (Multi-Room History) */}
      <Sidebar
        isOpen={isSidebarOpen}
        rooms={rooms}
        currentRoomId={currentRoomId}
        onSelectRoom={handleSelectRoom}
        onNewChat={handleNewChat}
        onDeleteRoom={deleteRoom}
        onUpdateRoomTitle={updateRoomTitle}
        onClearHistory={clearHistory}
        onToggleSidebar={() => setIsSidebarOpen((prev) => !prev)}
      />

      {/* Main Chat Workspace */}
      <main className="flex-1 flex flex-col relative overflow-hidden">
        {/* Ambient Bottom Glowing Orb */}
        <img
          src={ellipse2}
          alt=""
          className="absolute bottom-0 left-1/2 -translate-x-1/2 translate-y-[30%] w-[512px] max-w-[120vw] aspect-[512/549.5] pointer-events-none z-0 opacity-60"
        />

        {/* Top Header */}
        <Header
          isSidebarOpen={isSidebarOpen}
          onToggleSidebar={() => setIsSidebarOpen((prev) => !prev)}
          onNewChat={handleNewChat}
          clientTenant={clientTenant}
          showExtensionControls={showExtensionControls}
          extensionSession={extensionSession}
          onOpenAuthModal={() => void extensionSession.openAuthModal()}
          onUnlinkPortal={(alsoClear) => void extensionSession.unlinkPortal(alsoClear)}
        />

        {extensionSession.contextInvalidated && (
          <div className="z-20 w-full px-4 py-2.5 bg-amber-50 border-b border-amber-200 flex items-center justify-between gap-3 text-xs text-amber-900">
            <span>
              확장 프로그램이 업데이트되었습니다. 페이지를 새로고침하면 바로 이어서 이용할 수 있어요.
            </span>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="shrink-0 px-3 py-1 rounded-lg bg-amber-900 text-white font-semibold hover:bg-amber-800 transition-colors cursor-pointer"
            >
              새로고침
            </button>
          </div>
        )}

        {/* Scrollable Chat Message Area */}
        <div
          ref={chatAreaRef}
          onScroll={handleChatAreaScroll}
          style={{
            paddingBottom:
              "calc(180px + var(--native-safe-area-inset-bottom, env(safe-area-inset-bottom, 0px)))",
          }}
          className="flex-1 w-full px-4 md:px-8 pt-2 md:pt-3 flex flex-col items-center z-10 overscroll-contain select-text custom-scrollbar overflow-y-auto"
        >
          {currentRoom.messages.length === 0 ? (
            <div className="w-full max-w-3xl flex-1 flex flex-col items-center pt-1 pb-4 min-h-0">
              <QuickPrompts
                key={currentRoomId}
                onSelect={(prompt) => sendMessage(prompt)}
                isScrolled={isPromptScrolled}
              />
            </div>
          ) : (
            <div className="w-full max-w-3xl flex flex-col items-center">
              {currentRoom.messages.map((msg, idx) => {
                const prevUserMsg = currentRoom.messages
                  .slice(0, idx)
                  .reverse()
                  .find((m) => m.role === "user");
                const lastUserQuery = prevUserMsg?.content;

                return (
                  <MessageBubble
                    key={msg.id}
                    message={msg}
                    lastUserQuery={lastUserQuery}
                    isTaskActive={idx === currentRoom.messages.length - 1 && !isLoading}
                    onConfirmTask={respondToConfirmation}
                    onRetry={(q) => {
                      const queryToSend = q || lastUserQuery;
                      if (queryToSend) {
                        sendMessage(queryToSend);
                      }
                    }}
                    onChipClick={(chip) => sendMessage(chip)}
                    onConfirmAction={(payload) => {
                      if (payload?.roomName) {
                        sendMessage(
                          `${payload.roomName} ${payload.seatNo ? payload.seatNo + "번 " : ""}좌석 배정 신청을 진행해줘`
                        );
                      }
                    }}
                  />
                );
              })}
            </div>
          )}
        </div>

        {/* Floating Glow Chat Input Bar */}
        <ChatInput
          onSendMessage={sendMessage}
          isLoading={isLoading}
          onStopGeneration={stopGeneration}
          placeholder="챗불이에게 물어보기"
          onLogoClick={
            isFloatingMode
              ? () => setAiState(aiState === "expanded" ? "answering" : "expanded")
              : undefined
          }
        />
      </main>
    </div>
  );
}


