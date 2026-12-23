'use client';

import { useEffect, useRef, useState } from 'react';

// Product tour under the headline. The poster shows at once; the video itself is only
// fetched once the page has loaded, so it never competes with the rest of the page.
export default function HeroVideo() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [manual, setManual] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || connection?.saveData) {
      setManual(true);
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) video.play().catch(() => {});
        else video.pause();
      },
      { threshold: 0.2 }
    );
    const start = () => observer.observe(video);

    if (document.readyState === 'complete') start();
    else window.addEventListener('load', start, { once: true });

    return () => {
      window.removeEventListener('load', start);
      observer.disconnect();
    };
  }, []);

  return (
    <div
      className="w-full rounded-xl sm:rounded-2xl overflow-hidden"
      style={{ border: '1px solid rgba(255,255,255,0.10)', boxShadow: '0 24px 80px rgba(0,0,0,0.5)' }}
    >
      <video
        ref={videoRef}
        poster="/demo-hero-poster.jpg"
        width={1920}
        height={1080}
        muted
        playsInline
        loop
        controls={manual}
        preload="none"
        aria-label="Product tour: search founders, see how to reach them, draft a first email, and track replies through to an interview."
        className="block w-full h-auto"
      >
        <source src="/demo-hero-720.mp4" type="video/mp4" media="(max-width: 1023px)" />
        <source src="/demo-hero.mp4" type="video/mp4" />
      </video>
    </div>
  );
}
