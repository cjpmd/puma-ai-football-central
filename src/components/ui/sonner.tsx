import { useTheme } from "next-themes"
import { Toaster as Sonner, toast } from "sonner"

type ToasterProps = React.ComponentProps<typeof Sonner>

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme()

  return (
    <Sonner
      theme={theme as NonNullable<ToasterProps["theme"]>}
      className="toaster group"
      // Sonner anchors to the bottom by default; keep its toasts above the
      // home indicator. Passed as a CSS string so env() resolves at paint.
      offset="calc(1rem + env(safe-area-inset-bottom))"
      toastOptions={{
        classNames: {
          toast:
            "group toast group-[.toaster]:bg-popover group-[.toaster]:text-white group-[.toaster]:border-border group-[.toaster]:shadow-2xl",
          description: "group-[.toast]:text-muted-foreground",
          actionButton:
            "group-[.toast]:bg-primary group-[.toast]:text-primary-foreground",
          cancelButton:
            "group-[.toast]:bg-white/10 group-[.toast]:text-muted-foreground",
          success:
            "group-[.toaster]:!bg-emerald-950/90 group-[.toaster]:!border-emerald-500/30 group-[.toaster]:!text-emerald-50",
          error:
            "group-[.toaster]:!bg-red-950/90 group-[.toaster]:!border-red-500/30 group-[.toaster]:!text-red-50",
          warning:
            "group-[.toaster]:!bg-amber-950/90 group-[.toaster]:!border-amber-500/30 group-[.toaster]:!text-amber-50",
          info:
            "group-[.toaster]:!bg-sky-950/90 group-[.toaster]:!border-sky-500/30 group-[.toaster]:!text-sky-50",
        },
      }}
      {...props}
    />
  )
}

export { Toaster, toast }
