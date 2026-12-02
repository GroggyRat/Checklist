import { Header } from "@/components/Header";
import { requireAdmin } from "@/lib/auth";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const profile = await requireAdmin();
  return (
    <>
      <Header
        homeHref="/admin/submissions"
        userName={profile.full_name}
        nav={[
          { href: "/admin/submissions", label: "Submissions" },
          { href: "/admin/sites", label: "Sites" },
          { href: "/admin/cleaners", label: "Cleaners" },
        ]}
      />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">{children}</main>
    </>
  );
}
