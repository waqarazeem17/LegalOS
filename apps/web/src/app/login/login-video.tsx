"use client";

import { useEffect, useRef } from "react";

// Background video with autoplay resilience: some browsers (Safari, low-power
// mode, backgrounded tabs) suspend autoplay — retry on visibility/interaction.
export function LoginVideo() {
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;

    const tryPlay = () => {
      if (video.paused) video.play().catch(() => {});
    };

    tryPlay();
    document.addEventListener("visibilitychange", tryPlay);
    window.addEventListener("focus", tryPlay);
    window.addEventListener("pointerdown", tryPlay, { once: true });

    return () => {
      document.removeEventListener("visibilitychange", tryPlay);
      window.removeEventListener("focus", tryPlay);
      window.removeEventListener("pointerdown", tryPlay);
    };
  }, []);

  return (
    <video
      ref={ref}
      autoPlay
      muted
      loop
      playsInline
      preload="auto"
      className="absolute inset-0 h-full w-full object-cover"
    >
      <source src="/login.mp4" type="video/mp4" />
    </video>
  );
}
