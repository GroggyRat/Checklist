import Link from "next/link";
import { buttonClass } from "@/components/ui";
import { LogoMark } from "@/components/Logo";

export default function NotFound() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
      <LogoMark size={48} />
      <h1 className="text-2xl font-bold text-navy">Page not found</h1>
      <p className="text-gray-600">That page doesn’t exist, or you don’t have access to it.</p>
      <Link href="/" className={buttonClass("primary")}>
        Go home
      </Link>
    </main>
  );
}
