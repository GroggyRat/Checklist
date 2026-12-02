import Link from "next/link";
import { logout } from "@/app/actions";
import { LogoMark } from "@/components/Logo";
import { BRAND } from "@/lib/brand";

export function Header({
  homeHref,
  nav,
  userName,
}: {
  homeHref: string;
  nav: Array<{ href: string; label: string }>;
  userName?: string;
}) {
  return (
    <header className="sticky top-0 z-20 bg-navy text-white shadow">
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2">
        <Link href={homeHref} className="flex min-h-11 items-center gap-2 font-bold">
          <LogoMark size={28} />
          <span className="text-lg">{BRAND.appName}</span>
        </Link>
        <nav aria-label="Main" className="order-3 flex w-full gap-1 overflow-x-auto sm:order-none sm:w-auto">
          {nav.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              className="flex min-h-11 items-center rounded-md px-3 text-sm font-semibold whitespace-nowrap text-white/90 hover:bg-white/10"
            >
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          {userName ? <span className="hidden text-sm text-white/80 sm:inline">{userName}</span> : null}
          <form action={logout}>
            <button
              type="submit"
              className="min-h-11 rounded-md px-3 text-sm font-semibold text-white/90 hover:bg-white/10"
            >
              Log out
            </button>
          </form>
        </div>
      </div>
    </header>
  );
}
