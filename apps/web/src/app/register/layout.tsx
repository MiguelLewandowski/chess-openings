import type { Metadata } from "next";
import { getI18n } from "@/i18n/server";

// The page is a client component (it holds the form state), so its title lives here.
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.auth.register.title };
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
