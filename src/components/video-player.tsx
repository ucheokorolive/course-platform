"use client";

import { useEffect, useRef, useState } from "react";
import Hls from "hls.js";

/** Plays the HLS stream for a lesson. Segment URLs are short-lived signed links issued by the server. */
export function VideoPlayer({ src }: { src: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    // Safari/iOS play HLS natively; elsewhere hls.js feeds the stream through Media Source Extensions.
    if (video.canPlayType("application/vnd.apple.mpegurl") || !Hls.isSupported()) {
      video.src = src;
      return;
    }
    const hls = new Hls();
    hls.on(Hls.Events.ERROR, (_e, data) => {
      if (data.fatal) setError(data.response?.code === 403 ? "You don't have access to this video." : "Video failed to load.");
    });
    hls.loadSource(src);
    hls.attachMedia(video);
    return () => hls.destroy();
  }, [src]);

  return (
    <div className="overflow-hidden rounded-xl bg-black">
      {error ? (
        <div className="flex aspect-video items-center justify-center text-sm text-slate-300">{error}</div>
      ) : (
        <video ref={ref} controls playsInline controlsList="nodownload" className="aspect-video w-full"
          onError={() => setError("Your browser can't play this video.")}
          onContextMenu={(e) => e.preventDefault()} />
      )}
    </div>
  );
}
