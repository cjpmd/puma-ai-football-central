import {
  forwardRef,
  useId,
  useState,
  type InputHTMLAttributes,
  type ReactNode,
} from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

interface AuthFieldProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "id"
> {
  label: string;
  /** Said under the box until something is wrong. */
  hint?: string | undefined;
  /** What is wrong with what was typed, in plain words. Takes the hint's place. */
  problem?: string | null | undefined;
  /** Drawn inside the box, at its right-hand end. */
  end?: ReactNode;
}

/** A text box with its name always in view above it, and its own message below. 16px text keeps iPhones from zooming in. */
export const AuthField = forwardRef<HTMLInputElement, AuthFieldProps>(
  ({ label, hint, problem, end, className, ...props }, ref) => {
    const id = useId();
    const said = problem ?? hint;
    return (
      <div className="space-y-2">
        <label
          htmlFor={id}
          className="block text-sm font-semibold text-foreground"
        >
          {label}
        </label>
        <div className="relative">
          <Input
            ref={ref}
            id={id}
            aria-invalid={!!problem}
            {...(said ? { "aria-describedby": `${id}-said` } : {})}
            className={cn(
              "h-12 text-base md:text-base",
              problem && "border-destructive",
              className,
            )}
            {...props}
          />
          {end}
        </div>
        {said ? (
          <p
            id={`${id}-said`}
            role={problem ? "alert" : undefined}
            className={cn(
              "text-sm",
              problem ? "text-destructive" : "text-muted-foreground",
            )}
          >
            {said}
          </p>
        ) : null}
      </div>
    );
  },
);
AuthField.displayName = "AuthField";

/** A password that can be read back, so it is typed once and typed right. */
export const PasswordField = forwardRef<
  HTMLInputElement,
  Omit<AuthFieldProps, "label" | "type" | "end"> & { label?: string }
>(({ label = "Password", ...props }, ref) => {
  const [shown, setShown] = useState(false);
  return (
    <AuthField
      ref={ref}
      label={label}
      type={shown ? "text" : "password"}
      autoCapitalize="none"
      className="pr-20"
      end={
        <button
          type="button"
          aria-label={shown ? "Hide password" : "Show password"}
          onClick={() => setShown((now) => !now)}
          className="absolute inset-y-0 right-0 min-w-16 rounded-md px-4 text-sm font-semibold text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {shown ? "Hide" : "Show"}
        </button>
      }
      {...props}
    />
  );
});
PasswordField.displayName = "PasswordField";
