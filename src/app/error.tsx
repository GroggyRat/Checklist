"use client";

import { Button } from "@/components/ui";

export default function Error({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-2xl font-bold text-navy">Something went wrong</h1>
      <p className="text-gray-600">Please try again. If it keeps happening, check your connection.</p>
      <Button onClick={() => reset()}>Try again</Button>
    </main>
  );
}
