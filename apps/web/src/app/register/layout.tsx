import type { Metadata } from "next";
import { ClientMessages } from "@/i18n/ClientMessages";
import { getI18n } from "@/i18n/server";

// The page title; the form state lives in the client component the page renders.
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.auth.register.title };
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return <ClientMessages areas={["access", "auth", "legal"]}>{children}</ClientMessages>;
}
