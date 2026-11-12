"use client";

import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@/components/ui/table";
import { useSession } from "@/components/session-provider";
import { apiDownload, apiSend, apiUpload } from "@/lib/api";
import { formatDate } from "@/lib/format";
import type { DocumentRow } from "@/lib/types";

export function DocumentsCard({
  memberId,
  rows
}: {
  memberId: number;
  rows: DocumentRow[];
}) {
  const { csrfToken } = useSession();
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);

  const upload = useMutation({
    mutationFn: (selected: File) =>
      apiUpload<{ document: DocumentRow }>(`/members/${memberId}/documents`, {
        file: selected,
        csrfToken
      }),
    onSuccess: () => {
      toast.success("Document uploaded");
      setFile(null);
      if (inputRef.current) inputRef.current.value = "";
      router.refresh();
    }
  });

  const download = useMutation({
    mutationFn: (document: DocumentRow) =>
      apiDownload(`/members/${memberId}/documents/${document.id}/download`, document.name),
    onError: (error) => toast.error(error.message)
  });

  const remove = useMutation({
    mutationFn: (documentId: number) =>
      apiSend<void>(`/members/${memberId}/documents/${documentId}`, {
        method: "DELETE",
        csrfToken
      }),
    onSuccess: () => {
      toast.success("Document removed");
      router.refresh();
    }
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Documents</CardTitle>
        <CardDescription>JPG, PNG, WebP or PDF up to 5 MB.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <form
          className="flex flex-col gap-3 sm:flex-row sm:items-center"
          onSubmit={(event) => {
            event.preventDefault();
            if (file) upload.mutate(file);
          }}
        >
          <Input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,application/pdf"
            aria-label="Document file"
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
          />
          <Button type="submit" size="sm" disabled={!file || upload.isPending}>
            {upload.isPending ? "Uploading…" : "Upload"}
          </Button>
        </form>

        {(upload.error || remove.error) && (
          <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {(upload.error ?? remove.error)?.message}
          </p>
        )}

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Uploaded</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={3} className="h-16 text-center text-sm text-muted-foreground">
                  No documents on file.
                </TableCell>
              </TableRow>
            )}
            {rows.map((document) => (
              <TableRow key={document.id}>
                <TableCell className="font-medium">{document.name}</TableCell>
                <TableCell className="text-muted-foreground">
                  {formatDate(document.created_at)}
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex justify-end gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={download.isPending}
                      onClick={() => download.mutate(document)}
                    >
                      Download
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={remove.isPending}
                      onClick={() => {
                        if (window.confirm(`Remove ${document.name}?`)) {
                          remove.mutate(document.id);
                        }
                      }}
                    >
                      Delete
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
