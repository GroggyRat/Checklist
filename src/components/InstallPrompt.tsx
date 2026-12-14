"use client";

import Image from "next/image";
import { useSyncExternalStore } from "react";
import { Button } from "@/components/ui";

/**
 * "Add to Home Screen" card.
 * - Chrome/Edge/Samsung on Android (and desktop Chrome): a button that opens the browser's own install prompt.
 * - iPhone/iPad: iOS has no install API, so show the Share → "Add to Home Screen" steps.
 * - Other Android browsers: point to the browser menu.
 * Hidden once the app runs from the home screen, after install, or for 14 days after "Not now".
 */

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

const DISMISS_KEY = "hallmark-eod:install-dismissed-at";
const DISMISS_DAYS = 14;

let deferred: BeforeInstallPromptEvent | null = null;
let installed = false;
let dismissed: boolean | null = null; // read lazily from localStorage
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

// Listen as soon as this module loads: Chrome can fire the event before React mounts the card.
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault(); // keep it for our own button instead of the mini-infobar
    deferred = e as BeforeInstallPromptEvent;
    emit();
  });
  window.addEventListener("appinstalled", () => {
    installed = true;
    deferred = null;
    emit();
  });
}

function readDismissed(): boolean {
  if (dismissed !== null) return dismissed;
  try {
    const at = Number(window.localStorage.getItem(DISMISS_KEY));
    dismissed = Number.isFinite(at) && at > 0 && Date.now() - at < DISMISS_DAYS * 86_400_000;
  } catch {
    dismissed = false; // storage blocked (private mode etc.): just show the card
  }
  return dismissed;
}

function dismiss() {
  dismissed = true;
  try {
    window.localStorage.setItem(DISMISS_KEY, String(Date.now()));
  } catch {
    // ignore: it stays hidden for this page view
  }
  emit();
}

type Mode = "hidden" | "button" | "ios" | "android-menu";

function getMode(): Mode {
  const standalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (standalone || installed || readDismissed()) return "hidden";
  if (deferred) return "button";
  const ua = navigator.userAgent;
  const isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (isIOS) return "ios";
  // Chrome-based Android browsers fire beforeinstallprompt; Firefox etc. don't, so explain the menu instead.
  if (/Android/i.test(ua) && !/Chrome\//.test(ua)) return "android-menu";
  return "hidden";
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  const mq = window.matchMedia("(display-mode: standalone)");
  mq.addEventListener("change", cb);
  return () => {
    listeners.delete(cb);
    mq.removeEventListener("change", cb);
  };
}

async function install() {
  const e = deferred;
  if (!e) return;
  deferred = null; // the event can only be used once
  emit();
  await e.prompt();
  const { outcome } = await e.userChoice;
  if (outcome === "accepted") installed = true;
  emit();
}

function ShareIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" className="inline-block align-[-3px] text-brand">
      <path d="M12 3v12M7.5 7.5 12 3l4.5 4.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M8 11H6a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-2" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function InstallPrompt({ className }: { className?: string }) {
  const mode = useSyncExternalStore<Mode>(subscribe, getMode, () => "hidden");
  if (mode === "hidden") return null;

  return (
    <section
      aria-label="Add to Home Screen"
      data-testid="install-prompt"
      data-mode={mode}
      className={`rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-gray-800 ${className ?? ""}`}
    >
      <div className="flex items-start gap-3">
        <Image src="/icons/icon-192.png" alt="" width={44} height={44} className="shrink-0 rounded-lg" />
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold text-navy">Add Hallmark EOD to your Home Screen</h2>
          {mode === "button" ? (
            <p className="mt-0.5">Open it like an app, straight from your phone.</p>
          ) : mode === "ios" ? (
            <ol className="mt-1 list-decimal space-y-0.5 pl-5">
              <li>
                Tap the Share button <ShareIcon /> in Safari’s toolbar.
              </li>
              <li>
                Scroll down and tap <strong>Add to Home Screen</strong>, then <strong>Add</strong>.
              </li>
            </ol>
          ) : (
            <p className="mt-0.5">
              Open your browser’s menu <strong aria-label="three dots">⋮</strong> and tap{" "}
              <strong>Add to Home screen</strong> (or <strong>Install</strong>).
            </p>
          )}
        </div>
      </div>
      <div className="mt-3 flex gap-2">
        {mode === "button" ? (
          <Button type="button" onClick={() => void install()} className="flex-1">
            Add to Home Screen
          </Button>
        ) : null}
        <Button type="button" variant="secondary" onClick={dismiss} className={mode === "button" ? "" : "flex-1"}>
          Not now
        </Button>
      </div>
    </section>
  );
}
