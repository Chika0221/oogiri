"use client";

import { useEffect, useState, useRef, useSyncExternalStore, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, ChevronRight, Send, Smartphone } from "lucide-react";
import { ERROR_MESSAGES, useRoomSocket } from "@/lib/game";
import { FullScreenMessage, QuestionCard, ResultList, VoteList } from "@/components/VotePanels";

// iOS 13+ の Safari だけが持つ、傾きセンサーの許可を求めるAPI
type OrientationEventWithPermission = typeof DeviceOrientationEvent & {
  requestPermission?: () => Promise<"granted" | "denied">;
};

// "granted": 使える / "denied": 拒否された・使わない / "pending": iOS で許可待ち
type SensorPermission = "granted" | "denied" | "pending";

const noopSubscribe = () => () => {};

function orientationNeedsPermission() {
  return (
    typeof DeviceOrientationEvent !== "undefined" &&
    typeof (DeviceOrientationEvent as OrientationEventWithPermission).requestPermission === "function"
  );
}

// 下書きはタブごとに保存し、リロードしても書きかけの回答が消えないようにする
const draftKey = (room: string) => `oogiri:draft:${room}`;
type Draft = { topic: string; text: string };

function loadDraft(room: string): Draft | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(draftKey(room));
    return raw ? (JSON.parse(raw) as Draft) : null;
  } catch {
    return null;
  }
}

function PlayerContent() {
  const searchParams = useSearchParams();
  const room = searchParams.get("room") || "default";
  const name = (searchParams.get("name") || "").trim();

  const { socket, state: gameState, error } = useRoomSocket(room, "player", name);
  const [initialDraft] = useState(() => loadDraft(room));
  const [answer, setAnswer] = useState(initialDraft?.text ?? "");

  // 傾きセンサーと Wake Lock は https（secure context）でしか使えない
  const isSecure = useSyncExternalStore(noopSubscribe, () => window.isSecureContext, () => true);
  const needsPermission = useSyncExternalStore(noopSubscribe, orientationNeedsPermission, () => false);
  const [permissionChoice, setPermissionChoice] = useState<SensorPermission | null>(null);
  const permission: SensorPermission = !isSecure
    ? "denied"
    : permissionChoice ?? (needsPermission ? "pending" : "granted");
  const permissionGranted = permission === "granted";

  const [isFaceDown, setIsFaceDown] = useState(false);
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);

  const requestWakeLock = async () => {
    try {
      if ("wakeLock" in navigator && !wakeLockRef.current) {
        const sentinel = await navigator.wakeLock.request("screen");
        wakeLockRef.current = sentinel;
        // タブが裏に回るとブラウザが自動で解放するので、そのとき参照を消す
        sentinel.addEventListener("release", () => {
          if (wakeLockRef.current === sentinel) wakeLockRef.current = null;
        });
      }
    } catch (err) {
      console.error("Wake Lock error:", err);
    }
  };

  const requestAccess = async () => {
    try {
      const requestPermission = (DeviceOrientationEvent as OrientationEventWithPermission).requestPermission;
      const result = requestPermission ? await requestPermission() : "granted";
      setPermissionChoice(result === "granted" ? "granted" : "denied");
      if (result === "granted") await requestWakeLock();
    } catch (e) {
      console.error(e);
      setPermissionChoice("denied");
    }
  };

  useEffect(() => {
    if (!permissionGranted) return;

    const handleOrientation = (event: DeviceOrientationEvent) => {
      const { beta } = event;
      // beta は -180〜180。±180 付近なら画面が下を向いている
      if (beta !== null) setIsFaceDown(beta > 135 || beta < -135);
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") requestWakeLock();
    };

    window.addEventListener("deviceorientation", handleOrientation);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    // Android などは許可が要らないので、ここで最初に取得する
    requestWakeLock();

    return () => {
      window.removeEventListener("deviceorientation", handleOrientation);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      wakeLockRef.current?.release().catch(() => {});
      wakeLockRef.current = null;
    };
  }, [permissionGranted]);

  const me = gameState?.players.find((p) => p.id === gameState.you?.id);
  const phase = gameState?.phase;

  // お題の変更やリセットで考え中に戻ったら、前の回答が伏せた瞬間に再送信されないよう入力を消す
  const [prevStatus, setPrevStatus] = useState(me?.status);
  const [prevTopic, setPrevTopic] = useState(gameState?.current_topic);
  if (me?.status !== prevStatus || gameState?.current_topic !== prevTopic) {
    const resetToThinking = me?.status === 'thinking' && prevStatus !== undefined && prevStatus !== 'thinking';
    const topicChanged = prevTopic !== undefined && gameState?.current_topic !== prevTopic;
    // リロード後に初めて状態が届いたとき、保存していた下書きが別のお題のものなら捨てる
    const staleDraft =
      prevTopic === undefined && gameState !== null && initialDraft !== null && initialDraft.topic !== gameState.current_topic;
    setPrevStatus(me?.status);
    setPrevTopic(gameState?.current_topic);
    if (resetToThinking || topicChanged || staleDraft) setAnswer("");
  }

  // 下書きを保存する（状態が届くまではお題がわからないので保存しない）
  const currentTopic = gameState?.current_topic;
  useEffect(() => {
    if (currentTopic === undefined) return;
    if (answer) {
      sessionStorage.setItem(draftKey(room), JSON.stringify({ topic: currentTopic, text: answer } satisfies Draft));
    } else {
      sessionStorage.removeItem(draftKey(room));
    }
  }, [room, currentTopic, answer]);

  // Auto-submit answer when the device is face down
  useEffect(() => {
    if (isFaceDown && phase === 'answering' && me?.status === 'thinking' && answer.trim() && socket) {
      socket.emit("submit_answer", { answer });
    }
  }, [isFaceDown, phase, me?.status, answer, socket]);

  const handleSubmit = () => {
    if (socket && answer.trim()) {
      socket.emit("submit_answer", { answer });
    }
  };

  const handleOpen = () => {
    socket?.emit("open_answer");
  };

  const handleVote = (targetId: string) => {
    socket?.emit("cast_vote", { target_id: targetId });
  };

  if (!name || error) {
    return (
      <FullScreenMessage>
        {ERROR_MESSAGES[name ? error! : "name_required"]}
        <Link href="/" className="block mt-6 bg-primary-container brutal-border brutal-shadow-sm brutal-interactive py-3 rounded-md text-on-primary-container">
          トップに戻る
        </Link>
      </FullScreenMessage>
    );
  }

  if (!gameState || !me) {
    return (
      <div className="flex-1 flex items-center justify-center font-anton text-4xl">
        LOADING...
      </div>
    );
  }

  const myAnswer = gameState.you?.answer ?? "";
  const hasVoted = Boolean(gameState.you?.vote);
  const statusLabel =
    phase === 'voting' ? (hasVoted ? 'VOTED' : 'VOTING') :
    phase === 'result' ? 'RESULT' :
    me.status === 'thinking' ? 'THINKING' : me.status === 'answered' ? 'HIDDEN' : 'OPENED';

  return (
    <>
      {/* Black overlay when face down to hide the card and save battery while wake lock is active */}
      {isFaceDown && (
        <div className="fixed inset-0 bg-black z-50 flex items-center justify-center">
          {/* Empty black screen */}
        </div>
      )}

      {/* Permission overlay for iOS */}
      {permission === "pending" && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-40 flex items-center justify-center p-6 flex-col gap-6">
          <div className="bg-surface p-8 rounded-md brutal-border brutal-shadow flex flex-col items-center max-w-sm text-center">
            <Smartphone className="w-16 h-16 mb-4 text-on-surface" />
            <h2 className="font-sans font-bold text-xl mb-2">デバイスの傾きセンサー</h2>
            <p className="font-sans text-sm text-on-surface-variant mb-6">
              スマホを伏せた時に画面を隠し、スリープを防ぐためにセンサーのアクセス許可が必要です。
            </p>
            <button
              onClick={requestAccess}
              className="w-full h-14 bg-primary-container brutal-border brutal-shadow-sm brutal-interactive flex items-center justify-center rounded-md"
            >
              <span className="font-sans font-bold text-lg text-on-primary-container">許可する</span>
            </button>
            <button
              onClick={() => setPermissionChoice("denied")}
              className="mt-3 w-full h-12 bg-surface brutal-border brutal-interactive flex items-center justify-center rounded-md"
            >
              <span className="font-sans font-bold text-on-surface-variant">センサーなしで続ける</span>
            </button>
          </div>
        </div>
      )}

      <main className="flex-1 flex flex-col bg-background p-5 gap-6 pb-32">
        {/* Game Status Header */}
        <header className="flex justify-between items-end pt-4">
          <div className="flex flex-col">
            <span className="font-space-grotesk font-bold text-on-surface-variant text-sm tracking-tighter mb-2">PLAYER No.</span>
            <div className="w-24 h-24 bg-primary-container brutal-border brutal-shadow-sm flex items-center justify-center rounded-md">
              <span className="font-anton text-5xl text-on-primary-container">{me.player_number}</span>
            </div>
          </div>

          <div className="flex flex-col items-end">
            <span className="font-space-grotesk font-bold text-on-surface-variant text-sm tracking-tighter mb-2">STATUS</span>
            <div className="bg-surface brutal-border brutal-shadow-sm px-4 py-2 flex items-center gap-2 rounded-md">
              {statusLabel === 'THINKING' || statusLabel === 'VOTING' ? (
                <span className="w-4 h-4 rounded-full bg-secondary-container" />
              ) : statusLabel === 'HIDDEN' ? (
                <CheckCircle2 className="w-5 h-5 text-primary" />
              ) : (
                <CheckCircle2 className="w-5 h-5 text-secondary-container" />
              )}
              <span className="font-space-grotesk font-bold text-on-background">{statusLabel}</span>
            </div>
          </div>
        </header>

        {permission === "denied" && phase === 'answering' && me.status === 'thinking' && (
          <p className="font-sans text-sm font-bold text-on-surface-variant bg-surface brutal-border rounded-md px-3 py-2">
            {isSecure
              ? "傾きセンサーが使えないため、伏せても自動では提出されません。SUBMIT を押してください。"
              : "https で接続していないため、伏せても自動では提出されません。SUBMIT を押してください。"}
          </p>
        )}

        <QuestionCard topic={gameState.current_topic} />

        {phase === 'answering' && me.status === 'thinking' && (
          <section className="flex flex-col gap-2 mt-4 flex-1">
            <span className="font-space-grotesk font-bold text-on-surface-variant text-sm tracking-widest">YOUR ANSWER</span>
            <textarea
              value={answer}
              onChange={e => setAnswer(e.target.value)}
              maxLength={100}
              className="w-full flex-1 min-h-[200px] bg-white brutal-border brutal-shadow p-6 font-anton text-3xl outline-none resize-none rounded-md focus:brutal-shadow-sm transition-shadow"
              placeholder="TYPE HERE..."
            />
          </section>
        )}

        {phase === 'answering' && me.status !== 'thinking' && (
          <section className="flex flex-col gap-2 mt-4 flex-1">
            <span className="font-space-grotesk font-bold text-on-surface-variant text-sm tracking-widest">YOUR ANSWER</span>
            <div className="w-full flex-1 min-h-[200px] bg-white brutal-border brutal-shadow p-6 flex items-center justify-center rounded-md">
               <span className="font-anton text-4xl text-center break-all">{myAnswer}</span>
            </div>
          </section>
        )}

        {phase === 'voting' && <VoteList state={gameState} onVote={handleVote} />}
        {phase === 'result' && <ResultList state={gameState} />}

        {/* Action Button */}
        <div className="fixed bottom-0 left-0 right-0 p-5 bg-background border-t-4 border-on-background z-10 flex flex-col gap-2 pb-8">
          {phase === 'answering' && me.status === 'thinking' ? (
            <button
              onClick={handleSubmit}
              disabled={!answer.trim()}
              className="w-full h-20 bg-primary-container brutal-border brutal-shadow brutal-interactive flex items-center justify-center gap-4 rounded-md disabled:opacity-50 disabled:pointer-events-none"
            >
              <span className="font-sans font-bold text-2xl text-on-primary-container">SUBMIT</span>
              <Send className="w-6 h-6" />
            </button>
          ) : phase === 'answering' && me.status === 'answered' ? (
            <button
              onClick={handleOpen}
              className="w-full h-20 bg-secondary-container brutal-border brutal-shadow brutal-interactive flex items-center justify-center gap-4 rounded-md"
            >
              <span className="font-sans font-bold text-2xl text-on-secondary-container">OPEN</span>
              <ChevronRight className="w-8 h-8 text-on-secondary-container" />
            </button>
          ) : (
            <button
              disabled
              className="w-full h-20 bg-surface-variant brutal-border brutal-shadow flex items-center justify-center gap-4 rounded-md opacity-70"
            >
              <span className="font-sans font-bold text-2xl text-on-surface-variant">
                {phase === 'voting' ? (hasVoted ? 'VOTED' : 'VOTE NOW') : phase === 'result' ? `YOUR VOTES: ${me.votes ?? 0}` : 'OPENED'}
              </span>
            </button>
          )}
          {phase === 'answering' && me.status === 'answered' && (
            <span className="text-center font-space-grotesk font-bold text-on-surface-variant text-sm opacity-60">
              TAP TO SHOW YOUR ANSWER TO THE ROOM
            </span>
          )}
          {phase === 'voting' && (
            <span className="text-center font-space-grotesk font-bold text-on-surface-variant text-sm opacity-60">
              締め切りまで何度でも選び直せます
            </span>
          )}
        </div>
      </main>
    </>
  );
}

export default function PlayerPage() {
  return (
    <Suspense fallback={
      <div className="flex-1 flex items-center justify-center font-anton text-4xl">
        LOADING...
      </div>
    }>
      <PlayerContent />
    </Suspense>
  );
}
