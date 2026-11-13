"use client";

import { useState } from "react";
import { toast } from "sonner";
import { useSession } from "@/components/session-provider";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { apiErrorText, apiSend } from "@/lib/api";
import type { AiDraftKind } from "@/lib/types";

const kinds: Array<{ value: AiDraftKind; label: string }> = [
  { value: "renewal", label: "Renewal" },
  { value: "winback", label: "Win-back" },
  { value: "payment", label: "Payment reminder" }
];

export function AiDraftDialog({
  member,
  defaultKind,
  onClose
}: {
  member: { id: number; name: string } | null;
  defaultKind: AiDraftKind;
  onClose: () => void;
}) {
  const { csrfToken } = useSession();
  const [kind, setKind] = useState<AiDraftKind>(defaultKind);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function generate() {
    if (!member) return;
    setLoading(true);
    setError(null);
    try {
      const result = await apiSend<{ text: string }>("/ai/draft-message", {
        body: { clientId: member.id, kind },
        csrfToken
      });
      setText(result.text);
    } catch (err) {
      setError(apiErrorText(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog
      open={member !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Draft message</DialogTitle>
          <DialogDescription>{member?.name}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="ai-draft-kind">Message type</Label>
            <Select value={kind} onValueChange={(value) => setKind(value as AiDraftKind)}>
              <SelectTrigger id="ai-draft-kind" className="w-full" disabled={loading}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {kinds.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ai-draft-text">Message</Label>
            <Textarea
              id="ai-draft-text"
              rows={6}
              value={text}
              onChange={(event) => setText(event.target.value)}
            />
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() =>
              void navigator.clipboard
                .writeText(text)
                .then(() => toast.success("Copied"))
                .catch(() => toast.error("Copy failed"))
            }
            disabled={!text}
          >
            Copy
          </Button>
          <Button onClick={() => void generate()} disabled={loading}>
            {loading ? "Generating…" : "Generate"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
