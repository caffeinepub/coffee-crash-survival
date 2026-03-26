import { useCallback, useEffect, useRef, useState } from "react";

// ─── Types ────────────────────────────────────────────────────────────────────

type GamePhase = "start" | "playing" | "gameover" | "win";
type MiniGameType =
  | "bugSquash"
  | "typeSprint"
  | "pourCoffee"
  | "slapAwake"
  | "fixBug";

interface Bug {
  id: number;
  x: number;
  y: number;
  speed: number;
  direction: "lr" | "rl";
  squashed: boolean;
  startX: number;
  startTime: number;
}

interface SlapEffect {
  id: number;
  x: number;
  y: number;
}

interface BugCodeScenario {
  code: string[];
  bugLine: number;
  options: string[];
  correct: number;
  explanation: string;
}

// ─── Constants ────────────────────────────────────────────────────────────────

const GAME_DURATION = 90;
const ENERGY_DRAIN_RATE = 1; // per second
const MINI_GAME_INTERVAL_MIN = 8000;
const MINI_GAME_INTERVAL_MAX = 12000;
const MINI_GAME_TIMEOUT = 10000;
const ENERGY_SUCCESS = 20;
const ENERGY_FAIL = -10;

const TYPE_SPRINT_KEYS = "ASDFGHJKLQWERTYUIOPZXCVBNM".split("");

const CODE_SCENARIOS: BugCodeScenario[] = [
  {
    code: [
      "function greet(name) {",
      "  console.log('Hello ' + name)",
      "  return name.toUpperCase()",
      "}",
    ],
    bugLine: 1,
    options: [
      "Missing semicolon at end",
      "Wrong quotes used",
      "Function not exported",
    ],
    correct: 0,
    explanation: "Missing semicolon on console.log",
  },
  {
    code: [
      "const items = [1, 2, 3, 4, 5];",
      "const doubled = items.map(x => x * x);",
      "console.log(doubled);",
    ],
    bugLine: 1,
    options: [
      "Should use forEach instead",
      "x * x doubles x — should be x * 2",
      "Missing return statement",
    ],
    correct: 1,
    explanation: "x * x squares, not doubles",
  },
  {
    code: [
      "async function fetchData() {",
      "  const res = fetch('https://api.example.com');",
      "  const data = await res.json();",
      "  return data;",
      "}",
    ],
    bugLine: 1,
    options: [
      "Missing await before fetch",
      "Wrong URL format",
      "Should use axios instead",
    ],
    correct: 0,
    explanation: "Missing await before fetch()",
  },
  {
    code: [
      "let counter = 0;",
      "for (let i = 0; i <= 10; i++) {",
      "  counter += i;",
      "}",
      "console.log(counter); // expected: 45",
    ],
    bugLine: 1,
    options: [
      "Should use var not let",
      "Loop should be i < 10 not i <= 10",
      "counter should start at 1",
    ],
    correct: 1,
    explanation: "i <= 10 includes 10, making sum 55 not 45",
  },
  {
    code: [
      "const obj = { name: 'Dev', age: 25 };",
      "const { name, job } = obj;",
      "console.log(name, job);",
    ],
    bugLine: 1,
    options: [
      "Should use dot notation",
      "Destructuring 'job' which doesn't exist",
      "Missing semicolon",
    ],
    correct: 1,
    explanation: "obj has no 'job' property — will be undefined",
  },
  {
    code: [
      "function divide(a, b) {",
      "  return a / b;",
      "}",
      "console.log(divide(10, 0));",
    ],
    bugLine: 3,
    options: [
      "Division by zero, no guard",
      "Wrong function name",
      "Missing return type",
    ],
    correct: 0,
    explanation: "Dividing by zero returns Infinity with no error",
  },
];

// ─── Utility ──────────────────────────────────────────────────────────────────

function randomBetween(min: number, max: number) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function generateBugs(): Bug[] {
  return Array.from({ length: 8 }, (_, i) => ({
    id: i,
    x: randomBetween(40, 200),
    y: randomBetween(60, 280),
    speed: randomBetween(30, 80),
    direction: Math.random() > 0.5 ? "lr" : "rl",
    squashed: false,
    startX: randomBetween(0, 300),
    startTime: Date.now() + randomBetween(0, 3000),
  }));
}

function generateTypeKeys(): string[] {
  const shuffled = [...TYPE_SPRINT_KEYS].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, 6);
}

// ─── Sub-components ───────────────────────────────────────────────────────────

// Laptop SVG for start screen
function LaptopSVG({ lidAngle }: { lidAngle: number }) {
  const lidTransform = `rotate(${-lidAngle}, 200, 160)`;
  return (
    <svg
      width="400"
      height="300"
      viewBox="0 0 400 300"
      aria-label="Laptop computer"
      role="img"
      style={{ filter: "drop-shadow(0 0 20px rgba(0,255,65,0.4))" }}
    >
      {/* Base */}
      <rect
        x="60"
        y="200"
        width="280"
        height="20"
        rx="4"
        fill="#0a1a0a"
        stroke="#00ff41"
        strokeWidth="1.5"
      />
      <rect
        x="40"
        y="215"
        width="320"
        height="10"
        rx="2"
        fill="#061006"
        stroke="#00ff41"
        strokeWidth="1"
      />
      {/* Keyboard area */}
      <rect
        x="80"
        y="165"
        width="240"
        height="35"
        rx="2"
        fill="#040d04"
        stroke="#00ff41"
        strokeWidth="1"
      />
      {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
        <rect
          key={`kb-${i}`}
          x={90 + i * 24}
          y="172"
          width="18"
          height="10"
          rx="1"
          fill="#061306"
          stroke="#00cc33"
          strokeWidth="0.5"
        />
      ))}
      {/* Lid (rotates when dragging) */}
      <g transform={lidTransform}>
        <rect
          x="75"
          y="40"
          width="250"
          height="125"
          rx="4"
          fill="#050e05"
          stroke="#00ff41"
          strokeWidth="2"
        />
        <rect
          x="80"
          y="45"
          width="240"
          height="115"
          rx="2"
          fill="#000"
          stroke="#00aa22"
          strokeWidth="1"
        />
        {/* Screen content */}
        {lidAngle < 10 && (
          <>
            <text
              x="200"
              y="95"
              textAnchor="middle"
              fill="#00ff41"
              fontFamily="'Share Tech Mono', monospace"
              fontSize="11"
              opacity="0.9"
            >
              COFFEE CRASH
            </text>
            <text
              x="200"
              y="115"
              textAnchor="middle"
              fill="#00cc33"
              fontFamily="'Share Tech Mono', monospace"
              fontSize="8"
            >
              SURVIVAL v1.0
            </text>
            <text
              x="200"
              y="140"
              textAnchor="middle"
              fill="#006611"
              fontFamily="'Share Tech Mono', monospace"
              fontSize="7"
            >
              tap to start...
            </text>
          </>
        )}
        {lidAngle >= 10 && (
          <>
            <text
              x="200"
              y="100"
              textAnchor="middle"
              fill="#00ff41"
              fontFamily="'Share Tech Mono', monospace"
              fontSize="9"
              className="blink-text"
            >
              BOOTING...
            </text>
            <text
              x="200"
              y="120"
              textAnchor="middle"
              fill="#00cc33"
              fontFamily="'Share Tech Mono', monospace"
              fontSize="7"
            >
              {Math.round((lidAngle / 90) * 100)}%
            </text>
          </>
        )}
      </g>
      {/* Hinge */}
      <rect
        x="180"
        y="157"
        width="40"
        height="8"
        rx="2"
        fill="#0a1a0a"
        stroke="#00ff41"
        strokeWidth="1"
      />
    </svg>
  );
}

// Energy/Caffeine bar
function StatusBar({
  label,
  value,
  max,
  color,
  warn,
  danger,
}: {
  label: string;
  value: number;
  max: number;
  color: string;
  warn: number;
  danger: number;
}) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  const isDanger = value <= danger;
  const isWarn = value <= warn && !isDanger;

  const barColor = isDanger ? "#ff0040" : isWarn ? "#ff6b35" : color;
  const borderColor = isDanger ? "#ff0040" : isWarn ? "#ff6b35" : color;
  const glowClass = isDanger
    ? "glow-red"
    : isWarn
      ? "glow-orange"
      : "glow-green";

  return (
    <div className="flex items-center gap-3">
      <span
        style={{
          color: borderColor,
          fontSize: 11,
          fontFamily: "'Share Tech Mono', monospace",
          minWidth: 80,
        }}
      >
        {label}
      </span>
      <div
        style={{
          flex: 1,
          height: 14,
          background: "#050505",
          border: `1px solid ${borderColor}`,
          position: "relative",
          overflow: "hidden",
        }}
        className={isDanger ? "glow-red" : ""}
      >
        <div
          style={{
            width: `${pct}%`,
            height: "100%",
            background: barColor,
            transition: "width 0.3s ease, background 0.5s ease",
            boxShadow: `0 0 6px ${barColor}`,
          }}
        />
        {/* Chunky pixel segments */}
        {Array.from({ length: 20 }, (_, i) => (
          <div
            key={`offset-${i * 5}`}
            style={{
              position: "absolute",
              left: `${i * 5}%`,
              top: 0,
              bottom: 0,
              width: 1,
              background: "rgba(0,0,0,0.4)",
            }}
          />
        ))}
      </div>
      <span
        style={{
          color: barColor,
          fontSize: 11,
          minWidth: 40,
          textAlign: "right",
          fontFamily: "'Share Tech Mono', monospace",
        }}
      >
        {Math.round(pct)}%
      </span>
      {isDanger && (
        <span style={{ color: "#ff0040", fontSize: 10 }} className="blink-text">
          CRIT!
        </span>
      )}
      {isWarn && <span style={{ color: "#ff6b35", fontSize: 10 }}>WARN</span>}
      <span
        className={`${glowClass}`}
        style={{
          width: 8,
          height: 8,
          borderRadius: "50%",
          background: barColor,
          display: "inline-block",
        }}
      />
    </div>
  );
}

// ─── Mini-Game Components ─────────────────────────────────────────────────────

function BugSquashGame({
  onComplete,
  onFail,
}: { onComplete: () => void; onFail: () => void }) {
  const [bugs, setBugs] = useState<Bug[]>(generateBugs);
  const [squashedCount, setSquashedCount] = useState(0);
  const [timeLeft, setTimeLeft] = useState(10);
  const [splats, setSplats] = useState<{ id: number; x: number; y: number }[]>(
    [],
  );
  const animFrameRef = useRef<number | null>(null);
  const lastTickRef = useRef(Date.now());
  const completedRef = useRef(false);

  const handleSquash = useCallback(
    (bugId: number, element: HTMLElement) => {
      const rect = element.getBoundingClientRect();
      setSplats((prev) => [
        ...prev,
        {
          id: Date.now(),
          x: rect.left + rect.width / 2,
          y: rect.top + rect.height / 2,
        },
      ]);
      setBugs((prev) =>
        prev.map((b) => (b.id === bugId ? { ...b, squashed: true } : b)),
      );
      const newCount = squashedCount + 1;
      setSquashedCount(newCount);
      if (newCount >= 5 && !completedRef.current) {
        completedRef.current = true;
        setTimeout(onComplete, 400);
      }
    },
    [squashedCount, onComplete],
  );

  // Move bugs
  useEffect(() => {
    const tick = () => {
      const now = Date.now();
      lastTickRef.current = now;
      setBugs((prev) =>
        prev.map((b) => {
          if (b.squashed) return b;
          if (now < b.startTime) return b;
          const elapsed = (now - b.startTime) / 1000;
          const delta = b.speed * elapsed;
          return {
            ...b,
            x: b.direction === "lr" ? b.startX + delta : b.startX - delta,
          };
        }),
      );
      animFrameRef.current = requestAnimationFrame(tick);
    };
    animFrameRef.current = requestAnimationFrame(tick);
    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, []);

  // Timer
  useEffect(() => {
    const interval = setInterval(() => {
      setTimeLeft((t) => {
        if (t <= 1) {
          clearInterval(interval);
          if (!completedRef.current) {
            completedRef.current = true;
            onFail();
          }
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [onFail]);

  return (
    <div
      style={{
        position: "relative",
        width: "100%",
        height: 360,
        background: "#020802",
        border: "1px solid #00ff41",
        overflow: "hidden",
      }}
    >
      {/* Header */}
      <div
        style={{
          padding: "8px 12px",
          borderBottom: "1px solid #00ff41",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <span style={{ color: "#00ff41", fontSize: 12 }} className="font-pixel">
          🐛 BUG SQUASH
        </span>
        <div style={{ display: "flex", gap: 16, fontSize: 11 }}>
          <span style={{ color: squashedCount >= 5 ? "#00ff41" : "#ff6b35" }}>
            SQUASHED: {squashedCount}/5
          </span>
          <span
            style={{ color: timeLeft <= 3 ? "#ff0040" : "#00ff41" }}
            className={timeLeft <= 3 ? "blink-text" : ""}
          >
            ⏱ {timeLeft}s
          </span>
        </div>
      </div>
      <div style={{ padding: "8px 12px", color: "#006611", fontSize: 10 }}>
        CLICK THE BUGS BEFORE THEY ESCAPE! Squash 5 to win.
      </div>

      {/* Bug area */}
      <div style={{ position: "relative", height: 260, margin: "0 8px" }}>
        {bugs.map((bug) => {
          if (bug.squashed) return null;
          const xPct = Math.max(0, Math.min(90, (bug.x / 400) * 100));
          const yPct = Math.max(5, Math.min(85, (bug.y / 320) * 100));
          return (
            <button
              type="button"
              key={bug.id}
              data-ocid={`bugSquash.bug.${bug.id + 1}` as any}
              onClick={(e) => {
                e.stopPropagation();
                handleSquash(bug.id, e.currentTarget as HTMLElement);
              }}
              onTouchStart={(e) => {
                e.preventDefault();
                e.stopPropagation();
                handleSquash(bug.id, e.currentTarget as HTMLElement);
              }}
              style={{
                position: "absolute",
                background: "none",
                border: "none",
                padding: 0,
                left: `${xPct}%`,
                top: `${yPct}%`,
                fontSize: 28,
                cursor: "crosshair",
                transition: "none",
                lineHeight: 1,
                transform: bug.direction === "rl" ? "scaleX(-1)" : "scaleX(1)",
                filter: "drop-shadow(0 0 4px rgba(0,255,0,0.3))",
                zIndex: 10,
              }}
            >
              🐛
            </button>
          );
        })}
      </div>

      {/* Splats */}
      {splats.map((s) => (
        <div
          key={s.id}
          className="slap-effect"
          style={{
            position: "fixed",
            left: s.x - 16,
            top: s.y - 16,
            fontSize: 28,
            pointerEvents: "none",
            zIndex: 9999,
          }}
        >
          💥
        </div>
      ))}
    </div>
  );
}

function TypeSprintGame({
  onComplete,
  onFail,
}: { onComplete: () => void; onFail: () => void }) {
  const [keys] = useState(generateTypeKeys);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [timeLeft, setTimeLeft] = useState(10);
  const [flashCorrect, setFlashCorrect] = useState(false);
  const [flashWrong, setFlashWrong] = useState(false);
  const completedRef = useRef(false);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (completedRef.current) return;
      const pressed = e.key.toUpperCase();
      if (pressed === keys[currentIndex]) {
        setFlashCorrect(true);
        setTimeout(() => setFlashCorrect(false), 200);
        const next = currentIndex + 1;
        if (next >= keys.length) {
          completedRef.current = true;
          setTimeout(onComplete, 300);
        } else {
          setCurrentIndex(next);
        }
      } else if (pressed.length === 1 && /[A-Z]/.test(pressed)) {
        setFlashWrong(true);
        setTimeout(() => setFlashWrong(false), 200);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [keys, currentIndex, onComplete]);

  useEffect(() => {
    const interval = setInterval(() => {
      setTimeLeft((t) => {
        if (t <= 1) {
          clearInterval(interval);
          if (!completedRef.current) {
            completedRef.current = true;
            onFail();
          }
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [onFail]);

  return (
    <div
      style={{
        width: "100%",
        background: "#020802",
        border: "1px solid #00ff41",
        padding: 0,
        overflow: "hidden",
      }}
    >
      {/* Header */}
      <div
        style={{
          padding: "8px 12px",
          borderBottom: "1px solid #00ff41",
          display: "flex",
          justifyContent: "space-between",
        }}
      >
        <span style={{ color: "#00ff41", fontSize: 12 }} className="font-pixel">
          ⌨️ TYPE SPRINT
        </span>
        <span
          style={{ color: timeLeft <= 3 ? "#ff0040" : "#00ff41", fontSize: 11 }}
          className={timeLeft <= 3 ? "blink-text" : ""}
        >
          ⏱ {timeLeft}s
        </span>
      </div>
      <div style={{ padding: "8px 16px", color: "#006611", fontSize: 10 }}>
        PRESS THE HIGHLIGHTED KEY ON YOUR KEYBOARD! Complete all 6.
      </div>

      {/* Key sequence */}
      <div
        style={{
          display: "flex",
          justifyContent: "center",
          gap: 12,
          padding: "16px 0",
        }}
      >
        {keys.map((k, i) => {
          const isCurrent = i === currentIndex && !completedRef.current;
          const isDone = i < currentIndex;
          return (
            <div
              key={k}
              className={isCurrent ? "key-active" : ""}
              style={{
                width: 52,
                height: 52,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                border: `2px solid ${isDone ? "#003311" : isCurrent ? "#00ff41" : "#004422"}`,
                background: isDone
                  ? "#001a09"
                  : isCurrent
                    ? "rgba(0,255,65,0.1)"
                    : "#010901",
                color: isDone ? "#003311" : isCurrent ? "#00ff41" : "#004422",
                fontSize: 22,
                fontFamily: "'Share Tech Mono', monospace",
                fontWeight: "bold",
                transition: "all 0.15s",
                position: "relative",
              }}
            >
              {isDone ? "✓" : k}
              {isDone && (
                <div
                  style={{
                    position: "absolute",
                    inset: 0,
                    background: "rgba(0,255,65,0.05)",
                  }}
                />
              )}
            </div>
          );
        })}
      </div>

      {/* Progress */}
      <div
        style={{
          margin: "0 16px 8px",
          display: "flex",
          gap: 4,
          alignItems: "center",
        }}
      >
        <span style={{ color: "#00ff41", fontSize: 10 }}>PROGRESS:</span>
        {keys.map((k, i) => (
          <div
            key={`prog-${k}`}
            style={{
              width: 20,
              height: 8,
              background: i < currentIndex ? "#00ff41" : "#011a01",
              border: "1px solid #004422",
            }}
          />
        ))}
      </div>

      {/* Feedback */}
      {flashCorrect && (
        <div
          style={{
            textAlign: "center",
            color: "#00ff41",
            fontSize: 18,
            fontWeight: "bold",
            padding: "4px 0",
          }}
          className="slide-in-top"
        >
          ✓ CORRECT!
        </div>
      )}
      {flashWrong && (
        <div
          style={{
            textAlign: "center",
            color: "#ff0040",
            fontSize: 16,
            fontWeight: "bold",
            padding: "4px 0",
          }}
        >
          ✗ WRONG KEY
        </div>
      )}

      {/* Visual keyboard row */}
      <div
        style={{ padding: "12px 16px 16px", borderTop: "1px solid #001a01" }}
      >
        <div style={{ color: "#003311", fontSize: 9, marginBottom: 6 }}>
          KEYBOARD REFERENCE:
        </div>
        {[
          ["Q", "W", "E", "R", "T", "Y", "U", "I", "O", "P"],
          ["A", "S", "D", "F", "G", "H", "J", "K", "L"],
          ["Z", "X", "C", "V", "B", "N", "M"],
        ].map((row, ri) => (
          <div
            key={`row-${row[0]}`}
            style={{
              display: "flex",
              justifyContent: "center",
              gap: 3,
              marginBottom: 3,
              marginLeft: ri * 10,
            }}
          >
            {row.map((letter) => {
              const isTarget =
                letter === keys[currentIndex] && !completedRef.current;
              const isDone = keys.slice(0, currentIndex).includes(letter);
              return (
                <div
                  key={letter}
                  style={{
                    width: 22,
                    height: 22,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    border: `1px solid ${isTarget ? "#00ff41" : isDone ? "#002211" : "#003311"}`,
                    background: isTarget
                      ? "rgba(0,255,65,0.2)"
                      : isDone
                        ? "#001108"
                        : "transparent",
                    color: isTarget
                      ? "#00ff41"
                      : isDone
                        ? "#002211"
                        : "#004422",
                    fontSize: 9,
                    boxShadow: isTarget ? "0 0 8px rgba(0,255,65,0.6)" : "none",
                    transition: "all 0.1s",
                  }}
                >
                  {letter}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

function PourCoffeeGame({
  onComplete,
  onFail,
}: { onComplete: () => void; onFail: () => void }) {
  const [potPos, setPotPos] = useState({ x: 60, y: 160 });
  const [isDragging, setIsDragging] = useState(false);
  const [fillLevel, setFillLevel] = useState(0);
  const [, setIsPouring] = useState(false);
  const [timeLeft, setTimeLeft] = useState(10);
  const dragOffsetRef = useRef({ x: 0, y: 0 });
  const pouringIntervalRef = useRef<ReturnType<typeof setInterval> | null>(
    null,
  );
  const completedRef = useRef(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const CUP_X = 280;
  const CUP_Y = 160;
  const POUR_RANGE = 80;

  const isOverCup =
    Math.abs(potPos.x - CUP_X) < POUR_RANGE && Math.abs(potPos.y - CUP_Y) < 60;

  useEffect(() => {
    if (isOverCup && isDragging) {
      setIsPouring(true);
      pouringIntervalRef.current = setInterval(() => {
        setFillLevel((prev) => {
          const next = prev + 4;
          if (next >= 100 && !completedRef.current) {
            completedRef.current = true;
            setTimeout(onComplete, 300);
          }
          return Math.min(100, next);
        });
      }, 80);
    } else {
      setIsPouring(false);
      if (pouringIntervalRef.current) clearInterval(pouringIntervalRef.current);
    }
    return () => {
      if (pouringIntervalRef.current) clearInterval(pouringIntervalRef.current);
    };
  }, [isOverCup, isDragging, onComplete]);

  useEffect(() => {
    const interval = setInterval(() => {
      setTimeLeft((t) => {
        if (t <= 1) {
          clearInterval(interval);
          if (!completedRef.current) {
            completedRef.current = true;
            onFail();
          }
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [onFail]);

  const handleMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    dragOffsetRef.current = {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
    setIsDragging(true);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    e.preventDefault();
    const touch = e.touches[0];
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    dragOffsetRef.current = {
      x: touch.clientX - rect.left,
      y: touch.clientY - rect.top,
    };
    setIsDragging(true);
  };

  const handleMouseMove = useCallback(
    (e: MouseEvent) => {
      if (!isDragging || !containerRef.current) return;
      const containerRect = containerRef.current.getBoundingClientRect();
      setPotPos({
        x: e.clientX - containerRect.left - dragOffsetRef.current.x + 24,
        y: e.clientY - containerRect.top - dragOffsetRef.current.y + 24,
      });
    },
    [isDragging],
  );

  const handleMouseUp = useCallback(() => setIsDragging(false), []);

  const handleTouchMove = useCallback(
    (e: TouchEvent) => {
      if (!isDragging || !containerRef.current) return;
      e.preventDefault();
      const touch = e.touches[0];
      const containerRect = containerRef.current.getBoundingClientRect();
      setPotPos({
        x: touch.clientX - containerRect.left - dragOffsetRef.current.x + 24,
        y: touch.clientY - containerRect.top - dragOffsetRef.current.y + 24,
      });
    },
    [isDragging],
  );

  const handleTouchEnd = useCallback(() => setIsDragging(false), []);

  useEffect(() => {
    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
    window.addEventListener("touchmove", handleTouchMove, { passive: false });
    window.addEventListener("touchend", handleTouchEnd);
    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
      window.removeEventListener("touchmove", handleTouchMove);
      window.removeEventListener("touchend", handleTouchEnd);
    };
  }, [handleMouseMove, handleMouseUp, handleTouchMove, handleTouchEnd]);

  return (
    <div
      ref={containerRef}
      style={{
        width: "100%",
        background: "#020802",
        border: "1px solid #00ff41",
        overflow: "hidden",
        height: 340,
      }}
    >
      <div
        style={{
          padding: "8px 12px",
          borderBottom: "1px solid #00ff41",
          display: "flex",
          justifyContent: "space-between",
        }}
      >
        <span style={{ color: "#00ff41", fontSize: 12 }} className="font-pixel">
          ☕ POUR COFFEE
        </span>
        <span
          style={{ color: timeLeft <= 3 ? "#ff0040" : "#00ff41", fontSize: 11 }}
          className={timeLeft <= 3 ? "blink-text" : ""}
        >
          ⏱ {timeLeft}s
        </span>
      </div>
      <div style={{ padding: "6px 12px", color: "#006611", fontSize: 10 }}>
        DRAG THE COFFEE POT OVER THE CUP AND HOLD TO POUR
      </div>

      {/* Fill meter */}
      <div
        style={{
          margin: "4px 12px",
          display: "flex",
          alignItems: "center",
          gap: 8,
        }}
      >
        <span style={{ color: "#ff6b35", fontSize: 10 }}>FILL:</span>
        <div
          style={{
            flex: 1,
            height: 12,
            background: "#050505",
            border: "1px solid #ff6b35",
            position: "relative",
            overflow: "hidden",
          }}
        >
          <div
            style={{
              width: `${fillLevel}%`,
              height: "100%",
              background: "#6b3a00",
              transition: "width 0.08s",
              boxShadow: "0 0 4px #ff6b35",
            }}
          />
        </div>
        <span style={{ color: "#ff6b35", fontSize: 10, minWidth: 36 }}>
          {fillLevel}%
        </span>
      </div>

      {/* Interactive area */}
      <div
        style={{
          position: "relative",
          height: 240,
          cursor: isDragging ? "grabbing" : "default",
        }}
      >
        {/* Cup (static) */}
        <div
          style={{
            position: "absolute",
            left: CUP_X - 30,
            top: CUP_Y - 30,
            width: 60,
            height: 70,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
          }}
        >
          <div
            style={{
              width: 50,
              height: 55,
              border: "2px solid #ff6b35",
              borderBottom: "none",
              position: "relative",
              overflow: "hidden",
              background: "#0a0200",
            }}
          >
            {/* Coffee fill in cup */}
            <div
              style={{
                position: "absolute",
                bottom: 0,
                left: 0,
                right: 0,
                height: `${fillLevel * 0.5}%`,
                background: "linear-gradient(to top, #3d1f00, #6b3a00)",
                transition: "height 0.1s",
              }}
            />
            {isOverCup && isDragging && (
              <div
                style={{
                  position: "absolute",
                  top: 0,
                  left: "50%",
                  transform: "translateX(-50%)",
                  width: 4,
                  height: 20,
                  background:
                    "linear-gradient(to bottom, #6b3a00, transparent)",
                }}
                className="coffee-drip"
              />
            )}
          </div>
          {/* Cup saucer */}
          <div
            style={{
              width: 60,
              height: 6,
              background: "#0a0200",
              border: "1px solid #ff6b35",
              borderRadius: 2,
            }}
          />
          <span style={{ color: "#ff6b35", fontSize: 9, marginTop: 2 }}>
            CUP
          </span>
          {isOverCup && isDragging && (
            <div
              style={{ color: "#00ff41", fontSize: 9 }}
              className="blink-text"
            >
              POURING!
            </div>
          )}
        </div>

        {/* Target circle indicator */}
        <div
          style={{
            position: "absolute",
            left: CUP_X - POUR_RANGE,
            top: CUP_Y - 60,
            width: POUR_RANGE * 2,
            height: 120,
            border: `1px dashed ${isOverCup ? "#00ff41" : "#002200"}`,
            borderRadius: "50%",
            pointerEvents: "none",
            transition: "border-color 0.2s",
          }}
        />

        {/* Coffee pot (draggable) */}
        <div
          data-ocid="pourCoffee.drag_handle"
          onMouseDown={handleMouseDown}
          onTouchStart={handleTouchStart}
          style={{
            position: "absolute",
            left: potPos.x - 24,
            top: potPos.y - 24,
            width: 48,
            height: 48,
            cursor: isDragging ? "grabbing" : "grab",
            touchAction: "none",
            fontSize: 36,
            lineHeight: 1.2,
            filter: `drop-shadow(0 0 ${isDragging ? 12 : 6}px rgba(0,255,65,0.5))`,
            transform:
              isOverCup && isDragging ? "rotate(-30deg)" : "rotate(0deg)",
            transition: "transform 0.3s, filter 0.2s",
            zIndex: 20,
            userSelect: "none",
          }}
        >
          ☕
        </div>

        {/* Instructions */}
        <div
          style={{
            position: "absolute",
            bottom: 8,
            left: 12,
            color: "#003311",
            fontSize: 9,
          }}
        >
          {isDragging
            ? isOverCup
              ? "✓ HOLD OVER CUP — POURING..."
              : "→ DRAG TO THE CUP"
            : "← GRAB THE COFFEE POT"}
        </div>
      </div>
    </div>
  );
}

function SlapAwakeGame({
  onComplete,
  onFail,
}: { onComplete: () => void; onFail: () => void }) {
  const [clickCount, setClickCount] = useState(0);
  const [timeLeft, setTimeLeft] = useState(5);
  const [slapEffects, setSlapEffects] = useState<SlapEffect[]>([]);
  const [faceShake, setFaceShake] = useState(false);
  const completedRef = useRef(false);
  const TARGET_CLICKS = 20;

  const handleSlapAt = (
    clientX: number,
    clientY: number,
    element: HTMLElement,
  ) => {
    if (completedRef.current) return;
    const rect = element.getBoundingClientRect();
    const x = clientX - rect.left + randomBetween(-20, 20);
    const y = clientY - rect.top + randomBetween(-20, 20);
    setSlapEffects((prev) => [...prev.slice(-6), { id: Date.now(), x, y }]);
    setFaceShake(true);
    setTimeout(() => setFaceShake(false), 150);
    const newCount = clickCount + 1;
    setClickCount(newCount);
    if (newCount >= TARGET_CLICKS && !completedRef.current) {
      completedRef.current = true;
      setTimeout(onComplete, 300);
    }
  };

  useEffect(() => {
    const interval = setInterval(() => {
      setTimeLeft((t) => {
        if (t <= 1) {
          clearInterval(interval);
          if (!completedRef.current) {
            completedRef.current = true;
            onFail();
          }
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [onFail]);

  const pct = (clickCount / TARGET_CLICKS) * 100;

  return (
    <div
      style={{
        width: "100%",
        background: "#020802",
        border: "1px solid #00ff41",
        overflow: "hidden",
      }}
    >
      <div
        style={{
          padding: "8px 12px",
          borderBottom: "1px solid #00ff41",
          display: "flex",
          justifyContent: "space-between",
        }}
      >
        <span style={{ color: "#00ff41", fontSize: 12 }} className="font-pixel">
          👋 SLAP AWAKE
        </span>
        <span
          style={{ color: timeLeft <= 2 ? "#ff0040" : "#00ff41", fontSize: 11 }}
          className={timeLeft <= 2 ? "blink-text" : ""}
        >
          ⏱ {timeLeft}s
        </span>
      </div>
      <div style={{ padding: "6px 12px", color: "#006611", fontSize: 10 }}>
        RAPIDLY CLICK THE FACE TO WAKE UP! {TARGET_CLICKS} slaps needed.
      </div>

      {/* Progress */}
      <div
        style={{
          margin: "4px 12px 8px",
          display: "flex",
          alignItems: "center",
          gap: 8,
        }}
      >
        <span style={{ color: "#ff6b35", fontSize: 10 }}>SLAPS:</span>
        <div
          style={{
            flex: 1,
            height: 12,
            background: "#050505",
            border: "1px solid #ff6b35",
            position: "relative",
            overflow: "hidden",
          }}
        >
          <div
            style={{
              width: `${pct}%`,
              height: "100%",
              background: pct >= 100 ? "#00ff41" : "#ff6b35",
              transition: "width 0.05s",
              boxShadow: "0 0 4px #ff6b35",
            }}
          />
        </div>
        <span style={{ color: "#ff6b35", fontSize: 11, minWidth: 44 }}>
          {clickCount}/{TARGET_CLICKS}
        </span>
      </div>

      {/* Face */}
      <div
        style={{
          display: "flex",
          justifyContent: "center",
          padding: "8px 0 16px",
        }}
      >
        <button
          type="button"
          data-ocid="slapAwake.canvas_target"
          onClick={(e) =>
            handleSlapAt(e.clientX, e.clientY, e.currentTarget as HTMLElement)
          }
          onTouchStart={(e) => {
            e.preventDefault();
            const t = e.touches[0];
            handleSlapAt(t.clientX, t.clientY, e.currentTarget as HTMLElement);
          }}
          className={faceShake ? "jitter" : ""}
          style={{
            width: 140,
            height: 140,
            borderRadius: "50%",
            background: "#0a0f0a",
            border: "3px solid #00ff41",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 80,
            cursor: "crosshair",
            position: "relative",
            boxShadow: "0 0 20px rgba(0,255,65,0.3)",
            transition: "box-shadow 0.1s",
            userSelect: "none",
          }}
        >
          {clickCount < 5
            ? "😴"
            : clickCount < 12
              ? "😵"
              : clickCount < 18
                ? "😧"
                : "😤"}
          {/* Slap effects */}
          {slapEffects.map((s) => (
            <div
              key={s.id}
              className="slap-effect"
              style={{
                position: "absolute",
                left: s.x - 14,
                top: s.y - 14,
                color: "#ff6b35",
                fontSize: 14,
                fontWeight: "bold",
                pointerEvents: "none",
                zIndex: 10,
                whiteSpace: "nowrap",
              }}
            >
              SLAP!
            </div>
          ))}
        </button>
      </div>
    </div>
  );
}

function FixBugGame({
  onComplete,
  onFail,
}: { onComplete: () => void; onFail: () => void }) {
  const [scenario] = useState(
    () => CODE_SCENARIOS[randomBetween(0, CODE_SCENARIOS.length - 1)],
  );
  const [selected, setSelected] = useState<number | null>(null);
  const [timeLeft, setTimeLeft] = useState(10);
  const [revealed, setRevealed] = useState(false);
  const completedRef = useRef(false);

  const handleSelect = (idx: number) => {
    if (completedRef.current || selected !== null) return;
    setSelected(idx);
    setRevealed(true);
    if (idx === scenario.correct) {
      completedRef.current = true;
      setTimeout(onComplete, 800);
    } else {
      completedRef.current = true;
      setTimeout(onFail, 800);
    }
  };

  useEffect(() => {
    const interval = setInterval(() => {
      setTimeLeft((t) => {
        if (t <= 1) {
          clearInterval(interval);
          if (!completedRef.current) {
            completedRef.current = true;
            onFail();
          }
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [onFail]);

  return (
    <div
      style={{
        width: "100%",
        background: "#020802",
        border: "1px solid #00ff41",
        overflow: "hidden",
      }}
    >
      <div
        style={{
          padding: "8px 12px",
          borderBottom: "1px solid #00ff41",
          display: "flex",
          justifyContent: "space-between",
        }}
      >
        <span style={{ color: "#00ff41", fontSize: 12 }} className="font-pixel">
          🔧 FIX THE BUG
        </span>
        <span
          style={{ color: timeLeft <= 3 ? "#ff0040" : "#00ff41", fontSize: 11 }}
          className={timeLeft <= 3 ? "blink-text" : ""}
        >
          ⏱ {timeLeft}s
        </span>
      </div>
      <div style={{ padding: "6px 12px", color: "#006611", fontSize: 10 }}>
        FIND THE BUG AND CLICK THE CORRECT FIX
      </div>

      {/* Code */}
      <div
        style={{
          margin: "8px 12px",
          background: "#010901",
          border: "1px solid #003311",
          padding: 12,
          fontFamily: "'Share Tech Mono', monospace",
        }}
      >
        {scenario.code.map((line, i) => (
          <div
            key={line.trim().substring(0, 15) || `line-${i}`}
            style={{
              display: "flex",
              gap: 12,
              padding: "2px 0",
              background:
                i === scenario.bugLine ? "rgba(255,0,64,0.08)" : "transparent",
              borderLeft:
                i === scenario.bugLine
                  ? "3px solid #ff0040"
                  : "3px solid transparent",
              paddingLeft: 6,
            }}
          >
            <span
              style={{
                color: "#003311",
                fontSize: 11,
                minWidth: 20,
                textAlign: "right",
              }}
            >
              {i + 1}
            </span>
            <span
              style={{
                color: i === scenario.bugLine ? "#ff6b35" : "#00cc33",
                fontSize: 12,
                fontFamily: "monospace",
              }}
            >
              {line}
            </span>
          </div>
        ))}
      </div>

      {/* Options */}
      <div
        style={{
          padding: "4px 12px 16px",
          display: "flex",
          flexDirection: "column",
          gap: 6,
        }}
      >
        <div style={{ color: "#006611", fontSize: 10, marginBottom: 4 }}>
          SELECT THE BUG:
        </div>
        {scenario.options.map((opt, i) => {
          const isSelected = selected === i;
          const isCorrect = i === scenario.correct;
          const showResult = revealed;
          let borderColor = "#003311";
          let bg = "#010901";
          let color = "#00cc33";
          if (showResult && isCorrect) {
            borderColor = "#00ff41";
            bg = "rgba(0,255,65,0.1)";
            color = "#00ff41";
          } else if (showResult && isSelected && !isCorrect) {
            borderColor = "#ff0040";
            bg = "rgba(255,0,64,0.1)";
            color = "#ff0040";
          }
          return (
            <button
              type="button"
              key={opt}
              data-ocid={`fixBug.option.${i + 1}` as any}
              onClick={() => handleSelect(i)}
              onTouchStart={(e) => {
                e.preventDefault();
                if (selected === null) handleSelect(i);
              }}
              disabled={selected !== null}
              style={{
                padding: "8px 12px",
                background: bg,
                border: `1px solid ${borderColor}`,
                color,
                fontSize: 11,
                textAlign: "left",
                cursor: selected !== null ? "default" : "pointer",
                fontFamily: "'Share Tech Mono', monospace",
                transition: "all 0.2s",
              }}
            >
              [{String.fromCharCode(65 + i)}] {opt}
            </button>
          );
        })}
      </div>

      {revealed && (
        <div
          style={{
            padding: "6px 12px",
            borderTop: "1px solid #003311",
            color: selected === scenario.correct ? "#00ff41" : "#ff0040",
            fontSize: 10,
          }}
        >
          {selected === scenario.correct
            ? `✓ CORRECT! ${scenario.explanation}`
            : `✗ WRONG. ${scenario.explanation}`}
        </div>
      )}
    </div>
  );
}

// ─── Main Game Component ───────────────────────────────────────────────────────

export default function App() {
  const [phase, setPhase] = useState<GamePhase>("start");
  const [energy, setEnergy] = useState(100);
  const [caffeine, setCaffeine] = useState(40);
  const [timeLeft, setTimeLeft] = useState(GAME_DURATION);
  const [currentMiniGame, setCurrentMiniGame] = useState<MiniGameType | null>(
    null,
  );
  const [miniGameActive, setMiniGameActive] = useState(false);
  const [lastResult, setLastResult] = useState<"success" | "fail" | null>(null);

  const [lidAngle, setLidAngle] = useState(0);

  // Game timers
  const gameTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const energyDrainRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const miniGameSpawnRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const miniGameTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const phaseRef = useRef<GamePhase>("start");

  phaseRef.current = phase;

  // ── Laptop tap handler ──────────────────────────────────────────────────

  const handleLidTap = useCallback(() => {
    if (lidAngle > 0) return; // already animating
    let angle = 0;
    const step = () => {
      angle += 6;
      setLidAngle(Math.min(angle, 90));
      if (angle < 90) {
        requestAnimationFrame(step);
      } else {
        setTimeout(() => startGame(), 400);
      }
    };
    requestAnimationFrame(step);
    // eslint-disable-next-line
  }, [lidAngle]);

  // ── Game logic ────────────────────────────────────────────────────────────

  const startGame = useCallback(() => {
    setPhase("playing");
    setEnergy(100);
    setCaffeine(40);
    setTimeLeft(GAME_DURATION);
    setCurrentMiniGame(null);
    setMiniGameActive(false);
    setLastResult(null);
  }, []);

  const spawnMiniGame = useCallback(() => {
    if (phaseRef.current !== "playing") return;
    const games: MiniGameType[] = [
      "bugSquash",
      "typeSprint",
      "pourCoffee",
      "slapAwake",
      "fixBug",
    ];
    const pick = games[randomBetween(0, games.length - 1)];
    setCurrentMiniGame(pick);
    setMiniGameActive(true);
    setLastResult(null);
    // Auto-fail timeout
    miniGameTimeoutRef.current = setTimeout(() => {
      if (phaseRef.current === "playing") handleMiniGameFail();
    }, MINI_GAME_TIMEOUT + 500);
  }, []);

  const scheduleNextMiniGame = useCallback(() => {
    if (miniGameSpawnRef.current) clearTimeout(miniGameSpawnRef.current);
    const delay = randomBetween(MINI_GAME_INTERVAL_MIN, MINI_GAME_INTERVAL_MAX);
    miniGameSpawnRef.current = setTimeout(spawnMiniGame, delay);
  }, [spawnMiniGame]);

  const handleMiniGameComplete = useCallback(() => {
    if (miniGameTimeoutRef.current) clearTimeout(miniGameTimeoutRef.current);
    setMiniGameActive(false);
    setCurrentMiniGame(null);
    setLastResult("success");
    setEnergy((prev) => Math.min(100, prev + ENERGY_SUCCESS));
    setCaffeine((prev) => Math.min(100, prev + 10));
    scheduleNextMiniGame();
    setTimeout(() => setLastResult(null), 2000);
  }, [scheduleNextMiniGame]);

  const handleMiniGameFail = useCallback(() => {
    if (miniGameTimeoutRef.current) clearTimeout(miniGameTimeoutRef.current);
    setMiniGameActive(false);
    setCurrentMiniGame(null);
    setLastResult("fail");
    setEnergy((prev) => Math.max(0, prev + ENERGY_FAIL));
    scheduleNextMiniGame();
    setTimeout(() => setLastResult(null), 2000);
  }, [scheduleNextMiniGame]);

  // Start game timers
  // biome-ignore lint/correctness/useExhaustiveDependencies: intentional - only run when phase changes
  useEffect(() => {
    if (phase !== "playing") return;
    // Main timer
    gameTimerRef.current = setInterval(() => {
      setTimeLeft((t) => {
        if (t <= 1) {
          clearInterval(gameTimerRef.current!);
          setPhase("win");
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    // Energy drain
    energyDrainRef.current = setInterval(() => {
      setEnergy((prev) => {
        const next = prev - ENERGY_DRAIN_RATE;
        if (next <= 0) {
          clearInterval(energyDrainRef.current!);
          if (phaseRef.current === "playing") {
            setPhase("gameover");
          }
          return 0;
        }
        return next;
      });
    }, 1000);
    // Caffeine drain
    const caffeineDrain = setInterval(() => {
      setCaffeine((prev) => Math.max(0, prev - 0.5));
    }, 1000);
    // Schedule first mini-game
    scheduleNextMiniGame();

    return () => {
      if (gameTimerRef.current) clearInterval(gameTimerRef.current);
      if (energyDrainRef.current) clearInterval(energyDrainRef.current);
      clearInterval(caffeineDrain);
      if (miniGameSpawnRef.current) clearTimeout(miniGameSpawnRef.current);
      if (miniGameTimeoutRef.current) clearTimeout(miniGameTimeoutRef.current);
    };
  }, [phase]);

  // Check gameover from energy drain
  useEffect(() => {
    if (phase === "playing" && energy <= 0) {
      setPhase("gameover");
    }
  }, [energy, phase]);

  const restartGame = useCallback(() => {
    setPhase("start");
    setLidAngle(0);
  }, []);

  // ── Energy/state helpers ──────────────────────────────────────────────────
  const energyColor =
    energy > 60 ? "#00ff41" : energy > 30 ? "#ff6b35" : "#ff0040";
  const isCritical = energy <= 30;
  const isOverdose = caffeine >= 80;

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <div
      className={`scanlines crt-flicker ${isCritical && phase === "playing" ? "critical-flicker" : ""}`}
      style={{
        minHeight: "100vh",
        background: "#000",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        fontFamily: "'Share Tech Mono', 'Courier New', monospace",
        color: "#00ff41",
        padding: 0,
        touchAction: "manipulation",
      }}
    >
      {/* ── START SCREEN ── */}
      {phase === "start" && (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            minHeight: "100vh",
            padding: 24,
            gap: 24,
          }}
        >
          {/* Title */}
          <div style={{ textAlign: "center" }}>
            <div
              className="font-pixel text-glow-green"
              style={{
                fontSize: 18,
                color: "#00ff41",
                letterSpacing: 2,
                marginBottom: 8,
              }}
            >
              COFFEE CRASH
            </div>
            <div
              className="font-pixel"
              style={{ fontSize: 11, color: "#00cc33", letterSpacing: 4 }}
            >
              SURVIVAL
            </div>
            <div style={{ color: "#003311", fontSize: 10, marginTop: 12 }}>
              v1.0.0 — RETRO TERMINAL EDITION
            </div>
          </div>

          {/* Laptop */}
          <button
            type="button"
            data-ocid="start.tap_handle"
            onClick={handleLidTap}
            onTouchStart={(e) => {
              e.preventDefault();
              handleLidTap();
            }}
            style={{
              cursor: lidAngle === 0 ? "pointer" : "default",
              userSelect: "none",
              background: "none",
              border: "none",
              padding: 0,
            }}
          >
            <LaptopSVG lidAngle={lidAngle} />
          </button>

          {/* Instructions */}
          <div style={{ textAlign: "center", maxWidth: 400 }}>
            <div
              style={{ color: "#00ff41", fontSize: 13, marginBottom: 8 }}
              className={`blink-text ${lidAngle === 0 ? "" : ""}`}
            >
              TAP THE LAPTOP TO START
            </div>
            {lidAngle > 0 && lidAngle < 90 && (
              <div style={{ color: "#ff6b35", fontSize: 11 }}>OPENING...</div>
            )}
          </div>

          {/* Mini-game preview */}
          <div
            style={{
              border: "1px solid #002211",
              padding: "12px 20px",
              maxWidth: 400,
              width: "100%",
            }}
          >
            <div style={{ color: "#004422", fontSize: 10, marginBottom: 8 }}>
              MINI-GAMES:
            </div>
            {[
              "🐛 BUG SQUASH — click bugs before they escape",
              "⌨️ TYPE SPRINT — press highlighted keys",
              "☕ POUR COFFEE — drag pot to cup",
              "👋 SLAP AWAKE — rapid click to wake up",
              "🔧 FIX THE BUG — find the code error",
            ].map((g) => (
              <div
                key={g.substring(0, 20)}
                style={{ color: "#006622", fontSize: 10, padding: "2px 0" }}
              >
                {g}
              </div>
            ))}
          </div>

          <div style={{ color: "#003311", fontSize: 9 }}>
            SURVIVE 90 SECONDS WITHOUT CRASHING
          </div>
        </div>
      )}

      {/* ── PLAYING SCREEN ── */}
      {phase === "playing" && (
        <div
          className={isOverdose ? "jitter" : ""}
          style={{
            width: "100%",
            maxWidth: 680,
            padding: "0 12px 24px",
            display: "flex",
            flexDirection: "column",
            gap: 0,
          }}
        >
          {/* Header */}
          <div
            style={{
              borderBottom: `1px solid ${energyColor}`,
              padding: "8px 12px",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              background: "#000",
              position: "sticky",
              top: 0,
              zIndex: 100,
            }}
          >
            <span
              className="font-pixel"
              style={{ color: "#00ff41", fontSize: 9 }}
            >
              COFFEE CRASH
            </span>
            <div style={{ display: "flex", gap: 16, alignItems: "center" }}>
              {isCritical && (
                <span
                  style={{ color: "#ff0040", fontSize: 9 }}
                  className="blink-text font-pixel"
                >
                  ⚠ CRITICAL
                </span>
              )}
              {isOverdose && (
                <span
                  style={{ color: "#ff6b35", fontSize: 9 }}
                  className="blink-text"
                >
                  ⚡ OVERDOSE
                </span>
              )}
              <span
                style={{
                  color: "#00ff41",
                  fontSize: 12,
                  fontFamily: "'Share Tech Mono', monospace",
                }}
              >
                ⏱ {String(Math.floor(timeLeft / 60)).padStart(2, "0")}:
                {String(timeLeft % 60).padStart(2, "0")}
              </span>
            </div>
          </div>

          {/* Status bars */}
          <div
            style={{
              padding: "10px 12px",
              borderBottom: "1px solid #001a00",
              display: "flex",
              flexDirection: "column",
              gap: 6,
              background: "#010201",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <div style={{ flex: 1 }}>
                <StatusBar
                  label="ENERGY"
                  value={energy}
                  max={100}
                  color="#00ff41"
                  warn={40}
                  danger={20}
                />
              </div>
              <button
                type="button"
                data-ocid="hud.more_energy_button"
                disabled={energy >= 100}
                onClick={() => setEnergy((prev) => Math.min(100, prev + 20))}
                onTouchStart={(e) => {
                  e.preventDefault();
                  if (energy < 100)
                    setEnergy((prev) => Math.min(100, prev + 20));
                }}
                style={{
                  padding: "3px 10px",
                  background: "transparent",
                  border: `1px solid ${energy >= 100 ? "#224422" : "#00ff41"}`,
                  color: energy >= 100 ? "#224422" : "#00ff41",
                  fontSize: 9,
                  fontFamily: "inherit",
                  cursor: energy >= 100 ? "default" : "pointer",
                  whiteSpace: "nowrap",
                  letterSpacing: 1,
                }}
              >
                {energy >= 100 ? "[MAX ENERGY]" : "[MORE ENERGY]"}
              </button>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <div style={{ flex: 1 }}>
                <StatusBar
                  label="CAFFEINE"
                  value={caffeine}
                  max={100}
                  color="#ff6b35"
                  warn={20}
                  danger={10}
                />
              </div>
              <button
                type="button"
                data-ocid="hud.drink_coffee_button"
                disabled={caffeine >= 100}
                onClick={() => setCaffeine((prev) => Math.min(100, prev + 20))}
                onTouchStart={(e) => {
                  e.preventDefault();
                  if (caffeine < 100)
                    setCaffeine((prev) => Math.min(100, prev + 20));
                }}
                style={{
                  padding: "3px 10px",
                  background: "transparent",
                  border: `1px solid ${caffeine >= 100 ? "#664400" : "#ff6b35"}`,
                  color: caffeine >= 100 ? "#664400" : "#ff6b35",
                  fontSize: 9,
                  fontFamily: "'Share Tech Mono', monospace",
                  cursor: caffeine >= 100 ? "not-allowed" : "pointer",
                  whiteSpace: "nowrap",
                  boxShadow:
                    caffeine >= 100 ? "none" : "0 0 6px rgba(255,107,53,0.3)",
                  transition: "all 0.2s",
                }}
              >
                {caffeine >= 100 ? "[OVERCAFFEINATED]" : "[DRINK COFFEE]"}
              </button>
            </div>
          </div>

          {/* Mini game or idle */}
          <div style={{ padding: "12px 0" }}>
            {/* Result feedback */}
            {lastResult && !miniGameActive && (
              <div
                className="slide-in-top"
                style={{
                  textAlign: "center",
                  padding: "12px 0",
                  color: lastResult === "success" ? "#00ff41" : "#ff0040",
                  fontSize: 16,
                  fontFamily: "'Share Tech Mono', monospace",
                }}
              >
                {lastResult === "success" ? (
                  <>
                    <span style={{ fontSize: 24 }}>✓</span> TASK COMPLETE! +
                    {ENERGY_SUCCESS} ENERGY
                  </>
                ) : (
                  <>
                    <span style={{ fontSize: 24 }}>✗</span> TASK FAILED!{" "}
                    {ENERGY_FAIL} ENERGY
                  </>
                )}
              </div>
            )}

            {/* Mini game */}
            {miniGameActive && currentMiniGame === "bugSquash" && (
              <div className="slide-in-top">
                <BugSquashGame
                  onComplete={handleMiniGameComplete}
                  onFail={handleMiniGameFail}
                />
              </div>
            )}
            {miniGameActive && currentMiniGame === "typeSprint" && (
              <div className="slide-in-top">
                <TypeSprintGame
                  onComplete={handleMiniGameComplete}
                  onFail={handleMiniGameFail}
                />
              </div>
            )}
            {miniGameActive && currentMiniGame === "pourCoffee" && (
              <div className="slide-in-top">
                <PourCoffeeGame
                  onComplete={handleMiniGameComplete}
                  onFail={handleMiniGameFail}
                />
              </div>
            )}
            {miniGameActive && currentMiniGame === "slapAwake" && (
              <div className="slide-in-top">
                <SlapAwakeGame
                  onComplete={handleMiniGameComplete}
                  onFail={handleMiniGameFail}
                />
              </div>
            )}
            {miniGameActive && currentMiniGame === "fixBug" && (
              <div className="slide-in-top">
                <FixBugGame
                  onComplete={handleMiniGameComplete}
                  onFail={handleMiniGameFail}
                />
              </div>
            )}

            {/* Idle state */}
            {!miniGameActive && !lastResult && (
              <div
                style={{
                  textAlign: "center",
                  padding: "40px 20px",
                  border: "1px solid #001a00",
                  background: "#010201",
                }}
              >
                <div
                  style={{ color: "#006611", fontSize: 12, marginBottom: 12 }}
                >
                  STATUS: WORKING...
                </div>
                <div
                  style={{ color: "#003311", fontSize: 10, marginBottom: 20 }}
                >
                  {
                    [
                      "// TODO: fix bug before standup",
                      "git commit -m 'fix: hopefully works'",
                      "npm run build // (praying)",
                      "console.log('why is this broken')",
                      "Stack Overflow tab: 47",
                    ][Math.floor(Date.now() / 3000) % 5]
                  }
                </div>
                <div style={{ color: "#002a00", fontSize: 9 }}>
                  next task incoming...
                </div>
                <div className="cursor-blink" />
              </div>
            )}
          </div>

          {/* Stats footer */}
          <div
            style={{
              borderTop: "1px solid #001a00",
              padding: "6px 12px",
              display: "flex",
              justifyContent: "space-between",
              color: "#003311",
              fontSize: 9,
            }}
          >
            <span>ENERGY: {Math.round(energy)}/100</span>
            <span>CAFFEINE: {Math.round(caffeine)}/100</span>
            <span>
              SURVIVED: {GAME_DURATION - timeLeft}s/{GAME_DURATION}s
            </span>
          </div>
        </div>
      )}

      {/* ── GAME OVER SCREEN ── */}
      {phase === "gameover" && (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            minHeight: "100vh",
            gap: 24,
            padding: 24,
          }}
        >
          <div
            className="terminal-border-red"
            style={{
              padding: 32,
              maxWidth: 480,
              width: "100%",
              textAlign: "center",
              background: "#030000",
            }}
          >
            <div
              className="font-pixel"
              style={{ color: "#ff0040", fontSize: 16, marginBottom: 16 }}
            >
              SYSTEM CRASH
            </div>
            <div style={{ color: "#ff0040", fontSize: 48, marginBottom: 16 }}>
              💀
            </div>
            <div style={{ color: "#ff6b35", fontSize: 13, marginBottom: 8 }}>
              YOU PASSED OUT
            </div>
            <div style={{ color: "#ff0040", fontSize: 11, marginBottom: 24 }}>
              ENERGY DEPLETED AFTER {GAME_DURATION - timeLeft}s
            </div>
            <div
              style={{
                border: "1px solid #330000",
                padding: 12,
                marginBottom: 20,
                background: "#020000",
              }}
            >
              <div style={{ color: "#660000", fontSize: 10, marginBottom: 4 }}>
                KERNEL PANIC: out_of_energy
              </div>
              <div style={{ color: "#440000", fontSize: 9 }}>
                survived: {GAME_DURATION - timeLeft}/{GAME_DURATION} seconds
              </div>
              <div style={{ color: "#440000", fontSize: 9 }}>
                cause: sleep deprivation + insufficient coffee
              </div>
            </div>
            <button
              type="button"
              data-ocid="gameover.primary_button"
              onClick={restartGame}
              onTouchStart={(e) => {
                e.preventDefault();
                restartGame();
              }}
              style={{
                padding: "12px 32px",
                background: "transparent",
                border: "1px solid #ff0040",
                color: "#ff0040",
                fontSize: 13,
                cursor: "pointer",
                fontFamily: "'Share Tech Mono', monospace",
                boxShadow: "0 0 12px rgba(255,0,64,0.3)",
              }}
            >
              [RESTART] TRY AGAIN
            </button>
          </div>
        </div>
      )}

      {/* ── WIN SCREEN ── */}
      {phase === "win" && (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            minHeight: "100vh",
            gap: 24,
            padding: 24,
          }}
        >
          <div
            className="terminal-border win-pulse"
            style={{
              padding: 32,
              maxWidth: 480,
              width: "100%",
              textAlign: "center",
              background: "#010901",
            }}
          >
            <div
              className="font-pixel text-glow-green"
              style={{ color: "#00ff41", fontSize: 14, marginBottom: 16 }}
            >
              SURVIVED!
            </div>
            <div style={{ color: "#00ff41", fontSize: 56, marginBottom: 12 }}>
              🎉
            </div>
            <div style={{ color: "#00ff41", fontSize: 13, marginBottom: 8 }}>
              90 SECONDS COMPLETE
            </div>
            <div style={{ color: "#00cc33", fontSize: 11, marginBottom: 24 }}>
              YOU SURVIVED THE WORKDAY ON CAFFEINE AND WILLPOWER
            </div>
            <div
              style={{
                border: "1px solid #002200",
                padding: 12,
                marginBottom: 20,
                background: "#010901",
              }}
            >
              <div style={{ color: "#004422", fontSize: 10, marginBottom: 4 }}>
                SESSION REPORT:
              </div>
              <div style={{ color: "#00cc33", fontSize: 9 }}>
                time survived: 90/90 seconds ✓
              </div>
              <div style={{ color: "#00cc33", fontSize: 9 }}>
                final energy: {Math.round(energy)}%
              </div>
              <div style={{ color: "#00cc33", fontSize: 9 }}>
                status: EMPLOYEE OF THE MONTH
              </div>
            </div>
            <button
              type="button"
              data-ocid="win.primary_button"
              onClick={restartGame}
              onTouchStart={(e) => {
                e.preventDefault();
                restartGame();
              }}
              style={{
                padding: "12px 32px",
                background: "rgba(0,255,65,0.05)",
                border: "1px solid #00ff41",
                color: "#00ff41",
                fontSize: 13,
                cursor: "pointer",
                fontFamily: "'Share Tech Mono', monospace",
                boxShadow: "0 0 12px rgba(0,255,65,0.3)",
              }}
            >
              [PLAY AGAIN]
            </button>
          </div>
        </div>
      )}

      {/* Footer */}
      <footer
        style={{
          position: "fixed",
          bottom: 0,
          left: 0,
          right: 0,
          textAlign: "center",
          padding: "4px 0",
          color: "#001a00",
          fontSize: 8,
          background: "#000",
          borderTop: "1px solid #001a00",
          zIndex: 1000,
        }}
      >
        © {new Date().getFullYear()}. Built with ❤ using{" "}
        <a
          href={`https://caffeine.ai?utm_source=caffeine-footer&utm_medium=referral&utm_content=${encodeURIComponent(window.location.hostname)}`}
          target="_blank"
          rel="noreferrer"
          style={{ color: "#003311" }}
        >
          caffeine.ai
        </a>
      </footer>
    </div>
  );
}
