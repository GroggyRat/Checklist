import { Header } from "@/components/Header";
import { OfflineBanner } from "@/components/OnlineStatus";
import { requireCleaner } from "@/lib/auth";
import { InstallPrompt } from "@/components/InstallPrompt";

export default async function CleanerLayout({ children }: { children: React.ReactNode }) {
  const profile = await requireCleaner();
  return (
    <>
      <Header
        homeHref="/app"
        userName={profile.full_name}
        nav={[
          { href: "/app", label: "Today" },
          { href: "/app/history", label: "History" },
        ]}
      />
      <OfflineBanner />
      <main className="mx-auto w-full max-w-xl flex-1 px-4 py-5">
        <InstallPrompt className="mb-5" />
        {children}
      </main>
    </>
  );
}
