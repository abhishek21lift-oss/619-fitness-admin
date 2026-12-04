"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiError, apiGet, apiSend } from "@/lib/api";
import { clearBranchCookie } from "@/lib/branch-cookie";
import type { MeResponse, User } from "@/lib/types";

const loginSchema = z.object({
  email: z.email("Enter a valid email address"),
  password: z.string().min(1, "Enter your password")
});

type LoginValues = z.infer<typeof loginSchema>;

export function LoginForm() {
  const router = useRouter();
  const meQuery = useQuery({
    queryKey: ["me"],
    queryFn: () => apiGet<MeResponse>("/auth/me")
  });

  const form = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" }
  });

  const login = useMutation({
    mutationFn: (values: LoginValues) => {
      const csrfToken = meQuery.data?.csrfToken;
      if (!csrfToken) throw new Error("Session is still loading. Please try again.");
      return apiSend<{ user: User; csrfToken: string }>("/auth/login", {
        body: values,
        csrfToken
      });
    },
    onSuccess: () => {
      clearBranchCookie();
      toast.success("Welcome back");
      router.replace("/dashboard");
      router.refresh();
    }
  });

  useEffect(() => {
    if (meQuery.data?.user) router.replace("/dashboard");
  }, [meQuery.data, router]);

  const errorMessage =
    login.error instanceof ApiError
      ? login.error.message
      : login.error
        ? login.error.message
        : null;

  return (
    <Card className="relative w-full max-w-md rounded-[28px]">
      <CardHeader className="space-y-2">
        <Image
          src="/brand/brand-icon.png"
          alt=""
          width={512}
          height={512}
          className="size-11 rounded-2xl shadow-[0_10px_24px_-14px_rgba(23,22,42,0.6)]"
          priority
        />
        <CardTitle className="text-[1.75rem] tracking-[-0.03em]">Welcome back</CardTitle>
        <CardDescription>Use your staff account to manage the gym.</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="space-y-5"
          onSubmit={form.handleSubmit((values) => login.mutate(values))}
          noValidate
        >
          <div className="space-y-2">
            <Label htmlFor="email" className="text-[13px]">
              Email
            </Label>
            <Input
              id="email"
              type="email"
              autoComplete="username"
              placeholder="you@example.com"
              aria-invalid={Boolean(form.formState.errors.email)}
              className="h-[52px] text-base"
              {...form.register("email")}
            />
            {form.formState.errors.email && (
              <p className="text-sm text-destructive">{form.formState.errors.email.message}</p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="password" className="text-[13px]">
              Password
            </Label>
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              placeholder="••••••••"
              aria-invalid={Boolean(form.formState.errors.password)}
              className="h-[52px] text-base"
              {...form.register("password")}
            />
            {form.formState.errors.password && (
              <p className="text-sm text-destructive">{form.formState.errors.password.message}</p>
            )}
          </div>

          {errorMessage && (
            <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {errorMessage}
            </p>
          )}

          <Button
            type="submit"
            size="lg"
            className="h-12 w-full rounded-2xl text-base"
            disabled={login.isPending || meQuery.isLoading}
          >
            {login.isPending ? "Signing in…" : "Sign in"}
            {!login.isPending && <ArrowRight data-icon="inline-end" />}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
