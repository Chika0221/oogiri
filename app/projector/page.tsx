"use client";

import { Suspense, useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import clsx from "clsx";
import { Trophy } from "lucide-react";
import { useRoomSocket, type PublicPlayer, type RoomState } from "@/lib/game";

const MIN_SLOTS = 10;

const CARD_ASPECT = 1.5; // 横:縦
const DENSE_HEADER_HEIGHT = 250; // 密集時のヘッダー・進捗バー・余白の合計（px）

function subscribeResize(callback: () => void) {
  window.addEventListener("resize", callback);
  return () => window.removeEventListener("resize", callback);
}

function useViewport() {
  const width = useSyncExternalStore(subscribeResize, () => window.innerWidth, () => 1920);
  const height = useSyncExternalStore(subscribeResize, () => window.innerHeight, () => 1080);
  return { width, height };
}

// 画面に収まる範囲でカードが一番大きくなる列数を選ぶ（10人までは元の5列）
function gridColumns(slotCount: number, width: number, height: number) {
  if (slotCount <= MIN_SLOTS) return 5;
  const areaW = width - 64;
  const areaH = Math.max(200, height - DENSE_HEADER_HEIGHT);
  let best = 5;
  let bestSize = 0;
  for (let cols = 5; cols <= 20; cols++) {
    const rows = Math.ceil(slotCount / cols);
    const size = Math.min(areaW / cols / CARD_ASPECT, areaH / rows);
    if (size > bestSize) {
      bestSize = size;
      best = cols;
    }
  }
  return best;
}

// 長い回答や同票が多いときは、オーバーレイからはみ出さないよう文字を小さくする
function bestAnswerSize(length: number, count: number) {
  const score = length * count;
  if (score <= 12) return "text-9xl";
  if (score <= 30) return "text-7xl";
  if (score <= 60) return "text-5xl";
  if (score <= 150) return "text-4xl";
  return "text-2xl";
}

function PlayerCard({ player, phase, isBest }: { player: PublicPlayer; phase: RoomState["phase"]; isBest: boolean }) {
  const isCandidate = player.status === "opened" && player.answer;
  return (
    <div
      className={clsx(
        "brutal-border flex flex-col items-center justify-between relative rounded-xl transition-all duration-300 h-full w-full min-h-0 overflow-hidden",
        isBest ? "bg-primary-container" : "bg-white",
        !player.connected && "opacity-40",
        phase !== "answering" && !isCandidate && "opacity-40",
      )}
      style={{ padding: "clamp(3px, 5cqmin, 16px)", boxShadow: "var(--card-shadow)" }}
    >
      <div className="flex-1 flex items-center justify-center w-full min-h-0 overflow-hidden" style={{ padding: "clamp(0px, 2cqmin, 8px)" }}>
        {player.status === "thinking" && (
          <span className="font-anton text-outline animate-pulse tracking-widest" style={{ fontSize: "clamp(0.5rem, min(13cqw, 20cqh), 1.875rem)" }}>
            THINKING
          </span>
        )}
        {player.status === "answered" && (
          <div className="w-full h-full bg-primary-container brutal-border flex items-center justify-center rounded-md transform -rotate-2">
            <span className="font-anton text-on-primary-container text-center" style={{ fontSize: "clamp(0.5rem, min(12cqw, 18cqh), 1.875rem)" }}>
              CARD HIDDEN
            </span>
          </div>
        )}
        {player.status === "opened" && (
          <span
            className="font-sans font-bold text-center break-words leading-tight line-clamp-4"
            style={{ fontSize: "clamp(0.55rem, min(12cqw, 17cqh), 1.875rem)" }}
          >
            {player.answer}
          </span>
        )}
      </div>
      {phase === "result" && player.votes !== null && player.votes > 0 && (
        <span
          className="absolute top-0 right-0 bg-tertiary text-on-tertiary font-anton rounded-bl-md"
          style={{ fontSize: "clamp(0.5rem, min(9cqw, 15cqh), 1.25rem)", padding: "0 0.4em" }}
        >
          {player.votes}
        </span>
      )}
      <div
        className="w-full border-t-[3px] border-on-background text-center flex justify-between items-center"
        style={{ marginTop: "clamp(2px, 2cqmin, 8px)", paddingTop: "clamp(2px, 2cqmin, 8px)" }}
      >
        <span
          className="font-anton bg-on-background text-white rounded-sm shrink-0"
          style={{ fontSize: "clamp(0.45rem, min(8cqw, 14cqh), 1.125rem)", padding: "0.1em 0.4em" }}
        >
          No.{player.player_number}
        </span>
        {/* 名前はベスト回答に選ばれた人だけサーバーから届く */}
        {player.name && (
          <span className="font-sans font-bold truncate flex-1 text-right ml-2" style={{ fontSize: "clamp(0.45rem, min(8cqw, 14cqh), 1.125rem)" }}>
            {player.name}
          </span>
        )}
      </div>
    </div>
  );
}

function ProjectorContent() {
  const searchParams = useSearchParams();
  const room = searchParams.get("room") || "default";

  const { state: gameState } = useRoomSocket(room, "projector");
  const viewport = useViewport();

  if (!gameState) {
    return <div className="min-h-screen flex items-center justify-center font-anton text-6xl bg-background">LOADING...</div>;
  }

  const players = gameState.players;
  const phase = gameState.phase;
  const slotCount = Math.max(MIN_SLOTS, players.length);
  const columns = gridColumns(slotCount, viewport.width, viewport.height);
  const rows = Math.ceil(slotCount / columns);
  // 10人以下は元のレイアウト（固定高さ）、それ以上は画面内に収まるよう高さを分け合う
  const dense = slotCount > MIN_SLOTS;
  const slots = Array.from({ length: slotCount }, (_, i) => players[i] || null);
  // キックで番号が飛んでいることがあるので、空き枠には次に振られる番号から表示する
  const lastNumber = Math.max(0, ...players.map((p) => p.player_number));

  const answeredCount = players.filter((p) => p.status !== "thinking").length;
  const progress =
    phase === "voting"
      ? { label: "VOTES", value: gameState.vote_progress.cast, total: gameState.vote_progress.total }
      : { label: "ANSWERED", value: answeredCount, total: players.length };
  const ratio = progress.total > 0 ? progress.value / progress.total : 0;
  const phaseLabel =
    phase === "voting" ? "VOTING TIME: スマホから一番おもしろい回答に投票！" :
    phase === "result" ? "RESULT" :
    "OOGIRI BATTLE";

  const bestPlayers = gameState.best
    .map((id) => players.find((p) => p.id === id))
    .filter((p): p is PublicPlayer => Boolean(p));

  return (
    <main className={clsx("bg-background flex flex-col items-center", dense ? "h-screen overflow-hidden p-4 gap-4" : "min-h-screen p-8 gap-8")}>
      {/* Header Section */}
      <section className={clsx("w-full flex shrink-0", dense ? "gap-4" : "max-w-7xl gap-8 mt-4")}>
        <div className={clsx(dense ? "w-56 h-36 brutal-shadow-sm" : "w-48 h-48 brutal-shadow", "bg-primary-container brutal-border flex flex-col items-center justify-center shrink-0 rounded-xl relative z-10")}>
          <span className="font-space-grotesk font-bold text-sm text-on-background tracking-widest uppercase">{progress.label}</span>
          <span className={clsx("font-anton leading-none text-on-background", dense ? "text-6xl mt-1" : "text-[5.5rem] mt-2")}>
            {progress.value}
            {dense && <span className="text-2xl"> / {progress.total}</span>}
          </span>
          {!dense && <span className="font-anton text-2xl leading-none text-on-background">/ {progress.total}</span>}
        </div>

        <div className={clsx("flex-1 bg-surface brutal-border rounded-xl relative overflow-hidden flex flex-col justify-center z-10", dense ? "h-36 px-8 py-4 brutal-shadow-sm" : "p-8 brutal-shadow")}>
          <span className={clsx("font-space-grotesk font-bold text-secondary tracking-widest", dense ? "text-base mb-1" : "text-lg mb-2")}>{phaseLabel}</span>
          <h1 className={clsx("font-anton text-on-background whitespace-pre-wrap max-w-6xl", dense ? "text-4xl leading-normal line-clamp-2" : "text-5xl leading-tight line-clamp-3")}>
            {gameState.current_topic || "お題を入力してください"}
          </h1>
          {/* Decorative striped circle */}
          <div className="absolute right-[-40px] top-[-40px] w-64 h-64 rounded-full border-4 border-on-background bg-primary-container opacity-30 -rotate-12 z-[-1]" style={{
            backgroundImage: "repeating-linear-gradient(45deg, transparent, transparent 10px, rgba(27,27,28,0.2) 10px, rgba(27,27,28,0.2) 20px)"
          }} />
        </div>
      </section>

      {/* Progress Bar */}
      <section className={clsx("w-full shrink-0", !dense && "max-w-7xl")}>
         <div className="w-full h-6 bg-surface brutal-border p-[2px] rounded-sm">
            <div
              className="h-full bg-error w-full rounded-sm origin-left transition-transform duration-1000"
              style={{ transform: `scaleX(${ratio})` }}
            />
         </div>
      </section>

      {/* Grid of Players */}
      <section
        className={clsx("w-full grid", dense ? "flex-1 min-h-0 gap-3 pb-2" : "max-w-7xl gap-6 pb-20 mt-4")}
        style={{
          gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
          gridTemplateRows: dense ? `repeat(${rows}, minmax(0, 1fr))` : undefined,
          ["--card-shadow" as string]: dense ? "var(--shadow-hard-sm)" : "var(--shadow-hard)",
        }}
      >
        {slots.map((player, index) => {
          if (!player) {
            return (
              <div key={`empty-${index}`} className={clsx("bg-surface/50 border-4 border-dashed border-outline-variant flex flex-col items-center justify-center p-4 rounded-xl opacity-50", !dense && "h-48")}>
                 <span className="font-anton text-4xl text-outline-variant">No.{lastNumber + index - players.length + 1}</span>
              </div>
            );
          }
          return (
            <div key={player.id} className={clsx("min-h-0 flex flex-col", !dense && "h-48")} style={{ containerType: "size" }}>
              <PlayerCard player={player} phase={phase} isBest={phase === "result" && gameState.best.includes(player.id)} />
            </div>
          );
        })}
      </section>

      {/* Best Answer Overlay */}
      {phase === "result" && gameState.best_visible && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm animate-in fade-in duration-500">
          <div className="bg-primary-container p-16 rounded-3xl brutal-border shadow-[16px_16px_0px_#1b1b1c] transform animate-in zoom-in-75 duration-500 max-w-[90vw] max-h-[90vh] overflow-y-auto text-center flex flex-col items-center gap-8">
            <h2 className="font-space-grotesk font-bold text-3xl text-on-primary-container tracking-widest uppercase flex items-center gap-3">
              <Trophy className="w-10 h-10" /> BEST ANSWER
            </h2>
            {bestPlayers.length === 0 && (
              <div className="font-sans font-bold text-6xl text-on-primary-container">投票なし</div>
            )}
            {bestPlayers.map((player) => (
              <div key={player.id} className="flex flex-col items-center gap-3">
                <div className={clsx(
                  "font-sans font-bold leading-tight text-on-primary-container break-words",
                  bestAnswerSize(player.answer.length, bestPlayers.length),
                )}>
                  {player.answer}
                </div>
                <div className="font-sans font-bold text-3xl text-on-primary-container">
                  No.{player.player_number} {player.name}
                  <span className="font-anton ml-4 bg-on-background text-white px-3 py-1 rounded-sm">{player.votes} VOTES</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </main>
  );
}

export default function ProjectorPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center font-anton text-6xl bg-background">LOADING...</div>}>
      <ProjectorContent />
    </Suspense>
  );
}
