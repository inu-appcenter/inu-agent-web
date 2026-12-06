import React from "react";
import { Check, X, ShieldCheck, Circle, CircleDot, CheckCircle2, MessageCircleQuestion } from "lucide-react";
import { AskUserPayload, ConfirmationPayload, PlanItem } from "../../types/agent";

/** 여러 단계 작업의 할 일 목록 */
export const PlanBlock: React.FC<{ plan: PlanItem[] }> = ({ plan }) => {
  if (!plan.length) return null;
  const done = plan.filter((p) => p.status === "completed").length;
  return (
    <div className="mt-3 w-full rounded-2xl border border-slate-200 bg-white/80 px-4 py-3">
      <div className="flex items-center justify-between pb-2 text-xs font-semibold text-slate-700">
        <span>진행 계획</span>
        <span className="font-normal text-slate-400">
          {done}/{plan.length}
        </span>
      </div>
      <ul className="space-y-1.5">
        {plan.map((item, idx) => (
          <li key={idx} className="flex items-start gap-2 text-xs leading-relaxed">
            {item.status === "completed" ? (
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
            ) : item.status === "in_progress" ? (
              <CircleDot className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-600" />
            ) : (
              <Circle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-300" />
            )}
            <span
              className={
                item.status === "completed"
                  ? "text-slate-400 line-through"
                  : item.status === "in_progress"
                  ? "font-medium text-slate-800"
                  : "text-slate-600"
              }
            >
              {item.content}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
};

/** 에이전트의 되묻기: 보기를 누르면 그 내용이 답변으로 전송된다. 직접 입력도 가능. */
export const AskUserBlock: React.FC<{
  ask: AskUserPayload;
  active: boolean;
  onAnswer?: (answer: string) => void;
}> = ({ ask, active, onAnswer }) => (
  <div className="mt-3 w-full rounded-2xl border border-blue-200 bg-blue-50/60 px-4 py-3">
    <div className="flex items-start gap-2 text-sm font-medium text-slate-800">
      <MessageCircleQuestion className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
      <span>{ask.question}</span>
    </div>
    {ask.options.length > 0 && (
      <div className="mt-3 flex flex-wrap gap-2">
        {ask.options.map((opt) => (
          <button
            key={opt}
            type="button"
            disabled={!active}
            onClick={() => onAnswer?.(opt)}
            className="rounded-full border border-blue-200 bg-white px-3 py-1.5 text-xs font-medium text-blue-700 transition-colors hover:bg-blue-600 hover:text-white disabled:cursor-default disabled:opacity-50 disabled:hover:bg-white disabled:hover:text-blue-700"
          >
            {opt}
          </button>
        ))}
      </div>
    )}
    {active && ask.allow_free_text && (
      <p className="mt-2 text-[11px] text-slate-500">아래 입력창에 직접 답해도 됩니다.</p>
    )}
  </div>
);

/** 학교 시스템을 바꾸는 작업 실행 전 승인 카드 */
export const ConfirmationBlock: React.FC<{
  confirmation: ConfirmationPayload;
  state: "pending" | "approved" | "rejected";
  disabled?: boolean;
  onRespond?: (approved: boolean) => void;
}> = ({ confirmation, state, disabled, onRespond }) => (
  <div className="mt-3 w-full rounded-2xl border border-amber-200 bg-white p-4 shadow-sm">
    <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
      <ShieldCheck className="h-4 w-4 text-amber-600" />
      {confirmation.title}
    </div>
    <p className="py-2 text-xs leading-relaxed text-slate-600">{confirmation.summary}</p>
    {confirmation.details.length > 0 && (
      <dl className="mb-2 space-y-1 rounded-xl bg-slate-50 px-3 py-2 text-xs">
        {confirmation.details.map((d, idx) => (
          <div key={idx} className="flex gap-3">
            <dt className="w-16 shrink-0 text-slate-400">{d.label}</dt>
            <dd className="text-slate-700">{d.value}</dd>
          </div>
        ))}
      </dl>
    )}
    {state === "pending" ? (
      <div className="mt-2 flex gap-2 border-t border-slate-100 pt-3">
        <button
          type="button"
          disabled={disabled}
          onClick={() => onRespond?.(false)}
          className="flex flex-1 items-center justify-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 disabled:opacity-50"
        >
          <X className="h-3.5 w-3.5" />
          {confirmation.cancel_label}
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={() => onRespond?.(true)}
          className="flex flex-1 items-center justify-center gap-1 rounded-xl bg-blue-600 px-3 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-blue-700 disabled:opacity-50"
        >
          <Check className="h-3.5 w-3.5" />
          {confirmation.confirm_label}
        </button>
      </div>
    ) : (
      <p className={`mt-2 text-xs font-medium ${state === "approved" ? "text-emerald-600" : "text-slate-400"}`}>
        {state === "approved" ? "승인했습니다." : "취소했습니다."}
      </p>
    )}
  </div>
);
