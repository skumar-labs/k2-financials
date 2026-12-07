import { useEffect, useRef } from 'react';
import { motion, useMotionValue, useSpring, useTransform, useReducedMotion } from 'framer-motion';

/**
 * Interactive background for the admin sign-in page:
 * - a constellation of drifting points that link to each other and reach toward the cursor
 * - three mountain ridges (the K2 summit) that shift with the cursor for depth
 * - a soft glow that follows the pointer
 * Respects prefers-reduced-motion (static scene, no animation loop).
 */
export default function LoginBackdrop() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const reduceMotion = useReducedMotion();

  // Pointer position normalised to -0.5…0.5, smoothed with springs for the parallax layers.
  const px = useMotionValue(0);
  const py = useMotionValue(0);
  const sx = useSpring(px, { stiffness: 60, damping: 20 });
  const sy = useSpring(py, { stiffness: 60, damping: 20 });
  const farX = useTransform(sx, (v) => v * -18);
  const midX = useTransform(sx, (v) => v * -36);
  const nearX = useTransform(sx, (v) => v * -60);
  const farY = useTransform(sy, (v) => v * -6);
  const nearY = useTransform(sy, (v) => v * -14);
  const glowX = useMotionValue(-400);
  const glowY = useMotionValue(-400);
  const glowSX = useSpring(glowX, { stiffness: 120, damping: 24 });
  const glowSY = useSpring(glowY, { stiffness: 120, damping: 24 });

  useEffect(() => {
    const onMove = (event: PointerEvent) => {
      px.set(event.clientX / window.innerWidth - 0.5);
      py.set(event.clientY / window.innerHeight - 0.5);
      glowX.set(event.clientX - 300);
      glowY.set(event.clientY - 300);
    };
    window.addEventListener('pointermove', onMove);
    return () => window.removeEventListener('pointermove', onMove);
  }, [px, py, glowX, glowY]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    let width = 0;
    let height = 0;
    let frame = 0;
    const pointer = { x: -9999, y: -9999, active: false };
    type Dot = { x: number; y: number; vx: number; vy: number; r: number };
    let dots: Dot[] = [];

    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = width * ratio;
      canvas.height = height * ratio;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      const count = Math.round(Math.min(90, (width * height) / 16000));
      dots = Array.from({ length: count }, () => ({
        x: Math.random() * width,
        y: Math.random() * height * 0.8,
        vx: (Math.random() - 0.5) * 0.25,
        vy: (Math.random() - 0.5) * 0.25,
        r: Math.random() * 1.4 + 0.6,
      }));
    };

    const draw = () => {
      ctx.clearRect(0, 0, width, height);
      const linkDistance = 130;
      const reach = 170;
      for (const dot of dots) {
        if (!reduceMotion) {
          // Gentle drift, plus a light pull toward the cursor when it is near.
          if (pointer.active) {
            const dx = pointer.x - dot.x;
            const dy = pointer.y - dot.y;
            const dist = Math.hypot(dx, dy);
            if (dist < reach && dist > 1) {
              dot.vx += (dx / dist) * 0.012;
              dot.vy += (dy / dist) * 0.012;
            }
          }
          dot.vx *= 0.985;
          dot.vy *= 0.985;
          dot.vx += (Math.random() - 0.5) * 0.01;
          dot.vy += (Math.random() - 0.5) * 0.01;
          dot.x += dot.vx;
          dot.y += dot.vy;
          if (dot.x < 0 || dot.x > width) dot.vx *= -1;
          if (dot.y < 0 || dot.y > height) dot.vy *= -1;
        }
      }
      for (let i = 0; i < dots.length; i++) {
        const a = dots[i];
        for (let j = i + 1; j < dots.length; j++) {
          const b = dots[j];
          const dist = Math.hypot(a.x - b.x, a.y - b.y);
          if (dist < linkDistance) {
            ctx.strokeStyle = `rgba(226, 240, 235, ${0.12 * (1 - dist / linkDistance)})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }
        if (pointer.active) {
          const dist = Math.hypot(a.x - pointer.x, a.y - pointer.y);
          if (dist < reach) {
            ctx.strokeStyle = `rgba(61, 220, 132, ${0.45 * (1 - dist / reach)})`;
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(pointer.x, pointer.y);
            ctx.stroke();
          }
        }
        const near = pointer.active && Math.hypot(a.x - pointer.x, a.y - pointer.y) < reach;
        ctx.fillStyle = near ? 'rgba(61, 220, 132, 0.95)' : 'rgba(226, 240, 235, 0.55)';
        ctx.beginPath();
        ctx.arc(a.x, a.y, near ? a.r + 0.8 : a.r, 0, Math.PI * 2);
        ctx.fill();
      }
      if (!reduceMotion) frame = requestAnimationFrame(draw);
    };

    const onMove = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      pointer.x = event.clientX - rect.left;
      pointer.y = event.clientY - rect.top;
      pointer.active = true;
      if (reduceMotion) draw();
    };
    const onLeave = () => {
      pointer.active = false;
    };

    resize();
    draw();
    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onMove);
    document.addEventListener('pointerleave', onLeave);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerleave', onLeave);
    };
  }, [reduceMotion]);

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden bg-dark">
      <div className="absolute inset-0" style={{ background: 'radial-gradient(ellipse 80% 60% at 50% 0%, #1E5552 0%, rgba(15,47,45,0) 70%)' }} />
      <motion.div
        className="absolute h-[600px] w-[600px] rounded-full"
        style={{ x: glowSX, y: glowSY, background: 'radial-gradient(circle, rgba(61,220,132,0.16) 0%, rgba(61,220,132,0) 65%)' }}
      />
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />

      <motion.svg style={{ x: farX, y: farY }} className="absolute -left-[5%] bottom-0 h-[46%] w-[110%]" viewBox="0 0 1440 400" preserveAspectRatio="none">
        <path d="M0 400 L0 250 L160 180 L300 230 L470 120 L620 200 L760 90 L900 190 L1060 130 L1220 210 L1440 150 L1440 400 Z" fill="#17423E" />
      </motion.svg>
      <motion.svg style={{ x: midX, y: farY }} className="absolute -left-[5%] bottom-0 h-[38%] w-[110%]" viewBox="0 0 1440 400" preserveAspectRatio="none">
        <path d="M0 400 L0 280 L200 200 L380 270 L560 150 L640 190 L720 40 L800 170 L900 120 L1080 240 L1260 180 L1440 250 L1440 400 Z" fill="#1E5552" />
        <path d="M720 40 L688 96 L706 88 L720 104 L736 86 L752 98 Z" fill="#E2F0EB" opacity="0.85" />
      </motion.svg>
      <motion.svg style={{ x: nearX, y: nearY }} className="absolute -left-[5%] -bottom-[2%] h-[26%] w-[110%]" viewBox="0 0 1440 400" preserveAspectRatio="none">
        <path d="M0 400 L0 300 L240 230 L420 300 L640 210 L860 290 L1080 220 L1280 300 L1440 260 L1440 400 Z" fill="#0F2F2D" />
      </motion.svg>
    </div>
  );
}
