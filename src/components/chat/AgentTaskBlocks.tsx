import React from "react";
import { Check, CheckCircle2, Circle, CircleDot, Eye, ShieldCheck, X } from "lucide-react";
import { showAgentTarget, useAgentViewer } from "../../utils/agentViewer";
import { AskUserPayload, ConfirmationPayload, PlanItem } from "../../types/agent";
import { Button } from "../m3/Button";
import { cn } from "../m3/cn";
import { CardActions, CardBody, CardHeader, Meter, ResultCard } from "../cards/CardParts";

/** 여러 단계 작업의 할 일 목록 */
export const PlanBlock: React.FC<{ plan: PlanItem[] }> = ({ plan }) => {
  if (!plan.length) return null;
  const done = plan.filter((p) => p.status === "completed").length;
  return (
    <ResultCard label="진행 계획" className="mt-4">
      <div className="flex items-center justify-between px-4 pb-2 pt-3">
        <h3 className="text-title-sm text-on-surface">진행 계획</h3>
        <span className="text-label-md tabular-nums text-on-surface-variant">
          {done}/{plan.length}
        </span>
      </div>
      <div className="px-4">
        <Meter percent={(done / plan.length) * 100} tone="primary" label="계획 진행률" />
      </div>
      <ol className="space-y-2 px-4 pb-4 pt-3">
        {plan.map((item, idx) => (
          <li key={idx} className="flex items-start gap-2.5 text-body-md">
            {item.status === "completed" ? (
              <CheckCircle2 className="mt-0.5 h-[18px] w-[18px] shrink-0 text-primary" aria-label="완료" />
            ) : item.status === "in_progress" ? (
              <CircleDot className="mt-0.5 h-[18px] w-[18px] shrink-0 text-primary" aria-label="진행 중" />
            ) : (
              <Circle className="mt-0.5 h-[18px] w-[18px] shrink-0 text-outline" aria-label="대기" />
            )}
            <span
              className={cn(
                item.status === "completed" && "text-on-surface-variant line-through decoration-outline",
                item.status === "in_progress" && "font-semibold text-on-surface",
                item.status === "pending" && "text-on-surface-variant",
              )}
            >
              {item.content}
            </span>
          </li>
        ))}
      </ol>
    </ResultCard>
  );
};

/** 에이전트의 되묻기: 보기를 누르면 그 내용이 답변으로 전송된다. 직접 입력도 가능. */
export const AskUserBlock: React.FC<{
  ask: AskUserPayload;
  active: boolean;
  onAnswer?: (answer: string) => void;
}> = ({ ask, active, onAnswer }) => (
  <div className="mt-4" role="group" aria-label="되묻기">
    <p className="text-body-lg font-semibold text-on-surface">{ask.question}</p>
    {ask.options.length > 0 && (
      <div className="mt-3 flex flex-wrap gap-2">
        {ask.options.map((opt) => (
          <button
            key={opt}
            type="button"
            disabled={!active}
            onClick={() => onAnswer?.(opt)}
            className="state-layer h-10 rounded-full bg-secondary-container px-4 text-label-lg text-on-secondary-container disabled:cursor-default disabled:bg-surface-container disabled:text-on-surface-variant"
          >
            {opt}
          </button>
        ))}
      </div>
    )}
    {active && ask.allow_free_text && (
      <p className="mt-2 text-body-sm text-on-surface-variant">원하는 답이 없으면 아래 입력창에 직접 적어 주세요.</p>
    )}
  </div>
);

/** 학교 시스템을 바꾸는 작업 실행 전 승인 카드 */
export const ConfirmationBlock: React.FC<{
  confirmation: ConfirmationPayload;
  state: "pending" | "approved" | "rejected";
  disabled?: boolean;
  onRespond?: (approved: boolean) => void;
}> = ({ confirmation, state, disabled, onRespond }) => {
  const { supported } = useAgentViewer();
  const target = confirmation.browser_target;
  return (
  <ResultCard label={confirmation.title} className="mt-4 ring-1 ring-inset ring-tertiary/40">
    <CardHeader icon={ShieldCheck} title={confirmation.title} tone="tertiary" />
    <CardBody className="space-y-3 pb-2 pt-1">
      <p className="text-body-md text-on-surface-variant">{confirmation.summary}</p>
      {confirmation.details.length > 0 && (
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 rounded-shape-md bg-surface-container px-3 py-3 text-body-md">
          {confirmation.details.map((d, idx) => (
            <React.Fragment key={idx}>
              <dt className="text-on-surface-variant">{d.label}</dt>
              <dd className="text-on-surface [word-break:keep-all]">{d.value}</dd>
            </React.Fragment>
          ))}
        </dl>
      )}
    </CardBody>
    {state === "pending" ? (
      <CardActions>
        {supported && target?.tab_key && target.ref && (
          <Button
            variant="text"
            className="mr-auto"
            onClick={() => showAgentTarget(target.tab_key, target.ref, target.label ? `${target.label} · 승인하면 누릅니다` : undefined)}
          >
            <Eye />
            화면에서 확인
          </Button>
        )}
        <Button variant="text" disabled={disabled} onClick={() => onRespond?.(false)}>
          {confirmation.cancel_label}
        </Button>
        <Button disabled={disabled} onClick={() => onRespond?.(true)}>
          <Check />
          {confirmation.confirm_label}
        </Button>
      </CardActions>
    ) : (
      <p
        role="status"
        className={cn(
          "flex items-center gap-2 px-4 pb-4 pt-1 text-label-lg",
          state === "approved" ? "text-primary" : "text-on-surface-variant",
        )}
      >
        {state === "approved" ? <Check className="h-[18px] w-[18px]" /> : <X className="h-[18px] w-[18px]" />}
        {state === "approved" ? "승인했어요" : "취소했어요"}
      </p>
    )}
  </ResultCard>
  );
};
