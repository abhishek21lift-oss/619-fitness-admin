import { BiometricsManager } from "@/components/biometrics/biometrics-manager";
import { apiGetServer } from "@/lib/api-server";
import type { BiometricsResponse } from "@/lib/types";

export default async function BiometricsPage() {
  const data = await apiGetServer<BiometricsResponse>("/biometrics");
  return <BiometricsManager initialData={data} />;
}
