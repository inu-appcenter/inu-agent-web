import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Bell,
  CheckCircle2,
  EllipsisVertical,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Search,
  Settings,
  SquarePen,
  Trash2,
  X,
} from "lucide-react";
import type { ChatRoom } from "../../types/agent";
import { AGENT_TIMELINE_ROOM_ID } from "../../hooks/useAgentStream";
import { IconButton } from "../m3/IconButton";
import { Menu } from "../m3/Menu";
import { cn } from "../m3/cn";
import ChatbotLogo from "../../assets/chatbot-logo.svg";
import AppCenterLogo from "../../assets/텍스트O_블랙.png";

export type NavVariant = "standard" | "rail" | "modal";

interface NavigationPanelProps {
  variant: NavVariant;
  /** modal일 때만 쓴다 */
  open?: boolean;
  onClose?: () => void;
  /** standard ⇄ rail 전환(expanded 화면) */
  onToggleCollapse?: () => void;
  rooms: ChatRoom[];
  currentRoomId: string;
  onSelectRoom: (id: string) => void;
  onNewChat: () => void;
  onDeleteRoom: (id: string) => void;
  onRenameRoom: (id: string, title: string) => void;
  onOpenSettings: () => void;
  onOpenTimeline?: () => void;
  isTimelineActive?: boolean;
  onOpenLoops?: () => void;
  isLoopsActive?: boolean;
  onOpenSearch?: () => void;
  isSearchActive?: boolean;
  unreadProactiveCount?: number;
}

const DAY = 24 * 60 * 60 * 1000;

function lastActivity(room: ChatRoom): number {
  const last = room.messages[room.messages.length - 1];
  const t = last ? Date.parse(last.timestamp) : NaN;
  return Number.isFinite(t) ? t : room.createdAt;
}

function groupRooms(rooms: ChatRoom[]) {
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const today = startOfToday.getTime();
  const groups: { label: string; rooms: ChatRoom[] }[] = [
    { label: "오늘", rooms: [] },
    { label: "지난 7일", rooms: [] },
    { label: "이전", rooms: [] },
  ];
  [...rooms]
    .sort((a, b) => lastActivity(b) - lastActivity(a))
    .forEach((room) => {
      const t = lastActivity(room);
      if (t >= today) groups[0].rooms.push(room);
      else if (t >= today - 6 * DAY) groups[1].rooms.push(room);
      else groups[2].rooms.push(room);
    });
  return groups.filter((g) => g.rooms.length > 0);
}

export const NavigationPanel: React.FC<NavigationPanelProps> = ({
  variant,
  open = false,
  onClose,
  onToggleCollapse,
  rooms,
  currentRoomId,
  onSelectRoom,
  onNewChat,
  onDeleteRoom,
  onRenameRoom,
  onOpenSettings,
  onOpenTimeline,
  isTimelineActive = false,
  onOpenLoops,
  isLoopsActive = false,
  onOpenSearch,
  isSearchActive = false,
  unreadProactiveCount = 0,
}) => {
  const panelRef = useRef<HTMLElement>(null);
  const isModal = variant === "modal";
  const hidden = isModal && !open;

  // 닫힌 모달 드로어는 키보드 탭 순서와 화면 읽기에서 빠진다
  useEffect(() => {
    const el = panelRef.current;
    if (!el) return;
    if (hidden) el.setAttribute("inert", "");
    else el.removeAttribute("inert");
  }, [hidden]);

  useEffect(() => {
    if (!isModal || !open) return;
    const prevFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const panel = panelRef.current;
    panel?.querySelector<HTMLElement>("[data-autofocus]")?.focus();

    const getFocusable = () => {
      if (!panel) return [];
      return Array.from(
        panel.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((el) => el.offsetParent !== null);
    };

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose?.();
        return;
      }
      if (e.key !== "Tab") return;
      const items = getFocusable();
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement as HTMLElement | null;
      if (e.shiftKey) {
        if (!active || active === first || !panel?.contains(active)) {
          e.preventDefault();
          last.focus();
        }
      } else if (!active || active === last || !panel?.contains(active)) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      if (prevFocus && document.contains(prevFocus)) {
        requestAnimationFrame(() => prevFocus.focus());
      }
    };
  }, [isModal, open, onClose]);

  if (variant === "rail") {
    return (
      <nav
        aria-label="대화 목록"
        className="flex h-full w-20 shrink-0 flex-col items-center gap-3 bg-surface-container-low pb-4 pt-3"
        style={{
          paddingTop: "calc(12px + var(--native-safe-area-inset-top, env(safe-area-inset-top, 0px)))",
        }}
      >
        <IconButton label="대화 목록 펼치기" onClick={onToggleCollapse}>
          <PanelLeftOpen className="h-6 w-6" />
        </IconButton>
        {onOpenTimeline && (
          <button
            type="button"
            onClick={onOpenTimeline}
            aria-label="에이전트"
            title="에이전트"
            className={cn(
              "state-layer relative flex h-12 w-12 items-center justify-center rounded-shape-lg transition-colors",
              isTimelineActive
                ? "bg-secondary-container text-on-secondary-container"
                : "text-on-surface-variant",
            )}
          >
            <Bell className="h-5 w-5" />
            {unreadProactiveCount > 0 && (
              <span
                aria-hidden
                className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-primary"
              />
            )}
          </button>
        )}
        <button
          type="button"
          onClick={onNewChat}
          aria-label="새 채팅"
          title="새 채팅"
          className="state-layer flex h-14 w-14 items-center justify-center rounded-shape-lg bg-primary-container text-on-primary-container"
        >
          <SquarePen className="h-6 w-6" />
        </button>
        {onOpenLoops && (
          <button
            type="button"
            onClick={onOpenLoops}
            aria-label="마감·할 일"
            title="마감·할 일"
            className={cn(
              "state-layer flex h-12 w-12 items-center justify-center rounded-shape-lg transition-colors",
              isLoopsActive
                ? "bg-secondary-container text-on-secondary-container"
                : "text-on-surface-variant",
            )}
          >
            <CheckCircle2 className="h-5 w-5" />
          </button>
        )}
        {onOpenSearch && (
          <button
            type="button"
            onClick={onOpenSearch}
            aria-label="통합 검색"
            title="통합 검색"
            className={cn(
              "state-layer flex h-12 w-12 items-center justify-center rounded-shape-lg transition-colors",
              isSearchActive
                ? "bg-secondary-container text-on-secondary-container"
                : "text-on-surface-variant",
            )}
          >
            <Search className="h-5 w-5" />
          </button>
        )}
        <div className="flex-1" />
        <IconButton label="설정" onClick={onOpenSettings}>
          <Settings className="h-6 w-6" />
        </IconButton>
      </nav>
    );
  }

  return (
    <>
      {isModal && (
        <div
          aria-hidden
          onClick={onClose}
          className={cn(
            "fixed inset-0 z-40 bg-scrim/30 transition-opacity duration-medium-2 ease-standard",
            open ? "opacity-100" : "pointer-events-none opacity-0",
          )}
        />
      )}
      <nav
        ref={panelRef}
        aria-label="대화 목록"
        aria-hidden={hidden || undefined}
        className={cn(
          "flex h-full flex-col bg-surface-container-low",
          isModal
            ? cn(
                "fixed inset-y-0 left-0 z-50 w-[min(320px,calc(100vw-56px))] rounded-r-shape-lg shadow-elev-1 transition-transform duration-medium-4 ease-emphasized-decel",
                open ? "translate-x-0" : "-translate-x-full shadow-none",
              )
            : "w-[300px] shrink-0",
        )}
        style={{
          paddingTop: "var(--native-safe-area-inset-top, env(safe-area-inset-top, 0px))",
          paddingBottom: "var(--native-safe-area-inset-bottom, env(safe-area-inset-bottom, 0px))",
        }}
      >
        <PanelContents
          isModal={isModal}
          onClose={onClose}
          onToggleCollapse={onToggleCollapse}
          rooms={rooms}
          currentRoomId={currentRoomId}
          onSelectRoom={onSelectRoom}
          onNewChat={onNewChat}
          onDeleteRoom={onDeleteRoom}
          onRenameRoom={onRenameRoom}
          onOpenSettings={onOpenSettings}
          onOpenTimeline={onOpenTimeline}
          isTimelineActive={isTimelineActive}
          onOpenLoops={onOpenLoops}
          isLoopsActive={isLoopsActive}
          onOpenSearch={onOpenSearch}
          isSearchActive={isSearchActive}
          unreadProactiveCount={unreadProactiveCount}
        />
      </nav>
    </>
  );
};

const PanelContents: React.FC<
  Omit<NavigationPanelProps, "variant" | "open"> & { isModal: boolean }
> = ({
  isModal,
  onClose,
  onToggleCollapse,
  rooms,
  currentRoomId,
  onSelectRoom,
  onNewChat,
  onDeleteRoom,
  onRenameRoom,
  onOpenSettings,
  onOpenTimeline,
  isTimelineActive = false,
  onOpenLoops,
  isLoopsActive = false,
  onOpenSearch,
  isSearchActive = false,
  unreadProactiveCount = 0,
}) => {
  const [query, setQuery] = useState("");
  // 에이전트 타임라인 방은 상단 고정 영역으로 분리하고, 아래에는 일반 대화만 표시한다
  const filled = useMemo(
    () => rooms.filter((r) => r.id !== AGENT_TIMELINE_ROOM_ID && r.messages.length > 0),
    [rooms],
  );
  const matched = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? filled.filter((r) => (r.title || "").toLowerCase().includes(q)) : filled;
  }, [filled, query]);
  const groups = useMemo(() => groupRooms(matched), [matched]);

  return (
    <>
      <div className="flex items-center gap-1 py-3 pl-4 pr-2">
        <img src={ChatbotLogo} alt="" className="h-9 w-9 shrink-0" />
        <div className="min-w-0 flex-1 pl-2">
          <p className="truncate text-title-md text-on-surface">챗불이</p>
          <p className="truncate text-body-sm text-on-surface-variant">인천대학교 캠퍼스 비서</p>
        </div>
        {isModal ? (
          <IconButton label="대화 목록 닫기" onClick={onClose}>
            <X className="h-6 w-6" />
          </IconButton>
        ) : (
          <IconButton label="대화 목록 접기" onClick={onToggleCollapse}>
            <PanelLeftClose className="h-6 w-6" />
          </IconButton>
        )}
      </div>

      <div className="px-3 pb-2 space-y-1.5">
        {onOpenTimeline && (
          <button
            type="button"
            onClick={onOpenTimeline}
            className={cn(
              "state-layer flex h-12 w-full items-center gap-3 rounded-shape-lg px-4 text-label-lg transition-colors",
              isTimelineActive
                ? "bg-secondary-container text-on-secondary-container"
                : "text-on-surface hover:bg-surface-container-high/60",
            )}
          >
            <Bell className="h-5 w-5 shrink-0" />
            <span className="flex-1 text-left truncate">에이전트</span>
            {unreadProactiveCount > 0 && (
              <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-primary px-1.5 text-label-md font-medium text-on-primary tabular-nums">
                {unreadProactiveCount > 99 ? "99+" : unreadProactiveCount}
              </span>
            )}
          </button>
        )}
        <button
          type="button"
          data-autofocus
          onClick={onNewChat}
          className="state-layer flex h-12 w-full items-center gap-3 rounded-shape-lg bg-primary-container px-4 text-label-lg text-on-primary-container"
        >
          <SquarePen className="h-5 w-5" />새 채팅
        </button>
        {onOpenLoops && (
          <button
            type="button"
            onClick={onOpenLoops}
            className={cn(
              "state-layer flex h-12 w-full items-center gap-3 rounded-shape-lg px-4 text-label-lg transition-colors",
              isLoopsActive
                ? "bg-secondary-container text-on-secondary-container"
                : "text-on-surface hover:bg-surface-container-high/60",
            )}
          >
            <CheckCircle2 className="h-5 w-5 shrink-0" />
            <span className="flex-1 text-left truncate">마감·할 일</span>
          </button>
        )}
        {onOpenSearch && (
          <button
            type="button"
            onClick={onOpenSearch}
            className={cn(
              "state-layer flex h-12 w-full items-center gap-3 rounded-shape-lg px-4 text-label-lg transition-colors",
              isSearchActive
                ? "bg-secondary-container text-on-secondary-container"
                : "text-on-surface hover:bg-surface-container-high/60",
            )}
          >
            <Search className="h-5 w-5 shrink-0" />
            <span className="flex-1 text-left truncate">통합 검색</span>
          </button>
        )}
      </div>

      {filled.length > 0 && (
        <div className="px-3 pb-1 pt-1">
          <label className="flex h-12 items-center gap-2 rounded-full bg-surface-container-high px-4 text-on-surface-variant focus-within:outline focus-within:outline-2 focus-within:outline-primary">
            <Search className="h-5 w-5 shrink-0" />
            <span className="sr-only">대화 검색</span>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="대화 검색"
              className="min-w-0 flex-1 bg-transparent text-body-lg text-on-surface outline-none placeholder:text-on-surface-variant"
            />
          </label>
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-3">
        {filled.length === 0 ? (
          <p className="px-4 py-6 text-body-md text-on-surface-variant">
            아직 나눈 대화가 없어요. 질문을 보내면 여기에 쌓여요.
          </p>
        ) : groups.length === 0 ? (
          <p className="px-4 py-6 text-body-md text-on-surface-variant">
            ‘{query.trim()}’이(가) 들어간 대화가 없어요.
          </p>
        ) : (
          groups.map((g) => (
            <section key={g.label} aria-label={g.label}>
              <h2 className="px-4 pb-1 pt-4 text-label-md text-on-surface-variant">{g.label}</h2>
              <ul className="flex flex-col gap-0.5">
                {g.rooms.map((room) => (
                  <RoomItem
                    key={room.id}
                    room={room}
                    active={room.id === currentRoomId}
                    onSelect={() => onSelectRoom(room.id)}
                    onDelete={() => onDeleteRoom(room.id)}
                    onRename={(t) => onRenameRoom(room.id, t)}
                  />
                ))}
              </ul>
            </section>
          ))
        )}
      </div>

      <div className="flex items-center gap-2 border-t border-outline-variant px-3 py-2">
        <button
          type="button"
          onClick={onOpenSettings}
          className="state-layer flex h-12 flex-1 items-center gap-3 rounded-full px-4 text-label-lg text-on-surface-variant"
        >
          <Settings className="h-5 w-5" />
          설정
        </button>
        <a
          href="https://home.inuappcenter.kr"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="인천대학교 앱센터"
          title="인천대학교 앱센터"
          className="state-layer flex h-12 items-center rounded-full px-3 opacity-70 transition-opacity hover:opacity-100"
        >
          <img src={AppCenterLogo} alt="" className="h-5 w-auto dark:invert" />
        </a>
      </div>
    </>
  );
};

const RoomItem: React.FC<{
  room: ChatRoom;
  active: boolean;
  onSelect: () => void;
  onDelete: () => void;
  onRename: (title: string) => void;
}> = ({ room, active, onSelect, onDelete, onRename }) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(room.title);
  const moreRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const title = room.title || "새 대화";

  useEffect(() => {
    if (editing) {
      setDraft(room.title);
      requestAnimationFrame(() => inputRef.current?.select());
    }
  }, [editing, room.title]);

  const commit = () => {
    const next = draft.trim();
    if (next && next !== room.title) onRename(next);
    setEditing(false);
  };

  if (editing) {
    return (
      <li>
        <input
          ref={inputRef}
          aria-label="대화 이름"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === "Enter") commit();
            if (e.key === "Escape") setEditing(false);
          }}
          className="h-12 w-full rounded-full bg-surface-container-highest px-4 text-body-lg text-on-surface outline outline-2 outline-primary"
        />
      </li>
    );
  }

  return (
    <li className="group relative">
      <button
        type="button"
        onClick={onSelect}
        onContextMenu={(e) => {
          e.preventDefault();
          setMenuOpen(true);
        }}
        aria-current={active ? "page" : undefined}
        className={cn(
          "state-layer flex h-12 w-full items-center gap-3 rounded-full pl-4 pr-12 text-left text-body-md",
          active ? "bg-secondary-container font-semibold text-on-secondary-container" : "text-on-surface-variant",
        )}
      >
        {active && <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full bg-inu-yellow" />}
        <span className="truncate">{title}</span>
      </button>
      <IconButton
        ref={moreRef}
        label={`${title} 더보기`}
        size="sm"
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        onClick={() => setMenuOpen((v) => !v)}
        className={cn(
          "absolute right-1 top-1",
          // 마우스가 있는 기기에서만 hover 때 드러낸다. 터치 기기에서는 항상 보인다.
          !active && !menuOpen && "[@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:focus-visible:opacity-100",
        )}
      >
        <EllipsisVertical className="h-5 w-5" />
      </IconButton>
      <Menu
        anchor={moreRef.current}
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        items={[
          { label: "이름 바꾸기", icon: <Pencil />, onSelect: () => setEditing(true) },
          { label: "삭제", icon: <Trash2 />, onSelect: onDelete, tone: "error" },
        ]}
      />
    </li>
  );
};
