"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createAutosaver, type SaveState } from "@/lib/autosave";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/browser";
import { submitChecklist } from "./actions";
import { SignaturePad, type SignaturePadHandle } from "@/components/SignaturePad";
import { useOnline } from "@/components/OnlineStatus";
import { Alert, Button, Card, Input, Textarea, cx } from "@/components/ui";

export type FormItem = {
  id: string;
  label: string;
  description: string | null;
  done: boolean;
  note: string;
};

const ITEM_DELAY = 300;
const TEXT_DELAY = 800;
const RETRY_DELAY = 3000;

export function ChecklistForm({
  submissionId,
  initialItems,
  initialNotes,
  cleanerName,
  isResubmit,
}: {
  submissionId: string;
  initialItems: FormItem[];
  initialNotes: string;
  cleanerName: string;
  isResubmit: boolean;
}) {
  const router = useRouter();
  const online = useOnline();
  const supabase = createClient();

  const [items, setItems] = useState<FormItem[]>(initialItems);
  const [notes, setNotes] = useState(initialNotes);
  const [openNotes, setOpenNotes] = useState<Set<string>>(
    () => new Set(initialItems.filter((i) => i.note.trim()).map((i) => i.id)),
  );
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [showMissing, setShowMissing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [signed, setSigned] = useState(false);
  const sigRef = useRef<SignaturePadHandle>(null);

  // Latest values for the save functions.
  const itemsRef = useRef(items);
  const notesRef = useRef(notes);
  useEffect(() => {
    itemsRef.current = items;
    notesRef.current = notes;
  }, [items, notes]);

  // ---- Debounced autosave -------------------------------------------------
  const [saver] = useState(() => createAutosaver((st) => setSaveState(st), RETRY_DELAY));
  const schedule = saver.schedule;
  const flush = saver.flush;
  useEffect(() => () => saver.dispose(), [saver]);

  // Retry immediately when the connection comes back.
  useEffect(() => {
    if (online && saver.hasPending()) void saver.flush();
  }, [online, saver]);

  // Warn before leaving with unsaved changes.
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (saver.hasPending()) e.preventDefault();
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [saver]);

  const saveItem = useCallback(
    (id: string, delay: number) => {
      schedule(
        `item:${id}`,
        async () => {
          const item = itemsRef.current.find((i) => i.id === id);
          if (!item) return;
          const { data, error } = await supabase
            .from("submission_items")
            .update({ done: item.done, note: item.note.trim() ? item.note : null })
            .eq("id", id)
            .select("id");
          if (error || !data?.length) throw new Error("save failed");
        },
        delay,
      );
    },
    [schedule, supabase],
  );

  const saveNotes = useCallback(() => {
    schedule(
      "notes",
      async () => {
        const value = notesRef.current;
        const { data, error } = await supabase
          .from("submissions")
          .update({ general_notes: value.trim() ? value : null })
          .eq("id", submissionId)
          .select("id");
        if (error || !data?.length) throw new Error("save failed");
      },
      TEXT_DELAY,
    );
  }, [schedule, supabase, submissionId]);

  // ---- Handlers -----------------------------------------------------------
  const toggle = (id: string, done: boolean) => {
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, done } : i)));
    itemsRef.current = itemsRef.current.map((i) => (i.id === id ? { ...i, done } : i));
    saveItem(id, ITEM_DELAY);
  };

  const setNote = (id: string, note: string) => {
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, note } : i)));
    itemsRef.current = itemsRef.current.map((i) => (i.id === id ? { ...i, note } : i));
    saveItem(id, TEXT_DELAY);
  };

  const doneCount = items.filter((i) => i.done).length;
  const missing = items.filter((i) => !i.done && !i.note.trim());

  const onSubmit = async () => {
    setError(null);
    setShowMissing(true);
    if (!online) return;
    if (missing.length > 0) {
      setOpenNotes((prev) => new Set([...prev, ...missing.map((m) => m.id)]));
      setError(
        `Tick every item or add a note explaining why it wasn’t done (${missing.length} item${missing.length === 1 ? "" : "s"} left).`,
      );
      document.getElementById(`item-${missing[0].id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    if (!sigRef.current || sigRef.current.isEmpty()) {
      setError("Please sign before submitting.");
      document.getElementById("signature")?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    setSubmitting(true);
    try {
      const saved = await flush();
      if (!saved) {
        setError("Some changes haven’t saved yet. Check your connection and try again.");
        return;
      }
      const result = await submitChecklist(submissionId, sigRef.current.toDataURL());
      if (!result.ok) {
        setError(result.error);
        return;
      }
      router.replace("?submitted=1", { scroll: true });
      router.refresh();
    } catch {
      setError("Could not submit. Check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Progress + save state */}
      <div className="sticky top-[60px] z-10 -mx-4 border-b border-gray-200 bg-gray-50/95 px-4 py-2 backdrop-blur sm:top-[52px]">
        <div className="flex items-center justify-between gap-3">
          <p className="font-semibold text-navy" data-testid="progress">
            {doneCount} / {items.length} done
          </p>
          <p
            data-testid="save-state"
            aria-live="polite"
            className={cx(
              "text-sm font-medium",
              saveState === "saved" && "text-ok",
              saveState === "saving" && "text-gray-500",
              saveState === "error" && "text-danger",
            )}
          >
            {saveState === "saved" ? "Saved" : saveState === "saving" ? "Saving…" : "Not saved – retrying"}
          </p>
        </div>
        <div className="mt-1 h-2 overflow-hidden rounded-full bg-gray-200" aria-hidden="true">
          <div
            className="h-full bg-brand transition-all"
            style={{ width: `${items.length ? (doneCount / items.length) * 100 : 0}%` }}
          />
        </div>
      </div>

      {isResubmit ? (
        <Alert tone="amber">You’re editing a submitted checklist. Sign and submit again before midnight.</Alert>
      ) : null}

      {/* Items */}
      {items.length === 0 ? (
        <Alert tone="blue">This site has no checklist items. Add any notes below, then sign and submit.</Alert>
      ) : (
        <ul className="space-y-3" aria-label="Checklist items">
          {items.map((item) => {
            const needs = showMissing && !item.done && !item.note.trim();
            const noteOpen = openNotes.has(item.id);
            return (
              <li
                key={item.id}
                id={`item-${item.id}`}
                data-testid="checklist-item"
                data-missing={needs ? "true" : undefined}
                className={cx(
                  "rounded-xl border bg-white shadow-sm",
                  needs ? "border-danger ring-2 ring-danger/20" : item.done ? "border-green-300" : "border-gray-200",
                )}
              >
                <label className="flex min-h-16 cursor-pointer items-start gap-3 p-4">
                  <input
                    type="checkbox"
                    checked={item.done}
                    onChange={(e) => toggle(item.id, e.target.checked)}
                    className="mt-0.5 h-7 w-7 shrink-0 cursor-pointer accent-brand"
                  />
                  <span className="min-w-0">
                    <span className={cx("block text-lg font-semibold", item.done ? "text-gray-500" : "text-gray-900")}>
                      {item.label}
                    </span>
                    {item.description ? <span className="block text-sm text-gray-600">{item.description}</span> : null}
                  </span>
                </label>
                <div className="px-4 pb-3">
                  {noteOpen ? (
                    <div>
                      <label htmlFor={`note-${item.id}`} className="mb-1 block text-sm font-semibold text-gray-700">
                        Note for “{item.label}”
                      </label>
                      <Input
                        id={`note-${item.id}`}
                        value={item.note}
                        onChange={(e) => setNote(item.id, e.target.value)}
                        placeholder={item.done ? "Optional note" : "Why wasn’t this done?"}
                        maxLength={1000}
                      />
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setOpenNotes((prev) => new Set(prev).add(item.id))}
                      className="min-h-11 text-sm font-semibold text-brand"
                      aria-label={`Add note for ${item.label}`}
                    >
                      + Add note
                    </button>
                  )}
                  {needs ? <p className="mt-1 text-sm font-medium text-danger">Tick it or add a note.</p> : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {/* Issues */}
      <Card>
        <label htmlFor="general-notes" className="mb-1 block text-lg font-semibold text-navy">
          Issues to report
        </label>
        <p className="mb-2 text-sm text-gray-600">Anything broken, missing or needing attention? (optional)</p>
        <Textarea
          id="general-notes"
          value={notes}
          onChange={(e) => {
            setNotes(e.target.value);
            notesRef.current = e.target.value;
            saveNotes();
          }}
          maxLength={4000}
          rows={4}
        />
      </Card>

      {/* Signature */}
      <Card>
        <h2 id="signature" className="mb-2 text-lg font-semibold text-navy">
          Sign off
        </h2>
        <div className="mb-3">
          <label htmlFor="signed-name" className="mb-1 block text-sm font-semibold text-gray-700">
            Name
          </label>
          <Input id="signed-name" value={cleanerName} readOnly aria-readonly="true" className="bg-gray-50" />
        </div>
        <SignaturePad ref={sigRef} onChange={(empty) => setSigned(!empty)} />
        {isResubmit && !signed ? <p className="mt-1 text-sm text-gray-600">Please sign again to re-submit.</p> : null}
      </Card>

      {error ? <Alert>{error}</Alert> : null}

      <Button
        type="button"
        size="lg"
        className="w-full"
        onClick={onSubmit}
        disabled={!online || submitting}
        aria-busy={submitting}
        data-testid="submit-checklist"
      >
        {submitting ? "Submitting…" : !online ? "Offline – can’t submit" : isResubmit ? "Re-submit checklist" : "Submit checklist"}
      </Button>
    </div>
  );
}
