"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { useSession } from "@/components/session-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MoneyInput } from "@/components/ui/money-input";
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
import { apiErrorText, apiGet, apiSend } from "@/lib/api";
import { formatINR } from "@/lib/format";
import { can } from "@/lib/permissions";
import type {
  WalletActivityJson,
  WalletActivityListResponse,
  WalletCategoryJson,
  WalletCategoryListResponse
} from "@/lib/types";

type CategoryForm = {
  name: string;
  active: boolean;
};

type ActivityForm = {
  categoryId: string;
  name: string;
  pricePaise: number;
  sessions: string;
  active: boolean;
};

function emptyCategoryForm(): CategoryForm {
  return { name: "", active: true };
}

function emptyActivityForm(): ActivityForm {
  return { categoryId: "", name: "", pricePaise: 0, sessions: "", active: true };
}

function categoryFormFor(row: WalletCategoryJson): CategoryForm {
  return { name: row.name, active: row.active };
}

function activityFormFor(row: WalletActivityJson): ActivityForm {
  return {
    categoryId: String(row.category_id),
    name: row.name,
    pricePaise: row.price_paise,
    sessions: row.sessions === null ? "" : String(row.sessions),
    active: row.active
  };
}

// The API answers 409 CATEGORY_IN_USE / ACTIVITY_IN_USE when a row still has children.
function isInUseError(error: unknown): boolean {
  const code = (error as { code?: string }).code;
  return code === "CATEGORY_IN_USE" || code === "ACTIVITY_IN_USE";
}

function deleteErrorText(error: unknown): string {
  const message = apiErrorText(error);
  if (!isInUseError(error)) return message;
  // The API message already says "Deactivate it instead." for these codes.
  return message.toLowerCase().includes("deactivate")
    ? message
    : `${message} Deactivate it instead of deleting it.`;
}

export function WalletCatalog({
  initialCategories,
  initialActivities
}: {
  initialCategories: WalletCategoryListResponse;
  initialActivities: WalletActivityListResponse;
}) {
  const { user, csrfToken } = useSession();
  const canWrite = can(user, "wallet:write");
  const router = useRouter();
  const queryClient = useQueryClient();

  const [categoryOpen, setCategoryOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<WalletCategoryJson | null>(null);
  const [deletingCategory, setDeletingCategory] = useState<WalletCategoryJson | null>(null);
  const [categoryForm, setCategoryForm] = useState<CategoryForm>(emptyCategoryForm);

  const [activityOpen, setActivityOpen] = useState(false);
  const [editingActivity, setEditingActivity] = useState<WalletActivityJson | null>(null);
  const [deletingActivity, setDeletingActivity] = useState<WalletActivityJson | null>(null);
  const [activityForm, setActivityForm] = useState<ActivityForm>(emptyActivityForm);

  const categoriesQuery = useQuery({
    queryKey: ["wallet", "categories"],
    queryFn: () => apiGet<WalletCategoryListResponse>("/wallet/categories"),
    initialData: initialCategories
  });

  const activitiesQuery = useQuery({
    queryKey: ["wallet", "activities"],
    queryFn: () => apiGet<WalletActivityListResponse>("/wallet/activities"),
    initialData: initialActivities
  });

  const categories = categoriesQuery.data?.rows ?? initialCategories.rows;
  const activities = activitiesQuery.data?.rows ?? initialActivities.rows;

  function refresh() {
    queryClient.invalidateQueries({ queryKey: ["wallet", "categories"] });
    queryClient.invalidateQueries({ queryKey: ["wallet", "activities"] });
    router.refresh();
  }

  const saveCategory = useMutation({
    mutationFn: () =>
      apiSend<WalletCategoryJson>(
        editingCategory ? `/wallet/categories/${editingCategory.id}` : "/wallet/categories",
        {
          method: editingCategory ? "PATCH" : "POST",
          csrfToken,
          body: { name: categoryForm.name.trim(), active: categoryForm.active }
        }
      ),
    onSuccess: () => {
      toast.success(editingCategory ? "Category updated" : "Category created");
      setCategoryOpen(false);
      refresh();
    }
  });

  const removeCategory = useMutation({
    mutationFn: () =>
      apiSend<{ deleted: boolean }>(`/wallet/categories/${deletingCategory?.id}`, {
        method: "DELETE",
        csrfToken
      }),
    onSuccess: () => {
      toast.success("Category deleted");
      setDeletingCategory(null);
      refresh();
    }
  });

  const saveActivity = useMutation({
    mutationFn: () =>
      apiSend<WalletActivityJson>(
        editingActivity ? `/wallet/activities/${editingActivity.id}` : "/wallet/activities",
        {
          method: editingActivity ? "PATCH" : "POST",
          csrfToken,
          body: {
            categoryId: Number(activityForm.categoryId),
            name: activityForm.name.trim(),
            pricePaise: activityForm.pricePaise,
            sessions:
              activityForm.sessions.trim() === ""
                ? null
                : Math.trunc(Number(activityForm.sessions)),
            active: activityForm.active
          }
        }
      ),
    onSuccess: () => {
      toast.success(editingActivity ? "Activity updated" : "Activity created");
      setActivityOpen(false);
      refresh();
    }
  });

  const removeActivity = useMutation({
    mutationFn: () =>
      apiSend<{ deleted: boolean }>(`/wallet/activities/${deletingActivity?.id}`, {
        method: "DELETE",
        csrfToken
      }),
    onSuccess: () => {
      toast.success("Activity deleted");
      setDeletingActivity(null);
      refresh();
    }
  });

  const queryError = categoriesQuery.error ?? activitiesQuery.error;

  function openNewCategory() {
    setEditingCategory(null);
    setCategoryForm(emptyCategoryForm());
    saveCategory.reset();
    setCategoryOpen(true);
  }

  function openEditCategory(row: WalletCategoryJson) {
    setEditingCategory(row);
    setCategoryForm(categoryFormFor(row));
    saveCategory.reset();
    setCategoryOpen(true);
  }

  function openNewActivity() {
    setEditingActivity(null);
    setActivityForm(emptyActivityForm());
    saveActivity.reset();
    setActivityOpen(true);
  }

  function openEditActivity(row: WalletActivityJson) {
    setEditingActivity(row);
    setActivityForm(activityFormFor(row));
    saveActivity.reset();
    setActivityOpen(true);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Wallet</h1>
          <p className="text-sm text-muted-foreground">
            Categories, activities and prices for this branch.
          </p>
        </div>
        {canWrite && (
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" onClick={openNewCategory}>
              <Plus />
              New category
            </Button>
            <Button onClick={openNewActivity}>
              <Plus />
              New activity
            </Button>
          </div>
        )}
      </div>

      {queryError && (
        <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {apiErrorText(queryError)}
        </p>
      )}

      <Card>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Active</TableHead>
                {canWrite && <TableHead className="text-right">Actions</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody
              className={categoriesQuery.isFetching ? "opacity-60 transition-opacity" : undefined}
            >
              {categories.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={canWrite ? 3 : 2}
                    className="h-24 text-center text-sm text-muted-foreground"
                  >
                    No categories yet.
                  </TableCell>
                </TableRow>
              ) : (
                categories.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="font-medium">{row.name}</TableCell>
                    <TableCell>
                      <Badge variant={row.active ? "default" : "secondary"} className="capitalize">
                        {row.active ? "Active" : "Inactive"}
                      </Badge>
                    </TableCell>
                    {canWrite && (
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Edit category ${row.name}`}
                            onClick={() => openEditCategory(row)}
                          >
                            <Pencil />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Delete category ${row.name}`}
                            onClick={() => {
                              removeCategory.reset();
                              setDeletingCategory(row);
                            }}
                          >
                            <Trash2 />
                          </Button>
                        </div>
                      </TableCell>
                    )}
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Price</TableHead>
                <TableHead>Sessions</TableHead>
                <TableHead>Active</TableHead>
                {canWrite && <TableHead className="text-right">Actions</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody
              className={activitiesQuery.isFetching ? "opacity-60 transition-opacity" : undefined}
            >
              {activities.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={canWrite ? 6 : 5}
                    className="h-24 text-center text-sm text-muted-foreground"
                  >
                    No activities yet.
                  </TableCell>
                </TableRow>
              ) : (
                activities.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="font-medium">{row.name}</TableCell>
                    <TableCell className="text-muted-foreground">{row.category_name}</TableCell>
                    <TableCell>{formatINR(row.price_paise)}</TableCell>
                    <TableCell>{row.sessions === null ? "—" : row.sessions}</TableCell>
                    <TableCell>
                      <Badge variant={row.active ? "default" : "secondary"} className="capitalize">
                        {row.active ? "Active" : "Inactive"}
                      </Badge>
                    </TableCell>
                    {canWrite && (
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Edit activity ${row.name}`}
                            onClick={() => openEditActivity(row)}
                          >
                            <Pencil />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Delete activity ${row.name}`}
                            onClick={() => {
                              removeActivity.reset();
                              setDeletingActivity(row);
                            }}
                          >
                            <Trash2 />
                          </Button>
                        </div>
                      </TableCell>
                    )}
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={categoryOpen} onOpenChange={setCategoryOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editingCategory ? "Edit category" : "New category"}
            </DialogTitle>
            <DialogDescription>
              {editingCategory
                ? "Update this category."
                : "Add a category to this branch."}
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              saveCategory.mutate();
            }}
          >
            <div className="space-y-2">
              <Label htmlFor="wallet-category-name">Name</Label>
              <Input
                id="wallet-category-name"
                value={categoryForm.name}
                onChange={(event) =>
                  setCategoryForm((current) => ({ ...current, name: event.target.value }))
                }
                required
                maxLength={120}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="wallet-category-active">Status</Label>
              <Select
                value={categoryForm.active ? "active" : "inactive"}
                onValueChange={(value) =>
                  setCategoryForm((current) => ({ ...current, active: value === "active" }))
                }
              >
                <SelectTrigger
                  id="wallet-category-active"
                  aria-label="Status"
                  className="w-full"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="inactive">Inactive</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {saveCategory.error && (
              <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {apiErrorText(saveCategory.error)}
              </p>
            )}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCategoryOpen(false)}
                disabled={saveCategory.isPending}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={saveCategory.isPending}>
                {saveCategory.isPending ? "Saving…" : "Save"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={deletingCategory !== null}
        onOpenChange={(next) => !next && setDeletingCategory(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete category?</DialogTitle>
            <DialogDescription>
              {deletingCategory
                ? `${deletingCategory.name} will be removed. This cannot be undone.`
                : "This cannot be undone."}
            </DialogDescription>
          </DialogHeader>
          {removeCategory.error && (
            <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {deleteErrorText(removeCategory.error)}
            </p>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeletingCategory(null)}
              disabled={removeCategory.isPending}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => removeCategory.mutate()}
              disabled={removeCategory.isPending}
            >
              {removeCategory.isPending ? "Deleting…" : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={activityOpen} onOpenChange={setActivityOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editingActivity ? "Edit activity" : "New activity"}
            </DialogTitle>
            <DialogDescription>
              {editingActivity
                ? "Update this activity."
                : "Add an activity to this branch."}
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              if (activityForm.categoryId === "") return;
              saveActivity.mutate();
            }}
          >
            <div className="space-y-2">
              <Label htmlFor="wallet-activity-category">Category</Label>
              <Select
                value={activityForm.categoryId}
                onValueChange={(value) =>
                  setActivityForm((current) => ({ ...current, categoryId: value }))
                }
                disabled={categories.length === 0}
              >
                <SelectTrigger
                  id="wallet-activity-category"
                  aria-label="Category"
                  className="w-full"
                >
                  <SelectValue placeholder="Choose a category" />
                </SelectTrigger>
                <SelectContent>
                  {categories.map((category) => (
                    <SelectItem key={category.id} value={String(category.id)}>
                      {category.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {categories.length === 0 && (
                <p className="text-xs text-muted-foreground">
                  Add a category first.
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="wallet-activity-name">Name</Label>
              <Input
                id="wallet-activity-name"
                value={activityForm.name}
                onChange={(event) =>
                  setActivityForm((current) => ({ ...current, name: event.target.value }))
                }
                required
                maxLength={160}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="wallet-activity-price">Price</Label>
                <MoneyInput
                  id="wallet-activity-price"
                  value={activityForm.pricePaise}
                  onChange={(paise) =>
                    setActivityForm((current) => ({ ...current, pricePaise: paise }))
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="wallet-activity-sessions">Sessions</Label>
                <Input
                  id="wallet-activity-sessions"
                  type="number"
                  min={0}
                  step={1}
                  value={activityForm.sessions}
                  onChange={(event) =>
                    setActivityForm((current) => ({
                      ...current,
                      sessions: event.target.value
                    }))
                  }
                  placeholder="—"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="wallet-activity-active">Status</Label>
              <Select
                value={activityForm.active ? "active" : "inactive"}
                onValueChange={(value) =>
                  setActivityForm((current) => ({ ...current, active: value === "active" }))
                }
              >
                <SelectTrigger
                  id="wallet-activity-active"
                  aria-label="Status"
                  className="w-full"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="inactive">Inactive</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {saveActivity.error && (
              <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {apiErrorText(saveActivity.error)}
              </p>
            )}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setActivityOpen(false)}
                disabled={saveActivity.isPending}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={saveActivity.isPending || activityForm.categoryId === ""}
              >
                {saveActivity.isPending ? "Saving…" : "Save"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={deletingActivity !== null}
        onOpenChange={(next) => !next && setDeletingActivity(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete activity?</DialogTitle>
            <DialogDescription>
              {deletingActivity
                ? `${deletingActivity.name} will be removed. This cannot be undone.`
                : "This cannot be undone."}
            </DialogDescription>
          </DialogHeader>
          {removeActivity.error && (
            <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {deleteErrorText(removeActivity.error)}
            </p>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeletingActivity(null)}
              disabled={removeActivity.isPending}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => removeActivity.mutate()}
              disabled={removeActivity.isPending}
            >
              {removeActivity.isPending ? "Deleting…" : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
