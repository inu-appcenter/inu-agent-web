import React from "react";
import { ChevronRight, Info } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { cn } from "../m3/cn";

/**
 * 답변 아래 결과 카드의 공통 틀.
 * 테두리·그림자 대신 면 색 한 단계(surface-container-low)로 본문과 구분한다.
 * 주의가 필요한 카드만 tone으로 머리 아이콘 색을 바꾼다.
 */

export type Tone = "primary" | "tertiary" | "error" | "neutral";

const iconTone: Record<Tone, string> = {
  primary: "bg-primary-container text-on-primary-container",
  tertiary: "bg-tertiary-container text-on-tertiary-container",
  error: "bg-error-container text-on-error-container",
  neutral: "bg-surface-container-highest text-on-surface-variant",
};

const badgeTone: Record<Tone, string> = {
  primary: "bg-primary-container text-on-primary-container",
  tertiary: "bg-tertiary-container text-on-tertiary-container",
  error: "bg-error-container text-on-error-container",
  neutral: "bg-surface-container-highest text-on-surface-variant",
};

export const ResultCard: React.FC<{ children: React.ReactNode; className?: string; label?: string }> = ({
  children,
  className,
  label,
}) => (
  <section aria-label={label} className={cn("w-full overflow-hidden rounded-shape-lg bg-surface-container-low", className)}>
    {children}
  </section>
);

export const CardHeader: React.FC<{
  icon?: LucideIcon;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  badge?: React.ReactNode;
  tone?: Tone;
}> = ({ icon: Icon, title, subtitle, badge, tone = "primary" }) => (
  <header className="flex items-center gap-3 px-4 pb-2 pt-4">
    {Icon && (
      <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-full", iconTone[tone])}>
        <Icon className="h-5 w-5" aria-hidden />
      </span>
    )}
    <div className="min-w-0 flex-1">
      <h3 className="text-title-md text-on-surface [text-wrap:balance]">{title}</h3>
      {subtitle && <p className="text-body-md text-on-surface-variant">{subtitle}</p>}
    </div>
    {badge}
  </header>
);

export const Badge: React.FC<{ tone?: Tone; children: React.ReactNode; className?: string }> = ({
  tone = "primary",
  children,
  className,
}) => (
  <span
    className={cn(
      "inline-flex h-6 shrink-0 items-center rounded-full px-2.5 text-label-md tabular-nums",
      badgeTone[tone],
      className,
    )}
  >
    {children}
  </span>
);

export const CardBody: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className }) => (
  <div className={cn("px-4 pb-4", className)}>{children}</div>
);

/** 카드 맨 아래 버튼 줄. 좁은 화면에서는 세로로 쌓고 넓으면 오른쪽 정렬. */
export const CardActions: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className }) => (
  <div className={cn("flex flex-col-reverse gap-2 px-4 pb-4 pt-2 medium:flex-row medium:justify-end", className)}>
    {children}
  </div>
);

/** 카드 안의 짧은 안내. 정보 아이콘 + 한 단계 진한 면. */
export const CardNote: React.FC<{ children: React.ReactNode; icon?: LucideIcon; tone?: Tone; className?: string }> = ({
  children,
  icon: Icon = Info,
  tone = "neutral",
  className,
}) => (
  <p
    className={cn(
      "flex gap-2 rounded-shape-md px-3 py-2.5 text-body-md",
      tone === "neutral" ? "bg-surface-container text-on-surface-variant" : badgeTone[tone],
      className,
    )}
  >
    <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
    <span>{children}</span>
  </p>
);

/** 카드 안의 목록. 줄 사이에 얇은 구분선. */
export const CardList: React.FC<{ children: React.ReactNode; label?: string }> = ({ children, label }) => (
  <ul aria-label={label} className="divide-y divide-outline-variant/70">
    {children}
  </ul>
);

/**
 * 목록 한 줄. onClick이 있으면 줄 전체가 버튼이 되고 오른쪽에 화살표가 붙는다.
 * 높이는 최소 56px라 손가락으로 누르기 쉽다.
 */
export const CardRow: React.FC<{
  title: React.ReactNode;
  supporting?: React.ReactNode;
  trailing?: React.ReactNode;
  below?: React.ReactNode;
  onClick?: () => void;
}> = ({ title, supporting, trailing, below, onClick }) => {
  const inner = (
    <>
      <span className="flex w-full items-center gap-3">
        <span className="min-w-0 flex-1">
          <span className="block text-body-lg text-on-surface">{title}</span>
          {supporting && <span className="block text-body-md text-on-surface-variant">{supporting}</span>}
        </span>
        {trailing}
        {onClick && <ChevronRight className="h-5 w-5 shrink-0 text-on-surface-variant" aria-hidden />}
      </span>
      {below}
    </>
  );
  return (
    <li>
      {onClick ? (
        <button
          type="button"
          onClick={onClick}
          className="state-layer flex min-h-14 w-full flex-col justify-center gap-2 px-4 py-3 text-left"
        >
          {inner}
        </button>
      ) : (
        <div className="flex min-h-14 flex-col justify-center gap-2 px-4 py-3">{inner}</div>
      )}
    </li>
  );
};

/** 수치 하나를 크게 보여 주는 칸 (학점, 평점 등) */
export const Stat: React.FC<{ label: string; value: React.ReactNode; emphasis?: boolean }> = ({
  label,
  value,
  emphasis,
}) => (
  <div className="rounded-shape-md bg-surface-container px-3 py-3">
    <dt className="text-body-sm text-on-surface-variant">{label}</dt>
    <dd className={cn("mt-1 text-title-md tabular-nums", emphasis ? "text-primary" : "text-on-surface")}>{value}</dd>
  </div>
);

/** 점유율 막대. 진행률은 aria로도 알린다. */
export const Meter: React.FC<{ percent: number; tone: Tone; label: string }> = ({ percent, tone, label }) => (
  <div
    role="meter"
    aria-label={label}
    aria-valuemin={0}
    aria-valuemax={100}
    aria-valuenow={percent}
    className="h-1.5 w-full overflow-hidden rounded-full bg-surface-container-highest"
  >
    <div
      className={cn(
        "h-full rounded-full transition-[width] duration-medium-2 ease-standard",
        tone === "error" ? "bg-error" : tone === "tertiary" ? "bg-tertiary" : "bg-primary",
      )}
      style={{ width: `${Math.min(100, Math.max(0, percent))}%` }}
    />
  </div>
);
