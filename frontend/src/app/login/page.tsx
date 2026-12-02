import { ShieldCheck, TrendingUp } from "lucide-react";
import Image from "next/image";
import { LoginForm } from "@/components/login-form";

const highlights = [
  { icon: TrendingUp, text: "Live revenue, check-in and renewal numbers" },
  { icon: ShieldCheck, text: "One place for members, payments and follow-ups" }
];

export default function LoginPage() {
  return (
    <main className="grid min-h-svh bg-muted/30 lg:grid-cols-2">
      <section className="relative hidden flex-col justify-between overflow-hidden bg-sidebar p-10 text-sidebar-foreground lg:flex">
        <div className="absolute -top-24 -right-24 size-80 rounded-full bg-primary/20 blur-3xl" />
        <div className="relative flex items-center gap-3">
          <Image
            src="/brand/brand-icon.png"
            alt=""
            width={512}
            height={512}
            className="size-10"
            priority
          />
          <div>
            <p className="font-semibold tracking-tight">619 Fitness Studio</p>
            <p className="text-xs text-sidebar-foreground/60">Gym operations</p>
          </div>
        </div>

        <div className="relative max-w-md space-y-6">
          <h1 className="text-4xl font-semibold tracking-tight">
            Run the floor, not the paperwork.
          </h1>
          <p className="text-sidebar-foreground/70">
            A clean workspace for the front desk: members, collections and the numbers that matter
            today.
          </p>
          <ul className="space-y-4">
            {highlights.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-sm text-sidebar-foreground/80">
                <span className="flex size-8 items-center justify-center rounded-lg bg-sidebar-accent">
                  <Icon className="size-4" />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-sidebar-foreground/40">
          619 Fitness Studio · Gym operations
        </p>
      </section>

      <section className="flex items-center justify-center px-4 py-8 pb-[calc(2rem+env(safe-area-inset-bottom))] sm:px-6 sm:py-12 sm:pb-12">
        <LoginForm />
      </section>
    </main>
  );
}
