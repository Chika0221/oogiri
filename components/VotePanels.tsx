"use client";

import clsx from "clsx";
import { CheckCircle2, Trophy } from "lucide-react";
import type { PublicPlayer, RoomState } from "@/lib/game";

export function FullScreenMessage({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex-1 flex items-center justify-center p-6">
      <div className="bg-surface brutal-border brutal-shadow p-8 rounded-md max-w-sm w-full text-center font-sans font-bold text-xl">
        {children}
      </div>
    </div>
  );
}

export function QuestionCard({ topic }: { topic: string }) {
  return (
    <section className="bg-surface brutal-border brutal-shadow p-4 flex flex-col gap-1 rounded-md relative overflow-hidden">
      <span className="font-space-grotesk font-bold text-secondary text-sm">CURRENT QUESTION</span>
      <h2 className="font-sans text-2xl font-medium leading-tight whitespace-pre-wrap">
        {topic || "お題を待っています..."}
      </h2>
    </section>
  );
}

/** 投票フェーズ：OPEN済みの回答から自分以外の1つを選ぶ */
export function VoteList({
  state,
  onVote,
}: {
  state: RoomState;
  onVote: (playerId: string) => void;
}) {
  const myId = state.you?.id;
  const myVote = state.you?.vote ?? null;
  const candidates = state.players.filter((p) => p.status === "opened" && p.answer);

  return (
    <section className="flex flex-col gap-3 mt-4">
      <span className="font-space-grotesk font-bold text-on-surface-variant text-sm tracking-widest">
        VOTE FOR THE BEST ANSWER ({state.vote_progress.cast}/{state.vote_progress.total})
      </span>
      {candidates.length === 0 && (
        <div className="bg-white brutal-border p-6 rounded-md text-center font-sans text-on-surface-variant">
          投票できる回答がありません
        </div>
      )}
      {candidates.map((player) => {
        const isMine = player.id === myId;
        const selected = player.id === myVote;
        return (
          <button
            key={player.id}
            onClick={() => onVote(player.id)}
            disabled={isMine}
            className={clsx(
              "w-full text-left brutal-border p-4 rounded-md flex items-center gap-3 brutal-interactive",
              selected ? "bg-primary-container brutal-shadow" : "bg-white brutal-shadow-sm",
              isMine && "opacity-50 pointer-events-none",
            )}
          >
            <span className="font-anton text-sm bg-on-background text-white px-2 py-1 rounded-sm shrink-0">
              No.{player.player_number}
            </span>
            <span className="font-sans font-bold text-xl break-words flex-1">{player.answer}</span>
            {isMine && <span className="font-space-grotesk font-bold text-xs shrink-0">YOU</span>}
            {selected && <CheckCircle2 className="w-6 h-6 shrink-0" />}
          </button>
        );
      })}
    </section>
  );
}

/** 結果フェーズ：ベスト回答と得票数 */
export function ResultList({ state }: { state: RoomState }) {
  const bestPlayers = state.best
    .map((id) => state.players.find((p) => p.id === id))
    .filter((p): p is PublicPlayer => Boolean(p));

  return (
    <section className="flex flex-col gap-3 mt-4">
      <span className="font-space-grotesk font-bold text-on-surface-variant text-sm tracking-widest">BEST ANSWER</span>
      {bestPlayers.length === 0 && (
        <div className="bg-white brutal-border p-6 rounded-md text-center font-sans text-on-surface-variant">
          投票がありませんでした
        </div>
      )}
      {bestPlayers.map((player) => (
        <div
          key={player.id}
          className={clsx(
            "bg-primary-container brutal-border brutal-shadow p-5 rounded-md flex flex-col gap-2",
            player.id === state.you?.id && "ring-4 ring-secondary-container",
          )}
        >
          <div className="flex items-center gap-2">
            <Trophy className="w-6 h-6 text-on-primary-container" />
            <span className="font-anton text-lg text-on-primary-container">{player.votes} VOTES</span>
          </div>
          <span className="font-sans font-bold text-3xl break-words text-on-primary-container">{player.answer}</span>
          <span className="font-sans font-bold text-right">
            No.{player.player_number} {player.name}
          </span>
        </div>
      ))}
    </section>
  );
}
