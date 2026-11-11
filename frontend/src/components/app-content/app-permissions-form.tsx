"use client";

import { useMutation } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { useSession } from "@/components/session-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import { apiSend } from "@/lib/api";
import { can } from "@/lib/permissions";
import type { AppPermissionsResponse } from "@/lib/types";

const foodTypes = ["All", "Vegetarian", "Non-Vegetarian"];

export function AppPermissionsForm({ initialData }: { initialData: AppPermissionsResponse }) {
  const { user, csrfToken } = useSession();
  const canWrite = can(user, "app-content:write");
  const router = useRouter();
  const [values, setValues] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(initialData.rows.map((row) => [row.key, row.value]))
  );
  const [foodType, setFoodType] = useState(initialData.food_type);
  const [trainerPrefix, setTrainerPrefix] = useState(initialData.trainer_prefix);
  const [customerPrefix, setCustomerPrefix] = useState(initialData.customer_prefix);

  const save = useMutation({
    mutationFn: () =>
      apiSend<AppPermissionsResponse>("/app-content/permissions", {
        method: "PATCH",
        csrfToken,
        body: {
          values,
          food_type: foodType,
          trainer_prefix: trainerPrefix,
          customer_prefix: customerPrefix
        }
      }),
    onSuccess: (result) => {
      toast.success("App permissions saved");
      setValues(Object.fromEntries(result.rows.map((row) => [row.key, row.value])));
      setFoodType(result.food_type);
      setTrainerPrefix(result.trainer_prefix);
      setCustomerPrefix(result.customer_prefix);
      router.refresh();
    }
  });

  return (
    <div className="space-y-6">
      <Link
        href="/app-content"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        Back to app content
      </Link>

      <div>
        <h1 className="text-2xl font-semibold tracking-tight">App permissions</h1>
        <p className="text-sm text-muted-foreground">
          Turn member-app features on or off for this branch.
        </p>
      </div>

      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          save.mutate();
        }}
      >
        <Card>
          <CardHeader>
            <CardTitle>Features</CardTitle>
            <CardDescription>Changes apply to every member of this branch.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {initialData.rows.map((row) => (
                <label
                  key={row.key}
                  className="flex items-center gap-3 rounded-lg border px-3 py-2 text-sm"
                >
                  <input
                    type="checkbox"
                    className="size-4 accent-primary"
                    checked={values[row.key] ?? false}
                    disabled={!canWrite}
                    onChange={(event) =>
                      setValues((current) => ({ ...current, [row.key]: event.target.checked }))
                    }
                  />
                  {row.label}
                </label>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Preferences</CardTitle>
            <CardDescription>Food type and the prefixes used in the member app.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-2">
              <Label htmlFor="app-food-type">Food type</Label>
              <Select value={foodType} onValueChange={setFoodType} disabled={!canWrite}>
                <SelectTrigger id="app-food-type" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {foodTypes.map((foodType) => (
                    <SelectItem key={foodType} value={foodType}>
                      {foodType}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="app-trainer-prefix">Trainer prefix</Label>
              <Input
                id="app-trainer-prefix"
                value={trainerPrefix}
                onChange={(event) => setTrainerPrefix(event.target.value)}
                maxLength={40}
                disabled={!canWrite}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="app-customer-prefix">Customer prefix</Label>
              <Input
                id="app-customer-prefix"
                value={customerPrefix}
                onChange={(event) => setCustomerPrefix(event.target.value)}
                maxLength={40}
                disabled={!canWrite}
              />
            </div>
          </CardContent>
        </Card>

        {save.error && (
          <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {save.error.message}
          </p>
        )}

        <Button type="submit" disabled={!canWrite || save.isPending}>
          {save.isPending ? "Saving…" : "Save permissions"}
        </Button>
      </form>
    </div>
  );
}
