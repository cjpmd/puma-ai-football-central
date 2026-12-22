import { createFileRoute } from "@tanstack/react-router";

import { PRIVACY_POLICY, PRIVACY_POLICY_UPDATED } from "@/lib/privacy-policy";

const DESCRIPTION = "What Origin Sports holds about players, parents and staff, who can see it and how to delete an account.";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy policy | Origin Sports" },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: "Privacy policy | Origin Sports" },
      { property: "og:description", content: DESCRIPTION },
    ],
  }),
  component: PrivacyPage,
});

const LINK = /(https:\/\/[^\s)]+)/;

function PrivacyPage() {
  return (
    <main className="h-[100dvh] overflow-y-auto bg-background px-6 py-12 text-foreground">
      <article className="mx-auto max-w-2xl pb-16">
        <h1 className="text-3xl font-bold tracking-tight">Privacy policy</h1>
        <p className="mt-2 text-sm text-muted-foreground">Origin Sports · Last updated {PRIVACY_POLICY_UPDATED}</p>
        {PRIVACY_POLICY.map((section) => (
          <section key={section.heading} className="mt-10">
            <h2 className="text-xl font-semibold">{section.heading}</h2>
            {section.paragraphs.map((paragraph) => (
              <p key={paragraph} className="mt-3 leading-7 text-muted-foreground">
                {paragraph.split(LINK).map((part, index) =>
                  index % 2 === 1 ? (
                    <a key={index} href={part} className="text-primary underline" rel="noreferrer" target="_blank">
                      {part}
                    </a>
                  ) : (
                    part
                  ),
                )}
              </p>
            ))}
          </section>
        ))}
      </article>
    </main>
  );
}
