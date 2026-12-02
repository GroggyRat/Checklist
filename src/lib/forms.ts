export type FormState = { error?: string; ok?: boolean; message?: string; at?: number };

export const ok = (message?: string): FormState => ({ ok: true, message, at: Date.now() });
export const fail = (error: string): FormState => ({ error, at: Date.now() });

export function str(fd: FormData, key: string, max = 500): string {
  return String(fd.get(key) ?? "").trim().slice(0, max);
}
