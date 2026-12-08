import React, { useRef, useState, useCallback, useMemo } from 'react';
import { AngleState, formatDeg } from '../utils/angleMath';

interface UnitCircleCanvasProps {
  angleState: AngleState;
  baseAngleDeg: number;
  basePrincipalDeg: number;
  onAngleChange: (newAngleDeg: number) => void;
}

const RADIUS = 175;
const VIEWBOX_HALF = 250;
const SNAP_THRESHOLD_DEG = 4.5;

function applyMagneticSnap(rawDeg: number, basePrincipalDeg: number): number {
  const nearestM = Math.round((rawDeg - basePrincipalDeg) / 360);
  const targetDeg = basePrincipalDeg + 360 * nearestM;
  if (Math.abs(rawDeg - targetDeg) <= SNAP_THRESHOLD_DEG) {
    return targetDeg;
  }
  return rawDeg;
}

export const UnitCircleCanvas: React.FC<UnitCircleCanvasProps> = ({
  angleState,
  baseAngleDeg,
  basePrincipalDeg,
  onAngleChange,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const dragStateRef = useRef<{
    active: boolean;
    lastPointerDeg: number;
    rawTotalDeg: number;
  }>({
    active: false,
    lastPointerDeg: 0,
    rawTotalDeg: angleState.angleDeg,
  });

  const getPointerMathDeg = useCallback((clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;

    const scale = Math.min(rect.width, rect.height) / (VIEWBOX_HALF * 2);
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;

    const mathX = (clientX - centerX) / scale;
    const mathY = -(clientY - centerY) / scale;
    const dist = Math.hypot(mathX, mathY);
    const deg = (Math.atan2(mathY, mathX) * 180) / Math.PI; // (-180, 180]

    return { deg, dist };
  }, []);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      const res = getPointerMathDeg(e.clientX, e.clientY);
      if (!res || res.dist < 18) return;

      e.currentTarget.setPointerCapture(e.pointerId);
      setIsDragging(true);

      // Preserve current full rotations while aligning smoothly with pointer
      const currentWrapped =
        ((angleState.angleDeg % 360) + 540) % 360 - 180; // in [-180, 180)
      let initialDelta = res.deg - currentWrapped;
      if (initialDelta > 180) initialDelta -= 360;
      if (initialDelta < -180) initialDelta += 360;

      const rawUpdated = angleState.angleDeg + initialDelta;
      dragStateRef.current = {
        active: true,
        lastPointerDeg: res.deg,
        rawTotalDeg: rawUpdated,
      };
      onAngleChange(applyMagneticSnap(rawUpdated, basePrincipalDeg));
    },
    [getPointerMathDeg, angleState.angleDeg, basePrincipalDeg, onAngleChange]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      if (!dragStateRef.current.active) return;
      const res = getPointerMathDeg(e.clientX, e.clientY);
      if (!res || res.dist < 12) return;

      let delta = res.deg - dragStateRef.current.lastPointerDeg;
      if (delta > 180) delta -= 360;
      if (delta < -180) delta += 360;

      const nextRaw = dragStateRef.current.rawTotalDeg + delta;
      dragStateRef.current.lastPointerDeg = res.deg;
      dragStateRef.current.rawTotalDeg = nextRaw;
      onAngleChange(applyMagneticSnap(nextRaw, basePrincipalDeg));
    },
    [getPointerMathDeg, basePrincipalDeg, onAngleChange]
  );

  const handlePointerUp = useCallback((e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragStateRef.current.active) return;
    dragStateRef.current.active = false;
    setIsDragging(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  }, []);

  // Fixed reference point at basePrincipalDeg on unit circle circumference
  const fixedRefRad = (basePrincipalDeg * Math.PI) / 180;
  const fixedRefX = RADIUS * Math.cos(fixedRefRad);
  const fixedRefY = -RADIUS * Math.sin(fixedRefRad);
  const fixedLabelText = `نقطة ${formatDeg(basePrincipalDeg)} ثابتة`;
  const fixedLabelBoxWidth = Math.max(66, fixedLabelText.length * 6.5 + 14);
  const fixedLabelOffsetX = Math.cos(fixedRefRad) >= 0 ? 12 : -(fixedLabelBoxWidth + 12);
  const fixedLabelOffsetY = Math.sin(fixedRefRad) >= 0 ? -14 : 26;

  // Terminal side endpoint
  const termX = RADIUS * Math.cos(angleState.principalRad);
  const termY = -RADIUS * Math.sin(angleState.principalRad);
  const termRayEndX = (RADIUS + 26) * Math.cos(angleState.principalRad);
  const termRayEndY = -(RADIUS + 26) * Math.sin(angleState.principalRad);

  // Principal measure arc (0° to principalDeg counterclockwise)
  const principalArc = useMemo(() => {
    const thetaDeg = angleState.principalDeg;
    if (thetaDeg < 0.5) return null;

    const thetaRad = angleState.principalRad;
    const rArc = 144;
    const endX = rArc * Math.cos(thetaRad);
    const endY = -rArc * Math.sin(thetaRad);
    const largeArc = thetaDeg > 180 ? 1 : 0;

    const arcPath = `M ${rArc} 0 A ${rArc} ${rArc} 0 ${largeArc} 0 ${endX.toFixed(2)} ${endY.toFixed(2)}`;
    const sectorPath = `M 0 0 L ${rArc} 0 A ${rArc} ${rArc} 0 ${largeArc} 0 ${endX.toFixed(2)} ${endY.toFixed(2)} Z`;

    const midRad = thetaRad / 2;
    const labelR = 116;
    const labelX = labelR * Math.cos(midRad);
    const labelY = -labelR * Math.sin(midRad);

    return {
      arcPath,
      sectorPath,
      labelX,
      labelY,
      labelText: formatDeg(thetaDeg),
    };
  }, [angleState.principalDeg, angleState.principalRad]);

  // Animated rotation spiral path showing accumulated turns
  const spiralData = useMemo(() => {
    const totalDeg = angleState.angleDeg;
    const absDeg = Math.abs(totalDeg);
    // Keep initial base angle clean when k === 0; show spiral path when rotating or k !== 0
    if (absDeg < 2 || (Math.abs(totalDeg - baseAngleDeg) < 0.2 && angleState.k === 0)) {
      return null;
    }

    const turns = absDeg / 360;
    const rStart = 38;
    const maxSpan = Math.min(88, Math.max(22, turns * 24));
    const rEnd = rStart + maxSpan;

    const steps = Math.min(1200, Math.max(32, Math.ceil(absDeg / 2.5)));
    const points: string[] = [];
    const turnDots: { x: number; y: number; n: number }[] = [];

    for (let i = 0; i <= steps; i++) {
      const frac = i / steps;
      const deg = totalDeg * frac;
      const rad = (deg * Math.PI) / 180;
      const r = rStart + (rEnd - rStart) * frac;
      const x = r * Math.cos(rad);
      const y = -r * Math.sin(rad);
      points.push(`${i === 0 ? 'M' : 'L'} ${x.toFixed(2)} ${y.toFixed(2)}`);
    }

    const completedTurns = Math.floor(absDeg / 360);
    const maxDots = Math.min(completedTurns, 12);
    for (let m = 1; m <= maxDots; m++) {
      const frac = (m * 360) / absDeg;
      const r = rStart + (rEnd - rStart) * frac;
      turnDots.push({ x: r, y: 0, n: totalDeg >= 0 ? m : -m });
    }

    // Arrowhead at spiral tip
    const tipRad = (totalDeg * Math.PI) / 180;
    const tipX = rEnd * Math.cos(tipRad);
    const tipY = -rEnd * Math.sin(tipRad);
    const dirSign = totalDeg >= 0 ? 1 : -1;
    const tangentRad = tipRad + (dirSign * Math.PI) / 2;
    const arrowLen = 9;
    const ax1 = tipX - arrowLen * Math.cos(tangentRad - 0.45);
    const ay1 = tipY + arrowLen * Math.sin(tangentRad - 0.45);
    const ax2 = tipX - arrowLen * Math.cos(tangentRad + 0.45);
    const ay2 = tipY + arrowLen * Math.sin(tangentRad + 0.45);

    return {
      pathD: points.join(' '),
      arrowD: `M ${ax1.toFixed(2)} ${ay1.toFixed(2)} L ${tipX.toFixed(2)} ${tipY.toFixed(2)} L ${ax2.toFixed(2)} ${ay2.toFixed(2)}`,
      turnDots,
      color: totalDeg >= 0 ? '#D97706' : '#DC2626',
    };
  }, [angleState.angleDeg, angleState.k, baseAngleDeg]);

  return (
    <div className="w-full flex flex-col items-center select-none">
      <svg
        ref={svgRef}
        viewBox={`${-VIEWBOX_HALF} ${-VIEWBOX_HALF} ${VIEWBOX_HALF * 2} ${VIEWBOX_HALF * 2}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={`w-full max-w-[540px] aspect-square touch-none ${
          isDragging ? 'cursor-grabbing' : 'cursor-grab'
        }`}
        role="img"
        aria-label={`دائرة الوحدة التفاعلية لتمثيل الزاوية الموجهة ${formatDeg(basePrincipalDeg)} ودوراتها`}
      >
        <defs>
          <pattern
            id="grid-pattern"
            width={RADIUS / 4}
            height={RADIUS / 4}
            patternUnits="userSpaceOnUse"
            x="0"
            y="0"
          >
            <path
              d={`M ${RADIUS / 4} 0 L 0 0 0 ${RADIUS / 4}`}
              fill="none"
              stroke="#E2E8F0"
              strokeWidth="0.8"
            />
          </pattern>
        </defs>

        {/* Coordinate Grid */}
        <rect
          x={-VIEWBOX_HALF}
          y={-VIEWBOX_HALF}
          width={VIEWBOX_HALF * 2}
          height={VIEWBOX_HALF * 2}
          fill="url(#grid-pattern)"
          opacity="0.7"
        />

        {/* Unit Circle */}
        <circle
          cx="0"
          cy="0"
          r={RADIUS}
          fill="#FFFFFF"
          fillOpacity="0.7"
          stroke="#94A3B8"
          strokeWidth="2"
        />

        {/* X-Axis */}
        <line
          x1={-VIEWBOX_HALF + 14}
          y1="0"
          x2={VIEWBOX_HALF - 14}
          y2="0"
          stroke="#475569"
          strokeWidth="1.5"
        />
        <polygon
          points={`${VIEWBOX_HALF - 10},0 ${VIEWBOX_HALF - 20},-4 ${VIEWBOX_HALF - 20},4`}
          fill="#475569"
        />
        <polygon
          points={`${-VIEWBOX_HALF + 10},0 ${-VIEWBOX_HALF + 20},-4 ${-VIEWBOX_HALF + 20},4`}
          fill="#475569"
        />

        {/* Y-Axis */}
        <line
          x1="0"
          y1={-VIEWBOX_HALF + 14}
          x2="0"
          y2={VIEWBOX_HALF - 14}
          stroke="#475569"
          strokeWidth="1.5"
        />
        <polygon
          points={`0,${-VIEWBOX_HALF + 10} -4,${-VIEWBOX_HALF + 20} 4,${-VIEWBOX_HALF + 20}`}
          fill="#475569"
        />
        <polygon
          points={`0,${VIEWBOX_HALF - 10} -4,${VIEWBOX_HALF - 20} 4,${VIEWBOX_HALF - 20}`}
          fill="#475569"
        />

        {/* Axis Labels */}
        <text
          x={VIEWBOX_HALF - 18}
          y="-10"
          textAnchor="end"
          className="fill-slate-700 text-[11px] font-semibold"
        >
          س+
        </text>
        <text
          x={-VIEWBOX_HALF + 18}
          y="-10"
          textAnchor="start"
          className="fill-slate-500 text-[11px] font-medium"
        >
          س-
        </text>
        <text
          x="10"
          y={-VIEWBOX_HALF + 22}
          textAnchor="start"
          className="fill-slate-700 text-[11px] font-semibold"
        >
          ص+
        </text>
        <text
          x="10"
          y={VIEWBOX_HALF - 14}
          textAnchor="start"
          className="fill-slate-500 text-[11px] font-medium"
        >
          ص-
        </text>

        {/* Cardinal Degree Markers */}
        <g className="math-ltr text-[11px] font-medium fill-slate-500">
          <text x={RADIUS + 10} y="16" textAnchor="start">
            0° / 360°
          </text>
          <text x="0" y={-RADIUS - 12} textAnchor="middle">
            90°
          </text>
          <text x={-RADIUS - 10} y="-8" textAnchor="end">
            180°
          </text>
          <text x="0" y={RADIUS + 20} textAnchor="middle">
            270°
          </text>
        </g>

        {/* Principal Measure Arc (Emerald) */}
        {principalArc && (
          <g>
            <path d={principalArc.sectorPath} fill="#059669" fillOpacity="0.1" />
            <path
              d={principalArc.arcPath}
              fill="none"
              stroke="#059669"
              strokeWidth="4"
              strokeLinecap="round"
            />
            {angleState.principalDeg > 16 && (
              <g>
                <rect
                  x={principalArc.labelX - 20}
                  y={principalArc.labelY - 10}
                  width="40"
                  height="20"
                  rx="5"
                  fill="#ECFDF5"
                  stroke="#059669"
                  strokeWidth="1"
                />
                <text
                  x={principalArc.labelX}
                  y={principalArc.labelY + 4}
                  textAnchor="middle"
                  className="math-ltr fill-emerald-800 text-[11px] font-bold"
                >
                  {principalArc.labelText}
                </text>
              </g>
            )}
          </g>
        )}

        {/* Animated Rotation Spiral Path */}
        {spiralData && (
          <g>
            <path
              d={spiralData.pathD}
              fill="none"
              stroke={spiralData.color}
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity="0.9"
            />
            <path
              d={spiralData.arrowD}
              fill="none"
              stroke={spiralData.color}
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {spiralData.turnDots.map((dot) => (
              <circle
                key={dot.n}
                cx={dot.x}
                cy={dot.y}
                r="3.3"
                fill="#FFFFFF"
                stroke={spiralData.color}
                strokeWidth="1.8"
              />
            ))}
          </g>
        )}

        {/* Fixed Reference Line at basePrincipalDeg */}
        <line
          x1="0"
          y1="0"
          x2={fixedRefX}
          y2={fixedRefY}
          stroke="#E11D48"
          strokeWidth="1.2"
          strokeDasharray="4 4"
          opacity="0.45"
        />

        {/* Fixed Initial Side on Positive X-Axis (Navy) */}
        <line
          x1="0"
          y1="0"
          x2={RADIUS + 26}
          y2="0"
          stroke="#0F172A"
          strokeWidth="3.5"
          strokeLinecap="round"
        />
        <polygon
          points={`${RADIUS + 32},0 ${RADIUS + 20},-5 ${RADIUS + 20},5`}
          fill="#0F172A"
        />
        <text
          x={RADIUS - 42}
          y="-10"
          textAnchor="middle"
          className="fill-slate-900 text-[11px] font-bold"
        >
          الضلع الابتدائي
        </text>

        {/* Movable Terminal Side (Cobalt Blue) */}
        <line
          x1="0"
          y1="0"
          x2={termRayEndX}
          y2={termRayEndY}
          stroke="#0284C7"
          strokeWidth="3.8"
          strokeLinecap="round"
        />

        {/* Fixed Clear Point at basePrincipalDeg on Circumference (Rose) */}
        <g transform={`translate(${fixedRefX}, ${fixedRefY})`}>
          {angleState.isAlignedWithBase && (
            <circle
              r="15"
              fill="none"
              stroke="#E11D48"
              strokeWidth="2"
              opacity="0.6"
            />
          )}
          <circle
            r="8.5"
            fill="#E11D48"
            stroke="#FFFFFF"
            strokeWidth="2.5"
          />
          <g transform={`translate(${fixedLabelOffsetX}, ${fixedLabelOffsetY})`}>
            <rect
              x="0"
              y="-14"
              width={fixedLabelBoxWidth}
              height="20"
              rx="5"
              fill="#FFF1F2"
              stroke="#FDA4AF"
              strokeWidth="1"
            />
            <text
              x={fixedLabelBoxWidth / 2}
              y="0"
              textAnchor="middle"
              className="fill-rose-800 text-[10px] font-bold"
            >
              {fixedLabelText}
            </text>
          </g>
        </g>

        {/* Origin Center */}
        <circle cx="0" cy="0" r="4.5" fill="#0F172A" stroke="#FFFFFF" strokeWidth="1.5" />

        {/* Terminal Side Drag Handle (Cobalt Blue) */}
        <g transform={`translate(${termX}, ${termY})`}>
          <circle
            r="24"
            fill="#0284C7"
            fillOpacity={isDragging ? '0.18' : '0.07'}
          />
          <circle
            r="6.5"
            fill="#0284C7"
            stroke="#FFFFFF"
            strokeWidth="2"
          />
        </g>
      </svg>

      {/* Clean Legend */}
      <div className="mt-3 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-slate-600">
        <div className="flex items-center gap-1.5">
          <span className="inline-block w-4 h-1 bg-slate-900 rounded" aria-hidden="true" />
          <span>الضلع الابتدائي</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="inline-block w-4 h-1 bg-sky-600 rounded" aria-hidden="true" />
          <span>ضلع النهاية (قابل للسحب)</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="inline-block w-3 h-3 rounded-full bg-rose-600 border border-white" aria-hidden="true" />
          <span>النقطة الثابتة عند {formatDeg(basePrincipalDeg)}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="inline-block w-4 h-1 bg-emerald-600 rounded" aria-hidden="true" />
          <span>قوس القياس الرئيس</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="inline-block w-4 h-0.5 bg-amber-600 rounded" aria-hidden="true" />
          <span>مسار الدورات المتراكمة</span>
        </div>
      </div>
    </div>
  );
};
