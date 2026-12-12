"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, Vote } from "lucide-react";
import { ERROR_MESSAGES, useRoomSocket } from "@/lib/game";
import { FullScreenMessage, QuestionCard, ResultList, VoteList } from "@/components/VotePanels";

function VoterContent() {
  const searchParams = useSearchParams();
  const room = searchParams.get("room") || "default";
  const name = (searchParams.get("name") || "").trim();

  const { socket, state: gameState, error } = useRoomSocket(room, "audience", name);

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

  if (!gameState || !gameState.you) {
    return (
      <div className="flex-1 flex items-center justify-center font-anton text-4xl">
        LOADING...
      </div>
    );
  }

  const phase = gameState.phase;
  const hasVoted = Boolean(gameState.you.vote);
  const opened = gameState.players.filter((p) => p.status === "opened" && p.answer);
  const answeredCount = gameState.players.filter((p) => p.status !== "thinking").length;
  const statusLabel =
    phase === "voting" ? (hasVoted ? "VOTED" : "VOTING") : phase === "result" ? "RESULT" : "WAITING";

  const handleVote = (targetId: string) => {
    socket?.emit("cast_vote", { target_id: targetId });
  };

  return (
    <main className="flex-1 flex flex-col bg-background p-5 gap-6 pb-32">
      <header className="flex justify-between items-end pt-4">
        <div className="flex flex-col">
          <span className="font-space-grotesk font-bold text-on-surface-variant text-sm tracking-tighter mb-2">VOTER</span>
          <div className="w-24 h-24 bg-primary-container brutal-border brutal-shadow-sm flex items-center justify-center rounded-md">
            <Vote className="w-12 h-12 text-on-primary-container" />
          </div>
        </div>

        <div className="flex flex-col items-end">
          <span className="font-space-grotesk font-bold text-on-surface-variant text-sm tracking-tighter mb-2">STATUS</span>
          <div className="bg-surface brutal-border brutal-shadow-sm px-4 py-2 flex items-center gap-2 rounded-md">
            {statusLabel === "VOTED" || statusLabel === "RESULT" ? (
              <CheckCircle2 className="w-5 h-5 text-secondary-container" />
            ) : (
              <span className="w-4 h-4 rounded-full bg-secondary-container" />
            )}
            <span className="font-space-grotesk font-bold text-on-background">{statusLabel}</span>
          </div>
        </div>
      </header>

      <QuestionCard topic={gameState.current_topic} />

      {phase === "answering" && (
        <section className="flex flex-col gap-3 mt-4">
          <span className="font-space-grotesk font-bold text-on-surface-variant text-sm tracking-widest">
            OPENED ANSWERS ({opened.length}/{gameState.players.length})
          </span>
          {opened.length === 0 && (
            <div className="bg-white brutal-border p-6 rounded-md text-center font-sans text-on-surface-variant">
              回答のオープンを待っています...
            </div>
          )}
          {opened.map((player) => (
            <div key={player.id} className="w-full bg-white brutal-border brutal-shadow-sm p-4 rounded-md flex items-center gap-3">
              <span className="font-anton text-sm bg-on-background text-white px-2 py-1 rounded-sm shrink-0">
                No.{player.player_number}
              </span>
              <span className="font-sans font-bold text-xl break-words flex-1">{player.answer}</span>
            </div>
          ))}
        </section>
      )}

      {phase === "voting" && <VoteList state={gameState} onVote={handleVote} />}
      {phase === "result" && <ResultList state={gameState} />}

      <div className="fixed bottom-0 left-0 right-0 p-5 bg-background border-t-4 border-on-background z-10 flex flex-col gap-2 pb-8">
        <button
          disabled
          className="w-full h-20 bg-surface-variant brutal-border brutal-shadow flex items-center justify-center gap-4 rounded-md opacity-70"
        >
          <span className="font-sans font-bold text-2xl text-on-surface-variant">
            {phase === "voting"
              ? hasVoted ? "VOTED" : "VOTE NOW"
              : phase === "result" ? "RESULT" : `ANSWERED ${answeredCount}/${gameState.players.length}`}
          </span>
        </button>
        <span className="text-center font-space-grotesk font-bold text-on-surface-variant text-sm opacity-60">
          {phase === "voting" ? "締め切りまで何度でも選び直せます" : "投票が始まるとここに回答が並びます"}
        </span>
      </div>
    </main>
  );
}

export default function VotePage() {
  return (
    <Suspense fallback={
      <div className="flex-1 flex items-center justify-center font-anton text-4xl">
        LOADING...
      </div>
    }>
      <VoterContent />
    </Suspense>
  );
}
