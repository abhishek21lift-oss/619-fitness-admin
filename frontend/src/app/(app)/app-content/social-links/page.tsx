import { SocialLinksForm } from "@/components/app-content/social-links-form";
import { apiGetServer } from "@/lib/api-server";
import type { SocialLinksJson } from "@/lib/types";

export default async function SocialLinksPage() {
  const data = await apiGetServer<SocialLinksJson>("/app-content/social-links");
  return <SocialLinksForm initialData={data} />;
}
