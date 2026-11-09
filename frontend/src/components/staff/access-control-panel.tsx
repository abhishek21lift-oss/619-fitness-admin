"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ShieldCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { useSession } from "@/components/session-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@/components/ui/table";
import { apiGet, apiSend } from "@/lib/api";
import type { AccessControlResponse, AccessControlRow } from "@/lib/types";

function matches(granted: string, permission: string): boolean {
  if (granted === "*" || granted === permission) return true;
  return granted.endsWith(":*") && permission.startsWith(granted.slice(0, -1));
}

function roleLabel(role: string) {
  return role.replace("_", " ");
}

function groupedPermissions(permissions: string[]) {
  const groups = new Map<string, string[]>();
  for (const permission of permissions) {
    const resource = permission.split(":")[0];
    groups.set(resource, [...(groups.get(resource) ?? []), permission]);
  }
  return [...groups.entries()];
}

function AccessEditor({
  row,
  roles,
  permissions,
  onSaved
}: {
  row: AccessControlRow;
  roles: string[];
  permissions: string[];
  onSaved: () => void;
}) {
  const { user, csrfToken } = useSession();
  const [role, setRole] = useState(row.role);
  const [extras, setExtras] = useState(() => new Set(row.extra_permissions));
  const readOnly = row.role === "owner" || row.id === user.id;

  const save = useMutation({
    mutationFn: () =>
      apiSend(`/staff/${row.id}/access`, {
        method: "PATCH",
        csrfToken,
        body: { role, permissions: [...extras] }
      }),
    onSuccess: () => {
      toast.success("Access updated");
      onSaved();
    }
  });

  function toggle(permission: string) {
    setExtras((current) => {
      const next = new Set(current);
      if (next.has(permission)) next.delete(permission);
      else next.add(permission);
      return next;
    });
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              {row.name}
              <Badge variant="secondary" className="capitalize">
                {roleLabel(row.role)}
              </Badge>
            </CardTitle>
            <CardDescription>
              {readOnly
                ? "This account is read-only here."
                : "Role defaults stay on; extras are added on top."}
            </CardDescription>
          </div>
          <div className="w-full space-y-1 sm:w-48">
            <Select value={role} onValueChange={setRole} disabled={readOnly}>
              <SelectTrigger aria-label="Role">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {roles.map((option) => (
                  <SelectItem key={option} value={option}>
                    {roleLabel(option)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {groupedPermissions(permissions).map(([resource, entries]) => (
            <div key={resource} className="rounded-lg border p-3">
              <p className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                {resource.replace("-", " ")}
              </p>
              <div className="space-y-1.5">
                {entries.map((permission) => {
                  const isDefault = row.default_permissions.some((granted) =>
                    matches(granted, permission)
                  );
                  const checked = isDefault || extras.has(permission);
                  return (
                    <label key={permission} className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        className="size-4"
                        checked={checked}
                        disabled={isDefault || readOnly}
                        onChange={() => toggle(permission)}
                      />
                      <span className={isDefault ? "text-muted-foreground" : undefined}>
                        {permission.split(":")[1]}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {save.error && (
          <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {save.error.message}
          </p>
        )}

        {!readOnly && (
          <div className="flex justify-end">
            <Button onClick={() => save.mutate()} disabled={save.isPending}>
              <ShieldCheck />
              {save.isPending ? "Saving…" : "Save access"}
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function AccessControlPanel({ initialData }: { initialData: AccessControlResponse }) {
  const { user } = useSession();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState<number | null>(
    initialData.rows[0]?.id ?? null
  );

  const query = useQuery({
    queryKey: ["staff", "access"],
    queryFn: () => apiGet<AccessControlResponse>("/staff/access-control"),
    initialData
  });

  const data = query.data ?? initialData;
  const selected = data.rows.find((row) => row.id === selectedId) ?? data.rows[0] ?? null;

  function refresh() {
    queryClient.invalidateQueries({ queryKey: ["staff", "access"] });
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Access control</h1>
        <p className="text-sm text-muted-foreground">
          Owner only. Set a role and add extra permissions.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Staff accounts</CardTitle>
          <CardDescription>Signed in as {user.name}.</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Extra permissions</TableHead>
                <TableHead className="text-right">Manage</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.rows.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="font-medium">{row.name}</TableCell>
                  <TableCell className="capitalize">{roleLabel(row.role)}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {row.extra_permissions.length > 0 ? row.extra_permissions.join(", ") : "—"}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      variant={row.id === selected?.id ? "default" : "outline"}
                      size="sm"
                      onClick={() => setSelectedId(row.id)}
                    >
                      {row.id === selected?.id ? "Selected" : "Manage"}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {selected && (
        <AccessEditor
          key={selected.id}
          row={selected}
          roles={data.roles}
          permissions={data.permissions}
          onSaved={refresh}
        />
      )}
    </div>
  );
}
