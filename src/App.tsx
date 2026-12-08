import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  DEFAULT_INITIAL_ANGLE_DEG,
  computeAngleState,
  formatDeg,
  formatRadFromDeg,
  formatFormulaParts,
  formatTurnLabelArabic,
  parseTeacherAngleInput,
} from './utils/angleMath';
import { UnitCircleCanvas } from './components/UnitCircleCanvas';
import { Play, Square, RotateCw, RotateCcw, Minus } from 'lucide-react';

export default function App() {
  const [baseAngleDeg, setBaseAngleDeg] = useState<number>(DEFAULT_INITIAL_ANGLE_DEG);
  const [angleDeg, setAngleDeg] = useState<number>(DEFAULT_INITIAL_ANGLE_DEG);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);

  // Manual teacher input state
  const [inputText, setInputText] = useState<string>('45');
  const [inputUnit, setInputUnit] = useState<'deg' | 'rad'>('deg');
  const [inputError, setInputError] = useState<string>('');

  // Dynamic unlimited turn range visited in current session
  const [turnRange, setTurnRange] = useState<{ min: number; max: number }>({
    min: 0,
    max: 0,
  });

  const angleRef = useRef<number>(angleDeg);
  angleRef.current = angleDeg;

  const playFrameRef = useRef<number | null>(null);
  const turnAnimRef = useRef<number | null>(null);
  const targetAngleRef = useRef<number>(DEFAULT_INITIAL_ANGLE_DEG);
  const playTargetRef = useRef<number>(DEFAULT_INITIAL_ANGLE_DEG + 360);

  const baseState = useMemo(() => computeAngleState(baseAngleDeg), [baseAngleDeg]);
  const basePrincipalDeg = baseState.principalDeg;

  const angleState = useMemo(
    () => computeAngleState(angleDeg, basePrincipalDeg),
    [angleDeg, basePrincipalDeg]
  );

  // Expand dynamic turn list whenever k reaches a new integer turn (positive or negative)
  useEffect(() => {
    setTurnRange((prev) => {
      const nextMin = Math.min(prev.min, angleState.k);
      const nextMax = Math.max(prev.max, angleState.k);
      if (nextMin === prev.min && nextMax === prev.max) return prev;
      return { min: nextMin, max: nextMax };
    });
  }, [angleState.k]);

  const stopTurnAnimation = useCallback(() => {
    if (turnAnimRef.current !== null) {
      cancelAnimationFrame(turnAnimRef.current);
      turnAnimRef.current = null;
    }
  }, []);

  const stopAllMotion = useCallback(() => {
    if (playFrameRef.current !== null) {
      cancelAnimationFrame(playFrameRef.current);
      playFrameRef.current = null;
    }
    stopTurnAnimation();
    setIsPlaying(false);
  }, [stopTurnAnimation]);

  // Continuous counterclockwise rotation with magnetic auto-stop at the fixed reference point
  useEffect(() => {
    if (!isPlaying) {
      if (playFrameRef.current !== null) {
        cancelAnimationFrame(playFrameRef.current);
        playFrameRef.current = null;
      }
      return;
    }

    let lastTime = performance.now();
    const baseDegPerSec = 120;

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const current = angleRef.current;
      const target = playTargetRef.current;
      const remaining = target - current;

      if (remaining <= 0.35) {
        targetAngleRef.current = target;
        setAngleDeg(target);
        setIsPlaying(false);
        playFrameRef.current = null;
        return;
      }

      // Smooth magnetic deceleration in the final 10° before settling on the fixed point
      const speedFactor = remaining < 10 ? Math.max(0.22, remaining / 10) : 1;
      const step = baseDegPerSec * speedFactor * dt;

      if (step >= remaining) {
        targetAngleRef.current = target;
        setAngleDeg(target);
        setIsPlaying(false);
        playFrameRef.current = null;
        return;
      }

      setAngleDeg(current + step);
      playFrameRef.current = requestAnimationFrame(tick);
    };

    playFrameRef.current = requestAnimationFrame(tick);
    return () => {
      if (playFrameRef.current !== null) {
        cancelAnimationFrame(playFrameRef.current);
        playFrameRef.current = null;
      }
    };
  }, [isPlaying]);

  useEffect(() => {
    return () => {
      stopAllMotion();
    };
  }, [stopAllMotion]);

  const animateAngleSmooth = useCallback(
    (fromDeg: number, toDeg: number, duration = 900) => {
      stopAllMotion();
      targetAngleRef.current = toDeg;

      const startTime = performance.now();
      const animate = (now: number) => {
        const elapsed = now - startTime;
        const t = Math.min(1, elapsed / duration);
        const eased = 1 - Math.pow(1 - t, 3);
        setAngleDeg(fromDeg + (toDeg - fromDeg) * eased);

        if (t < 1) {
          turnAnimRef.current = requestAnimationFrame(animate);
        } else {
          setAngleDeg(toDeg);
          turnAnimRef.current = null;
        }
      };

      turnAnimRef.current = requestAnimationFrame(animate);
    },
    [stopAllMotion]
  );

  const handleStartRotation = () => {
    const current = angleRef.current;
    const nearestM = Math.round((current - basePrincipalDeg) / 360);
    const nearestT = basePrincipalDeg + 360 * nearestM;

    let nextTarget: number;
    if (Math.abs(current - nearestT) < 0.05) {
      nextTarget = nearestT + 360;
    } else if (nearestT > current) {
      nextTarget = nearestT;
    } else {
      nextTarget = nearestT + 360;
    }

    playTargetRef.current = nextTarget;
    stopTurnAnimation();
    setIsPlaying(true);
  };

  const handleStopRotation = () => {
    stopAllMotion();
  };

  const animateTurnBy = useCallback(
    (deltaDeg: number) => {
      const wasAnimatingTurn = turnAnimRef.current !== null;
      const baseDeg = wasAnimatingTurn ? targetAngleRef.current : angleRef.current;
      const startDeg = angleRef.current;
      const targetDeg = baseDeg + deltaDeg;
      animateAngleSmooth(startDeg, targetDeg, 950);
    },
    [animateAngleSmooth]
  );

  const handleAddFullTurn = () => {
    animateTurnBy(360);
  };

  const handleSubtractFullTurn = () => {
    animateTurnBy(-360);
  };

  const handleReset = () => {
    stopAllMotion();
    targetAngleRef.current = baseAngleDeg;
    setAngleDeg(baseAngleDeg);
    const baseK = computeAngleState(baseAngleDeg).k;
    setTurnRange({ min: Math.min(0, baseK), max: Math.max(0, baseK) });
  };

  const handleManualAngleChange = useCallback(
    (newDeg: number) => {
      stopAllMotion();
      targetAngleRef.current = newDeg;
      setAngleDeg(newDeg);
    },
    [stopAllMotion]
  );

  const handleApplyInitialAngle = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedDeg = parseTeacherAngleInput(inputText, inputUnit);
    if (parsedDeg === null) {
      setInputError(
        inputUnit === 'deg'
          ? 'أدخل قيمة صحيحة بالدرجات مثل 45 أو -60'
          : 'أدخل قيمة صحيحة بالراديان مثل π/4 أو -7π/2 أو 1.5'
      );
      return;
    }

    setInputError('');
    const newState = computeAngleState(parsedDeg);
    setBaseAngleDeg(parsedDeg);
    setTurnRange({
      min: Math.min(0, newState.k),
      max: Math.max(0, newState.k),
    });

    const startFrom = Math.abs(parsedDeg) > 360 ? 0 : angleRef.current;
    const duration = Math.min(1800, Math.max(700, Math.abs(parsedDeg - startFrom) * 2.2));
    animateAngleSmooth(startFrom, parsedDeg, duration);
  };

  const handleUnitSwitch = (unit: 'deg' | 'rad') => {
    if (unit === inputUnit) return;
    const parsedCurrent = parseTeacherAngleInput(inputText, inputUnit);
    if (parsedCurrent !== null) {
      if (unit === 'rad') {
        setInputText(formatRadFromDeg(parsedCurrent).primary.replace(' rad', ''));
      } else {
        setInputText(String(Number(parsedCurrent.toFixed(2))));
      }
    }
    setInputUnit(unit);
    setInputError('');
  };

  const formula = useMemo(() => formatFormulaParts(angleState), [angleState]);
  const principalRadInfo = useMemo(
    () => formatRadFromDeg(angleState.principalDeg),
    [angleState.principalDeg]
  );

  // Build unlimited dynamic turn progression rows from turnRange.min to turnRange.max
  const turnRows = useMemo(() => {
    const rows: {
      turn: number;
      label: string;
      degExpression: string;
      radExpression: string;
      totalDeg: number;
    }[] = [];

    const pDeg = angleState.principalDeg;
    const pDegText = formatDeg(pDeg);
    const pRadText = formatRadFromDeg(pDeg).primary;

    // Order: 0 first if inside range, then positive turns ascending (or ordered from min to max)
    // Ordering from 0 outward or min..max: when only positive turns exist, 0, 1, 2, 3...
    // When negative turns exist too, putting 0, then positives (or sorted ascending min..max with 0 highlighted)
    for (let t = turnRange.min; t <= turnRange.max; t++) {
      const totalDeg = pDeg + t * 360;
      const totalDegText = formatDeg(totalDeg);
      const totalRadText = formatRadFromDeg(totalDeg).primary;

      let degExpression = `${pDegText}`;
      let radExpression = `${pRadText}`;

      if (t === 0) {
        degExpression = `${pDegText} = ${pRadText}`;
        radExpression =
          principalRadInfo.isPiFraction && pDeg !== 0
            ? `≈ ${principalRadInfo.decimal} rad`
            : `${pRadText} راديان`;
      } else if (t === 1) {
        degExpression = `${pDegText} + 360° = ${totalDegText}`;
        radExpression = `${pRadText} + 2π = ${totalRadText}`;
      } else if (t > 1) {
        degExpression = `${pDegText} + ${t}(360°) = ${totalDegText}`;
        radExpression = `${pRadText} + ${t}(2π) = ${totalRadText}`;
      } else if (t === -1) {
        degExpression = `${pDegText} - 360° = ${totalDegText}`;
        radExpression = `${pRadText} - 2π = ${totalRadText}`;
      } else {
        const absT = Math.abs(t);
        degExpression = `${pDegText} - ${absT}(360°) = ${totalDegText}`;
        radExpression = `${pRadText} - ${absT}(2π) = ${totalRadText}`;
      }

      rows.push({
        turn: t,
        label: formatTurnLabelArabic(t),
        degExpression,
        radExpression,
        totalDeg,
      });
    }

    // Sort with 0 first, positive turns ascending, negative turns descending so start is always visible at top
    rows.sort((a, b) => {
      if (a.turn === 0) return -1;
      if (b.turn === 0) return 1;
      if (a.turn > 0 && b.turn > 0) return a.turn - b.turn;
      if (a.turn < 0 && b.turn < 0) return b.turn - a.turn;
      return b.turn - a.turn;
    });

    return rows;
  }, [turnRange.min, turnRange.max, angleState.principalDeg, principalRadInfo]);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Compact Header */}
      <header className="border-b border-slate-200 bg-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-6">
          <h1 className="text-lg sm:text-xl font-bold text-slate-900 whitespace-nowrap">
            القياس الرئيس للزاوية
          </h1>
          <span className="text-xs sm:text-sm text-slate-500 whitespace-nowrap">
            الصف الخامس العلمي · دائرة الوحدة
          </span>
        </div>
      </header>

      {/* Main Focused Workspace */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 flex flex-col gap-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Unit Circle & Controls */}
          <section className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-4 sm:p-6 flex flex-col gap-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900">
                دائرة الوحدة والزاوية الموجهة
              </h2>
              <span className="text-xs text-slate-500">
                اسحب ضلع النهاية أو استخدم أزرار الدوران
              </span>
            </div>

            <UnitCircleCanvas
              angleState={angleState}
              baseAngleDeg={baseAngleDeg}
              basePrincipalDeg={basePrincipalDeg}
              onAngleChange={handleManualAngleChange}
            />

            {/* Control Buttons */}
            <div className="pt-4 border-t border-slate-100 flex flex-col gap-2.5">
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handleStartRotation}
                  disabled={isPlaying}
                  className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:bg-sky-400 disabled:cursor-default text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Play className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>بدء الدوران</span>
                </button>

                <button
                  type="button"
                  onClick={handleStopRotation}
                  className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Square className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>إيقاف الحركة</span>
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={handleAddFullTurn}
                  className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-950 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
                >
                  <RotateCw className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>إضافة دورة كاملة</span>
                </button>

                <button
                  type="button"
                  onClick={handleSubtractFullTurn}
                  className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-950 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Minus className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>طرح دورة كاملة</span>
                </button>

                <button
                  type="button"
                  onClick={handleReset}
                  className="col-span-2 sm:col-span-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>إعادة إلى البداية</span>
                </button>
              </div>
            </div>
          </section>

          {/* Teacher Input & Synchronized Dual-Unit Measurements */}
          <section className="lg:col-span-5 flex flex-col gap-4">
            {/* Manual Initial Angle Selection */}
            <form
              onSubmit={handleApplyInitialAngle}
              className="rounded-xl border border-slate-200 bg-white p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <label
                  htmlFor="manual-angle-input"
                  className="text-sm font-bold text-slate-900"
                >
                  تحديد الزاوية الابتدائية يدوياً
                </label>

                <div
                  className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 border border-slate-200"
                  role="group"
                  aria-label="وحدة إدخال الزاوية"
                >
                  <button
                    type="button"
                    onClick={() => handleUnitSwitch('deg')}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      inputUnit === 'deg'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    الدرجة (°)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleUnitSwitch('rad')}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      inputUnit === 'rad'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    الراديان (rad)
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <input
                  id="manual-angle-input"
                  type="text"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder={inputUnit === 'deg' ? 'مثال: 45 أو -60' : 'مثال: π/4 أو -7π/2'}
                  className="math-ltr flex-1 min-w-0 h-11 px-3.5 rounded-lg border border-slate-300 bg-slate-50 text-base font-semibold text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-sky-600"
                />
                <button
                  type="submit"
                  className="h-11 px-5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  تطبيق
                </button>
              </div>

              {inputError ? (
                <p className="mt-2 text-xs text-red-600">{inputError}</p>
              ) : (
                <p className="mt-2 text-xs text-slate-500">
                  {inputUnit === 'deg'
                    ? 'يمكنك إدخال أي زاوية موجبة أو سالبة بالدرجات (مثل: 45، 135، -30).'
                    : 'يمكنك إدخال الراديان بدلالة π أو كقيمة عشرية (مثل: π/4، -7π/2، 2.5).'}
                </p>
              )}
            </form>

            {/* Live Accumulated Angle Equation (Degrees + Radians) */}
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="text-xs font-medium text-slate-500 mb-2">
                قياس الزاوية الموجهة الحالي (بالدرجات والراديان)
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3.5 text-center flex flex-col gap-1.5">
                <div className="math-ltr text-xl sm:text-2xl font-bold text-slate-900 tabular-nums">
                  {formula.turnsDegText ? (
                    <>
                      <span className="text-emerald-700">{formula.principalDegText}</span>{' '}
                      <span className="text-amber-700">{formula.turnsDegText}</span>{' '}
                      <span className="text-slate-500">=</span>{' '}
                      <span className="text-sky-700">{formula.totalDegText}</span>
                    </>
                  ) : (
                    <>
                      <span className="text-sky-700">{formula.totalDegText}</span>{' '}
                      <span className="text-slate-500">=</span>{' '}
                      <span className="text-emerald-700">{formula.totalRadText}</span>
                    </>
                  )}
                </div>

                {formula.turnsRadText && (
                  <div className="math-ltr text-base sm:text-lg font-semibold text-slate-700 tabular-nums">
                    <span className="text-emerald-700">{formula.principalRadText}</span>{' '}
                    <span className="text-amber-700">{formula.turnsRadText}</span>{' '}
                    <span className="text-slate-400">=</span>{' '}
                    <span className="text-sky-700">{formula.totalRadText}</span>
                  </div>
                )}

                <div className="mt-1 text-xs text-slate-600 tabular-nums">
                  عدد الدورات الكاملة:{' '}
                  <strong className="text-slate-900">{angleState.k}</strong>
                </div>
              </div>
            </div>

            {/* Principal Measure (Always in Degrees & Radians) */}
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-semibold text-emerald-800 mb-1">
                    القياس الرئيس للزاوية
                  </div>
                  <div className="math-ltr text-3xl font-bold text-emerald-900 tabular-nums">
                    {formatDeg(angleState.principalDeg)}
                  </div>
                  <div className="mt-1 text-sm font-bold text-emerald-800 tabular-nums">
                    <span className="math-ltr">{principalRadInfo.primary}</span>{' '}
                    {principalRadInfo.isPiFraction && <span>راديان</span>}
                  </div>
                </div>
                <div className="text-xs text-emerald-800 text-left max-w-[170px] leading-relaxed">
                  {angleState.isAlignedWithBase
                    ? `ضلع النهاية منطبق على النقطة الثابتة عند ${formatDeg(basePrincipalDeg)}`
                    : 'القياس الوحيد ضمن المجال 0° ≤ θ < 360°'}
                </div>
              </div>
            </div>

            {/* Dynamic Unlimited Coterminal Progression */}
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between gap-2 mb-3">
                <h2 className="text-sm font-bold text-slate-900">
                  قياسات الزاوية عند إكمال الدورات
                </h2>
                <span className="text-xs text-slate-500 tabular-nums">
                  ({turnRows.length})
                </span>
              </div>

              <div className="flex flex-col gap-2 max-h-[300px] overflow-y-auto pl-1">
                {turnRows.map((row) => {
                  const isCurrentStage =
                    angleState.isAlignedWithBase && angleState.k === row.turn;

                  return (
                    <div
                      key={row.turn}
                      className={`rounded-lg border px-3.5 py-2.5 flex items-center justify-between gap-3 transition-colors ${
                        isCurrentStage
                          ? 'border-sky-600 bg-sky-50 text-sky-950'
                          : 'border-slate-200 bg-slate-50/60 text-slate-800'
                      }`}
                    >
                      <span className="text-xs font-semibold shrink-0">{row.label}</span>
                      <div className="flex flex-col items-end text-left">
                        <span className="math-ltr text-xs sm:text-sm font-bold tabular-nums">
                          {row.degExpression}
                        </span>
                        <span className="math-ltr text-[11px] font-medium text-slate-600 tabular-nums">
                          {row.radExpression}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              <p className="mt-3 text-xs text-slate-600 leading-relaxed">
                جميع هذه القياسات تشترك في ضلع النهاية نفسه عند النقطة الثابتة، وقياسها الرئيس ثابت وهو{' '}
                <span className="math-ltr font-bold text-emerald-700">
                  {formatDeg(angleState.principalDeg)} ({principalRadInfo.primary})
                </span>
                .
              </p>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
