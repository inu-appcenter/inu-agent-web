import React from "react";
import { cn } from "./cn";

type Variant = "standard" | "tonal" | "filled";

interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** 화면 읽기 프로그램과 툴팁에 쓰는 이름. 아이콘만 있는 버튼이라 반드시 필요하다. */
  label: string;
  variant?: Variant;
  /** 기본은 48px 터치 영역 */
  size?: "md" | "sm";
  children: React.ReactNode;
}

const variants: Record<Variant, string> = {
  standard: "text-on-surface-variant",
  tonal: "bg-secondary-container text-on-secondary-container",
  filled: "bg-primary text-on-primary",
};

/** M3 icon button. 보이는 원은 40px이어도 누르는 영역은 48px을 지킨다. */
export const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(
  ({ label, variant = "standard", size = "md", className, children, type = "button", ...rest }, ref) => (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      title={label}
      className={cn(
        "state-layer inline-flex shrink-0 items-center justify-center rounded-full transition-colors duration-short-4 ease-standard",
        "disabled:cursor-default disabled:opacity-40",
        size === "md" ? "h-12 w-12" : "h-10 w-10",
        variants[variant],
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  ),
);
IconButton.displayName = "IconButton";
