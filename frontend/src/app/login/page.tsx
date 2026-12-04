import { ShieldCheck, TrendingUp } from "lucide-react";
import Image from "next/image";
import { LoginForm } from "@/components/login-form";

const highlights = [
  { icon: TrendingUp, text: "Live revenue, check-in and renewal numbers" },
  { icon: ShieldCheck, text: "One place for members, payments and follow-ups" }
];

export default function LoginPage() {
  return (
    <main className="grid min-h-svh gap-6 p-4 sm:p-6 lg:grid-cols-[1.05fr_0.95fr]">
      <section className="sidebar-rail relative hidden flex-col justify-between overflow-hidden rounded-[32px] border border-white/12 p-10 text-sidebar-foreground shadow-[0_40px_100px_-50px_rgba(8,7,19,0.9)] lg:flex">
        <div className="pointer-events-none absolute -top-28 -right-24 size-80 rounded-full bg-[#7c3aed]/35 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 -left-20 size-72 rounded-full bg-[#ec4899]/20 blur-3xl" />
        <div className="pointer-events-none absolute top-1/3 left-1/2 size-56 rounded-full bg-[#22d3ee]/10 blur-3xl" />
        <div className="relative flex items-center gap-3">
          <Image
            src="/brand/brand-icon.png"
            alt=""
            width={512}
            height={512}
            className="size-10 rounded-xl bg-white/10 p-1 backdrop-blur-xl"
            priority
          />
          <div>
            <p className="font-semibold tracking-tight">619 Fitness Studio</p>
            <p className="text-xs text-sidebar-foreground/60">Gym operations</p>
          </div>
        </div>

        <div className="relative max-w-md space-y-6">
          <h1 className="text-4xl font-semibold tracking-[-0.03em]">
            Run the floor, not the paperwork.
          </h1>
          <p className="text-sidebar-foreground/70">
            A clean workspace for the front desk: members, collections and the numbers that matter
            today.
          </p>
          <ul className="space-y-4">
            {highlights.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-sm text-sidebar-foreground/80">
                <span className="flex size-9 items-center justify-center rounded-2xl border border-white/12 bg-white/8 backdrop-blur-xl">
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

      <section className="relative flex items-center justify-center py-8">
        <div className="pointer-events-none absolute inset-x-10 top-1/2 h-72 -translate-y-1/2 rounded-full bg-[linear-gradient(120deg,rgba(124,58,237,0.16),rgba(14,165,233,0.14),rgba(236,72,153,0.12))] blur-3xl" />
        <LoginForm />
      </section>
    </main>
  );
}
