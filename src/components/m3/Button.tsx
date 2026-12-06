import React from "react";
import { cn } from "./cn";

export type ButtonVariant = "filled" | "tonal" | "outlined" | "text";

const variants: Record<ButtonVariant, string> = {
  filled: "bg-primary text-on-primary",
  tonal: "bg-secondary-container text-on-secondary-container",
  outlined: "border border-outline-variant text-primary",
  text: "text-primary",
};

const base =
  "state-layer inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-full text-label-lg " +
  "transition-colors duration-short-4 ease-standard disabled:cursor-default disabled:opacity-40 " +
  "[&>svg]:h-[18px] [&>svg]:w-[18px] [&>svg]:shrink-0";

const padding: Record<ButtonVariant, string> = {
  filled: "px-6 has-[>svg:first-child]:pl-4",
  tonal: "px-6 has-[>svg:first-child]:pl-4",
  outlined: "px-6 has-[>svg:first-child]:pl-4",
  text: "px-3",
};

export const buttonClass = (variant: ButtonVariant = "filled", className?: string) =>
  cn(base, padding[variant], variants[variant], className);

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
}

/** M3 common button. 높이 40px 알약. 아이콘은 앞에 둔다. */
export const Button: React.FC<ButtonProps> = ({ variant = "filled", className, type = "button", ...rest }) => (
  <button type={type} className={buttonClass(variant, className)} {...rest} />
);

/** 같은 모양의 링크 */
export const LinkButton: React.FC<React.AnchorHTMLAttributes<HTMLAnchorElement> & { variant?: ButtonVariant }> = ({
  variant = "filled",
  className,
  ...rest
}) => <a className={buttonClass(variant, className)} {...rest} />;
