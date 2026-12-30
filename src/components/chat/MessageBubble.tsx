import React, { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkBreaks from "remark-breaks";
import remarkCjkFriendly from "remark-cjk-friendly";
import {
  AlertCircle,
  BookOpen,
  Bus,
  Calendar,
  Check,
  ChevronDown,
  Compass,
  Copy,
  Cpu,
  GraduationCap,
  Library,
  Megaphone,
  Minus,
  Phone,
  Utensils,
} from "lucide-react";
import { ChatMessage, TimelineItem } from "../../types/agent";
import { CardRenderer } from "../cards/CardRenderer";
import { AskUserBlock, ConfirmationBlock, PlanBlock } from "./AgentTaskBlocks";
import { BrowserSessionCard } from "./BrowserSessionCard";
import LoadingAnimation from "../../assets/횃불이ai로딩애니메이션.gif";
import { handleAppNavigation, resolveWebHref } from "../../utils/navigation";
import { IconButton } from "../m3/IconButton";
import { cn } from "../m3/cn";
import { useSnackbar } from "../m3/Snackbar";


interface MessageBubbleProps {
  message: ChatMessage;
  onChipClick?: (chipText: string) => void;
  onAction?: (actionId: string) => void;
  onConfirmAction?: (payload: Record<string, any>) => void;
  onRetry?: (query?: string) => void;
  lastUserQuery?: string;
  /** 이 메시지가 대화의 마지막 답변이라 되묻기/승인에 응답할 수 있는지 */
  isTaskActive?: boolean;
  /** 승인 카드 응답 (Agent Task 런타임) */
  onConfirmTask?: (approved: boolean) => void;
  /** 선톡 메시지 피드백 콜백 */
  onProactiveFeedback?: (serverMessageId: number, feedback: "HELPFUL" | "DISMISSED" | "MUTE_TOPIC", topic?: string) => void;
  /** 선톡 메시지에 바로 답장 프리필 콜백 */
  onReplyProactive?: (prompt: string) => void;
}

/**
 * AI 응답에서 자주 나오는 LaTeX 수학/화살표 기호 매핑
 */
const LATEX_SYMBOLS: Record<string, string> = {
  rightarrow: "→",
  to: "→",
  leftarrow: "←",
  gets: "←",
  leftrightarrow: "↔",
  Rightarrow: "⇒",
  Leftarrow: "⇐",
  Leftrightarrow: "⇔",
  pm: "±",
  times: "×",
  div: "÷",
  neq: "≠",
  ne: "≠",
  leq: "≤",
  le: "≤",
  geq: "≥",
  ge: "≥",
  approx: "≈",
  cdot: "·",
  bullet: "•",
  dots: "…",
  cdots: "⋯",
  infty: "∞",
  deg: "°",
};

/**
 * URL 끝에 붙은 문장 부호와 괄호, 따옴표를 분리하여 정제하는 함수
 */
const cleanUrl = (url: string) => {
  let end = url.length;
  while (end > 0 && /[.,!?;:\])"']/.test(url[end - 1])) {
    end--;
  }
  return {
    cleaned: url.substring(0, end),
    rest: url.substring(end),
  };
};

/**
 * 프로토콜(http/https)이 누락된 도메인 URL에 https:// 스킴을 추가하는 함수
 */
const ensureHttpScheme = (url: string) => {
  if (/^https?:\/\//i.test(url)) {
    return url;
  }
  return `https://${url}`;
};

/**
 * 마크다운 링크 및 URL 정규표현식
 */
const COMBINED_LINK_REGEX =
  /\[([^\]]*)\]\((https?:\/\/[^\s\u0000)]+)\)|(https?:\/\/[^\s\u0000가-힣\]()<>"]+)|(?<![a-zA-Z0-9@/.])((?:www\.[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)*(?:\/[^\s\u0000가-힣\]()<>"]*)?|[a-zA-Z0-9](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?\.(?:inu\.ac\.kr|ac\.kr|co\.kr|go\.kr|or\.kr|re\.kr|kr|com|org|net|edu|gov|io|ai|app|me|info|biz|site|xyz|dev|page|gle|gl)(?:\/[^\s\u0000가-힣\]()<>"]*)?))/gi;

const UNLINKED_HOST_RE = /^(?:https?:\/\/)?(?:www\.)?(?:sugang|cyber)\.inu\.ac\.kr\.?(?=[/:?#\\]|$)/i;
const isUnlinkedUrl = (raw?: string): boolean => {
  const s = (raw || "").trim();
  if (!s) return false;
  if (/^(?:mailto|tel):/i.test(s)) return false;
  if (s.startsWith("/") && !s.startsWith("//")) return false;
  if (UNLINKED_HOST_RE.test(s)) return true;
  try {
    const normalized = s.startsWith("//") ? `https:${s}` : /^https?:\/\//i.test(s) ? s : `https://${s}`;
    const host = new URL(normalized).hostname.toLowerCase().replace(/\.$/, "");
    return host === "sugang.inu.ac.kr" || host === "www.sugang.inu.ac.kr" || host === "cyber.inu.ac.kr" || host === "www.cyber.inu.ac.kr";
  } catch {
    return false;
  }
};

/**
 * CommonMark 펜스(```/````/~~~)·미종결 펜스·다중 백틱 인라인 코드를
 * O(n) 선형 시간으로 치환해 링크/태그 정규식 오염을 막는다.
 */
const maskCodeRegions = (raw: string, prefix: string, store: string[]): string => {
  const push = (segment: string) => {
    const token = `${prefix}${store.length}\u0000`;
    store.push(segment);
    return token;
  };
  const hasOddBackslashesBefore = (s: string, pos: number): boolean => {
    let count = 0;
    for (let k = pos - 1; k >= 0 && s[k] === "\\"; k--) count++;
    return count % 2 === 1;
  };
  const maskInlineCode = (line: string): string => {
    const byLen = new Map<number, number[]>();
    const runLenAt = new Map<number, number>();
    let p = 0;
    while (p < line.length) {
      if (line[p] !== "`") {
        p++;
        continue;
      }
      let end = p;
      while (end < line.length && line[end] === "`") end++;
      const len = end - p;
      let list = byLen.get(len);
      if (!list) {
        list = [];
        byLen.set(len, list);
      }
      list.push(p);
      runLenAt.set(p, len);
      p = end;
    }
    if (byLen.size === 0) return line;

    const cursorByLen = new Map<number, number>();
    let out = "";
    let i = 0;
    while (i < line.length) {
      if (line[i] !== "`") {
        out += line[i++];
        continue;
      }
      if (hasOddBackslashesBefore(line, i)) {
        out += "`";
        i++;
        continue;
      }
      const tickLen = runLenAt.get(i) ?? (() => {
        let e = i;
        while (e < line.length && line[e] === "`") e++;
        return e - i;
      })();
      const openEnd = i + tickLen;
      const list = byLen.get(tickLen);
      let closeStart = -1;
      if (list) {
        let idx = cursorByLen.get(tickLen) ?? 0;
        while (idx < list.length && list[idx] < openEnd) idx++;
        cursorByLen.set(tickLen, idx);
        if (idx < list.length) {
          closeStart = list[idx];
          cursorByLen.set(tickLen, idx + 1);
        }
      }
      if (closeStart !== -1) {
        out += push(line.slice(i, closeStart + tickLen));
        i = closeStart + tickLen;
      } else {
        out += line.slice(i, openEnd);
        i = openEnd;
      }
    }
    return out;
  };

  const lines = raw.split(/(\r?\n)/);
  const out: string[] = [];
  let inFence = false;
  let fenceChar = "";
  let fenceLen = 0;
  let fenceBuf = "";

  for (let idx = 0; idx < lines.length; idx += 2) {
    const line = lines[idx];
    const eol = lines[idx + 1] ?? "";
    if (inFence) {
      fenceBuf += line + eol;
      const closeMatch = line.match(/^ {0,3}(`{3,}|~{3,})[ \t]*$/);
      if (closeMatch && closeMatch[1][0] === fenceChar && closeMatch[1].length >= fenceLen) {
        out.push(push(fenceBuf));
        fenceBuf = "";
        inFence = false;
      }
      continue;
    }
    const openMatch = line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
    if (openMatch && !(openMatch[1][0] === "`" && openMatch[2].includes("`"))) {
      inFence = true;
      fenceChar = openMatch[1][0];
      fenceLen = openMatch[1].length;
      fenceBuf = line + eol;
      continue;
    }
    out.push(maskInlineCode(line) + eol);
  }
  if (inFence && fenceBuf) {
    out.push(push(fenceBuf));
  }
  return out.join("");
};

/**
 * AI 응답 텍스트를 마크다운 엔진이 잘 해석할 수 있도록 전처리하는 함수 (UNIDORM 규격)
 */
export const preprocessMarkdown = (rawText: string): string => {
  if (!rawText) return rawText;

  let text = rawText;

  // 코드 블록·인라인 코드는 모든 전처리 정규식 대상에서 제외한다.
  const codePlaceholders: string[] = [];
  let markerPrefix = "\u0000CODE_";
  while (text.includes(markerPrefix)) {
    markerPrefix += "X_";
  }
  const restoreRe = new RegExp(`${markerPrefix}(\\d+)\u0000`, "g");
  const resolvePlaceholders = (s: string) =>
    codePlaceholders.length > 0
      ? s.replace(restoreRe, (_, idx) => codePlaceholders[Number(idx)] ?? "")
      : s;
  text = maskCodeRegions(text, markerPrefix, codePlaceholders);

  // 0. URL이 비어 있는 출처 마크다운 링크 항목 제거 ([제목](), - [제목]() 등)
  text = text.replace(
    /^[ \t]*(?:[-*+]|\d+\.)?[ \t]*\[[^\]]*\]\(\s*\)[ \t]*\r?\n?/gm,
    ""
  );
  text = text.replace(/\[[^\]]*\]\(\s*\)/g, "");

  // 1. LaTeX 기호 치환 ($\rightarrow$, $\to$, \rightarrow 등)
  text = text.replace(
    /\$(?:\\?([a-zA-Z]+))\$/g,
    (match, symbol) => LATEX_SYMBOLS[symbol] || match
  );
  text = text.replace(
    /\\(rightarrow|to|leftarrow|gets|leftrightarrow|Rightarrow|Leftarrow|Leftrightarrow|pm|times|div|neq|ne|leq|le|geq|ge|approx|cdot|bullet|dots|cdots|infty|deg)\b/g,
    (match, symbol) => LATEX_SYMBOLS[symbol] || match
  );

  // 2. '=== 섹션 제목 ===' 형태 변환
  text = text.replace(
    /^[ \t]*={3,}[ \t]*(.*?)[ \t]*={3,}[ \t]*$/gm,
    (_, inner) => {
      const trimmed = inner.trim();
      return trimmed ? `\n> **${trimmed}**\n` : "\n---\n";
    }
  );

  // 3. 단독 '===' 구분선이 앞 문장과 합쳐져 H1으로 변환되는 것 방지
  text = text.replace(/(.)\n(={3,}|-{3,})(\n|$)/g, "$1\n\n$2$3");

  // 4. URL/링크 정제
  text = text.replace(
    COMBINED_LINK_REGEX,
    (match, label, link, nakedScheme, nakedDomain) => {
      if (link) {
        const { cleaned, rest } = cleanUrl(link);
        if (UNLINKED_HOST_RE.test(cleaned)) {
          const plain = cleaned.replace(/^https?:\/\//i, "").replace(/^www\./i, "");
          const rawLabel = resolvePlaceholders(String(label || "")).trim();
          const unwrappedLabel = rawLabel.replace(/^`+|`+$/g, "").replace(/^https?:\/\//i, "").replace(/^www\./i, "").trim();
          const isSameHost =
            !unwrappedLabel ||
            unwrappedLabel.toLowerCase() === plain.toLowerCase() ||
            /^(?:www\.)?(?:sugang|cyber)\.inu\.ac\.kr(?=[/:?#\\]|$)/i.test(unwrappedLabel);
          return `${isSameHost ? plain : `${rawLabel} (${plain})`}${rest}`;
        }
        return `[${label}](${ensureHttpScheme(cleaned)})${rest}`;
      } else if (nakedScheme) {
        const { cleaned, rest } = cleanUrl(nakedScheme);
        if (UNLINKED_HOST_RE.test(cleaned)) {
          return `${cleaned.replace(/^https?:\/\//i, "").replace(/^www\./i, "")}${rest}`;
        }
        return `<${cleaned}>${rest}`;
      } else if (nakedDomain) {
        const { cleaned, rest } = cleanUrl(nakedDomain);
        if (UNLINKED_HOST_RE.test(cleaned)) {
          return `${cleaned.replace(/^https?:\/\//i, "").replace(/^www\./i, "")}${rest}`;
        }
        return `[${cleaned}](${ensureHttpScheme(cleaned)})${rest}`;
      }
      return match;
    }
  );

  // 5. HTML 태그가 아닌 한글/일반 텍스트가 담긴 <식별자> 형태 이스케이프 (<학적변동관리> 등)
  text = text.replace(/<([^>/\s]+)>/g, (match, tag) => {
    if (
      /^https?:\/\//i.test(tag) ||
      /^(br|b|i|u|strong|em|code|pre|p|span|div|table|th|td|tr|tbody|thead|ul|ol|li|hr|img|a)$/i.test(
        tag
      )
    ) {
      return match;
    }
    return `&lt;${tag}&gt;`;
  });

  return resolvePlaceholders(text);
};

/**
 * 링크 텍스트가 URL 날것인 경우 "바로가기"로 대체하는 헬퍼 함수 (UNIDORM 규격)
 */
const renderLinkText = (children: React.ReactNode, href?: string): React.ReactNode => {
  if (typeof children === "string") {
    const trimmed = children.trim();
    if (
      trimmed.startsWith("http://") ||
      trimmed.startsWith("https://") ||
      trimmed === href
    ) {
      return "바로가기";
    }
  }
  if (Array.isArray(children) && children.length === 1) {
    const firstChild = children[0];
    if (typeof firstChild === "string") {
      const trimmed = firstChild.trim();
      if (
        trimmed.startsWith("http://") ||
        trimmed.startsWith("https://") ||
        trimmed === href
      ) {
        return "바로가기";
      }
    }
  }
  return children;
};

const TOOL_ICONS: Record<string, React.FC<{ className?: string }>> = {
  PORTAL: GraduationCap,
  LMS: BookOpen,
  LIBRARY: Library,
  CAFETERIA: Utensils,
  BUS: Bus,
  NOTICE: Megaphone,
  SCHEDULE: Calendar,
  DIRECTORY: Phone,
  INU_AI_KNOWLEDGE: Compass,
};

type StepState = "running" | "done" | "empty" | "failed" | "cancelled";

const stepState = (state?: string, text?: string): StepState => {
  if (state === "running") return "running";
  if (state === "cancelled") return "cancelled";
  if (state === "failed" || text?.includes("실패") || text?.includes("오류")) return "failed";
  if (text?.includes("결과 없음")) return "empty";
  return "done";
};

const StepIcon: React.FC<{ state: StepState }> = ({ state }) => {
  if (state === "running")
    return (
      <span className="flex h-4 w-4 items-center justify-center" aria-label="확인 중">
        <span className="h-2 w-2 animate-pulse rounded-full bg-primary" />
      </span>
    );
  if (state === "cancelled") return <Minus className="h-4 w-4 text-on-surface-variant" aria-label="중단됨" />;
  if (state === "failed") return <AlertCircle className="h-4 w-4 text-error" aria-label="실패" />;
  if (state === "empty") return <Minus className="h-4 w-4 text-on-surface-variant" aria-label="결과 없음" />;
  return <Check className="h-4 w-4 text-primary" aria-label="완료" />;
};

/** 생각과 도구 호출을 시간 순서대로 합친 목록. 예전 메시지는 toolStatuses·thinking만 있다. */
const traceOf = (message: ChatMessage): TimelineItem[] => {
  if (message.timeline && message.timeline.length > 0) return message.timeline;
  const items: TimelineItem[] = (message.toolStatuses ?? []).map((t) => ({
    id: t.id,
    type: "tool",
    text: t.title,
    category: t.category,
    state: t.state,
    timestamp: 0,
  }));
  if (message.thinking) items.push({ id: "thinking", type: "thinking", text: message.thinking, timestamp: 0 });
  return items;
};

/**
 * 답변을 만드는 동안 무엇을 확인하고 있는지 보여 준다.
 * 답이 오기 시작하면 한 줄 요약으로 접고, 눌러서 다시 펼칠 수 있다.
 */
const WorkTrace: React.FC<{ message: ChatMessage; answering: boolean }> = ({ message, answering }) => {
  const items = traceOf(message);
  const [open, setOpen] = useState(false);
  const waiting = Boolean(message.isStreaming) && !answering;
  const tools = items.filter((i) => i.type === "tool");
  const failed = tools.some((t) => stepState(t.state, t.text) === "failed");
  const cancelled = Boolean(message.stopped) || tools.some((t) => stepState(t.state, t.text) === "cancelled");

  if (!waiting && items.length === 0) return null;

  const expanded = waiting || open;
  const summary = cancelled
    ? "조회를 중단했어요"
    : failed
      ? "일부 정보를 확인하지 못했어요"
      : tools.length > 0
        ? `${tools.length}곳에서 확인했어요`
        : "생각 과정 보기";

  return (
    <div className="mb-3">
      {waiting ? (
        <div className="flex items-center gap-2 text-label-lg text-on-surface-variant">
          <img src={LoadingAnimation} alt="" className="h-8 w-8 object-contain" />
          <span aria-live="polite">답을 찾고 있어요</span>
        </div>
      ) : (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className={cn(
            "state-layer -ml-3 flex h-10 items-center gap-1.5 rounded-full px-3 text-label-lg",
            failed ? "text-error" : "text-on-surface-variant",
          )}
        >
          {summary}
          <ChevronDown
            className={cn("h-[18px] w-[18px] transition-transform duration-short-4 ease-standard", open && "rotate-180")}
          />
        </button>
      )}

      {expanded && items.length > 0 && (
        <ol className="ml-1 mt-2 space-y-2 border-l-2 border-outline-variant pl-4">
          {items.map((item) =>
            item.type === "thinking" ? (
              <li key={item.id} className="animate-fade-in whitespace-pre-line text-body-md text-on-surface-variant">
                {item.text}
              </li>
            ) : (
              <ToolStep key={item.id} item={item} />
            ),
          )}
        </ol>
      )}
    </div>
  );
};

const ToolStep: React.FC<{ item: TimelineItem }> = ({ item }) => {
  const Icon = TOOL_ICONS[item.category || ""] ?? Cpu;
  const state = stepState(item.state, item.text);
  return (
    <li className="flex animate-fade-in items-center gap-2 text-body-md">
      <Icon className="h-4 w-4 shrink-0 text-on-surface-variant" aria-hidden />
      <span className={cn("min-w-0 flex-1 truncate", state === "failed" ? "text-error" : "text-on-surface")}>
        {item.text}
      </span>
      <StepIcon state={state} />
    </li>
  );
};

const MessageBubbleComponent: React.FC<MessageBubbleProps> = ({
  message,
  onChipClick,
  onAction,
  onConfirmAction,
  onRetry,
  lastUserQuery,
  isTaskActive = false,
  onConfirmTask,
  onProactiveFeedback,
  onReplyProactive,
}) => {
  const isUser = message.role === "user";
  const [copied, setCopied] = useState(false);
  const snackbar = useSnackbar();

  if (isUser) {
    return (
      <div id={`msg-${message.id}`} className="mb-8 flex w-full justify-end">
        <div className="min-w-0 max-w-[85%] whitespace-pre-wrap break-words rounded-[20px] rounded-br-shape-xs bg-primary-container px-4 py-2.5 text-body-lg text-on-primary-container [overflow-wrap:anywhere] [word-break:keep-all] medium:max-w-[70%]">
          {message.content}
        </div>
      </div>
    );
  }

  // 답변 끝의 [CHIPS: a, b] 를 이어서 물어볼 질문으로 뺀다
  const rawContent = message.content || "";
  let cleanContent = rawContent;
  let chips: string[] = [];

  const chipsMatch = rawContent.match(/\[CHIPS:\s*([^\]]+)\]/i);
  if (chipsMatch) {
    cleanContent = rawContent.replace(/\[CHIPS:\s*([^\]]+)\]/i, "").trim();
    chips = chipsMatch[1]
      .split(",")
      .map((c) => c.trim())
      .filter(Boolean);
  }

  const hasAcademicInfoCard = message.cards?.some((c) => "type" in c && c.type === "ACADEMIC_INFO");
  const hasPortalAuthCard = message.cards?.some((c) => "type" in c && c.type === "PORTAL_AUTH_REQUIRED");
  if (hasAcademicInfoCard && !hasPortalAuthCard) {
    chips = chips.filter((c) => !c.includes("포털 계정 연동") && !c.includes("포털 연동"));
  }

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(cleanContent);
      setCopied(true);
      snackbar({ message: "답변을 복사했어요" });
      setTimeout(() => setCopied(false), 2000);
    } catch {
      snackbar({ message: "복사하지 못했어요. 글자를 길게 눌러 직접 복사해 주세요." });
    }
  };

  const processedContent = preprocessMarkdown(cleanContent);

  return (
    <article
      id={`msg-${message.id}`}
      data-server-message-id={message.serverMessageId}
      aria-label={message.isProactive ? "에이전트 알림" : "챗불이 답변"}
      className="mb-8 w-full"
    >
      {message.isProactive && (
        <div className="mb-2 inline-flex items-center rounded-full bg-primary-container px-2.5 py-0.5 text-label-md text-on-primary-container">
          {({
            MORNING_BRIEF: "데일리 브리핑",
            NOTICE_ALERT: "맞춤 공지",
            NOTICE_UPDATE: "일정 변경",
            RESULT_ALERT: "결과 발표",
            DEADLINE_REMIND: "마감 임박",
            RECIPE: "맞춤 알림",
            TIP: "활용법",
            ONBOARDING: "활용법",
          } as Record<string, string>)[message.sourceType || ""] || "먼저 챙겨드렸어요"}
        </div>
      )}
      <WorkTrace message={message} answering={Boolean(cleanContent)} />

      {!message.isStreaming && message.stopped && !cleanContent && !(message.cards && message.cards.length > 0) && (
        <p className="text-body-md text-on-surface-variant">답변을 중단했어요.</p>
      )}

      {cleanContent && (
        <div className="chat-markdown w-full">
          <ReactMarkdown
            remarkPlugins={[[remarkGfm, { singleTilde: false }], remarkCjkFriendly, remarkBreaks]}
            components={{
              table: ({ node: _node, children, ...props }: any) => (
                <div className="table-scroll">
                  <table {...props}>{children}</table>
                </div>
              ),
              a: ({ node: _node, children, href, ...props }: any) => {
                if (!href || !href.trim()) return null;
                if (isUnlinkedUrl(href)) return <>{children}</>;
                return (
                  <a
                    {...props}
                    href={resolveWebHref(href)}
                    onClick={(e) => {
                      e.preventDefault();
                      handleAppNavigation(href);
                    }}
                  >
                    {renderLinkText(children, href)}
                  </a>
                );
              },
            }}
          >
            {processedContent}
          </ReactMarkdown>
          {message.isStreaming && <span className="animate-cursor" aria-hidden />}
        </div>
      )}

      {message.plan && message.plan.length > 0 && <PlanBlock plan={message.plan} />}
      {message.browserSession && (
        <BrowserSessionCard
          session={message.browserSession}
          working={Boolean(message.isStreaming)}
          canOpenViewer={isTaskActive || Boolean(message.isStreaming)}
          awaitingConfirmation={
            isTaskActive &&
            Boolean(message.confirmation) &&
            (!message.confirmationState || message.confirmationState === "pending")
          }
        />
      )}
      {message.ask && (
        <AskUserBlock ask={message.ask} active={isTaskActive && !message.isStreaming} onAnswer={onChipClick} />
      )}
      {message.confirmation && (
        <ConfirmationBlock
          confirmation={message.confirmation}
          state={message.confirmationState || "pending"}
          disabled={!isTaskActive || message.isStreaming}
          onRespond={onConfirmTask}
        />
      )}

      {message.cards && message.cards.length > 0 && (
        <div className="mt-4">
          <CardRenderer
            cards={message.cards}
            onAction={onAction}
            onConfirmAction={onConfirmAction}
            onRetry={onRetry}
            lastUserQuery={lastUserQuery}
          />
        </div>
      )}

      {!message.isStreaming && message.isProactive && message.actions && message.actions.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {message.actions.map((act, idx) =>
            act.type === "LINK" && act.url ? (
              <a
                key={`${act.label}-${idx}`}
                href={resolveWebHref(act.url)}
                target="_blank"
                rel="noopener noreferrer"
                className="state-layer inline-flex h-10 items-center rounded-full border border-outline-variant bg-surface-container-low px-4 text-label-md text-on-surface transition-[transform,opacity] duration-150 active:scale-[0.97] motion-reduce:transition-none"
              >
                {act.label}
              </a>
            ) : act.type === "PREFILL" && act.prompt ? (
              <button
                key={`${act.label}-${idx}`}
                type="button"
                onClick={() => (onReplyProactive ? onReplyProactive(act.prompt!) : onChipClick?.(act.prompt!))}
                className="state-layer inline-flex h-10 items-center rounded-full bg-secondary-container px-4 text-label-md text-on-secondary-container transition-[transform,opacity] duration-150 active:scale-[0.97] motion-reduce:transition-none"
              >
                {act.label}
              </button>
            ) : act.prompt ? (
              <button
                key={`${act.label}-${idx}`}
                type="button"
                onClick={() => onChipClick?.(act.prompt!)}
                className="state-layer inline-flex h-10 items-center rounded-full bg-secondary-container px-4 text-label-md text-on-secondary-container transition-[transform,opacity] duration-150 active:scale-[0.97] motion-reduce:transition-none"
              >
                {act.label}
              </button>
            ) : null,
          )}
        </div>
      )}

      {!message.isStreaming && message.isProactive && message.serverMessageId && onProactiveFeedback && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {onReplyProactive && (
            <button
              type="button"
              onClick={() => {
                const firstLine = (message.content || "").split("\n")[0].trim().slice(0, 32);
                onReplyProactive(firstLine ? `"${firstLine}" 관련해서 ` : "");
              }}
              className="state-layer h-10 rounded-full bg-secondary-container px-4 text-label-md text-on-secondary-container"
            >
              답장
            </button>
          )}
          <button
            type="button"
            disabled={message.feedback === "HELPFUL"}
            onClick={() => onProactiveFeedback(message.serverMessageId!, "HELPFUL", message.sourceType)}
            className={cn(
              "state-layer h-10 rounded-full border px-4 text-label-md",
              message.feedback === "HELPFUL"
                ? "border-primary bg-primary-container text-on-primary-container"
                : "border-outline-variant text-on-surface-variant",
            )}
          >
            {message.feedback === "HELPFUL" ? "도움됨 기록됨" : "도움됐어요"}
          </button>
          <button
            type="button"
            disabled={message.feedback === "DISMISSED"}
            onClick={() => onProactiveFeedback(message.serverMessageId!, "DISMISSED", message.sourceType)}
            className={cn(
              "state-layer h-10 rounded-full border px-4 text-label-md",
              message.feedback === "DISMISSED"
                ? "border-outline text-on-surface-variant opacity-60"
                : "border-outline-variant text-on-surface-variant",
            )}
          >
            {message.feedback === "DISMISSED" ? "덜 보기 적용됨" : "덜 보기"}
          </button>
          <button
            type="button"
            disabled={message.feedback === "MUTE_TOPIC"}
            onClick={() => onProactiveFeedback(message.serverMessageId!, "MUTE_TOPIC", message.sourceType)}
            className={cn(
              "state-layer h-10 rounded-full border px-4 text-label-md",
              message.feedback === "MUTE_TOPIC"
                ? "border-outline text-on-surface-variant opacity-60"
                : "border-outline-variant text-on-surface-variant",
            )}
          >
            {message.feedback === "MUTE_TOPIC" ? "비슷한 알림 줄임" : "이런 제안 덜 받기"}
          </button>
        </div>
      )}
      {!message.isStreaming && (cleanContent || chips.length > 0) && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {cleanContent && (
            <IconButton label={copied ? "복사됨" : "답변 복사"} size="sm" onClick={() => void handleCopy()} className="-ml-2">
              {copied ? <Check className="h-5 w-5 text-primary" /> : <Copy className="h-5 w-5" />}
            </IconButton>
          )}
          {chips.length > 0 && (
            <ul aria-label="이어서 물어보기" className="flex basis-full flex-wrap gap-2 pt-1">
              {chips.map((chip) => (
                <li key={chip}>
                  <button
                    type="button"
                    onClick={() => onChipClick?.(chip)}
                    className="state-layer h-10 rounded-full border border-outline-variant px-4 text-label-lg text-on-surface"
                  >
                    {chip}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </article>
  );
};

export const MessageBubble = React.memo(MessageBubbleComponent);
