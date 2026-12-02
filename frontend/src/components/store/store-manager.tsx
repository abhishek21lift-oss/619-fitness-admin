"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Pencil, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { useSession } from "@/components/session-provider";
import { ListEmpty, ListRow, ListSection } from "@/components/ios/list-row";
import { PageHeader } from "@/components/ios/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { apiErrorText, apiGet, apiSend } from "@/lib/api";
import { formatINR } from "@/lib/format";
import { can } from "@/lib/permissions";
import type { ProductJson, ProductListResponse, StoreJson, StoreListResponse } from "@/lib/types";

type StoreForm = {
  name: string;
  description: string;
  address: string;
  phone: string;
  email: string;
  active: boolean;
};

type ProductForm = {
  name: string;
  pricePaise: number;
  stock: string;
  image: string;
  active: boolean;
};

function emptyStoreForm(): StoreForm {
  return { name: "", description: "", address: "", phone: "", email: "", active: true };
}

function storeFormFor(row: StoreJson): StoreForm {
  return {
    name: row.name,
    description: row.description ?? "",
    address: row.address ?? "",
    phone: row.phone ?? "",
    email: row.email ?? "",
    active: row.active
  };
}

function emptyProductForm(): ProductForm {
  return { name: "", pricePaise: 0, stock: "0", image: "", active: true };
}

function productFormFor(row: ProductJson): ProductForm {
  return {
    name: row.name,
    pricePaise: row.price_paise,
    stock: String(row.stock),
    image: row.image ?? "",
    active: row.active
  };
}

export function StoreManager({ initialStores }: { initialStores: StoreListResponse }) {
  const { user, csrfToken } = useSession();
  const canWrite = can(user, "store:write");
  const router = useRouter();
  const queryClient = useQueryClient();

  const [selectedId, setSelectedId] = useState<number | null>(initialStores.rows[0]?.id ?? null);
  const [search, setSearch] = useState("");
  const [appliedQ, setAppliedQ] = useState("");

  const [storeOpen, setStoreOpen] = useState(false);
  const [editingStore, setEditingStore] = useState<StoreJson | null>(null);
  const [storeForm, setStoreForm] = useState<StoreForm>(emptyStoreForm);

  const [productOpen, setProductOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ProductJson | null>(null);
  const [productForm, setProductForm] = useState<ProductForm>(emptyProductForm);

  const storesQuery = useQuery({
    queryKey: ["stores", appliedQ],
    queryFn: () =>
      apiGet<StoreListResponse>(`/stores${appliedQ ? `?q=${encodeURIComponent(appliedQ)}` : ""}`),
    initialData: appliedQ === "" ? initialStores : undefined,
    placeholderData: (previous) => previous
  });
  const stores = storesQuery.data?.rows ?? initialStores.rows;
  const selectedStore = stores.find((store) => store.id === selectedId) ?? null;

  const productsQuery = useQuery({
    queryKey: ["store-products", selectedId],
    queryFn: () => apiGet<ProductListResponse>(`/stores/${selectedId}/products`),
    enabled: selectedId != null
  });
  const products = productsQuery.data?.rows ?? [];

  function refresh() {
    queryClient.invalidateQueries({ queryKey: ["stores"] });
    queryClient.invalidateQueries({ queryKey: ["store-products"] });
    router.refresh();
  }

  const saveStore = useMutation({
    mutationFn: () =>
      apiSend<StoreJson>(editingStore ? `/stores/${editingStore.id}` : "/stores", {
        method: editingStore ? "PATCH" : "POST",
        csrfToken,
        body: {
          name: storeForm.name.trim(),
          description: storeForm.description.trim() || null,
          address: storeForm.address.trim() || null,
          phone: storeForm.phone.trim() || null,
          email: storeForm.email.trim() || null,
          active: storeForm.active
        }
      }),
    onSuccess: (store) => {
      toast.success(editingStore ? "Store updated" : "Store created");
      if (!editingStore) setSelectedId(store.id);
      setStoreOpen(false);
      refresh();
    }
  });

  const saveProduct = useMutation({
    mutationFn: () =>
      apiSend<ProductJson>(
        editingProduct
          ? `/stores/${selectedId}/products/${editingProduct.id}`
          : `/stores/${selectedId}/products`,
        {
          method: editingProduct ? "PATCH" : "POST",
          csrfToken,
          body: {
            name: productForm.name.trim(),
            pricePaise: productForm.pricePaise,
            stock: Math.trunc(Number(productForm.stock) || 0),
            image: productForm.image.trim() || null,
            active: productForm.active
          }
        }
      ),
    onSuccess: () => {
      toast.success(editingProduct ? "Product updated" : "Product created");
      setProductOpen(false);
      refresh();
    }
  });

  function openNewStore() {
    setEditingStore(null);
    setStoreForm(emptyStoreForm());
    saveStore.reset();
    setStoreOpen(true);
  }

  function openEditStore(row: StoreJson) {
    setEditingStore(row);
    setStoreForm(storeFormFor(row));
    saveStore.reset();
    setStoreOpen(true);
  }

  function openNewProduct() {
    setEditingProduct(null);
    setProductForm(emptyProductForm());
    saveProduct.reset();
    setProductOpen(true);
  }

  function openEditProduct(row: ProductJson) {
    setEditingProduct(row);
    setProductForm(productFormFor(row));
    saveProduct.reset();
    setProductOpen(true);
  }

  const queryError = storesQuery.error ?? productsQuery.error;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Store"
        subtitle="Stores and products for this branch."
        actions={
          canWrite ? (
            <Button className="h-11" onClick={openNewStore}>
              <Plus />
              New store
            </Button>
          ) : undefined
        }
      />

      {queryError && (
        <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {apiErrorText(queryError)}
        </p>
      )}

      <Card>
        <CardContent className="space-y-4">
          <form
            className="flex flex-wrap items-center gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              setAppliedQ(search.trim());
            }}
          >
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search stores"
              aria-label="Search stores"
              className="ios-search min-w-0 flex-1 text-base sm:max-w-sm"
              maxLength={100}
            />
            <Button type="submit" variant="outline" className="h-11">
              Search
            </Button>
          </form>

          <div className="hidden md:block">
            <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Code</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Phone</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className={storesQuery.isFetching ? "opacity-60 transition-opacity" : undefined}>
              {stores.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="h-24 text-center text-sm text-muted-foreground">
                    No stores yet.
                  </TableCell>
                </TableRow>
              ) : (
                stores.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="font-mono text-xs">{row.code}</TableCell>
                    <TableCell className="font-medium">{row.name}</TableCell>
                    <TableCell>{row.phone ?? "—"}</TableCell>
                    <TableCell>
                      <Badge variant={row.active ? "default" : "secondary"} className="capitalize">
                        {row.active ? "Active" : "Inactive"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button
                          variant={row.id === selectedId ? "default" : "outline"}
                          size="sm"
                          onClick={() => setSelectedId(row.id)}
                        >
                          Select
                        </Button>
                        {canWrite && (
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Edit store ${row.name}`}
                            onClick={() => openEditStore(row)}
                          >
                            <Pencil />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
          </div>

          <div className="md:hidden">
            <ListSection>
              {stores.length === 0 && <ListEmpty>No stores yet.</ListEmpty>}
              {stores.map((row) => (
                <ListRow
                  key={row.id}
                  onClick={() => setSelectedId(row.id)}
                  leading={
                    <span className="flex size-5 shrink-0 items-center justify-center">
                      {row.id === selectedId && (
                        <Check aria-hidden className="size-5 text-[var(--ios-tint)]" />
                      )}
                    </span>
                  }
                  title={row.name}
                  subtitle={`${row.code} · ${row.phone ?? "No phone"}`}
                  trailing={
                    <>
                      <Badge
                        variant={row.active ? "default" : "secondary"}
                        className="capitalize"
                      >
                        {row.active ? "Active" : "Inactive"}
                      </Badge>
                      {canWrite && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-11"
                          aria-label={`Edit store ${row.name}`}
                          onClick={(event) => {
                            event.stopPropagation();
                            openEditStore(row);
                          }}
                        >
                          <Pencil />
                        </Button>
                      )}
                    </>
                  }
                />
              ))}
            </ListSection>
          </div>
        </CardContent>
      </Card>

      {selectedStore && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-3">
            <CardTitle className="min-w-0 truncate">Products — {selectedStore.name}</CardTitle>
            {canWrite && (
              <Button variant="outline" className="h-11 shrink-0 md:h-8" onClick={openNewProduct}>
                <Plus />
                New product
              </Button>
            )}
          </CardHeader>
          <CardContent>
            <div className="hidden md:block">
              <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Price</TableHead>
                  <TableHead>Stock</TableHead>
                  <TableHead>Status</TableHead>
                  {canWrite && <TableHead className="text-right">Actions</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody
                className={productsQuery.isFetching ? "opacity-60 transition-opacity" : undefined}
              >
                {products.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={canWrite ? 5 : 4}
                      className="h-24 text-center text-sm text-muted-foreground"
                    >
                      No products yet.
                    </TableCell>
                  </TableRow>
                ) : (
                  products.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell className="font-medium">{row.name}</TableCell>
                      <TableCell>{formatINR(row.price_paise)}</TableCell>
                      <TableCell>{row.stock}</TableCell>
                      <TableCell>
                        <Badge variant={row.active ? "default" : "secondary"} className="capitalize">
                          {row.active ? "Active" : "Inactive"}
                        </Badge>
                      </TableCell>
                      {canWrite && (
                        <TableCell className="text-right">
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Edit product ${row.name}`}
                            onClick={() => openEditProduct(row)}
                          >
                            <Pencil />
                          </Button>
                        </TableCell>
                      )}
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
            </div>

            <div className="md:hidden">
              <ListSection>
                {products.length === 0 && <ListEmpty>No products yet.</ListEmpty>}
                {products.map((row) => (
                  <ListRow
                    key={row.id}
                    title={row.name}
                    subtitle={`${formatINR(row.price_paise)} · ${row.stock} in stock`}
                    trailing={
                      <>
                        <Badge
                          variant={row.active ? "default" : "secondary"}
                          className="capitalize"
                        >
                          {row.active ? "Active" : "Inactive"}
                        </Badge>
                        {canWrite && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="size-11"
                            aria-label={`Edit product ${row.name}`}
                            onClick={() => openEditProduct(row)}
                          >
                            <Pencil />
                          </Button>
                        )}
                      </>
                    }
                  />
                ))}
              </ListSection>
            </div>
          </CardContent>
        </Card>
      )}

      <Dialog open={storeOpen} onOpenChange={setStoreOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingStore ? "Edit store" : "New store"}</DialogTitle>
            <DialogDescription>
              {editingStore ? "Update this store." : "Add a store to this branch."}
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              saveStore.mutate();
            }}
          >
            <div className="space-y-2">
              <Label htmlFor="store-name">Name</Label>
              <Input
                id="store-name"
                value={storeForm.name}
                onChange={(event) =>
                  setStoreForm((current) => ({ ...current, name: event.target.value }))
                }
                required
                maxLength={160}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="store-description">Description</Label>
              <Textarea
                id="store-description"
                value={storeForm.description}
                onChange={(event) =>
                  setStoreForm((current) => ({ ...current, description: event.target.value }))
                }
                rows={2}
                maxLength={500}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="store-address">Address</Label>
              <Textarea
                id="store-address"
                value={storeForm.address}
                onChange={(event) =>
                  setStoreForm((current) => ({ ...current, address: event.target.value }))
                }
                rows={2}
                maxLength={500}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="store-phone">Phone</Label>
                <Input
                  id="store-phone"
                  value={storeForm.phone}
                  onChange={(event) =>
                    setStoreForm((current) => ({ ...current, phone: event.target.value }))
                  }
                  maxLength={30}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="store-email">Email</Label>
                <Input
                  id="store-email"
                  type="email"
                  value={storeForm.email}
                  onChange={(event) =>
                    setStoreForm((current) => ({ ...current, email: event.target.value }))
                  }
                  maxLength={160}
                />
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="size-4 accent-primary"
                checked={storeForm.active}
                onChange={(event) =>
                  setStoreForm((current) => ({ ...current, active: event.target.checked }))
                }
              />
              Active
            </label>
            {saveStore.error && (
              <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {apiErrorText(saveStore.error)}
              </p>
            )}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setStoreOpen(false)}
                disabled={saveStore.isPending}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={saveStore.isPending}>
                {saveStore.isPending ? "Saving…" : "Save"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={productOpen} onOpenChange={setProductOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingProduct ? "Edit product" : "New product"}</DialogTitle>
            <DialogDescription>
              {editingProduct ? "Update this product." : `Add a product to ${selectedStore?.name ?? "this store"}.`}
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              saveProduct.mutate();
            }}
          >
            <div className="space-y-2">
              <Label htmlFor="product-name">Name</Label>
              <Input
                id="product-name"
                value={productForm.name}
                onChange={(event) =>
                  setProductForm((current) => ({ ...current, name: event.target.value }))
                }
                required
                maxLength={160}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="product-price">Price</Label>
                <MoneyInput
                  id="product-price"
                  value={productForm.pricePaise}
                  onChange={(paise) =>
                    setProductForm((current) => ({ ...current, pricePaise: paise }))
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="product-stock">Stock</Label>
                <Input
                  id="product-stock"
                  type="number"
                  min={0}
                  step={1}
                  value={productForm.stock}
                  onChange={(event) =>
                    setProductForm((current) => ({ ...current, stock: event.target.value }))
                  }
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="product-image">Image URL</Label>
              <Input
                id="product-image"
                value={productForm.image}
                onChange={(event) =>
                  setProductForm((current) => ({ ...current, image: event.target.value }))
                }
                maxLength={500}
              />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="size-4 accent-primary"
                checked={productForm.active}
                onChange={(event) =>
                  setProductForm((current) => ({ ...current, active: event.target.checked }))
                }
              />
              Active
            </label>
            {saveProduct.error && (
              <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {apiErrorText(saveProduct.error)}
              </p>
            )}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setProductOpen(false)}
                disabled={saveProduct.isPending}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={saveProduct.isPending}>
                {saveProduct.isPending ? "Saving…" : "Save"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
