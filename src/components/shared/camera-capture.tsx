"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { Camera, Check, Loader2, RotateCcw, RotateCw, SwitchCamera, X, Zap, ZapOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { makeUpright, turnPhoto, warmUp } from "@/lib/docs/upright";

type Facing = "environment" | "user";
type Shot = { file: File; url: string };

/**
 * The camera inside the page: a live view with a frame to fit the paper in, a shutter, then Retake or Use photo. The back camera first; switch
 * camera and the flash when the phone has them. Where the browser gives no camera (refused, no HTTPS, an old browser) the phone's own camera
 * app opens instead. With `multiple`, it stays open after each photo until Done.
 */
export function CameraCapture({ open, onOpenChange, onPhoto, multiple = false, title = "Take a photo", hint = "Fit the whole paper inside the frame, flat and well lit." }: {
  open: boolean; onOpenChange: (open: boolean) => void; onPhoto: (file: File) => void; multiple?: boolean; title?: string; hint?: string;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const fallback = useRef<HTMLInputElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const [facing, setFacing] = useState<Facing>("environment");
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shot, setShot] = useState<Shot | null>(null);
  const [cameras, setCameras] = useState(0);
  const [torch, setTorch] = useState<boolean | null>(null); // null: this camera has no flash
  const [taken, setTaken] = useState(0);
  const current = useRef<Shot | null>(null); // the photo on screen: a turn that comes back late never replaces a newer one
  const [flash, setFlash] = useState(false);

  const stop = useCallback(() => { stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null; }, []);

  useEffect(() => {
    if (!open || shot) return;
    let cancelled = false;
    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) { setError("This browser cannot open the camera inside the page."); return; }
      setStarting(true); setError(null);
      try {
        const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: facing }, width: { ideal: 3840 }, height: { ideal: 2160 } } });
        if (cancelled) { s.getTracks().forEach((t) => t.stop()); return; }
        stop(); stream.current = s;
        if (video.current) { video.current.srcObject = s; await video.current.play().catch(() => undefined); }
        const track = s.getVideoTracks()[0];
        const caps = (track.getCapabilities?.() ?? {}) as MediaTrackCapabilities & { torch?: boolean };
        setTorch(caps.torch ? false : null);
        const devices = await navigator.mediaDevices.enumerateDevices().catch(() => []);
        setCameras(devices.filter((d) => d.kind === "videoinput").length);
      } catch (e) {
        const name = e instanceof DOMException ? e.name : "";
        setError(name === "NotAllowedError" ? "The camera is blocked. Allow it in the browser's settings, or use the phone's camera app."
          : name === "NotFoundError" ? "No camera was found on this device." : "The camera could not be opened.");
      } finally { if (!cancelled) setStarting(false); }
    })();
    return () => { cancelled = true; };
  }, [open, facing, shot, stop]);

  useEffect(() => { if (!open) stop(); else void warmUp().catch(() => undefined); }, [open, stop]);
  useEffect(() => stop, [stop]);

  function show(file: File | null) {
    if (current.current) URL.revokeObjectURL(current.current.url);
    current.current = file && { file, url: URL.createObjectURL(file) };
    setShot(current.current);
  }
  /** The photo on screen, turned: by itself when it was taken, or with the Turn button. */
  async function turned(from: File, work: Promise<File>) {
    const to = await work.catch(() => from);
    if (current.current?.file === from && to !== from) show(to);
  }

  /** Closing turns the camera off and lets go of a photo still on screen. */
  function close() {
    stop();
    show(null); setTaken(0); setError(null);
    onOpenChange(false);
  }

  async function toggleTorch() {
    const track = stream.current?.getVideoTracks()[0];
    if (!track || torch === null) return;
    await track.applyConstraints({ advanced: [{ torch: !torch } as MediaTrackConstraintSet] }).then(() => setTorch(!torch)).catch(() => setTorch(null));
  }

  function capture() {
    const v = video.current;
    if (!v || !v.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = v.videoWidth; canvas.height = v.videoHeight;
    canvas.getContext("2d")!.drawImage(v, 0, 0);
    setFlash(true); setTimeout(() => setFlash(false), 150);
    canvas.toBlob((blob) => {
      if (!blob) return;
      stop();
      const file = new File([blob], `photo-${Date.now()}.jpg`, { type: "image/jpeg" });
      show(file); void turned(file, makeUpright(file));
    }, "image/jpeg", 0.92);
  }

  const retake = () => show(null);

  function use() {
    if (!shot) return;
    onPhoto(shot.file);
    show(null);
    if (multiple) setTaken((n) => n + 1); else close();
  }

  return (
    <DialogPrimitive.Root open={open} onOpenChange={(o) => { if (o) onOpenChange(true); else close(); }}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Popup className="fixed inset-0 z-50 flex flex-col bg-black text-white outline-none" aria-label={title}>
          <div className="flex items-center justify-between gap-2 p-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
            <DialogPrimitive.Title className="text-base font-medium">{title}{multiple && taken > 0 ? ` (${taken} taken)` : ""}</DialogPrimitive.Title>
            <DialogPrimitive.Close render={<Button variant="ghost" size="icon" className="text-white hover:bg-white/15 hover:text-white" />}><X /><span className="sr-only">Close the camera</span></DialogPrimitive.Close>
          </div>

          <div className="relative min-h-0 flex-1 overflow-hidden">
            {shot ? (
              // eslint-disable-next-line @next/next/no-img-element -- a local photo just taken, not a page image
              <img src={shot.url} alt="The photo just taken" className="size-full object-contain" />
            ) : (
              <>
                <video ref={video} playsInline muted autoPlay className={`size-full object-contain ${facing === "user" ? "-scale-x-100" : ""}`} />
                {!error && (
                  <div aria-hidden className="pointer-events-none absolute inset-[8%] rounded-lg border-2 border-white/70 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
                )}
                {!error && <p className="absolute inset-x-0 bottom-3 px-4 text-center text-sm text-white/90 drop-shadow">{hint}</p>}
                {starting && <Loader2 className="absolute top-1/2 left-1/2 size-8 -translate-1/2 animate-spin" aria-label="Opening the camera" />}
                {error && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 p-6 text-center" role="alert">
                    <p className="max-w-sm">{error}</p>
                    <Button type="button" variant="secondary" onClick={() => fallback.current?.click()}><Camera /> Use the phone&apos;s camera app</Button>
                  </div>
                )}
              </>
            )}
            {flash && <div aria-hidden className="absolute inset-0 bg-white/80" />}
          </div>

          <div className="flex items-center justify-around gap-2 p-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
            {shot ? (
              <>
                <Button type="button" size="lg" variant="secondary" onClick={retake}><RotateCcw /> Retake</Button>
                <Button type="button" size="lg" variant="secondary" onClick={() => void turned(shot.file, turnPhoto(shot.file, 90))}><RotateCw /> Turn</Button>
                <Button type="button" size="lg" onClick={use}><Check /> Use photo</Button>
              </>
            ) : (
              <>
                <Button type="button" size="icon" variant="ghost" className="size-12 text-white hover:bg-white/15 hover:text-white disabled:opacity-30" disabled={torch === null} onClick={() => void toggleTorch()} aria-label={torch ? "Turn the flash off" : "Turn the flash on"} aria-pressed={!!torch}>
                  {torch ? <Zap /> : <ZapOff />}
                </Button>
                <button type="button" onClick={capture} disabled={starting || !!error} aria-label="Take the photo"
                  className="size-18 rounded-full border-4 border-white bg-white/20 transition active:scale-95 active:bg-white/60 disabled:opacity-30" />
                {multiple && taken > 0 ? (
                  <Button type="button" variant="secondary" onClick={close}><Check /> Done</Button>
                ) : (
                  <Button type="button" size="icon" variant="ghost" className="size-12 text-white hover:bg-white/15 hover:text-white disabled:opacity-30" disabled={cameras < 2} onClick={() => setFacing((f) => (f === "environment" ? "user" : "environment"))} aria-label="Switch camera">
                    <SwitchCamera />
                  </Button>
                )}
              </>
            )}
          </div>
          <input ref={fallback} type="file" accept="image/*" capture="environment" multiple={multiple} className="sr-only" tabIndex={-1} aria-hidden
            onChange={(e) => { const files = Array.from(e.target.files ?? []); e.target.value = ""; files.forEach(onPhoto); if (files.length) close(); }} />
        </DialogPrimitive.Popup>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
