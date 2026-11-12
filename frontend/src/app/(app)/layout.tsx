import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { SessionProvider } from "@/components/session-provider";
import { getMeServer } from "@/lib/api-server";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const me = await getMeServer();
  if (!me.user) redirect("/login");

  return (
    <SessionProvider user={me.user} branches={me.branches} csrfToken={me.csrfToken}>
      <AppShell>{children}</AppShell>
    </SessionProvider>
  );
}
