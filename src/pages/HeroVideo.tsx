import { useEffect, useRef, useState } from 'react';

type NavigatorWithConnection = Navigator & { connection?: { saveData?: boolean } };

/**
 * Background video for the homepage hero, on every screen size.
 * Falls back to the poster image (already painted behind it) when the visitor has
 * "reduce motion" or data saver turned on, or if the video can't play.
 */
export default function HeroVideo({ src, poster }: { src: string; poster: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [enabled, setEnabled] = useState(true);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const saveData = (navigator as NavigatorWithConnection).connection?.saveData === true;
    if (reduceMotion || saveData) setEnabled(false);
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!enabled || !video) return;
    // Some mobile browsers ignore the autoplay attribute until play() is called on a muted video.
    video.muted = true;
    const attempt = video.play();
    if (attempt) attempt.catch(() => setEnabled(false));
  }, [enabled]);

  if (!enabled) return null;

  return (
    <video
      ref={videoRef}
      className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-700 ${ready ? 'opacity-100' : 'opacity-0'}`}
      autoPlay
      muted
      loop
      playsInline
      preload="auto"
      src={src}
      poster={poster}
      aria-hidden="true"
      onPlaying={() => setReady(true)}
      onError={() => setEnabled(false)}
    />
  );
}
