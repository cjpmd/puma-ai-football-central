import type { ReactNode } from "react";

/** The ground behind signing in, signing up and getting started: one readable column at every size. */
export const AuthFrame = ({ children }: { children: ReactNode }) => (
  <main className="safe-area-root min-h-dvh ios-wallpaper-twilight flex justify-center sm:items-center">
    {/* Inside the ground, whose own padding is the phone's safe area. */}
    <div className="w-full max-w-[460px] px-5 py-8">
      <img
        src="/brand/stopwatch-mark.svg"
        alt="Origin Sports"
        className="mb-8 h-14 w-14"
      />
      {children}
    </div>
  </main>
);

export const FrameTitle = ({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) => (
  <header className="mb-8 space-y-2">
    <h1 className="text-3xl font-bold tracking-tight text-foreground">
      {title}
    </h1>
    {children ? (
      <p className="text-base text-muted-foreground">{children}</p>
    ) : null}
  </header>
);
