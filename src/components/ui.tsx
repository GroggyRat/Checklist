import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from "react";

function cx(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}

type Variant = "primary" | "secondary" | "danger" | "ghost";
type Size = "md" | "lg" | "sm";

export function buttonClass(variant: Variant = "primary", size: Size = "md", extra?: string) {
  return cx(
    "inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition-colors",
    "disabled:cursor-not-allowed disabled:opacity-50",
    size === "lg" && "min-h-14 px-6 text-lg",
    size === "md" && "min-h-11 px-4 text-base",
    size === "sm" && "min-h-9 px-3 text-sm",
    variant === "primary" && "bg-brand text-white hover:bg-brand-600",
    variant === "secondary" && "border border-gray-300 bg-white text-navy hover:bg-gray-100",
    variant === "danger" && "bg-danger text-white hover:bg-red-800",
    variant === "ghost" && "text-brand hover:bg-brand-50",
    extra,
  );
}

export function Button({
  variant = "primary",
  size = "md",
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size }) {
  return <button {...props} className={buttonClass(variant, size, className)} />;
}

export function Label({ htmlFor, children }: { htmlFor: string; children: ReactNode }) {
  return (
    <label htmlFor={htmlFor} className="mb-1 block text-sm font-semibold text-gray-800">
      {children}
    </label>
  );
}

export const inputClass =
  "block w-full min-h-11 rounded-lg border border-gray-300 bg-white px-3 py-2 text-base text-gray-900 " +
  "placeholder:text-gray-400 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/30 " +
  "disabled:bg-gray-100";

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cx(inputClass, className)} />;
}

export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={cx(inputClass, "min-h-24", className)} />;
}

export function Field({
  id,
  label,
  hint,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div>
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint ? <p className="mt-1 text-sm text-gray-500">{hint}</p> : null}
    </div>
  );
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cx("rounded-xl border border-gray-200 bg-white p-4 shadow-sm", className)}>{children}</div>;
}

type Tone = "gray" | "blue" | "green" | "amber" | "red" | "navy";
export function Badge({ tone = "gray", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span
      className={cx(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap",
        tone === "gray" && "bg-gray-100 text-gray-700",
        tone === "blue" && "bg-brand-50 text-brand-600",
        tone === "green" && "bg-green-100 text-green-800",
        tone === "amber" && "bg-amber-100 text-amber-800",
        tone === "red" && "bg-red-100 text-red-800",
        tone === "navy" && "bg-navy text-white",
      )}
    >
      {children}
    </span>
  );
}

export function Alert({ tone = "red", children }: { tone?: "red" | "green" | "amber" | "blue"; children: ReactNode }) {
  return (
    <div
      role={tone === "red" ? "alert" : "status"}
      className={cx(
        "rounded-lg border px-3 py-2 text-sm font-medium",
        tone === "red" && "border-red-200 bg-red-50 text-red-800",
        tone === "green" && "border-green-200 bg-green-50 text-green-800",
        tone === "amber" && "border-amber-200 bg-amber-50 text-amber-900",
        tone === "blue" && "border-blue-200 bg-brand-50 text-navy",
      )}
    >
      {children}
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-gray-300 bg-white p-6 text-center">
      <p className="font-semibold text-gray-800">{title}</p>
      {children ? <div className="mt-1 text-sm text-gray-600">{children}</div> : null}
    </div>
  );
}

export function PageTitle({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return (
    <div className="mb-4">
      <h1 className="text-2xl font-bold text-navy">{children}</h1>
      {sub ? <p className="mt-1 text-gray-600">{sub}</p> : null}
    </div>
  );
}

export { cx };
