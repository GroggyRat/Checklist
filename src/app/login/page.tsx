import type { Metadata } from "next";
import { LoginForms } from "./LoginForms";
import { LogoMark } from "@/components/Logo";
import { BRAND } from "@/lib/brand";
import { InstallPrompt } from "@/components/InstallPrompt";

export const metadata: Metadata = { title: "Log in" };

export default function LoginPage() {
  return (
    <main className="flex flex-1 flex-col">
      <div className="bg-navy px-4 pt-10 pb-16 text-center text-white">
        <div className="mx-auto mb-3 w-fit">
          <LogoMark size={56} />
        </div>
        <h1 className="text-2xl font-bold">{BRAND.appName}</h1>
        <p className="text-white/80">End-of-day checklists</p>
      </div>
      <div className="mx-auto -mt-10 w-full max-w-md px-4 pb-10">
        <div className="rounded-xl bg-white p-5 shadow-lg">
          <LoginForms />
        </div>
        <InstallPrompt className="mt-5" />
      </div>
    </main>
  );
}
