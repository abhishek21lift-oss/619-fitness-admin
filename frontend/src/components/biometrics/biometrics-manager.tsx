"use client";

import { useMutation } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { useSession } from "@/components/session-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
import { apiErrorText, apiSend } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { can } from "@/lib/permissions";
import type {
  BiometricBasicSettings,
  BiometricDeviceJson,
  BiometricExtendedSettings,
  BiometricsResponse
} from "@/lib/types";

const basicBooleans = [
  ["has_biometric", "Biometric attendance enabled"],
  ["enable_pt_biometric", "Personal training biometric"],
  ["biometric_email_alert", "Email alerts"],
  ["has_vital", "Vital device enabled"]
] as const;

const basicTexts = [
  ["essl_server", "ESSL server"],
  ["biometric_serial", "Primary serial"],
  ["biometric_serial_two", "Secondary serial"],
  ["biometric_alert_email", "Alert email"],
  ["vital_device_id", "Vital device ID"],
  ["vital_mqtt_client_id", "Vital MQTT client ID"],
  ["vital_display_message", "Vital display message"],
  ["vital_display_ou_id", "Vital display OU ID"]
] as const;

const extendedBooleans = [
  ["block_expired", "Block expired members"],
  ["block_balance", "Block members with dues"],
  ["block_freeze", "Block frozen members"],
  ["record_checkout", "Record checkout"],
  ["stop_staff_duplicate", "Stop duplicate staff punches"],
  ["stop_trainer_duplicate", "Stop duplicate trainer punches"],
  ["personal_training_filter", "Personal training filter"]
] as const;

type SettingsResponse = {
  basic: BiometricBasicSettings;
  extended: BiometricExtendedSettings;
};

type DeviceForm = {
  name: string;
  serialNumber: string;
  deviceType: string;
  server: string;
};

function emptyDeviceForm(): DeviceForm {
  return { name: "", serialNumber: "", deviceType: "Attendance", server: "ESSL" };
}

export function BiometricsManager({ initialData }: { initialData: BiometricsResponse }) {
  const { user, csrfToken } = useSession();
  const router = useRouter();
  const canWrite = can(user, "biometrics:write");
  const [basic, setBasic] = useState(initialData.basic);
  const [extended, setExtended] = useState(initialData.extended);
  const [devices, setDevices] = useState(initialData.devices);
  const [error, setError] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [deviceForm, setDeviceForm] = useState<DeviceForm>(emptyDeviceForm());

  const saveBasic = useMutation({
    mutationFn: () =>
      apiSend<SettingsResponse>("/biometrics/settings", {
        method: "PATCH",
        csrfToken,
        body: { basic }
      }),
    onSuccess: (data) => {
      toast.success("Biometric settings saved");
      setBasic(data.basic);
      setExtended(data.extended);
      setError(null);
      router.refresh();
    },
    onError: (mutationError) => setError(apiErrorText(mutationError))
  });

  const saveExtended = useMutation({
    mutationFn: () =>
      apiSend<SettingsResponse>("/biometrics/settings", {
        method: "PATCH",
        csrfToken,
        body: { extended }
      }),
    onSuccess: (data) => {
      toast.success("Biometric settings saved");
      setBasic(data.basic);
      setExtended(data.extended);
      setError(null);
      router.refresh();
    },
    onError: (mutationError) => setError(apiErrorText(mutationError))
  });

  const addDevice = useMutation({
    mutationFn: () =>
      apiSend<BiometricDeviceJson>("/biometrics/devices", {
        method: "POST",
        csrfToken,
        body: deviceForm
      }),
    onSuccess: (device) => {
      toast.success("Device added");
      setDevices((current) => [device, ...current]);
      setDeviceForm(emptyDeviceForm());
      setAddOpen(false);
      setError(null);
      router.refresh();
    },
    onError: (mutationError) => setError(apiErrorText(mutationError))
  });

  const removeDevice = useMutation({
    mutationFn: (id: number) =>
      apiSend<void>(`/biometrics/devices/${id}`, { method: "DELETE", csrfToken }),
    onSuccess: (_data, id) => {
      toast.success("Device removed");
      setDevices((current) => current.filter((device) => device.id !== id));
      setError(null);
      router.refresh();
    },
    onError: (mutationError) => setError(apiErrorText(mutationError))
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Biometrics</h1>
        <p className="text-sm text-muted-foreground">
          Basic and extended attendance settings, plus device records and the push endpoint.
        </p>
      </div>

      <div className="rounded-lg border px-3 py-2 text-sm text-muted-foreground">
        Device push endpoint: <code>POST /api/v1/iclock/cdata</code> with{" "}
        <code>SN=&lt;serial&gt;</code>. Add <code>&amp;key=…</code> when{" "}
        <code>BIOMETRIC_PUSH_TOKEN</code> is set. Only registered, active serials are accepted.
      </div>

      {error ? (
        <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </div>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Basic settings</CardTitle>
            <CardDescription>Device identity and alert preferences.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {basicBooleans.map(([key, label]) => (
              <label
                key={key}
                className="flex items-center justify-between gap-4 rounded-lg border px-3 py-2"
              >
                <span className="text-sm">{label}</span>
                <input
                  type="checkbox"
                  className="size-4 accent-primary"
                  checked={basic[key]}
                  disabled={!canWrite}
                  onChange={(event) =>
                    setBasic((current) => ({ ...current, [key]: event.target.checked }))
                  }
                />
              </label>
            ))}
            {basicTexts.map(([key, label]) => (
              <div key={key} className="space-y-2">
                <Label htmlFor={`basic-${key}`}>{label}</Label>
                <Input
                  id={`basic-${key}`}
                  value={basic[key]}
                  maxLength={key === "vital_display_message" ? 500 : 160}
                  disabled={!canWrite}
                  onChange={(event) =>
                    setBasic((current) => ({ ...current, [key]: event.target.value }))
                  }
                />
              </div>
            ))}
            {canWrite ? (
              <Button
                type="button"
                disabled={saveBasic.isPending}
                onClick={() => saveBasic.mutate()}
              >
                {saveBasic.isPending ? "Saving…" : "Save basic settings"}
              </Button>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Extended settings</CardTitle>
            <CardDescription>Attendance rules applied at check-in and checkout.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {extendedBooleans.map(([key, label]) => (
              <label
                key={key}
                className="flex items-center justify-between gap-4 rounded-lg border px-3 py-2"
              >
                <span className="text-sm">{label}</span>
                <input
                  type="checkbox"
                  className="size-4 accent-primary"
                  checked={extended[key]}
                  disabled={!canWrite}
                  onChange={(event) =>
                    setExtended((current) => ({ ...current, [key]: event.target.checked }))
                  }
                />
              </label>
            ))}
            <div className="space-y-2">
              <Label htmlFor="checkout-mode">Checkout mode</Label>
              <Select
                value={extended.checkout_mode}
                disabled={!canWrite}
                onValueChange={(value) =>
                  setExtended((current) => ({
                    ...current,
                    checkout_mode: value as BiometricExtendedSettings["checkout_mode"]
                  }))
                }
              >
                <SelectTrigger id="checkout-mode" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Alternate">Alternate</SelectItem>
                  <SelectItem value="Direct">Direct</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="checkout-time">Checkout time (minutes)</Label>
              <Input
                id="checkout-time"
                type="number"
                min={0}
                max={1440}
                value={extended.checkout_time}
                disabled={!canWrite}
                onChange={(event) =>
                  setExtended((current) => ({
                    ...current,
                    checkout_time: Number(event.target.value)
                  }))
                }
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="alert-email">Alert email</Label>
              <Input
                id="alert-email"
                type="email"
                maxLength={160}
                value={extended.alert_email}
                disabled={!canWrite}
                onChange={(event) =>
                  setExtended((current) => ({ ...current, alert_email: event.target.value }))
                }
              />
            </div>
            {canWrite ? (
              <Button
                type="button"
                disabled={saveExtended.isPending}
                onClick={() => saveExtended.mutate()}
              >
                {saveExtended.isPending ? "Saving…" : "Save extended settings"}
              </Button>
            ) : null}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-4">
          <div>
            <CardTitle>Devices</CardTitle>
            <CardDescription>
              Register the serial numbers that may push attendance.
            </CardDescription>
          </div>
          {canWrite ? (
            <Button type="button" size="sm" onClick={() => setAddOpen(true)}>
              <Plus className="size-4" />
              Add device
            </Button>
          ) : null}
        </CardHeader>
        <CardContent>
          {devices.length === 0 ? (
            <p className="text-sm text-muted-foreground">No devices recorded yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Serial</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Server</TableHead>
                  <TableHead>Added</TableHead>
                  {canWrite ? <TableHead className="w-10" /> : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {devices.map((device) => (
                  <TableRow key={device.id}>
                    <TableCell className="font-medium">{device.name}</TableCell>
                    <TableCell>{device.serial_number ?? "—"}</TableCell>
                    <TableCell>{device.device_type ?? "—"}</TableCell>
                    <TableCell>{device.server ?? "—"}</TableCell>
                    <TableCell>{formatDateTime(device.created_at)}</TableCell>
                    {canWrite ? (
                      <TableCell>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Remove ${device.name}`}
                          disabled={removeDevice.isPending}
                          onClick={() => {
                            if (window.confirm(`Remove ${device.name} from the local list?`)) {
                              removeDevice.mutate(device.id);
                            }
                          }}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </TableCell>
                    ) : null}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent>
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              addDevice.mutate();
            }}
          >
            <DialogHeader>
              <DialogTitle>Add device</DialogTitle>
              <DialogDescription>
                Record a device locally. No connection is attempted.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-2">
              <Label htmlFor="device-name">Name</Label>
              <Input
                id="device-name"
                required
                maxLength={160}
                value={deviceForm.name}
                onChange={(event) =>
                  setDeviceForm((current) => ({ ...current, name: event.target.value }))
                }
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="device-serial">Serial number</Label>
              <Input
                id="device-serial"
                maxLength={120}
                value={deviceForm.serialNumber}
                onChange={(event) =>
                  setDeviceForm((current) => ({ ...current, serialNumber: event.target.value }))
                }
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="device-type">Type</Label>
              <Input
                id="device-type"
                maxLength={60}
                value={deviceForm.deviceType}
                onChange={(event) =>
                  setDeviceForm((current) => ({ ...current, deviceType: event.target.value }))
                }
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="device-server">Server</Label>
              <Input
                id="device-server"
                maxLength={60}
                value={deviceForm.server}
                onChange={(event) =>
                  setDeviceForm((current) => ({ ...current, server: event.target.value }))
                }
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAddOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={addDevice.isPending}>
                {addDevice.isPending ? "Adding…" : "Add device"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
