import { useCallback, useEffect, useRef, useState } from "react";

// ─── Types ────────────────────────────────────────────────────────────────────

type GamePhase =
  | "profileSetup"
  | "deviceSelect"
  | "start"
  | "howToPlay"
  | "playing"
  | "gameover"
  | "win";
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
  return shuffled.slice(0, 5);
}

// ─── Sub-components ───────────────────────────────────────────────────────────

// Laptop SVG for start screen
function LaptopSVG({ lidAngle }: { lidAngle: number }) {
  const lidTransform = `rotate(${-lidAngle}, 200, 160)`;
  return (
    <svg
      width="100%"
      height="100%"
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
      {/* Lid (rotates when tapped) */}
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
    <div className="flex items-center gap-1 sm:gap-3">
      <span
        style={{
          color: borderColor,
          fontSize: "clamp(9px, 2.5vw, 11px)",
          fontFamily: "'Share Tech Mono', monospace",
          minWidth: "clamp(50px, 12vw, 80px)",
        }}
      >
        {label}
      </span>
      <div
        style={{
          flex: 1,
          height: 12,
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
          fontSize: "clamp(9px, 2.5vw, 11px)",
          minWidth: "clamp(28px, 7vw, 40px)",
          textAlign: "right",
          fontFamily: "'Share Tech Mono', monospace",
        }}
      >
        {Math.round(pct)}%
      </span>
      {isDanger && (
        <span style={{ color: "#ff0040", fontSize: 9 }} className="blink-text">
          !
        </span>
      )}
      <span
        className={`${glowClass}`}
        style={{
          width: 7,
          height: 7,
          borderRadius: "50%",
          background: barColor,
          display: "inline-block",
          flexShrink: 0,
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
        height: "min(360px, 48vw)",
        minHeight: 240,
        background: "#020802",
        border: "1px solid #00ff41",
        overflow: "hidden",
      }}
    >
      {/* Header */}
      <div
        style={{
          padding: "6px 10px",
          borderBottom: "1px solid #00ff41",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <span
          style={{ color: "#00ff41", fontSize: "clamp(10px,3vw,13px)" }}
          className="font-pixel"
        >
          🐛 BUG SQUASH
        </span>
        <div
          style={{
            display: "flex",
            gap: 12,
            fontSize: "clamp(9px,2.5vw,11px)",
          }}
        >
          <span style={{ color: squashedCount >= 5 ? "#00ff41" : "#ff6b35" }}>
            {squashedCount}/5
          </span>
          <span
            style={{ color: timeLeft <= 3 ? "#ff0040" : "#00ff41" }}
            className={timeLeft <= 3 ? "blink-text" : ""}
          >
            ⏱ {timeLeft}s
          </span>
        </div>
      </div>
      <div
        style={{
          padding: "4px 10px",
          color: "#006611",
          fontSize: "clamp(8px,2.5vw,10px)",
        }}
      >
        TAP THE BUGS! Squash 5 to win.
      </div>

      {/* Bug area */}
      <div
        style={{
          position: "relative",
          flex: 1,
          height: "calc(100% - 55px)",
          margin: "0 4px",
        }}
      >
        {bugs.map((bug) => {
          if (bug.squashed) return null;
          const xPct = Math.max(0, Math.min(88, (bug.x / 400) * 100));
          const yPct = Math.max(5, Math.min(80, (bug.y / 320) * 100));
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
                padding: 4,
                left: `${xPct}%`,
                top: `${yPct}%`,
                fontSize: "clamp(28px,7vw,36px)",
                cursor: "crosshair",
                transition: "none",
                lineHeight: 1,
                transform: bug.direction === "rl" ? "scaleX(-1)" : "scaleX(1)",
                filter: "drop-shadow(0 0 4px rgba(0,255,0,0.3))",
                zIndex: 10,
                minWidth: 44,
                minHeight: 44,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                touchAction: "none",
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

// TypeSprint: tap-the-letter on mobile, also works with keyboard on desktop
function TypeSprintGame({
  onComplete,
  onFail,
  deviceMode,
}: {
  onComplete: () => void;
  onFail: () => void;
  deviceMode?: "mobile" | "pc" | null;
}) {
  const [keys] = useState(generateTypeKeys);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [timeLeft, setTimeLeft] = useState(12);
  const [flashCorrect, setFlashCorrect] = useState(false);
  const [flashWrong, setFlashWrong] = useState(false);
  const completedRef = useRef(false);

  // All available letters for the tap grid
  const [tapOptions] = useState(() => {
    const extra = TYPE_SPRINT_KEYS.filter((k) => !keys.includes(k));
    const shuffled = [...extra].sort(() => Math.random() - 0.5).slice(0, 7);
    // Mix correct keys and distractors, shuffle
    const all = [...keys, ...shuffled].sort(() => Math.random() - 0.5);
    return all;
  });

  const handleLetter = useCallback(
    (letter: string) => {
      if (completedRef.current) return;
      if (letter === keys[currentIndex]) {
        setFlashCorrect(true);
        setTimeout(() => setFlashCorrect(false), 200);
        const next = currentIndex + 1;
        if (next >= keys.length) {
          completedRef.current = true;
          setTimeout(onComplete, 300);
        } else {
          setCurrentIndex(next);
        }
      } else {
        setFlashWrong(true);
        setTimeout(() => setFlashWrong(false), 200);
      }
    },
    [keys, currentIndex, onComplete],
  );

  // Keyboard support for desktop
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (completedRef.current) return;
      const pressed = e.key.toUpperCase();
      if (pressed.length === 1 && /[A-Z]/.test(pressed)) {
        handleLetter(pressed);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [handleLetter]);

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

  const targetKey = keys[currentIndex];

  return (
    <div
      style={{
        width: "100%",
        background: "#020802",
        border: "1px solid #00ff41",
        overflow: "hidden",
      }}
    >
      {/* Header */}
      <div
        style={{
          padding: "6px 10px",
          borderBottom: "1px solid #00ff41",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <span
          style={{ color: "#00ff41", fontSize: "clamp(10px,3vw,13px)" }}
          className="font-pixel"
        >
          ⌨️ TYPE SPRINT
        </span>
        <span
          style={{
            color: timeLeft <= 3 ? "#ff0040" : "#00ff41",
            fontSize: "clamp(9px,2.5vw,12px)",
          }}
          className={timeLeft <= 3 ? "blink-text" : ""}
        >
          ⏱ {timeLeft}s
        </span>
      </div>

      {/* Key sequence — progress dots */}
      <div
        style={{
          display: "flex",
          justifyContent: "center",
          gap: "clamp(6px,2vw,12px)",
          padding: "10px 8px 4px",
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
                width: "clamp(36px,10vw,52px)",
                height: "clamp(36px,10vw,52px)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                border: `2px solid ${
                  isDone ? "#003311" : isCurrent ? "#00ff41" : "#004422"
                }`,
                background: isDone
                  ? "#001a09"
                  : isCurrent
                    ? "rgba(0,255,65,0.15)"
                    : "#010901",
                color: isDone ? "#003311" : isCurrent ? "#00ff41" : "#004422",
                fontSize: "clamp(16px,5vw,22px)",
                fontFamily: "'Share Tech Mono', monospace",
                fontWeight: "bold",
                transition: "all 0.15s",
                boxShadow: isCurrent ? "0 0 12px rgba(0,255,65,0.5)" : "none",
              }}
            >
              {isDone ? "✓" : k}
            </div>
          );
        })}
      </div>

      {/* Instruction */}
      <div
        style={{
          padding: "4px 10px",
          color: "#006611",
          fontSize: "clamp(8px,2.5vw,10px)",
          textAlign: "center",
        }}
      >
        TAP THE HIGHLIGHTED LETTER →{" "}
        <span
          style={{
            color: "#00ff41",
            fontWeight: "bold",
            fontSize: "clamp(12px,4vw,16px)",
          }}
        >
          {targetKey}
        </span>
      </div>

      {/* Feedback */}
      {flashCorrect && (
        <div
          style={{
            textAlign: "center",
            color: "#00ff41",
            fontSize: "clamp(14px,4vw,18px)",
            fontWeight: "bold",
            padding: "2px 0",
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
            fontSize: "clamp(12px,3.5vw,16px)",
            fontWeight: "bold",
            padding: "2px 0",
          }}
        >
          ✗ WRONG
        </div>
      )}

      {/* Tappable letter grid — hidden on PC mode, shown on mobile/null */}
      {deviceMode !== "pc" && (
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "center",
            gap: "clamp(6px,2vw,10px)",
            padding: "clamp(8px,2vw,16px)",
          }}
        >
          {tapOptions.map((letter) => {
            const isTarget = letter === targetKey && !completedRef.current;
            const isDone =
              keys.slice(0, currentIndex).includes(letter) &&
              keys.indexOf(letter) < currentIndex;
            return (
              <button
                key={letter}
                type="button"
                data-ocid={"typeSprint.button" as any}
                onClick={() => handleLetter(letter)}
                onTouchStart={(e) => {
                  e.preventDefault();
                  handleLetter(letter);
                }}
                style={{
                  width: "clamp(44px,13vw,60px)",
                  height: "clamp(44px,13vw,60px)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  border: `2px solid ${
                    isTarget ? "#00ff41" : isDone ? "#002211" : "#004422"
                  }`,
                  background: isTarget
                    ? "rgba(0,255,65,0.2)"
                    : isDone
                      ? "#001108"
                      : "#010901",
                  color: isTarget ? "#00ff41" : isDone ? "#002211" : "#006633",
                  fontSize: "clamp(18px,5vw,26px)",
                  fontFamily: "'Share Tech Mono', monospace",
                  fontWeight: "bold",
                  cursor: "pointer",
                  boxShadow: isTarget ? "0 0 16px rgba(0,255,65,0.7)" : "none",
                  transition: "all 0.1s",
                  borderRadius: 4,
                  touchAction: "none",
                  transform: isTarget ? "scale(1.15)" : "scale(1)",
                }}
              >
                {isDone ? "✓" : letter}
              </button>
            );
          })}
        </div>
      )}
      {/* PC mode: keyboard-only hint */}
      {deviceMode === "pc" && (
        <div
          style={{
            textAlign: "center",
            padding: "clamp(12px,3vw,20px)",
            color: "#006611",
            fontSize: "clamp(10px,2.5vw,12px)",
          }}
        >
          Use your keyboard to type the highlighted letters above
        </div>
      )}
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

  const CUP_X = 270;
  const CUP_Y = 150;
  const POUR_RANGE = 80;

  const isOverCup =
    Math.abs(potPos.x - CUP_X) < POUR_RANGE && Math.abs(potPos.y - CUP_Y) < 70;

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
        height: "min(340px, 50vh)",
        minHeight: 260,
        touchAction: "none",
      }}
    >
      <div
        style={{
          padding: "6px 10px",
          borderBottom: "1px solid #00ff41",
          display: "flex",
          justifyContent: "space-between",
        }}
      >
        <span
          style={{ color: "#00ff41", fontSize: "clamp(10px,3vw,13px)" }}
          className="font-pixel"
        >
          ☕ POUR COFFEE
        </span>
        <span
          style={{
            color: timeLeft <= 3 ? "#ff0040" : "#00ff41",
            fontSize: "clamp(9px,2.5vw,12px)",
          }}
          className={timeLeft <= 3 ? "blink-text" : ""}
        >
          ⏱ {timeLeft}s
        </span>
      </div>
      <div
        style={{
          padding: "4px 10px",
          color: "#006611",
          fontSize: "clamp(8px,2.5vw,10px)",
        }}
      >
        DRAG THE ☕ POT OVER THE CUP AND HOLD
      </div>

      {/* Fill meter */}
      <div
        style={{
          margin: "3px 10px",
          display: "flex",
          alignItems: "center",
          gap: 6,
        }}
      >
        <span style={{ color: "#ff6b35", fontSize: 9 }}>FILL:</span>
        <div
          style={{
            flex: 1,
            height: 10,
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
        <span style={{ color: "#ff6b35", fontSize: 9, minWidth: 32 }}>
          {fillLevel}%
        </span>
      </div>

      {/* Interactive area */}
      <div
        style={{
          position: "relative",
          height: "calc(100% - 90px)",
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
            left: potPos.x - 28,
            top: potPos.y - 28,
            width: 56,
            height: 56,
            cursor: isDragging ? "grabbing" : "grab",
            touchAction: "none",
            fontSize: "clamp(36px,10vw,44px)",
            lineHeight: 1.2,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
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
            bottom: 6,
            left: 10,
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
          padding: "6px 10px",
          borderBottom: "1px solid #00ff41",
          display: "flex",
          justifyContent: "space-between",
        }}
      >
        <span
          style={{ color: "#00ff41", fontSize: "clamp(10px,3vw,13px)" }}
          className="font-pixel"
        >
          👋 SLAP AWAKE
        </span>
        <span
          style={{
            color: timeLeft <= 2 ? "#ff0040" : "#00ff41",
            fontSize: "clamp(9px,2.5vw,12px)",
          }}
          className={timeLeft <= 2 ? "blink-text" : ""}
        >
          ⏱ {timeLeft}s
        </span>
      </div>
      <div
        style={{
          padding: "4px 10px",
          color: "#006611",
          fontSize: "clamp(8px,2.5vw,10px)",
        }}
      >
        TAP THE FACE RAPIDLY! {TARGET_CLICKS} slaps needed.
      </div>

      {/* Progress */}
      <div
        style={{
          margin: "4px 10px 6px",
          display: "flex",
          alignItems: "center",
          gap: 6,
        }}
      >
        <span style={{ color: "#ff6b35", fontSize: 9 }}>SLAPS:</span>
        <div
          style={{
            flex: 1,
            height: 10,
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
        <span style={{ color: "#ff6b35", fontSize: 11, minWidth: 36 }}>
          {clickCount}/{TARGET_CLICKS}
        </span>
      </div>

      {/* Face */}
      <div
        style={{
          display: "flex",
          justifyContent: "center",
          padding: "8px 0 14px",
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
            width: "clamp(120px,35vw,160px)",
            height: "clamp(120px,35vw,160px)",
            borderRadius: "50%",
            background: "#0a0f0a",
            border: "3px solid #00ff41",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: "clamp(60px,18vw,90px)",
            cursor: "crosshair",
            position: "relative",
            boxShadow: "0 0 20px rgba(0,255,65,0.3)",
            transition: "box-shadow 0.1s",
            userSelect: "none",
            touchAction: "none",
          }}
        >
          {clickCount < 5
            ? "😴"
            : clickCount < 12
              ? "😵"
              : clickCount < 18
                ? "😧"
                : "😤"}
          {slapEffects.map((s) => (
            <div
              key={s.id}
              className="slap-effect"
              style={{
                position: "absolute",
                left: s.x - 14,
                top: s.y - 14,
                color: "#ff6b35",
                fontSize: 12,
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
          padding: "6px 10px",
          borderBottom: "1px solid #00ff41",
          display: "flex",
          justifyContent: "space-between",
        }}
      >
        <span
          style={{ color: "#00ff41", fontSize: "clamp(10px,3vw,13px)" }}
          className="font-pixel"
        >
          🔧 FIX THE BUG
        </span>
        <span
          style={{
            color: timeLeft <= 3 ? "#ff0040" : "#00ff41",
            fontSize: "clamp(9px,2.5vw,12px)",
          }}
          className={timeLeft <= 3 ? "blink-text" : ""}
        >
          ⏱ {timeLeft}s
        </span>
      </div>
      <div
        style={{
          padding: "4px 10px",
          color: "#006611",
          fontSize: "clamp(8px,2.5vw,10px)",
        }}
      >
        FIND THE BUG AND TAP THE CORRECT FIX
      </div>

      {/* Code */}
      <div
        style={{
          margin: "6px 10px",
          background: "#010901",
          border: "1px solid #003311",
          padding: "8px 10px",
          fontFamily: "'Share Tech Mono', monospace",
          overflowX: "auto",
        }}
      >
        {scenario.code.map((line, i) => (
          <div
            key={line.trim().substring(0, 15) || `line-${i}`}
            style={{
              display: "flex",
              gap: 8,
              padding: "2px 0",
              background:
                i === scenario.bugLine ? "rgba(255,0,64,0.08)" : "transparent",
              borderLeft:
                i === scenario.bugLine
                  ? "3px solid #ff0040"
                  : "3px solid transparent",
              paddingLeft: 4,
            }}
          >
            <span
              style={{
                color: i === scenario.bugLine ? "#ff0040" : "#003311",
                fontSize: "clamp(8px,2.5vw,10px)",
                minWidth: 16,
                userSelect: "none",
              }}
            >
              {i + 1}
            </span>
            <span
              style={{
                color: i === scenario.bugLine ? "#ff6b35" : "#006622",
                fontSize: "clamp(8px,2.5vw,10px)",
                whiteSpace: "pre",
              }}
            >
              {line}
            </span>
          </div>
        ))}
      </div>

      {/* Options */}
      <div style={{ padding: "4px 10px 10px" }}>
        {scenario.options.map((opt, idx) => {
          let bg = "#010901";
          let border = "#004422";
          let color = "#006622";
          if (revealed && selected === idx) {
            if (idx === scenario.correct) {
              bg = "rgba(0,255,65,0.08)";
              border = "#00ff41";
              color = "#00ff41";
            } else {
              bg = "rgba(255,0,64,0.08)";
              border = "#ff0040";
              color = "#ff0040";
            }
          } else if (revealed && idx === scenario.correct) {
            bg = "rgba(0,255,65,0.05)";
            border = "#004422";
            color = "#006622";
          }
          return (
            <button
              key={opt}
              type="button"
              data-ocid={"fixBug.button" as any}
              onClick={() => handleSelect(idx)}
              onTouchStart={(e) => {
                e.preventDefault();
                handleSelect(idx);
              }}
              disabled={selected !== null}
              style={{
                width: "100%",
                padding: "clamp(8px,2.5vw,10px) 10px",
                marginBottom: 4,
                background: bg,
                border: `1px solid ${border}`,
                color,
                fontSize: "clamp(9px,2.5vw,11px)",
                fontFamily: "'Share Tech Mono', monospace",
                textAlign: "left",
                cursor: selected !== null ? "default" : "pointer",
                transition: "all 0.2s",
                touchAction: "none",
                minHeight: 44,
              }}
            >
              [{String.fromCharCode(65 + idx)}] {opt}
            </button>
          );
        })}
      </div>

      {revealed && (
        <div
          style={{
            padding: "6px 10px 8px",
            color: selected === scenario.correct ? "#00ff41" : "#ff6b35",
            fontSize: "clamp(8px,2.5vw,10px)",
            borderTop: "1px solid #002200",
          }}
        >
          {selected === scenario.correct ? "✓ CORRECT: " : "✗ ANSWER: "}
          {scenario.explanation}
        </div>
      )}
    </div>
  );
}

// ─── Player Profile Types ─────────────────────────────────────────────────────

interface PlayerProfile {
  name: string;
  age: number;
  stickers: string[];
  avatarId: number;
  teamId: number;
}

// ─── Profile Wizard Component ─────────────────────────────────────────────────

const STICKER_LIST = [
  "😂",
  "💀",
  "🦄",
  "🔥",
  "👾",
  "🎉",
  "🌈",
  "🎮",
  "🍕",
  "🤖",
  "💎",
  "🌟",
  "🎯",
  "🦊",
  "🐉",
  "⚡",
];

const TEAMS = [
  {
    id: 0,
    emoji: "💻",
    name: "Hacker Squad",
    color: "#0d2b0d",
    border: "#00ff41",
  },
  {
    id: 1,
    emoji: "🎈",
    name: "Kids Zone",
    color: "#2b1a0d",
    border: "#ff9900",
  },
  {
    id: 2,
    emoji: "🟨",
    name: "Roblox Gang",
    color: "#2b2700",
    border: "#ffff00",
  },
  {
    id: 3,
    emoji: "⚽",
    name: "Football FC",
    color: "#0d1a2b",
    border: "#00aaff",
  },
  {
    id: 4,
    emoji: "🐉",
    name: "Dragon Clan",
    color: "#2b0d0d",
    border: "#ff4444",
  },
  {
    id: 5,
    emoji: "🚀",
    name: "Space Cadets",
    color: "#0d0d2b",
    border: "#8844ff",
  },
  {
    id: 6,
    emoji: "🌸",
    name: "Anime Club",
    color: "#2b0d1a",
    border: "#ff66aa",
  },
  {
    id: 7,
    emoji: "😭",
    name: "Meme Anime",
    color: "#2b2b00",
    border: "#ffdd00",
  },
];

const AVATARS = [
  { id: 0, name: "Sakura", role: "Pink Warrior" },
  { id: 1, name: "Nexus", role: "Hacker Boy" },
  { id: 2, name: "Luna", role: "Nature Girl" },
  { id: 3, name: "Blaze", role: "Fire Boy" },
  { id: 4, name: "Mystara", role: "Galaxy Mage" },
  { id: 5, name: "Kira", role: "Cat Gamer" },
  { id: 6, name: "Cypher", role: "Cyborg" },
  { id: 7, name: "Kitsune", role: "Fox Ninja" },
];

function AvatarSVG({ id, size = 80 }: { id: number; size?: number }) {
  const avatars = [
    // 0 Sakura – pink warrior
    <svg
      key={0}
      width={size}
      height={size}
      viewBox="0 0 80 80"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="40" cy="28" r="16" fill="#ffccdd" />
      <ellipse cx="40" cy="28" rx="10" ry="8" fill="#ffaacc" />
      <path
        d="M30 20 Q40 8 50 20"
        stroke="#ff66aa"
        strokeWidth="3"
        fill="#ff88bb"
      />
      <path
        d="M26 20 Q22 14 28 18"
        stroke="#ff66aa"
        strokeWidth="2"
        fill="#ff88bb"
      />
      <path
        d="M54 20 Q58 14 52 18"
        stroke="#ff66aa"
        strokeWidth="2"
        fill="#ff88bb"
      />
      <ellipse cx="35" cy="29" rx="2" ry="2.5" fill="#222" />
      <ellipse cx="45" cy="29" rx="2" ry="2.5" fill="#222" />
      <path
        d="M36 35 Q40 38 44 35"
        stroke="#ff6699"
        strokeWidth="1.5"
        fill="none"
      />
      <circle cx="34" cy="31" r="1" fill="#ff99bb" opacity="0.7" />
      <circle cx="46" cy="31" r="1" fill="#ff99bb" opacity="0.7" />
      <rect x="32" y="44" width="16" height="24" rx="4" fill="#cc3366" />
      <line x1="40" y1="44" x2="40" y2="68" stroke="#aa2255" strokeWidth="1" />
      <path
        d="M24 48 Q20 56 24 64"
        stroke="#cc3366"
        strokeWidth="6"
        strokeLinecap="round"
        fill="none"
      />
      <path
        d="M56 48 Q60 56 56 64"
        stroke="#cc3366"
        strokeWidth="6"
        strokeLinecap="round"
        fill="none"
      />
      <rect x="36" y="68" width="8" height="10" rx="2" fill="#cc3366" />
      <path d="M56 50 L70 38 L68 60 Z" fill="#ffaacc" opacity="0.8" />
    </svg>,
    // 1 Nexus – hacker boy
    <svg
      key={1}
      width={size}
      height={size}
      viewBox="0 0 80 80"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="40" cy="28" r="16" fill="#d4e8cc" />
      <path d="M24 18 Q40 6 56 18 L54 30 Q40 36 26 30Z" fill="#223322" />
      <ellipse cx="35" cy="29" rx="2" ry="2.5" fill="#00ff41" />
      <ellipse cx="45" cy="29" rx="2" ry="2.5" fill="#00ff41" />
      <path
        d="M36 35 Q40 37 44 35"
        stroke="#88aa88"
        strokeWidth="1.5"
        fill="none"
      />
      <rect
        x="26"
        y="22"
        width="10"
        height="7"
        rx="1"
        fill="#001100"
        stroke="#00ff41"
        strokeWidth="1"
        opacity="0.8"
      />
      <rect
        x="27"
        y="23"
        width="8"
        height="5"
        rx="0.5"
        fill="#00ff41"
        opacity="0.3"
      />
      <rect x="30" y="44" width="20" height="22" rx="3" fill="#112211" />
      <path
        d="M22 48 Q18 56 22 64"
        stroke="#112211"
        strokeWidth="7"
        strokeLinecap="round"
        fill="none"
      />
      <path
        d="M58 48 Q62 56 58 64"
        stroke="#112211"
        strokeWidth="7"
        strokeLinecap="round"
        fill="none"
      />
      <rect
        x="26"
        y="60"
        width="28"
        height="18"
        rx="2"
        fill="#001a00"
        stroke="#00ff41"
        strokeWidth="1"
      />
      <line
        x1="28"
        y1="63"
        x2="52"
        y2="63"
        stroke="#00ff41"
        strokeWidth="0.8"
        opacity="0.6"
      />
      <line
        x1="28"
        y1="66"
        x2="48"
        y2="66"
        stroke="#00ff41"
        strokeWidth="0.8"
        opacity="0.6"
      />
      <line
        x1="28"
        y1="69"
        x2="44"
        y2="69"
        stroke="#00ff41"
        strokeWidth="0.8"
        opacity="0.6"
      />
    </svg>,
    // 2 Luna – nature girl
    <svg
      key={2}
      width={size}
      height={size}
      viewBox="0 0 80 80"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="40" cy="28" r="16" fill="#e8f5cc" />
      <path d="M24 22 Q30 4 40 8 Q50 4 56 22" fill="#44aa33" />
      <path d="M26 18 Q20 10 30 14" fill="#55bb44" />
      <path d="M54 18 Q60 10 50 14" fill="#55bb44" />
      <path d="M32 12 Q40 2 48 12" fill="#66cc55" />
      <ellipse cx="35" cy="29" rx="2" ry="2.5" fill="#226611" />
      <ellipse cx="45" cy="29" rx="2" ry="2.5" fill="#226611" />
      <path
        d="M36 35 Q40 38 44 35"
        stroke="#88bb66"
        strokeWidth="1.5"
        fill="none"
      />
      <circle cx="36" cy="31" r="1" fill="#aaddaa" opacity="0.7" />
      <circle cx="44" cy="31" r="1" fill="#aaddaa" opacity="0.7" />
      <rect x="32" y="44" width="16" height="24" rx="4" fill="#44aa33" />
      <path
        d="M24 48 Q20 56 24 64"
        stroke="#44aa33"
        strokeWidth="6"
        strokeLinecap="round"
        fill="none"
      />
      <path
        d="M56 48 Q60 56 56 64"
        stroke="#44aa33"
        strokeWidth="6"
        strokeLinecap="round"
        fill="none"
      />
      <rect x="36" y="68" width="8" height="10" rx="2" fill="#44aa33" />
      <ellipse cx="68" cy="48" rx="6" ry="8" fill="#44aa33" opacity="0.6" />
      <path
        d="M64 42 Q72 48 64 54"
        stroke="#55bb44"
        strokeWidth="2"
        fill="none"
      />
    </svg>,
    // 3 Blaze – fire boy
    <svg
      key={3}
      width={size}
      height={size}
      viewBox="0 0 80 80"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="40" cy="28" r="16" fill="#ffe8cc" />
      <path d="M26 18 Q30 2 40 6 Q50 2 54 18" fill="#ff6600" />
      <path d="M28 16 Q26 6 34 10" fill="#ff8800" />
      <path d="M52 16 Q54 6 46 10" fill="#ff8800" />
      <path d="M32 8 Q40 0 48 8 Q44 14 40 10 Q36 14 32 8Z" fill="#ffaa00" />
      <ellipse cx="35" cy="29" rx="2" ry="2.5" fill="#cc3300" />
      <ellipse cx="45" cy="29" rx="2" ry="2.5" fill="#cc3300" />
      <path
        d="M36 35 Q40 38 44 35"
        stroke="#ff6600"
        strokeWidth="1.5"
        fill="none"
      />
      <rect x="32" y="44" width="16" height="24" rx="4" fill="#cc4400" />
      <path
        d="M24 48 Q20 56 24 64"
        stroke="#cc4400"
        strokeWidth="6"
        strokeLinecap="round"
        fill="none"
      />
      <path
        d="M56 48 Q60 56 56 64"
        stroke="#cc4400"
        strokeWidth="6"
        strokeLinecap="round"
        fill="none"
      />
      <rect x="36" y="68" width="8" height="10" rx="2" fill="#cc4400" />
      <path
        d="M58 36 Q66 28 62 44 Q70 34 65 50"
        stroke="#ff6600"
        strokeWidth="3"
        fill="none"
        opacity="0.8"
      />
      <path
        d="M62 32 Q68 26 65 40"
        stroke="#ffaa00"
        strokeWidth="2"
        fill="none"
        opacity="0.7"
      />
    </svg>,
    // 4 Mystara – galaxy mage
    <svg
      key={4}
      width={size}
      height={size}
      viewBox="0 0 80 80"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="40" cy="28" r="16" fill="#d4c8f0" />
      <path d="M24 20 Q30 4 40 8 Q50 4 56 20" fill="#6633aa" />
      <path d="M26 18 Q22 8 30 12" fill="#8844cc" />
      <path d="M54 18 Q58 8 50 12" fill="#8844cc" />
      <ellipse cx="35" cy="29" rx="2" ry="2.5" fill="#aa33ff" />
      <ellipse cx="45" cy="29" rx="2" ry="2.5" fill="#aa33ff" />
      <path
        d="M36 35 Q40 38 44 35"
        stroke="#cc88ff"
        strokeWidth="1.5"
        fill="none"
      />
      <circle cx="35" cy="27" r="0.8" fill="#ffffff" />
      <circle cx="45" cy="27" r="0.8" fill="#ffffff" />
      <rect x="32" y="44" width="16" height="24" rx="4" fill="#440088" />
      <path
        d="M24 48 Q20 56 24 64"
        stroke="#440088"
        strokeWidth="6"
        strokeLinecap="round"
        fill="none"
      />
      <path
        d="M56 48 Q60 56 56 64"
        stroke="#440088"
        strokeWidth="6"
        strokeLinecap="round"
        fill="none"
      />
      <rect x="36" y="68" width="8" height="10" rx="2" fill="#440088" />
      <circle cx="40" cy="10" r="3" fill="#ffff00" opacity="0.9" />
      <circle cx="26" cy="8" r="1.5" fill="#aaaaff" opacity="0.8" />
      <circle cx="54" cy="8" r="1.5" fill="#aaaaff" opacity="0.8" />
      <circle cx="20" cy="20" r="1" fill="#ffffff" opacity="0.6" />
      <circle cx="60" cy="20" r="1" fill="#ffffff" opacity="0.6" />
      <line
        x1="60"
        y1="55"
        x2="72"
        y2="35"
        stroke="#8844cc"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <circle cx="72" cy="33" r="5" fill="#6600cc" opacity="0.7" />
      <circle cx="72" cy="33" r="3" fill="#aa44ff" opacity="0.8" />
    </svg>,
    // 5 Kira – cat gamer
    <svg
      key={5}
      width={size}
      height={size}
      viewBox="0 0 80 80"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="40" cy="30" r="16" fill="#ffe8f0" />
      <path d="M24 22 L20 10 L32 20Z" fill="#ffaacc" />
      <path d="M56 22 L60 10 L48 20Z" fill="#ffaacc" />
      <ellipse cx="35" cy="30" rx="2.5" ry="2" fill="#333" />
      <ellipse cx="45" cy="30" rx="2.5" ry="2" fill="#333" />
      <circle cx="35" cy="30" r="1" fill="#1a0033" />
      <circle cx="45" cy="30" r="1" fill="#1a0033" />
      <path
        d="M36 36 Q40 39 44 36"
        stroke="#ff6699"
        strokeWidth="1.5"
        fill="none"
      />
      <ellipse cx="40" cy="36" rx="2" ry="1" fill="#ff99bb" />
      <circle cx="33" cy="33" r="1" fill="#ffccdd" opacity="0.7" />
      <circle cx="47" cy="33" r="1" fill="#ffccdd" opacity="0.7" />
      <line
        x1="34"
        y1="32"
        x2="24"
        y2="30"
        stroke="#ffbbcc"
        strokeWidth="0.8"
      />
      <line
        x1="34"
        y1="33"
        x2="24"
        y2="33"
        stroke="#ffbbcc"
        strokeWidth="0.8"
      />
      <line
        x1="46"
        y1="32"
        x2="56"
        y2="30"
        stroke="#ffbbcc"
        strokeWidth="0.8"
      />
      <line
        x1="46"
        y1="33"
        x2="56"
        y2="33"
        stroke="#ffbbcc"
        strokeWidth="0.8"
      />
      <rect x="32" y="46" width="16" height="22" rx="3" fill="#331144" />
      <path
        d="M24 50 Q20 58 24 66"
        stroke="#331144"
        strokeWidth="6"
        strokeLinecap="round"
        fill="none"
      />
      <path
        d="M56 50 Q60 58 56 66"
        stroke="#331144"
        strokeWidth="6"
        strokeLinecap="round"
        fill="none"
      />
      <rect
        x="26"
        y="62"
        width="28"
        height="16"
        rx="3"
        fill="#220033"
        stroke="#ff44aa"
        strokeWidth="1"
      />
      <circle cx="34" cy="70" r="3" fill="#ff44aa" opacity="0.7" />
      <circle cx="40" cy="68" r="2" fill="#aaaaff" opacity="0.7" />
      <circle cx="46" cy="70" r="3" fill="#44ffaa" opacity="0.7" />
    </svg>,
    // 6 Cypher – cyborg
    <svg
      key={6}
      width={size}
      height={size}
      viewBox="0 0 80 80"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="40" cy="28" r="16" fill="#c8d8e8" />
      <path d="M24 20 Q40 8 56 20 L54 28 Q40 34 26 28Z" fill="#334455" />
      <ellipse cx="35" cy="29" rx="2" ry="2.5" fill="#0088ff" />
      <ellipse cx="45" cy="29" rx="2" ry="2.5" fill="#445566" />
      <circle
        cx="45"
        cy="29"
        r="4"
        fill="none"
        stroke="#00ffff"
        strokeWidth="1"
        opacity="0.7"
      />
      <line
        x1="47"
        y1="25"
        x2="52"
        y2="20"
        stroke="#00ffff"
        strokeWidth="1"
        opacity="0.8"
      />
      <circle cx="53" cy="19" r="2" fill="#00ffff" opacity="0.6" />
      <path
        d="M36 35 Q40 37 44 35"
        stroke="#667788"
        strokeWidth="1.5"
        fill="none"
      />
      <rect x="22" y="28" width="4" height="6" rx="1" fill="#334455" />
      <rect
        x="23"
        y="29"
        width="2"
        height="4"
        rx="0.5"
        fill="#0088ff"
        opacity="0.8"
      />
      <rect x="32" y="44" width="16" height="24" rx="2" fill="#223344" />
      <path
        d="M24 46 Q20 56 24 66"
        stroke="#223344"
        strokeWidth="7"
        strokeLinecap="round"
        fill="none"
      />
      <path
        d="M56 46 Q60 56 56 66"
        stroke="#223344"
        strokeWidth="7"
        strokeLinecap="round"
        fill="none"
      />
      <rect x="36" y="68" width="8" height="10" rx="1" fill="#223344" />
      <line
        x1="32"
        y1="50"
        x2="48"
        y2="50"
        stroke="#00ffff"
        strokeWidth="0.8"
        opacity="0.5"
      />
      <line
        x1="32"
        y1="54"
        x2="48"
        y2="54"
        stroke="#00ffff"
        strokeWidth="0.8"
        opacity="0.5"
      />
      <line
        x1="32"
        y1="58"
        x2="48"
        y2="58"
        stroke="#00ffff"
        strokeWidth="0.8"
        opacity="0.5"
      />
      <line
        x1="24"
        y1="52"
        x2="24"
        y2="60"
        stroke="#0088ff"
        strokeWidth="1.5"
        opacity="0.7"
      />
      <line
        x1="56"
        y1="52"
        x2="56"
        y2="60"
        stroke="#0088ff"
        strokeWidth="1.5"
        opacity="0.7"
      />
    </svg>,
    // 7 Kitsune – fox ninja
    <svg
      key={7}
      width={size}
      height={size}
      viewBox="0 0 80 80"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="40" cy="30" r="15" fill="#ffe4cc" />
      <path d="M25 22 L18 6 L34 18Z" fill="#ff8833" />
      <path d="M55 22 L62 6 L46 18Z" fill="#ff8833" />
      <path d="M27 22 L22 10 L32 20Z" fill="#ffbb77" />
      <path d="M53 22 L58 10 L48 20Z" fill="#ffbb77" />
      <ellipse cx="35" cy="30" rx="2.5" ry="2" fill="#331100" />
      <ellipse cx="45" cy="30" rx="2.5" ry="2" fill="#331100" />
      <path
        d="M37 36 Q40 39 43 36"
        stroke="#cc6644"
        strokeWidth="1.5"
        fill="none"
      />
      <ellipse cx="40" cy="36" rx="1.5" ry="1" fill="#ffaa88" />
      <line
        x1="34"
        y1="33"
        x2="22"
        y2="31"
        stroke="#ffccaa"
        strokeWidth="0.8"
      />
      <line
        x1="34"
        y1="34"
        x2="22"
        y2="34"
        stroke="#ffccaa"
        strokeWidth="0.8"
      />
      <line
        x1="46"
        y1="33"
        x2="58"
        y2="31"
        stroke="#ffccaa"
        strokeWidth="0.8"
      />
      <line
        x1="46"
        y1="34"
        x2="58"
        y2="34"
        stroke="#ffccaa"
        strokeWidth="0.8"
      />
      <rect x="33" y="45" width="14" height="22" rx="3" fill="#111111" />
      <path
        d="M25 48 Q21 56 25 64"
        stroke="#111111"
        strokeWidth="6"
        strokeLinecap="round"
        fill="none"
      />
      <path
        d="M55 48 Q59 56 55 64"
        stroke="#111111"
        strokeWidth="6"
        strokeLinecap="round"
        fill="none"
      />
      <rect x="37" y="67" width="6" height="10" rx="2" fill="#111111" />
      <path
        d="M56 60 Q70 48 72 62 Q66 70 56 66 Q62 56 56 60Z"
        fill="#ff8833"
        opacity="0.9"
      />
      <path
        d="M58 62 Q68 52 70 62"
        stroke="#ffbb77"
        strokeWidth="1.5"
        fill="none"
        opacity="0.7"
      />
    </svg>,
  ];
  return avatars[id] || avatars[0];
}

// ─── Team World Preview Components ───────────────────────────────────────────
function TeamWorldPreview({ teamId }: { teamId: number }) {
  if (teamId === 0) {
    // Hacker Squad – Matrix green code rain
    return (
      <svg
        width="100%"
        viewBox="0 0 280 160"
        role="img"
        aria-label="Hacker Squad world"
        style={{ display: "block", background: "#010d01" }}
      >
        <style>{`
          @keyframes fall0{from{transform:translateY(-80px)}to{transform:translateY(170px)}}
          @keyframes fall1{from{transform:translateY(-120px)}to{transform:translateY(170px)}}
          @keyframes fall2{from{transform:translateY(-60px)}to{transform:translateY(170px)}}
          @keyframes fall3{from{transform:translateY(-100px)}to{transform:translateY(170px)}}
          @keyframes fall4{from{transform:translateY(-140px)}to{transform:translateY(170px)}}
          @keyframes blink{0%,100%{opacity:1}50%{opacity:0}}
        `}</style>
        {[14, 42, 70, 98, 126, 154, 182, 210, 238, 266].map((x, i) => (
          <text
            key={x}
            x={x}
            y={20}
            fill="#00ff41"
            fontSize={10}
            fontFamily="monospace"
            style={{
              animation: `fall${i % 5} ${1.5 + i * 0.3}s linear ${i * 0.2}s infinite`,
            }}
          >
            {["01", "10", "11", "00", "01", "10", "11", "01", "00", "11"][i]}
          </text>
        ))}
        <rect
          x={60}
          y={100}
          width={160}
          height={30}
          fill="#001500"
          stroke="#00ff41"
          strokeWidth={1}
        />
        <text
          x={140}
          y={110}
          textAnchor="middle"
          fill="#00ff41"
          fontSize={7}
          fontFamily="monospace"
        >
          $ system check...
        </text>
        <text
          x={140}
          y={122}
          textAnchor="middle"
          fill="#00ff41"
          fontSize={8}
          fontFamily="monospace"
          fontWeight="bold"
          style={{ animation: "blink 1s step-end infinite" }}
        >
          ACCESS GRANTED ■
        </text>
      </svg>
    );
  }
  if (teamId === 1) {
    // Kids Zone – bright sky, balloons, clouds
    return (
      <svg
        width="100%"
        viewBox="0 0 280 160"
        role="img"
        aria-label="Kids Zone world"
        style={{ display: "block", background: "#87CEEB" }}
      >
        <style>{`
          @keyframes cloud-drift{from{transform:translateX(-40px)}to{transform:translateX(320px)}}
          @keyframes balloon-float{0%{transform:translateY(0)}50%{transform:translateY(-8px)}100%{transform:translateY(0)}}
        `}</style>
        {/* Ground */}
        <rect x={0} y={130} width={280} height={30} fill="#5cb85c" />
        <rect x={0} y={127} width={280} height={6} fill="#4cae4c" />
        {/* Clouds */}
        <g style={{ animation: "cloud-drift 12s linear infinite" }}>
          <ellipse cx={60} cy={30} rx={30} ry={14} fill="white" opacity={0.9} />
          <ellipse cx={80} cy={25} rx={20} ry={12} fill="white" opacity={0.9} />
          <ellipse cx={40} cy={28} rx={18} ry={10} fill="white" opacity={0.9} />
        </g>
        <g style={{ animation: "cloud-drift 18s linear 6s infinite" }}>
          <ellipse
            cx={200}
            cy={45}
            rx={25}
            ry={12}
            fill="white"
            opacity={0.8}
          />
          <ellipse
            cx={220}
            cy={40}
            rx={16}
            ry={10}
            fill="white"
            opacity={0.8}
          />
        </g>
        {/* Balloons */}
        {[
          { x: 60, y: 90, c: "#FF4444", d: 0 },
          { x: 110, y: 80, c: "#FFD700", d: 0.3 },
          { x: 160, y: 88, c: "#4488FF", d: 0.6 },
          { x: 210, y: 78, c: "#FF88CC", d: 0.9 },
        ].map((b) => (
          <g
            key={b.c}
            style={{
              animation: `balloon-float 2s ease-in-out ${b.d}s infinite`,
            }}
          >
            <ellipse cx={b.x} cy={b.y} rx={14} ry={18} fill={b.c} />
            <line
              x1={b.x}
              y1={b.y + 18}
              x2={b.x + 4}
              y2={b.y + 38}
              stroke="#555"
              strokeWidth={1}
            />
          </g>
        ))}
        <text
          x={140}
          y={152}
          textAnchor="middle"
          fill="#2d8a2d"
          fontSize={8}
          fontFamily="sans-serif"
          fontWeight="bold"
        >
          🎈 KIDS ZONE 🎈
        </text>
      </svg>
    );
  }
  if (teamId === 2) {
    // Roblox Gang – blocky pixelated city
    return (
      <svg
        width="100%"
        viewBox="0 0 280 160"
        role="img"
        aria-label="Roblox Gang world"
        style={{ display: "block", background: "#888" }}
      >
        <style>
          {
            "@keyframes roblox-walk{0%{transform:translateX(0)}100%{transform:translateX(60px)}}"
          }
        </style>
        {/* Ground */}
        <rect x={0} y={130} width={280} height={30} fill="#555" />
        {/* Street lines */}
        <rect x={0} y={128} width={280} height={4} fill="#444" />
        {[30, 80, 130, 180, 230].map((x) => (
          <rect key={x} x={x} y={132} width={20} height={4} fill="#eee" />
        ))}
        {/* Buildings */}
        <rect x={10} y={60} width={50} height={70} fill="#ffdd00" />
        <rect x={10} y={60} width={50} height={6} fill="#cc9900" />
        {[20, 35, 50].map((x) =>
          [80, 95, 110].map((y) => (
            <rect
              key={`${x}${y}`}
              x={x}
              y={y}
              width={8}
              height={8}
              fill="#cc9900"
            />
          )),
        )}
        <rect x={70} y={40} width={60} height={90} fill="#888888" />
        <rect x={70} y={40} width={60} height={6} fill="#555555" />
        {[80, 100, 116].map((x) =>
          [55, 75, 95, 110].map((y) => (
            <rect
              key={`${x}${y}`}
              x={x}
              y={y}
              width={10}
              height={8}
              fill="#aaaaaa"
            />
          )),
        )}
        <rect x={140} y={70} width={40} height={60} fill="#ffdd00" />
        <rect x={190} y={50} width={55} height={80} fill="#777" />
        <rect x={240} y={80} width={35} height={50} fill="#ffcc00" />
        {/* Roblox character */}
        <g style={{ animation: "roblox-walk 3s linear infinite" }}>
          <rect x={100} y={108} width={16} height={16} fill="#ffcc99" rx={0} />
          <rect x={102} y={111} width={4} height={4} fill="#222" />
          <rect x={110} y={111} width={4} height={4} fill="#222" />
          <rect x={98} y={124} width={20} height={10} fill="#3333ff" rx={0} />
          <rect x={98} y={134} width={8} height={8} fill="#1111cc" />
          <rect x={110} y={134} width={8} height={8} fill="#1111cc" />
        </g>
        <text
          x={140}
          y={158}
          textAnchor="middle"
          fill="#ffdd00"
          fontSize={8}
          fontFamily="monospace"
          fontWeight="bold"
        >
          🟨 ROBLOX GANG
        </text>
      </svg>
    );
  }
  if (teamId === 3) {
    // Football FC – green pitch, goals, ball
    return (
      <svg
        width="100%"
        viewBox="0 0 280 160"
        role="img"
        aria-label="Football FC world"
        style={{ display: "block", background: "#2d5a1b" }}
      >
        <style>{`
          @keyframes roll{0%{transform:translate(0,0) rotate(0)}100%{transform:translate(180px,0) rotate(720deg)}}
          @keyframes crowd-cheer{0%,100%{opacity:0.4}50%{opacity:1}}
        `}</style>
        {/* Crowd */}
        <rect x={0} y={0} width={280} height={28} fill="#cc2200" />
        {[
          10, 25, 40, 55, 70, 85, 100, 115, 130, 145, 160, 175, 190, 205, 220,
          235, 250, 265,
        ].map((x, i) => (
          <circle
            key={x}
            cx={x}
            cy={14}
            r={5}
            fill={["#ffaa00", "#ff4444", "#ffffff", "#4488ff"][i % 4]}
            style={{
              animation: `crowd-cheer 1s ease-in-out ${i * 0.1}s infinite`,
            }}
          />
        ))}
        {/* Pitch */}
        <rect x={0} y={28} width={280} height={132} fill="#3a7a1e" />
        {/* Pitch lines */}
        <rect x={0} y={28} width={280} height={2} fill="white" opacity={0.7} />
        <rect x={0} y={158} width={280} height={2} fill="white" opacity={0.7} />
        <line
          x1={140}
          y1={28}
          x2={140}
          y2={160}
          stroke="white"
          strokeWidth={1.5}
          opacity={0.7}
        />
        <circle
          cx={140}
          cy={100}
          r={25}
          fill="none"
          stroke="white"
          strokeWidth={1.5}
          opacity={0.7}
        />
        <circle cx={140} cy={100} r={3} fill="white" opacity={0.7} />
        {/* Left goal */}
        <rect
          x={0}
          y={78}
          width={18}
          height={44}
          fill="none"
          stroke="white"
          strokeWidth={2}
        />
        {[82, 88, 94, 100, 106, 112, 118].map((y) => (
          <line
            key={y}
            x1={0}
            x2={18}
            y1={y}
            y2={y}
            stroke="white"
            strokeWidth={0.5}
            opacity={0.4}
          />
        ))}
        {[6, 12].map((x) => (
          <line
            key={x}
            x1={x}
            x2={x}
            y1={78}
            y2={122}
            stroke="white"
            strokeWidth={0.5}
            opacity={0.4}
          />
        ))}
        {/* Right goal */}
        <rect
          x={262}
          y={78}
          width={18}
          height={44}
          fill="none"
          stroke="white"
          strokeWidth={2}
        />
        {[82, 88, 94, 100, 106, 112, 118].map((y) => (
          <line
            key={y}
            x1={262}
            x2={280}
            y1={y}
            y2={y}
            stroke="white"
            strokeWidth={0.5}
            opacity={0.4}
          />
        ))}
        {/* Corner flags */}
        {[
          [2, 30],
          [278, 30],
          [2, 158],
          [278, 158],
        ].map(([x, y]) => (
          <g key={`${x}-${y}`}>
            <line
              x1={x}
              y1={y}
              x2={x}
              y2={y - 14}
              stroke="white"
              strokeWidth={1.5}
            />
            <polygon
              points={`${x},${y - 14} ${x + 8},${y - 10} ${x},${y - 6}`}
              fill="#ff4444"
            />
          </g>
        ))}
        {/* Football */}
        <g style={{ animation: "roll 3s linear infinite" }}>
          <circle
            cx={40}
            cy={118}
            r={9}
            fill="white"
            stroke="#222"
            strokeWidth={1}
          />
          <polygon
            points="40,110 44,114 42,119 38,119 36,114"
            fill="#222"
            opacity={0.7}
          />
        </g>
      </svg>
    );
  }
  if (teamId === 4) {
    // Dragon Clan – dark sky, mountains, lava, dragon
    return (
      <svg
        width="100%"
        viewBox="0 0 280 160"
        role="img"
        aria-label="Dragon Clan world"
        style={{ display: "block", background: "#1a0000" }}
      >
        <style>{`
          @keyframes lava-glow{0%,100%{opacity:0.7}50%{opacity:1}}
          @keyframes fire-breath{0%{transform:scaleX(1) scaleY(1);opacity:0.9}50%{transform:scaleX(1.3) scaleY(0.8);opacity:1}100%{transform:scaleX(1) scaleY(1);opacity:0.9}}
          @keyframes eye-glow{0%,100%{fill:#ff4400}50%{fill:#ffff00}}
          @keyframes moon-pulse{0%,100%{opacity:0.9}50%{opacity:1}}
        `}</style>
        {/* Sky gradient */}
        <rect x={0} y={0} width={280} height={160} fill="#200000" />
        {/* Moon */}
        <circle
          cx={230}
          cy={30}
          r={22}
          fill="#ffe0a0"
          style={{ animation: "moon-pulse 3s ease-in-out infinite" }}
        />
        <circle cx={238} cy={24} r={18} fill="#200000" />
        {/* Mountains */}
        <polygon
          points="0,160 40,80 80,130 120,60 160,110 200,50 240,90 280,70 280,160"
          fill="#2d0000"
        />
        <polygon
          points="0,160 30,95 60,140 90,75 130,115 170,65 210,100 250,75 280,85 280,160"
          fill="#1a0000"
        />
        {/* Lava ground */}
        <rect
          x={0}
          y={140}
          width={280}
          height={20}
          fill="#cc3300"
          style={{ animation: "lava-glow 2s ease-in-out infinite" }}
        />
        {[20, 60, 100, 140, 180, 220, 260].map((x) => (
          <ellipse
            key={x}
            cx={x}
            cy={140}
            rx={15}
            ry={5}
            fill="#ff6600"
            opacity={0.6}
            style={{
              animation: `lava-glow 2s ease-in-out ${x * 0.02}s infinite`,
            }}
          />
        ))}
        {/* Dragon body */}
        <path
          d="M 100,90 C 120,70 150,65 180,80 C 200,90 210,105 205,115 C 195,130 175,125 160,115 C 150,110 140,100 130,95 Z"
          fill="#880000"
          stroke="#cc2200"
          strokeWidth={1}
        />
        {/* Wings */}
        <path
          d="M 140,85 C 110,50 80,40 60,55 C 80,70 110,75 130,90 Z"
          fill="#660000"
          stroke="#cc2200"
          strokeWidth={1}
        />
        <path
          d="M 170,80 C 200,45 230,38 250,52 C 228,65 198,72 175,85 Z"
          fill="#660000"
          stroke="#cc2200"
          strokeWidth={1}
        />
        {/* Head */}
        <ellipse cx={200} cy={100} rx={20} ry={14} fill="#990000" />
        {/* Eye */}
        <circle
          cx={207}
          cy={97}
          r={4}
          style={{ animation: "eye-glow 1.5s ease-in-out infinite" }}
        />
        <circle cx={208} cy={97} r={2} fill="#000" />
        {/* Horns */}
        <line
          x1={195}
          y1={88}
          x2={188}
          y2={74}
          stroke="#cc4400"
          strokeWidth={3}
        />
        <line
          x1={203}
          y1={86}
          x2={200}
          y2={70}
          stroke="#cc4400"
          strokeWidth={3}
        />
        {/* Fire breath */}
        <path
          d="M 218,102 C 235,95 255,88 265,82 C 260,90 258,100 255,108 C 248,105 235,104 218,102 Z"
          fill="#ff6600"
          style={{ animation: "fire-breath 0.6s ease-in-out infinite" }}
        />
        <path
          d="M 222,101 C 240,96 258,92 268,88 C 264,95 262,104 260,110 C 252,108 238,107 222,101 Z"
          fill="#ffdd00"
          opacity={0.7}
          style={{ animation: "fire-breath 0.6s ease-in-out 0.1s infinite" }}
        />
      </svg>
    );
  }
  if (teamId === 5) {
    // Space Cadets – deep space, stars, rocket
    return (
      <svg
        width="100%"
        viewBox="0 0 280 160"
        role="img"
        aria-label="Space Cadets world"
        style={{ display: "block", background: "#020012" }}
      >
        <style>{`
          @keyframes twinkle{0%,100%{opacity:0.2}50%{opacity:1}}
          @keyframes rocket-fly{0%{transform:translate(0,0)}50%{transform:translate(-10px,-5px)}100%{transform:translate(0,0)}}
          @keyframes engine-fire{0%,100%{transform:scaleY(1);opacity:0.9}50%{transform:scaleY(1.4);opacity:1}}
          @keyframes shoot{from{transform:translate(0,0)}to{transform:translate(-280px,60px)}}
        `}</style>
        {/* Stars */}
        {[
          10, 30, 50, 70, 90, 20, 40, 60, 80, 100, 15, 45, 75, 25, 55, 85, 5,
          35, 65, 95, 120, 140, 160, 180, 200, 220, 240, 260, 130, 150, 170,
          190, 210, 230, 250,
        ].map((x, i) => (
          <circle
            key={`star-${i}-${x}`}
            cx={x}
            cy={
              [5, 15, 25, 10, 20, 30, 8, 18, 28, 12, 22, 16, 6, 24, 14][i % 15]
            }
            r={[1, 1.5, 0.8][i % 3]}
            fill="white"
            style={{
              animation: `twinkle ${1 + i * 0.17}s ease-in-out ${i * 0.11}s infinite`,
            }}
          />
        ))}
        {/* Nebula */}
        <ellipse cx={60} cy={80} rx={50} ry={30} fill="#330066" opacity={0.4} />
        <ellipse cx={80} cy={70} rx={30} ry={20} fill="#660099" opacity={0.3} />
        {/* Saturn planet */}
        <ellipse cx={220} cy={55} rx={28} ry={22} fill="#c4a24a" />
        <ellipse
          cx={220}
          cy={55}
          rx={28}
          ry={22}
          fill="none"
          stroke="#a08830"
          strokeWidth={2}
        />
        {/* Ring */}
        <ellipse
          cx={220}
          cy={55}
          rx={44}
          ry={10}
          fill="none"
          stroke="#d4b860"
          strokeWidth={4}
          opacity={0.6}
        />
        <ellipse
          cx={220}
          cy={55}
          rx={44}
          ry={10}
          fill="none"
          stroke="#c4a24a"
          strokeWidth={2}
        />
        {/* Rocket */}
        <g style={{ animation: "rocket-fly 3s ease-in-out infinite" }}>
          <polygon points="120,70 108,100 132,100" fill="#ddd" />
          <rect x={110} y={100} width={20} height={30} fill="#cccccc" />
          <rect x={106} y={120} width={8} height={12} fill="#aaaaaa" />
          <rect x={126} y={120} width={8} height={12} fill="#aaaaaa" />
          <rect x={114} y={104} width={12} height={8} fill="#4488ff" />
          <path
            d="M108,130 C108,138 120,142 120,142 C120,142 132,138 132,130 Z"
            fill="#ff6600"
            style={{ animation: "engine-fire 0.3s ease-in-out infinite" }}
          />
          <path
            d="M111,130 C111,136 120,139 120,139 C120,139 129,136 129,130 Z"
            fill="#ffdd00"
            style={{ animation: "engine-fire 0.3s ease-in-out 0.15s infinite" }}
          />
        </g>
        {/* Shooting star */}
        <line
          x1={280}
          y1={20}
          x2={240}
          y2={35}
          stroke="white"
          strokeWidth={1.5}
          opacity={0.7}
          style={{ animation: "shoot 3s linear 2s infinite" }}
        />
        <text
          x={140}
          y={158}
          textAnchor="middle"
          fill="#8844ff"
          fontSize={8}
          fontFamily="monospace"
        >
          🚀 SPACE CADETS
        </text>
      </svg>
    );
  }
  if (teamId === 6) {
    // Anime Club – pink/lavender sky, torii gate, cherry blossoms
    return (
      <svg
        width="100%"
        viewBox="0 0 280 160"
        role="img"
        aria-label="Anime Club world"
        style={{ display: "block", background: "#ffe8f0" }}
      >
        <style>{`
          @keyframes petal-fall{0%{transform:translate(0,-20px) rotate(0)}100%{transform:translate(30px,180px) rotate(360deg)}}
          @keyframes lantern-glow{0%,100%{opacity:0.8}50%{opacity:1}}
        `}</style>
        {/* Sky gradient */}
        <rect x={0} y={0} width={280} height={160} fill="#fce4ec" />
        {/* Torii gate */}
        <rect x={105} y={50} width={10} height={90} fill="#cc2200" />
        <rect x={165} y={50} width={10} height={90} fill="#cc2200" />
        <rect x={98} y={50} width={84} height={10} fill="#cc2200" rx={5} />
        <rect x={102} y={62} width={76} height={7} fill="#cc2200" />
        {/* Stone path */}
        {[0, 1, 2, 3, 4].map((i) => (
          <ellipse
            key={`path-stone-${i}`}
            cx={140}
            cy={110 + i * 12}
            rx={14}
            ry={5}
            fill="#aaa"
            opacity={0.6}
          />
        ))}
        {/* Cherry blossom trees */}
        <rect x={38} y={80} width={7} height={70} fill="#8B5A2B" />
        <ellipse cx={42} cy={70} rx={28} ry={22} fill="#ffb7c5" opacity={0.9} />
        <ellipse cx={30} cy={80} rx={18} ry={16} fill="#ff99b3" opacity={0.7} />
        <ellipse cx={55} cy={76} rx={16} ry={14} fill="#ffc8d5" opacity={0.7} />
        <rect x={235} y={80} width={7} height={70} fill="#8B5A2B" />
        <ellipse
          cx={238}
          cy={70}
          rx={28}
          ry={22}
          fill="#ffb7c5"
          opacity={0.9}
        />
        <ellipse
          cx={225}
          cy={78}
          rx={18}
          ry={16}
          fill="#ff99b3"
          opacity={0.7}
        />
        {/* Lanterns */}
        {[60, 100, 140, 180, 220].map((x, i) => (
          <g
            key={x}
            style={{
              animation: `lantern-glow 2s ease-in-out ${i * 0.4}s infinite`,
            }}
          >
            <ellipse cx={x} cy={36} rx={7} ry={10} fill="#ff8800" />
            <rect x={x - 1} y={26} width={2} height={5} fill="#cc6600" />
            <text x={x} y={40} textAnchor="middle" fill="#ffeecc" fontSize={7}>
              良
            </text>
          </g>
        ))}
        {/* Falling petals */}
        {[40, 80, 120, 160, 200, 240, 60, 100, 140, 180].map((x, i) => (
          <ellipse
            key={`petal-${i}-${x}`}
            cx={x}
            cy={30 + i * 8}
            rx={4}
            ry={3}
            fill="#ffb7c5"
            opacity={0.8}
            style={{
              animation: `petal-fall ${2 + i * 0.5}s linear ${i * 0.3}s infinite`,
            }}
          />
        ))}
      </svg>
    );
  }
  // teamId === 7: Meme Anime
  return (
    <svg
      width="100%"
      viewBox="0 0 280 160"
      role="img"
      aria-label="Meme Anime world"
      style={{ display: "block", background: "#fffef0" }}
    >
      <style>{`
        @keyframes meme-bounce{0%,100%{transform:translateY(0)}50%{transform:translateY(-4px)}}
        @keyframes meme-spin{from{transform:rotate(0)}to{transform:rotate(360deg)}}
      `}</style>
      {/* Doge face */}
      <circle
        cx={55}
        cy={75}
        r={38}
        fill="#e8c99a"
        stroke="#333"
        strokeWidth={2.5}
      />
      <ellipse
        cx={42}
        cy={65}
        rx={10}
        ry={12}
        fill="white"
        stroke="#333"
        strokeWidth={1.5}
      />
      <ellipse
        cx={68}
        cy={65}
        rx={10}
        ry={12}
        fill="white"
        stroke="#333"
        strokeWidth={1.5}
      />
      <circle cx={44} cy={67} r={5} fill="#2244aa" />
      <circle cx={70} cy={67} r={5} fill="#2244aa" />
      <circle cx={46} cy={65} r={2.5} fill="black" />
      <circle cx={72} cy={65} r={2.5} fill="black" />
      <ellipse
        cx={55}
        cy={85}
        rx={16}
        ry={8}
        fill="#cc7744"
        stroke="#333"
        strokeWidth={1.5}
      />
      <path
        d="M 44,82 Q 55,92 66,82"
        fill="none"
        stroke="#333"
        strokeWidth={2}
      />
      {/* Crying laughing emoji */}
      <circle
        cx={160}
        cy={55}
        r={28}
        fill="#FFD700"
        stroke="#333"
        strokeWidth={2.5}
        style={{ animation: "meme-bounce 1s ease-in-out infinite" }}
      />
      <path
        d="M 148,48 Q 160,42 172,48"
        fill="none"
        stroke="#333"
        strokeWidth={2}
      />
      <path
        d="M 148,68 Q 160,76 172,68"
        fill="#333"
        stroke="#333"
        strokeWidth={1}
      />
      <line
        x1={148}
        y1={50}
        x2={144}
        y2={62}
        stroke="#4488ff"
        strokeWidth={2.5}
      />
      <line
        x1={172}
        y1={50}
        x2={176}
        y2={62}
        stroke="#4488ff"
        strokeWidth={2.5}
      />
      <text
        x={160}
        y={59}
        textAnchor="middle"
        fill="#333"
        fontSize={18}
        fontFamily="sans-serif"
      >
        😂
      </text>
      {/* Skull X-eyes */}
      <circle
        cx={230}
        cy={100}
        r={26}
        fill="white"
        stroke="#333"
        strokeWidth={2.5}
      />
      <rect
        x={204}
        y={88}
        width={52}
        height={30}
        rx={8}
        fill="white"
        stroke="#333"
        strokeWidth={2}
      />
      <text x={218} y={104} fill="#333" fontSize={13} fontFamily="sans-serif">
        ✕
      </text>
      <text x={236} y={104} fill="#333" fontSize={13} fontFamily="sans-serif">
        ✕
      </text>
      <path
        d="M 216,118 Q 230,126 244,118"
        fill="#333"
        stroke="#333"
        strokeWidth={1.5}
      />
      {/* Meme text */}
      <text
        x={95}
        y={20}
        fill="#0044cc"
        fontSize={10}
        fontFamily="Impact,sans-serif"
        fontWeight="bold"
        style={{ animation: "meme-bounce 2s ease-in-out 0.5s infinite" }}
      >
        much wow
      </text>
      <text
        x={170}
        y={95}
        fill="#cc0000"
        fontSize={9}
        fontFamily="Impact,sans-serif"
        fontWeight="bold"
      >
        very coding
      </text>
      <text
        x={20}
        y={130}
        fill="#cc6600"
        fontSize={9}
        fontFamily="Impact,sans-serif"
        fontWeight="bold"
      >
        such crash
      </text>
      <text
        x={180}
        y={140}
        fill="#006600"
        fontSize={8}
        fontFamily="Impact,sans-serif"
      >
        wow. amaze. 10/10
      </text>
    </svg>
  );
}

function ProfileWizard({
  onComplete,
}: { onComplete: (teamId: number) => void }) {
  const [step, setStep] = useState(0);
  const [profile, setProfile] = useState<PlayerProfile>({
    name: "",
    age: 0,
    stickers: [],
    avatarId: 0,
    teamId: -1,
  });
  const [nameFocused, setNameFocused] = useState(false);
  const [ageFocused, setAgeFocused] = useState(false);
  const [transitioning, setTransitioning] = useState(false);
  const [hoveredTeam, setHoveredTeam] = useState<number | null>(null);

  const goNext = () => {
    setTransitioning(true);
    setTimeout(() => {
      setStep((s) => s + 1);
      setTransitioning(false);
    }, 300);
  };

  const toggleSticker = (s: string) => {
    setProfile((prev) => {
      if (prev.stickers.includes(s)) {
        return { ...prev, stickers: prev.stickers.filter((x) => x !== s) };
      }
      if (prev.stickers.length >= 5) return prev;
      return { ...prev, stickers: [...prev.stickers, s] };
    });
  };

  const baseStyle: React.CSSProperties = {
    fontFamily: "'Share Tech Mono', 'Courier New', monospace",
    position: "fixed",
    inset: 0,
    background: "#000",
    color: "#00ff41",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "flex-start",
    padding: "clamp(16px,4vw,32px)",
    boxSizing: "border-box",
    overflowY: "auto",
    overflowX: "hidden",
  };

  const inputStyle: React.CSSProperties = {
    background: "transparent",
    border: "none",
    borderBottom: "2px solid #00ff41",
    color: "#00ff41",
    fontFamily: "'Share Tech Mono', 'Courier New', monospace",
    fontSize: "clamp(16px,4vw,20px)",
    width: "100%",
    outline: "none",
    padding: "8px 0",
    caretColor: "#00ff41",
  };

  const labelStyle = (
    focused: boolean,
    hasValue: boolean,
  ): React.CSSProperties => ({
    position: "absolute",
    left: 0,
    top: focused || hasValue ? -20 : 8,
    fontSize: focused || hasValue ? "11px" : "16px",
    color: focused ? "#00ff41" : "#006622",
    transition: "all 0.2s ease",
    pointerEvents: "none",
    letterSpacing: 2,
    textTransform: "uppercase",
  });

  const stepDots = (
    <div style={{ display: "flex", gap: 12, marginBottom: 32, marginTop: 8 }}>
      {[0, 1, 2, 3].map((i) => (
        <div
          key={i}
          style={{
            width: 28,
            height: 28,
            borderRadius: "50%",
            border: `2px solid ${i === step ? "#00ff41" : "#003311"}`,
            background:
              i < step ? "#004411" : i === step ? "#001a00" : "transparent",
            color: i <= step ? "#00ff41" : "#003311",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 11,
            fontWeight: "bold",
            boxShadow: i === step ? "0 0 10px #00ff41" : "none",
            transition: "all 0.3s",
          }}
        >
          {i < step ? "✓" : i + 1}
        </div>
      ))}
    </div>
  );

  const panelStyle: React.CSSProperties = {
    width: "100%",
    maxWidth: 560,
    opacity: transitioning ? 0 : 1,
    transform: transitioning ? "translateY(12px)" : "translateY(0)",
    transition: "opacity 0.3s, transform 0.3s",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
  };

  const btnStyle: React.CSSProperties = {
    marginTop: 24,
    padding: "12px 32px",
    background: "transparent",
    border: "2px solid #00ff41",
    color: "#00ff41",
    fontFamily: "'Share Tech Mono', 'Courier New', monospace",
    fontSize: 14,
    letterSpacing: 3,
    cursor: "pointer",
    boxShadow: "0 0 16px #00ff4166",
    transition: "all 0.2s",
    textTransform: "uppercase",
  };

  return (
    <div style={baseStyle}>
      <style>{`
        @keyframes orbit {
          from { transform: rotate(var(--orbit-start)) translateX(52px) rotate(calc(-1 * var(--orbit-start))); }
          to { transform: rotate(calc(var(--orbit-start) + 360deg)) translateX(52px) rotate(calc(-1 * (var(--orbit-start) + 360deg))); }
        }
        @keyframes floatSticker {
          0%, 100% { transform: rotate(var(--orbit-start)) translateX(52px) rotate(calc(-1 * var(--orbit-start))) scale(1); }
          50% { transform: rotate(calc(var(--orbit-start) + 180deg)) translateX(52px) rotate(calc(-1 * (var(--orbit-start) + 180deg))) scale(1.15); }
        }
        .profile-btn:hover { background: #001a00 !important; box-shadow: 0 0 24px #00ff41 !important; }
        .sticker-btn:hover { transform: scale(1.15); }
        .avatar-card:hover { border-color: #00ff41 !important; box-shadow: 0 0 12px #00ff4166 !important; }
        .team-card:hover { transform: scale(1.03); filter: brightness(1.2); }
      `}</style>

      <div
        style={{
          width: "100%",
          maxWidth: 560,
          textAlign: "center",
          marginBottom: 4,
        }}
      >
        <div
          style={{
            fontSize: "clamp(14px,4vw,20px)",
            letterSpacing: 4,
            color: "#00ff41",
            marginBottom: 4,
          }}
        >
          COFFEE CRASH
        </div>
        <div
          style={{
            fontSize: "clamp(9px,2.5vw,12px)",
            color: "#006622",
            letterSpacing: 2,
            marginBottom: 16,
          }}
        >
          CREATE YOUR PROFILE
        </div>
        {stepDots}
      </div>

      <div style={panelStyle}>
        {/* STEP 0 – INFO */}
        {step === 0 && (
          <div
            style={{
              width: "100%",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 40,
            }}
          >
            <div
              style={{
                fontSize: "clamp(12px,3vw,16px)",
                color: "#00cc33",
                letterSpacing: 3,
              }}
            >
              [ STEP 1: YOUR INFO ]
            </div>
            <div
              style={{
                width: "100%",
                maxWidth: 360,
                display: "flex",
                flexDirection: "column",
                gap: 36,
              }}
            >
              <div style={{ position: "relative", paddingTop: 24 }}>
                <label
                  htmlFor="profile-name"
                  style={labelStyle(nameFocused, !!profile.name)}
                >
                  Name
                </label>
                <input
                  id="profile-name"
                  data-ocid="profile.input"
                  style={inputStyle}
                  value={profile.name}
                  onChange={(e) =>
                    setProfile((p) => ({ ...p, name: e.target.value }))
                  }
                  onFocus={() => setNameFocused(true)}
                  onBlur={() => setNameFocused(false)}
                  maxLength={20}
                  autoComplete="off"
                />
              </div>
              <div style={{ position: "relative", paddingTop: 24 }}>
                <label
                  htmlFor="profile-age"
                  style={labelStyle(ageFocused, !!profile.age)}
                >
                  Age
                </label>
                <input
                  id="profile-age"
                  data-ocid="profile.input"
                  style={inputStyle}
                  type="number"
                  min={1}
                  max={120}
                  value={profile.age || ""}
                  onChange={(e) =>
                    setProfile((p) => ({
                      ...p,
                      age: Number.parseInt(e.target.value) || 0,
                    }))
                  }
                  onFocus={() => setAgeFocused(true)}
                  onBlur={() => setAgeFocused(false)}
                />
              </div>
            </div>
            {profile.name && profile.age > 0 && (
              <button
                type="button"
                data-ocid="profile.primary_button"
                className="profile-btn"
                style={btnStyle}
                onClick={goNext}
              >
                NEXT →
              </button>
            )}
          </div>
        )}

        {/* STEP 1 – STICKERS */}
        {step === 1 && (
          <div
            style={{
              width: "100%",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 20,
            }}
          >
            <div
              style={{
                fontSize: "clamp(12px,3vw,16px)",
                color: "#00cc33",
                letterSpacing: 3,
              }}
            >
              [ STEP 2: PICK STICKERS ]
            </div>
            <div style={{ color: "#006622", fontSize: 12, letterSpacing: 1 }}>
              SELECT UP TO 5 ({profile.stickers.length}/5)
            </div>
            <div
              style={{
                display: "flex",
                flexDirection: "row",
                gap: 20,
                width: "100%",
                alignItems: "flex-start",
                justifyContent: "center",
                flexWrap: "wrap",
              }}
            >
              {/* Sticker grid */}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(4, 1fr)",
                  gap: 10,
                  maxWidth: 280,
                }}
              >
                {STICKER_LIST.map((s) => {
                  const selected = profile.stickers.includes(s);
                  return (
                    <button
                      key={s}
                      type="button"
                      className="sticker-btn"
                      data-ocid="profile.toggle"
                      style={{
                        background: selected ? "#001a00" : "transparent",
                        border: `2px solid ${selected ? "#00ff41" : "#003311"}`,
                        borderRadius: 8,
                        width: 60,
                        height: 60,
                        fontSize: 26,
                        cursor: "pointer",
                        boxShadow: selected ? "0 0 12px #00ff4188" : "none",
                        transition: "all 0.2s",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                      onClick={() => toggleSticker(s)}
                    >
                      {s}
                    </button>
                  );
                })}
              </div>
              {/* Avatar preview with orbiting stickers */}
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <div
                  style={{ color: "#006622", fontSize: 10, letterSpacing: 2 }}
                >
                  PREVIEW
                </div>
                <div
                  style={{
                    position: "relative",
                    width: 140,
                    height: 140,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <div
                    style={{
                      borderRadius: "50%",
                      border: "2px solid #003311",
                      width: 90,
                      height: 90,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      background: "#001100",
                      overflow: "hidden",
                    }}
                  >
                    <AvatarSVG id={profile.avatarId} size={80} />
                  </div>
                  {profile.stickers.map((s, i) => (
                    <div
                      key={s}
                      style={
                        {
                          position: "absolute",
                          top: "50%",
                          left: "50%",
                          marginTop: -14,
                          marginLeft: -14,
                          fontSize: 22,
                          animation: `floatSticker ${3 + i * 0.4}s linear infinite`,
                          "--orbit-start": `${(i / 5) * 360}deg`,
                        } as React.CSSProperties
                      }
                    >
                      {s}
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <button
              type="button"
              data-ocid="profile.primary_button"
              className="profile-btn"
              style={btnStyle}
              onClick={goNext}
            >
              NEXT →
            </button>
          </div>
        )}

        {/* STEP 2 – AVATAR */}
        {step === 2 && (
          <div
            style={{
              width: "100%",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 20,
            }}
          >
            <div
              style={{
                fontSize: "clamp(12px,3vw,16px)",
                color: "#00cc33",
                letterSpacing: 3,
              }}
            >
              [ STEP 3: CHOOSE AVATAR ]
            </div>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(130px, 1fr))",
                gap: 12,
                width: "100%",
                maxWidth: 560,
              }}
            >
              {AVATARS.map((av) => {
                const selected = profile.avatarId === av.id;
                return (
                  <button
                    key={av.id}
                    type="button"
                    className="avatar-card"
                    data-ocid="profile.card"
                    style={{
                      background: selected ? "#001a00" : "#050505",
                      border: `2px solid ${selected ? "#00ff41" : "#003311"}`,
                      borderRadius: 8,
                      padding: "12px 8px",
                      cursor: "pointer",
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      gap: 6,
                      boxShadow: selected ? "0 0 18px #00ff4166" : "none",
                      transition: "all 0.2s",
                    }}
                    onClick={() =>
                      setProfile((p) => ({ ...p, avatarId: av.id }))
                    }
                  >
                    <AvatarSVG id={av.id} size={64} />
                    <div
                      style={{
                        color: selected ? "#00ff41" : "#00cc33",
                        fontSize: 12,
                        letterSpacing: 1,
                      }}
                    >
                      {av.name}
                    </div>
                    <div
                      style={{
                        color: "#006622",
                        fontSize: 10,
                        letterSpacing: 1,
                      }}
                    >
                      {av.role}
                    </div>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              data-ocid="profile.primary_button"
              className="profile-btn"
              style={btnStyle}
              onClick={goNext}
            >
              NEXT →
            </button>
          </div>
        )}

        {/* STEP 3 – TEAM */}
        {step === 3 && (
          <div
            style={{
              width: "100%",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 20,
            }}
          >
            <div
              style={{
                fontSize: "clamp(12px,3vw,16px)",
                color: "#00cc33",
                letterSpacing: 3,
              }}
            >
              [ STEP 4: JOIN A TEAM ]
            </div>
            {hoveredTeam !== null && (
              <div
                style={{
                  width: "100%",
                  maxWidth: 560,
                  border: `2px solid ${TEAMS[hoveredTeam].border}`,
                  borderRadius: 8,
                  overflow: "hidden",
                  boxShadow: `0 0 24px ${TEAMS[hoveredTeam].border}66`,
                  marginBottom: 8,
                }}
              >
                <div
                  style={{
                    padding: "4px 10px",
                    background: TEAMS[hoveredTeam].color,
                    color: TEAMS[hoveredTeam].border,
                    fontSize: 11,
                    fontFamily: "monospace",
                    letterSpacing: 2,
                  }}
                >
                  {TEAMS[hoveredTeam].emoji}{" "}
                  {TEAMS[hoveredTeam].name.toUpperCase()} WORLD PREVIEW
                </div>
                <TeamWorldPreview teamId={hoveredTeam} />
              </div>
            )}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))",
                gap: 12,
                width: "100%",
                maxWidth: 560,
              }}
            >
              {TEAMS.map((team) => {
                const selected = profile.teamId === team.id;
                return (
                  <button
                    key={team.id}
                    type="button"
                    className="team-card"
                    data-ocid="profile.card"
                    onMouseEnter={() => setHoveredTeam(team.id)}
                    onMouseLeave={() => setHoveredTeam(null)}
                    style={{
                      background: selected ? team.color : "#050505",
                      border: `2px solid ${selected ? team.border : "#003311"}`,
                      borderRadius: 8,
                      padding: "16px 12px",
                      cursor: "pointer",
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      gap: 8,
                      boxShadow: selected
                        ? `0 0 18px ${team.border}66`
                        : "none",
                      transition: "all 0.2s",
                      color: selected ? team.border : "#006622",
                    }}
                    onClick={() =>
                      setProfile((p) => ({ ...p, teamId: team.id }))
                    }
                  >
                    <div style={{ fontSize: 32 }}>{team.emoji}</div>
                    <div
                      style={{
                        fontSize: 12,
                        letterSpacing: 1,
                        fontFamily: "'Share Tech Mono', monospace",
                      }}
                    >
                      {team.name}
                    </div>
                  </button>
                );
              })}
            </div>
            {profile.teamId >= 0 && (
              <button
                type="button"
                data-ocid="profile.primary_button"
                className="profile-btn"
                style={{
                  ...btnStyle,
                  borderColor: "#00ff41",
                  boxShadow: "0 0 24px #00ff41",
                }}
                onClick={() => onComplete(profile.teamId)}
              >
                LET'S PLAY! ⚡
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Main Game Component ──────────────────────────────────────────────────────

export default function App() {
  const [phase, setPhase] = useState<GamePhase>("profileSetup");
  const [deviceMode, setDeviceMode] = useState<"mobile" | "pc" | null>(null);
  const [energy, setEnergy] = useState(100);
  const [caffeine, setCaffeine] = useState(40);
  const [timeLeft, setTimeLeft] = useState(GAME_DURATION);
  const [currentMiniGame, setCurrentMiniGame] = useState<MiniGameType | null>(
    null,
  );
  const [miniGameActive, setMiniGameActive] = useState(false);
  const [lastResult, setLastResult] = useState<"success" | "fail" | null>(null);

  const [lidAngle, setLidAngle] = useState(0);
  const [tasksCompleted, setTasksCompleted] = useState(0);
  const [coffeesDrunk, setCoffeesDrunk] = useState(0);
  const [energyTaken, setEnergyTaken] = useState(0);
  const [selectedTeamId, setSelectedTeamId] = useState(-1);

  // Audio refs for slurp sound
  const audioCtxRef = useRef<AudioContext | null>(null);
  const slurpSourceRef = useRef<AudioBufferSourceNode | null>(null);

  // Game timers
  const gameTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const energyDrainRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const miniGameSpawnRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const miniGameTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const phaseRef = useRef<GamePhase>("profileSetup");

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
        setTimeout(() => setPhase("howToPlay"), 400);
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
    setTasksCompleted((prev) => prev + 1);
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

  // ── Slurp sound ────────────────────────────────────────────────────────────
  const stopSlurpSound = useCallback(() => {
    try {
      if (slurpSourceRef.current) {
        slurpSourceRef.current.stop();
        slurpSourceRef.current.disconnect();
        slurpSourceRef.current = null;
      }
    } catch (_) {
      // ignore
    }
  }, []);

  const playSlurpSound = useCallback(() => {
    stopSlurpSound();
    try {
      if (!audioCtxRef.current) {
        audioCtxRef.current = new AudioContext();
      }
      const ctx = audioCtxRef.current;
      const sampleRate = ctx.sampleRate;
      const duration = 1.0; // 1-second loop
      const bufferSize = Math.ceil(sampleRate * duration);
      const buffer = ctx.createBuffer(1, bufferSize, sampleRate);
      const data = buffer.getChannelData(0);

      // Build a slurp: filtered noise + low rumble, amplitude-modulated by slow LFO
      for (let i = 0; i < bufferSize; i++) {
        const t = i / sampleRate;
        // white noise
        const noise = Math.random() * 2 - 1;
        // low rumble oscillator ~80Hz
        const rumble = Math.sin(2 * Math.PI * 80 * t) * 0.3;
        // LFO at 3Hz for gulping rhythm
        const lfo = 0.5 + 0.5 * Math.sin(2 * Math.PI * 3 * t);
        data[i] = (noise * 0.6 + rumble) * lfo * 0.4;
      }

      // Bandpass filter the buffer via offline processing is complex,
      // so use a BiquadFilterNode in the graph instead
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;

      const bandpass = ctx.createBiquadFilter();
      bandpass.type = "bandpass";
      bandpass.frequency.value = 400;
      bandpass.Q.value = 2;

      const gainNode = ctx.createGain();
      gainNode.gain.value = 0.6;

      source.connect(bandpass);
      bandpass.connect(gainNode);
      gainNode.connect(ctx.destination);
      source.start();
      slurpSourceRef.current = source;
    } catch (_) {
      // Web Audio not available, ignore
    }
  }, [stopSlurpSound]);

  useEffect(() => {
    if (isOverdose && phase === "playing") {
      playSlurpSound();
    } else {
      stopSlurpSound();
    }
    return () => stopSlurpSound();
  }, [isOverdose, phase, playSlurpSound, stopSlurpSound]);

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <div
      className={`scanlines crt-flicker ${
        isCritical && phase === "playing" ? "critical-flicker" : ""
      }`}
      style={{
        minHeight: "100dvh",
        background: "#000",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        fontFamily: "'Share Tech Mono', 'Courier New', monospace",
        color: "#00ff41",
        padding: 0,
        touchAction: "manipulation",
        overflowX: "hidden",
      }}
    >
      {/* ── PROFILE WIZARD ── */}
      {phase === "profileSetup" && (
        <ProfileWizard
          onComplete={(teamId) => {
            setSelectedTeamId(teamId);
            setPhase("deviceSelect");
          }}
        />
      )}

      {/* ── DEVICE SELECT SCREEN ── */}
      {phase === "deviceSelect" && (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            minHeight: "100dvh",
            padding: "clamp(16px,4vw,32px)",
            gap: "clamp(16px,4vw,32px)",
            width: "100%",
            maxWidth: 520,
            boxSizing: "border-box",
          }}
        >
          <div style={{ textAlign: "center" }}>
            <div
              className="font-pixel text-glow-green"
              style={{
                fontSize: "clamp(18px,5vw,28px)",
                color: "#00ff41",
                letterSpacing: 3,
                marginBottom: 8,
              }}
            >
              COFFEE CRASH
            </div>
            <div
              style={{
                color: "#00cc33",
                fontSize: "clamp(10px,2.5vw,13px)",
                letterSpacing: 2,
              }}
            >
              SELECT YOUR DEVICE
            </div>
          </div>

          <div
            style={{
              width: "100%",
              display: "flex",
              flexDirection: "column",
              gap: 16,
            }}
          >
            {/* Mobile Option */}
            <button
              type="button"
              onClick={() => {
                setDeviceMode("mobile");
                setPhase("start");
              }}
              onTouchStart={(e) => {
                e.preventDefault();
                setDeviceMode("mobile");
                setPhase("start");
              }}
              style={{
                background: "#001a00",
                border: "2px solid #00ff41",
                borderRadius: 12,
                padding: "clamp(18px,4vw,28px) clamp(16px,4vw,28px)",
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                gap: 16,
                textAlign: "left",
                transition: "background 0.2s",
              }}
              onMouseEnter={(e) => {
                (e.currentTarget as HTMLButtonElement).style.background =
                  "#003300";
              }}
              onMouseLeave={(e) => {
                (e.currentTarget as HTMLButtonElement).style.background =
                  "#001a00";
              }}
            >
              <div style={{ fontSize: "clamp(32px,8vw,48px)", lineHeight: 1 }}>
                📱
              </div>
              <div>
                <div
                  className="font-pixel"
                  style={{
                    color: "#00ff41",
                    fontSize: "clamp(13px,3.5vw,18px)",
                    letterSpacing: 2,
                    marginBottom: 6,
                  }}
                >
                  MOBILE
                </div>
                <div
                  style={{
                    color: "#00cc33",
                    fontSize: "clamp(10px,2.5vw,12px)",
                    lineHeight: 1.5,
                  }}
                >
                  Touch-optimised controls
                  <br />
                  Tap buttons &amp; large targets
                </div>
              </div>
            </button>

            {/* PC Option */}
            <button
              type="button"
              onClick={() => {
                setDeviceMode("pc");
                setPhase("start");
              }}
              style={{
                background: "#001a00",
                border: "2px solid #00aa33",
                borderRadius: 12,
                padding: "clamp(18px,4vw,28px) clamp(16px,4vw,28px)",
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                gap: 16,
                textAlign: "left",
                transition: "background 0.2s",
              }}
              onMouseEnter={(e) => {
                (e.currentTarget as HTMLButtonElement).style.background =
                  "#003300";
              }}
              onMouseLeave={(e) => {
                (e.currentTarget as HTMLButtonElement).style.background =
                  "#001a00";
              }}
            >
              <div style={{ fontSize: "clamp(32px,8vw,48px)", lineHeight: 1 }}>
                💻
              </div>
              <div>
                <div
                  className="font-pixel"
                  style={{
                    color: "#00ff41",
                    fontSize: "clamp(13px,3.5vw,18px)",
                    letterSpacing: 2,
                    marginBottom: 6,
                  }}
                >
                  PC / DESKTOP
                </div>
                <div
                  style={{
                    color: "#00cc33",
                    fontSize: "clamp(10px,2.5vw,12px)",
                    lineHeight: 1.5,
                  }}
                >
                  Keyboard &amp; mouse controls
                  <br />
                  Full Type Sprint keyboard input
                </div>
              </div>
            </button>
          </div>

          <div
            style={{
              color: "#004d00",
              fontSize: "clamp(9px,2vw,11px)",
              letterSpacing: 1,
              textAlign: "center",
            }}
          >
            You can always switch by refreshing the page
          </div>
        </div>
      )}

      {/* ── START SCREEN ── */}
      {phase === "start" && (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            minHeight: "100dvh",
            padding: "16px",
            gap: "clamp(12px,3vw,24px)",
            width: "100%",
            maxWidth: 480,
            boxSizing: "border-box",
          }}
        >
          {/* Title */}
          <div style={{ textAlign: "center" }}>
            <div
              className="font-pixel text-glow-green"
              style={{
                fontSize: "clamp(16px,5vw,22px)",
                color: "#00ff41",
                letterSpacing: 2,
                marginBottom: 6,
              }}
            >
              COFFEE CRASH
            </div>
            <div
              className="font-pixel"
              style={{
                fontSize: "clamp(10px,3vw,13px)",
                color: "#00cc33",
                letterSpacing: 4,
              }}
            >
              SURVIVAL
            </div>
            <div style={{ color: "#003311", fontSize: 9, marginTop: 8 }}>
              v1.0.0 — RETRO TERMINAL EDITION
            </div>
          </div>

          {/* Laptop — large and tappable */}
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
              width: "min(320px, 85vw)",
              height: "auto",
              aspectRatio: "4/3",
              touchAction: "none",
            }}
          >
            <LaptopSVG lidAngle={lidAngle} />
          </button>

          {/* Instructions */}
          <div style={{ textAlign: "center" }}>
            <div
              style={{
                color: "#00ff41",
                fontSize: "clamp(12px,3.5vw,15px)",
                marginBottom: 6,
              }}
              className="blink-text"
            >
              TAP THE LAPTOP TO START
            </div>
            {lidAngle > 0 && lidAngle < 90 && (
              <div
                style={{ color: "#ff6b35", fontSize: "clamp(10px,3vw,12px)" }}
              >
                OPENING...
              </div>
            )}
          </div>

          {/* Mini-game preview */}
          <div
            style={{
              border: "1px solid #002211",
              padding: "10px 14px",
              width: "100%",
            }}
          >
            <div
              style={{
                color: "#004422",
                fontSize: "clamp(8px,2.5vw,10px)",
                marginBottom: 6,
              }}
            >
              MINI-GAMES:
            </div>
            {[
              "🐛 BUG SQUASH — tap bugs before they escape",
              "⌨️ TYPE SPRINT — tap the highlighted letter",
              "☕ POUR COFFEE — drag pot to cup",
              "👋 SLAP AWAKE — rapid tap to wake up",
              "🔧 FIX THE BUG — find the code error",
            ].map((g) => (
              <div
                key={g.substring(0, 20)}
                style={{
                  color: "#006622",
                  fontSize: "clamp(9px,2.5vw,10px)",
                  padding: "2px 0",
                }}
              >
                {g}
              </div>
            ))}
          </div>

          <div style={{ color: "#003311", fontSize: "clamp(8px,2.5vw,9px)" }}>
            SURVIVE 90 SECONDS WITHOUT CRASHING
          </div>
        </div>
      )}

      {/* ── HOW TO PLAY SCREEN ── */}
      {phase === "howToPlay" && (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            minHeight: "100dvh",
            padding: "clamp(16px, 4vw, 32px)",
            width: "100%",
            maxWidth: 540,
            boxSizing: "border-box",
            overflowY: "auto",
          }}
        >
          {/* Header */}
          <div
            style={{
              textAlign: "center",
              marginBottom: "clamp(16px,3vw,28px)",
            }}
          >
            <div
              className="font-pixel text-glow-green"
              style={{
                fontSize: "clamp(14px,4vw,20px)",
                color: "#00ff41",
                letterSpacing: 3,
              }}
            >
              📋 HOW TO PLAY
            </div>
            <div
              style={{
                color: "#00cc33",
                fontSize: "clamp(9px,2vw,11px)",
                marginTop: 6,
                letterSpacing: 2,
              }}
            >
              READ THIS BEFORE YOU CRASH
            </div>
          </div>

          {/* Section: Goal */}
          <div
            style={{
              width: "100%",
              marginBottom: 18,
              background: "#001a00",
              border: "1px solid #00ff41",
              borderRadius: 8,
              padding: "clamp(10px,3vw,18px)",
            }}
          >
            <div
              style={{
                color: "#00ff41",
                fontWeight: "bold",
                fontSize: "clamp(11px,2.5vw,13px)",
                marginBottom: 8,
                letterSpacing: 2,
              }}
            >
              🎯 GOAL
            </div>
            <div
              style={{
                color: "#00cc33",
                fontSize: "clamp(10px,2.5vw,12px)",
                lineHeight: 1.7,
              }}
            >
              Survive <span style={{ color: "#ffff00" }}>90 seconds</span> as a
              sleep-deprived developer without letting your energy hit zero.
              Complete mini-games to stay alive!
            </div>
          </div>

          {/* Section: Opening the Laptop */}
          <div
            style={{
              width: "100%",
              marginBottom: 18,
              background: "#001a00",
              border: "1px solid #00aa33",
              borderRadius: 8,
              padding: "clamp(10px,3vw,18px)",
            }}
          >
            <div
              style={{
                color: "#00ff41",
                fontWeight: "bold",
                fontSize: "clamp(11px,2.5vw,13px)",
                marginBottom: 8,
                letterSpacing: 2,
              }}
            >
              💻 OPENING THE LAPTOP
            </div>
            <div
              style={{
                color: "#00cc33",
                fontSize: "clamp(10px,2.5vw,12px)",
                lineHeight: 1.7,
              }}
            >
              On the start screen,{" "}
              <span style={{ color: "#ffff00" }}>tap or click the laptop</span>{" "}
              to open the lid. The lid swings open automatically — then the game
              begins!
            </div>
          </div>

          {/* Section: Energy Button */}
          <div
            style={{
              width: "100%",
              marginBottom: 18,
              background: "#001a00",
              border: "1px solid #00aa33",
              borderRadius: 8,
              padding: "clamp(10px,3vw,18px)",
            }}
          >
            <div
              style={{
                color: "#00ff41",
                fontWeight: "bold",
                fontSize: "clamp(11px,2.5vw,13px)",
                marginBottom: 8,
                letterSpacing: 2,
              }}
            >
              ⚡ ENERGY BUTTON
            </div>
            <div
              style={{
                color: "#00cc33",
                fontSize: "clamp(10px,2.5vw,12px)",
                lineHeight: 1.7,
              }}
            >
              Look for the{" "}
              <span style={{ color: "#ffff00" }}>[MORE ENERGY]</span> button
              next to the energy bar. Tap it to boost your energy — but use it
              wisely! If your energy bar hits{" "}
              <span style={{ color: "#ff4444" }}>zero</span>, it's game over.
            </div>
          </div>

          {/* Section: Coffee Button */}
          <div
            style={{
              width: "100%",
              marginBottom: 18,
              background: "#001a00",
              border: "1px solid #00aa33",
              borderRadius: 8,
              padding: "clamp(10px,3vw,18px)",
            }}
          >
            <div
              style={{
                color: "#00ff41",
                fontWeight: "bold",
                fontSize: "clamp(11px,2.5vw,13px)",
                marginBottom: 8,
                letterSpacing: 2,
              }}
            >
              ☕ COFFEE BUTTON
            </div>
            <div
              style={{
                color: "#00cc33",
                fontSize: "clamp(10px,2.5vw,12px)",
                lineHeight: 1.7,
              }}
            >
              Find the <span style={{ color: "#ffff00" }}>[DRINK COFFEE]</span>{" "}
              button to fill the caffeine bar. 5 clicks max it out — but if
              caffeine goes above <span style={{ color: "#ff8800" }}>80%</span>,
              you'll hear the overdose sound! Let it cool down.
            </div>
          </div>

          {/* Section: Mini-Games */}
          <div
            style={{
              width: "100%",
              marginBottom: 18,
              background: "#001a00",
              border: "1px solid #00aa33",
              borderRadius: 8,
              padding: "clamp(10px,3vw,18px)",
            }}
          >
            <div
              style={{
                color: "#00ff41",
                fontWeight: "bold",
                fontSize: "clamp(11px,2.5vw,13px)",
                marginBottom: 8,
                letterSpacing: 2,
              }}
            >
              🎮 MINI-GAMES
            </div>
            <div
              style={{
                color: "#00cc33",
                fontSize: "clamp(10px,2.5vw,12px)",
                lineHeight: 1.9,
              }}
            >
              Mini-games pop up randomly. Complete them fast or lose energy!
              <br />
              <span style={{ color: "#ffff00" }}>🐛 Bug Squash</span> — Tap bugs
              before they escape
              <br />
              <span style={{ color: "#ffff00" }}>⌨️ Type Sprint</span> — Press
              the highlighted keys fast
              <br />
              <span style={{ color: "#ffff00" }}>☕ Pour Coffee</span> — Drag
              the pot to fill the cup
              <br />
              <span style={{ color: "#ffff00" }}>👋 Slap Awake</span> —
              Rapid-tap to stay conscious
              <br />
              <span style={{ color: "#ffff00" }}>🔍 Fix Bug</span> — Pick the
              correct bug in the code
            </div>
          </div>

          {/* Section: Survival Tips */}
          <div
            style={{
              width: "100%",
              marginBottom: 28,
              background: "#001a00",
              border: "1px solid #ffff00",
              borderRadius: 8,
              padding: "clamp(10px,3vw,18px)",
            }}
          >
            <div
              style={{
                color: "#ffff00",
                fontWeight: "bold",
                fontSize: "clamp(11px,2.5vw,13px)",
                marginBottom: 8,
                letterSpacing: 2,
              }}
            >
              🏆 SURVIVAL TIPS
            </div>
            <div
              style={{
                color: "#00cc33",
                fontSize: "clamp(10px,2.5vw,12px)",
                lineHeight: 1.9,
              }}
            >
              ✅ Complete every mini-game — failing drains energy fast
              <br />✅ Don't let energy drop below 30% — spam energy button
              early
              <br />✅ Keep caffeine under 80% to avoid the overdose effect
              <br />✅ On mobile, use your thumbs for faster tapping
              <br />✅ Survive all 90 seconds to WIN!
            </div>
          </div>

          {/* Start Button */}
          <button
            type="button"
            data-ocid="howtoplay.primary_button"
            onClick={startGame}
            onTouchStart={(e) => {
              e.preventDefault();
              startGame();
            }}
            style={{
              background: "#00ff41",
              color: "#000",
              border: "none",
              borderRadius: 8,
              padding: "clamp(12px,3vw,18px) clamp(32px,8vw,64px)",
              fontSize: "clamp(13px,3.5vw,16px)",
              fontFamily: "'Share Tech Mono', 'Courier New', monospace",
              fontWeight: "bold",
              letterSpacing: 3,
              cursor: "pointer",
              marginBottom: 32,
              boxShadow: "0 0 20px #00ff4166",
            }}
          >
            ▶ START GAME
          </button>
        </div>
      )}

      {/* ── PLAYING SCREEN ── */}
      {phase === "playing" && (
        <div
          style={{
            position: "relative",
            width: "100%",
            minHeight: "100dvh",
            overflow: "hidden",
          }}
        >
          {/* Team background */}
          {selectedTeamId >= 0 && (
            <div
              style={{
                position: "fixed",
                inset: 0,
                zIndex: 0,
                opacity: 0.5,
                pointerEvents: "none",
              }}
            >
              <TeamWorldPreview teamId={selectedTeamId} />
            </div>
          )}
          <div
            className={""}
            style={{
              position: "relative",
              zIndex: 1,
              width: "100%",
              maxWidth: 680,
              margin: "0 auto",
              padding: "0 8px 60px",
              display: "flex",
              flexDirection: "column",
              gap: 0,
              boxSizing: "border-box",
            }}
          >
            {/* Header */}
            <div
              style={{
                borderBottom: `1px solid ${energyColor}`,
                padding: "6px 10px",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                background: "rgba(0,0,0,0.75)",
                position: "sticky",
                top: 0,
                zIndex: 100,
              }}
            >
              <span
                className="font-pixel"
                style={{ color: "#00ff41", fontSize: "clamp(8px,2.5vw,10px)" }}
              >
                COFFEE CRASH
              </span>
              <div
                style={{
                  display: "flex",
                  gap: "clamp(6px,2vw,16px)",
                  alignItems: "center",
                }}
              >
                {isCritical && (
                  <span
                    style={{ color: "#ff0040", fontSize: 9 }}
                    className="blink-text font-pixel"
                  >
                    ⚠ CRIT
                  </span>
                )}
                {isOverdose && (
                  <span
                    style={{ color: "#ff6b35", fontSize: 9 }}
                    className="blink-text"
                  >
                    ⚡ OD
                  </span>
                )}
                <span
                  style={{
                    color: "#00ff41",
                    fontSize: "clamp(12px,4vw,18px)",
                    fontFamily: "'Share Tech Mono', monospace",
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  {String(timeLeft).padStart(2, "0")}s
                </span>
              </div>
            </div>

            {/* HUD — status bars + action buttons */}
            <div
              style={{
                padding: "8px 10px",
                borderBottom: "1px solid #001a00",
                background: "#000",
                display: "flex",
                flexDirection: "column",
                gap: 5,
              }}
            >
              {/* Energy row */}
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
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
                  onClick={() => {
                    setEnergy((prev) => Math.min(100, prev + 15));
                    setEnergyTaken((prev) => prev + 1);
                  }}
                  onTouchStart={(e) => {
                    e.preventDefault();
                    setEnergy((prev) => Math.min(100, prev + 15));
                    setEnergyTaken((prev) => prev + 1);
                  }}
                  style={{
                    padding: "4px 8px",
                    background: "transparent",
                    border: "1px solid #00ff41",
                    color: "#00ff41",
                    fontSize: "clamp(8px,2.2vw,10px)",
                    fontFamily: "'Share Tech Mono', monospace",
                    cursor: "pointer",
                    whiteSpace: "nowrap",
                    boxShadow: "0 0 6px rgba(0,255,65,0.3)",
                    minHeight: 32,
                    flexShrink: 0,
                    touchAction: "none",
                  }}
                >
                  +⚡
                </button>
              </div>

              {/* Caffeine row */}
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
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
                  onClick={() => {
                    setCaffeine((prev) => Math.min(100, prev + 20));
                    setCoffeesDrunk((prev) => prev + 1);
                  }}
                  onTouchStart={(e) => {
                    e.preventDefault();
                    if (caffeine < 100) {
                      setCaffeine((prev) => Math.min(100, prev + 20));
                      setCoffeesDrunk((prev) => prev + 1);
                    }
                  }}
                  style={{
                    padding: "4px 8px",
                    background: "transparent",
                    border: `1px solid ${
                      caffeine >= 100 ? "#664400" : "#ff6b35"
                    }`,
                    color: caffeine >= 100 ? "#664400" : "#ff6b35",
                    fontSize: "clamp(8px,2.2vw,10px)",
                    fontFamily: "'Share Tech Mono', monospace",
                    cursor: caffeine >= 100 ? "not-allowed" : "pointer",
                    whiteSpace: "nowrap",
                    minHeight: 32,
                    flexShrink: 0,
                    touchAction: "none",
                  }}
                >
                  {caffeine >= 100 ? "[MAX]" : "+☕"}
                </button>
              </div>
            </div>

            {/* Mini game or idle */}
            <div style={{ padding: "8px 0" }}>
              {/* Result feedback */}
              {lastResult && !miniGameActive && (
                <div
                  className="slide-in-top"
                  style={{
                    textAlign: "center",
                    padding: "10px 0",
                    color: lastResult === "success" ? "#00ff41" : "#ff0040",
                    fontSize: "clamp(13px,4vw,17px)",
                    fontFamily: "'Share Tech Mono', monospace",
                  }}
                >
                  {lastResult === "success" ? (
                    <>
                      <span style={{ fontSize: "clamp(18px,5vw,24px)" }}>
                        ✓
                      </span>{" "}
                      TASK COMPLETE! +{ENERGY_SUCCESS} ENERGY
                    </>
                  ) : (
                    <>
                      <span style={{ fontSize: "clamp(18px,5vw,24px)" }}>
                        ✗
                      </span>{" "}
                      TASK FAILED! {ENERGY_FAIL} ENERGY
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
                    deviceMode={deviceMode}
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
                    padding: "clamp(20px,6vw,40px) clamp(12px,4vw,20px)",
                    border: "1px solid #001a00",
                    background: "#010201",
                  }}
                >
                  <div
                    style={{
                      color: "#006611",
                      fontSize: "clamp(10px,3vw,12px)",
                      marginBottom: 10,
                    }}
                  >
                    STATUS: WORKING...
                  </div>
                  <div
                    style={{
                      color: "#003311",
                      fontSize: "clamp(9px,2.5vw,10px)",
                      marginBottom: 16,
                    }}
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

            {/* Game Stats Display */}
            <div
              style={{
                margin: "6px 10px",
                display: "flex",
                gap: 8,
                justifyContent: "center",
              }}
            >
              <div
                style={{
                  flex: 1,
                  background: "linear-gradient(135deg, #1a0a00, #2d1500)",
                  border: "1px solid #ff8c00",
                  borderRadius: 8,
                  padding: "8px 6px",
                  textAlign: "center",
                }}
              >
                <div style={{ fontSize: 18 }}>✅</div>
                <div
                  style={{
                    color: "#ffaa44",
                    fontSize: "clamp(16px,5vw,22px)",
                    fontFamily: "monospace",
                    fontWeight: "bold",
                  }}
                >
                  {tasksCompleted}
                </div>
                <div
                  style={{
                    color: "#cc6600",
                    fontSize: 9,
                    fontFamily: "monospace",
                    letterSpacing: 1,
                  }}
                >
                  TASKS DONE
                </div>
              </div>
              <div
                style={{
                  flex: 1,
                  background: "linear-gradient(135deg, #0d0a1a, #1a1030)",
                  border: "1px solid #aa44ff",
                  borderRadius: 8,
                  padding: "8px 6px",
                  textAlign: "center",
                }}
              >
                <div style={{ fontSize: 18 }}>☕</div>
                <div
                  style={{
                    color: "#cc88ff",
                    fontSize: "clamp(16px,5vw,22px)",
                    fontFamily: "monospace",
                    fontWeight: "bold",
                  }}
                >
                  {coffeesDrunk}
                </div>
                <div
                  style={{
                    color: "#7722cc",
                    fontSize: 9,
                    fontFamily: "monospace",
                    letterSpacing: 1,
                  }}
                >
                  COFFEES DRUNK
                </div>
              </div>
              <div
                style={{
                  flex: 1,
                  background: "linear-gradient(135deg, #001a0d, #003322)",
                  border: "1px solid #00cc88",
                  borderRadius: 8,
                  padding: "8px 6px",
                  textAlign: "center",
                }}
              >
                <div style={{ fontSize: 18 }}>⚡</div>
                <div
                  style={{
                    color: "#44ffaa",
                    fontSize: "clamp(16px,5vw,22px)",
                    fontFamily: "monospace",
                    fontWeight: "bold",
                  }}
                >
                  {energyTaken}
                </div>
                <div
                  style={{
                    color: "#008855",
                    fontSize: 9,
                    fontFamily: "monospace",
                    letterSpacing: 1,
                  }}
                >
                  ENERGY TAKEN
                </div>
              </div>
            </div>
            {/* Stats footer */}
            <div
              style={{
                borderTop: "1px solid #001a00",
                padding: "4px 10px",
                display: "flex",
                justifyContent: "space-between",
                color: "#003311",
                fontSize: "clamp(8px,2.2vw,9px)",
                flexWrap: "wrap",
                gap: 4,
              }}
            >
              <span>⚡ {Math.round(energy)}</span>
              <span>☕ {Math.round(caffeine)}</span>
              <span>
                {GAME_DURATION - timeLeft}s / {GAME_DURATION}s
              </span>
            </div>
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
            minHeight: "100dvh",
            gap: "clamp(12px,3vw,24px)",
            padding: "clamp(16px,4vw,24px)",
            width: "100%",
            boxSizing: "border-box",
          }}
        >
          <div
            className="terminal-border-red"
            style={{
              padding: "clamp(20px,5vw,32px)",
              maxWidth: 480,
              width: "100%",
              textAlign: "center",
              background: "#030000",
            }}
          >
            <div
              className="font-pixel"
              style={{
                color: "#ff0040",
                fontSize: "clamp(14px,4.5vw,18px)",
                marginBottom: 12,
              }}
            >
              SYSTEM CRASH
            </div>
            <div
              style={{
                color: "#ff0040",
                fontSize: "clamp(40px,12vw,56px)",
                marginBottom: 12,
              }}
            >
              💀
            </div>
            <div
              style={{
                color: "#ff6b35",
                fontSize: "clamp(12px,3.5vw,15px)",
                marginBottom: 6,
              }}
            >
              YOU PASSED OUT
            </div>
            <div
              style={{
                color: "#ff0040",
                fontSize: "clamp(10px,3vw,12px)",
                marginBottom: 20,
              }}
            >
              ENERGY DEPLETED AFTER {GAME_DURATION - timeLeft}s
            </div>
            <div
              style={{
                border: "1px solid #330000",
                padding: "clamp(8px,2.5vw,12px)",
                marginBottom: 16,
                background: "#020000",
              }}
            >
              <div
                style={{
                  color: "#660000",
                  fontSize: "clamp(9px,2.5vw,10px)",
                  marginBottom: 4,
                }}
              >
                KERNEL PANIC: out_of_energy
              </div>
              <div
                style={{ color: "#440000", fontSize: "clamp(8px,2.2vw,9px)" }}
              >
                survived: {GAME_DURATION - timeLeft}/{GAME_DURATION} seconds
              </div>
              <div
                style={{ color: "#440000", fontSize: "clamp(8px,2.2vw,9px)" }}
              >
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
                padding: "clamp(10px,3vw,14px) clamp(24px,6vw,36px)",
                background: "transparent",
                border: "1px solid #ff0040",
                color: "#ff0040",
                fontSize: "clamp(12px,3.5vw,14px)",
                cursor: "pointer",
                fontFamily: "'Share Tech Mono', monospace",
                boxShadow: "0 0 12px rgba(255,0,64,0.3)",
                minHeight: 48,
                touchAction: "none",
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
            minHeight: "100dvh",
            gap: "clamp(12px,3vw,24px)",
            padding: "clamp(16px,4vw,24px)",
            width: "100%",
            boxSizing: "border-box",
          }}
        >
          <div
            className="terminal-border win-pulse"
            style={{
              padding: "clamp(20px,5vw,32px)",
              maxWidth: 480,
              width: "100%",
              textAlign: "center",
              background: "#010901",
            }}
          >
            <div
              className="font-pixel text-glow-green"
              style={{
                color: "#00ff41",
                fontSize: "clamp(13px,4vw,16px)",
                marginBottom: 12,
              }}
            >
              SURVIVED!
            </div>
            <div
              style={{
                color: "#00ff41",
                fontSize: "clamp(44px,13vw,60px)",
                marginBottom: 10,
              }}
            >
              🎉
            </div>
            <div
              style={{
                color: "#00ff41",
                fontSize: "clamp(12px,3.5vw,14px)",
                marginBottom: 6,
              }}
            >
              90 SECONDS COMPLETE
            </div>
            <div
              style={{
                color: "#00cc33",
                fontSize: "clamp(10px,3vw,12px)",
                marginBottom: 20,
              }}
            >
              YOU SURVIVED THE WORKDAY ON CAFFEINE AND WILLPOWER
            </div>
            <div
              style={{
                border: "1px solid #002200",
                padding: "clamp(8px,2.5vw,12px)",
                marginBottom: 16,
                background: "#010901",
              }}
            >
              <div
                style={{
                  color: "#004422",
                  fontSize: "clamp(9px,2.5vw,10px)",
                  marginBottom: 4,
                }}
              >
                SESSION REPORT:
              </div>
              <div
                style={{ color: "#00cc33", fontSize: "clamp(8px,2.2vw,9px)" }}
              >
                time survived: 90/90 seconds ✓
              </div>
              <div
                style={{ color: "#00cc33", fontSize: "clamp(8px,2.2vw,9px)" }}
              >
                final energy: {Math.round(energy)}%
              </div>
              <div
                style={{ color: "#00cc33", fontSize: "clamp(8px,2.2vw,9px)" }}
              >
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
                padding: "clamp(10px,3vw,14px) clamp(24px,6vw,36px)",
                background: "rgba(0,255,65,0.05)",
                border: "1px solid #00ff41",
                color: "#00ff41",
                fontSize: "clamp(12px,3.5vw,14px)",
                cursor: "pointer",
                fontFamily: "'Share Tech Mono', monospace",
                boxShadow: "0 0 12px rgba(0,255,65,0.3)",
                minHeight: 48,
                touchAction: "none",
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
          padding: "3px 0",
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
