import { useRef, useState } from 'react';

export interface JoystickVector {
  x: number; // -1..1 (strafe)
  y: number; // -1..1 (forward)
  sprint: boolean;
}

interface VirtualJoystickProps {
  onChange: (vec: JoystickVector) => void;
}

const OUTER_RADIUS = 52;
const KNOB_MAX_OFFSET = 38;

export function VirtualJoystick({ onChange }: VirtualJoystickProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const activePointerId = useRef<number | null>(null);
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });

  const updateFromClientPoint = (clientX: number, clientY: number) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;

    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > KNOB_MAX_OFFSET) {
      dx = (dx / dist) * KNOB_MAX_OFFSET;
      dy = (dy / dist) * KNOB_MAX_OFFSET;
    }

    setKnobOffset({ x: dx, y: dy });
    const normX = dx / KNOB_MAX_OFFSET;
    const normY = -dy / KNOB_MAX_OFFSET; // screen up = positive forward
    const mag = Math.hypot(normX, normY);
    onChange({
      x: normX,
      y: normY,
      sprint: mag > 0.82,
    });
  };

  const reset = () => {
    activePointerId.current = null;
    setKnobOffset({ x: 0, y: 0 });
    onChange({ x: 0, y: 0, sprint: false });
  };

  return (
    <div
      ref={containerRef}
      role="slider"
      aria-label="Movement Joystick"
      aria-valuenow={Math.round(Math.hypot(knobOffset.x, knobOffset.y))}
      onPointerDown={(e) => {
        e.stopPropagation();
        activePointerId.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        updateFromClientPoint(e.clientX, e.clientY);
      }}
      onPointerMove={(e) => {
        if (activePointerId.current !== e.pointerId) return;
        e.stopPropagation();
        updateFromClientPoint(e.clientX, e.clientY);
      }}
      onPointerUp={(e) => {
        if (activePointerId.current !== e.pointerId) return;
        e.stopPropagation();
        reset();
      }}
      onPointerCancel={reset}
      className="relative touch-none select-none rounded-full border border-white/20 bg-stone-950/55 backdrop-blur-sm"
      style={{ width: OUTER_RADIUS * 2, height: OUTER_RADIUS * 2 }}
    >
      <div
        className="pointer-events-none absolute left-1/2 top-1/2 h-11 w-11 -translate-x-1/2 -translate-y-1/2 rounded-full border border-amber-400/70 bg-amber-500/80 shadow-md"
        style={{
          transform: `translate(calc(-50% + ${knobOffset.x}px), calc(-50% + ${knobOffset.y}px))`,
        }}
      />
    </div>
  );
}
