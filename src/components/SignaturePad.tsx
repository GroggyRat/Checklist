"use client";

import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import SignaturePadLib from "signature_pad";
import { Button } from "@/components/ui";

export type SignaturePadHandle = {
  isEmpty: () => boolean;
  toDataURL: () => string;
  clear: () => void;
};

export function SignaturePad({ ref, onChange }: { ref?: Ref<SignaturePadHandle>; onChange?: (empty: boolean) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const padRef = useRef<SignaturePadLib | null>(null);
  const [empty, setEmpty] = useState(true);
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const pad = new SignaturePadLib(canvas, {
      penColor: "#0B1F3A",
      backgroundColor: "rgba(255,255,255,0)",
      minWidth: 1,
      maxWidth: 3,
    });
    padRef.current = pad;
    const handleEnd = () => {
      setEmpty(pad.isEmpty());
      onChangeRef.current?.(pad.isEmpty());
    };
    pad.addEventListener("endStroke", handleEnd);

    const resize = () => {
      const ratio = Math.max(window.devicePixelRatio || 1, 1);
      const data = pad.toData();
      canvas.width = canvas.offsetWidth * ratio;
      canvas.height = canvas.offsetHeight * ratio;
      canvas.getContext("2d")!.scale(ratio, ratio);
      pad.clear();
      if (data.length) pad.fromData(data);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    return () => {
      ro.disconnect();
      pad.removeEventListener("endStroke", handleEnd);
      pad.off();
    };
  }, []);

  useImperativeHandle(ref, () => ({
    isEmpty: () => padRef.current?.isEmpty() ?? true,
    toDataURL: () => padRef.current?.toDataURL("image/png") ?? "",
    clear: () => {
      padRef.current?.clear();
      setEmpty(true);
      onChangeRef.current?.(true);
    },
  }));

  return (
    <div>
      <div className="relative">
        <canvas
          ref={canvasRef}
          data-testid="signature-canvas"
          aria-label="Signature pad. Draw your signature with your finger."
          role="img"
          className="h-44 w-full touch-none rounded-lg border-2 border-dashed border-gray-300 bg-white"
        />
        {empty ? (
          <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-gray-400">
            Sign here
          </span>
        ) : null}
      </div>
      <div className="mt-2 flex justify-end">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => {
            padRef.current?.clear();
            setEmpty(true);
            onChangeRef.current?.(true);
          }}
        >
          Clear signature
        </Button>
      </div>
    </div>
  );
}
