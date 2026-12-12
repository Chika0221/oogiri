"use client";

import { useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { ERROR_MESSAGES, useRoomSocket, type PublicPlayer } from "@/lib/game";
import { FullScreenMessage } from "@/components/VotePanels";

const PHASE_LABELS = {
  answering: "回答中",
  voting: "投票受付中",
  result: "結果発表",
} as const;

function AdminContent() {
  const searchParams = useSearchParams();
  const room = searchParams.get("room") || "default";

  const { socket, state: gameState, error } = useRoomSocket(room, "admin");
  const [topicInput, setTopicInput] = useState("");
  const [editingPlayerId, setEditingPlayerId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [search, setSearch] = useState("");

  if (error) {
    return (
      <main className="min-h-screen flex bg-surface">
        <FullScreenMessage>{ERROR_MESSAGES[error]}</FullScreenMessage>
      </main>
    );
  }

  if (!gameState) {
    return <div className="min-h-screen flex items-center justify-center font-sans text-2xl bg-surface">LOADING...</div>;
  }

  const emit = (event: string, payload?: object) => socket?.emit(event, payload);

  const handleSetTopic = () => {
    if (topicInput.trim()) {
      emit("set_topic", { topic: topicInput });
      setTopicInput("");
    }
  };

  const handleKickPlayer = (playerId: string) => {
    if (confirm("本当にキックしますか？")) emit("kick_player", { player_id: playerId });
  };

  const handleKickAudience = (audienceId: string) => {
    if (confirm("この投票者をキックしますか？")) emit("kick_audience", { audience_id: audienceId });
  };

  const handleResetPlayer = (playerId: string) => {
    if (confirm("このプレイヤーの回答をリセットして考え中に戻しますか？")) emit("reset_player", { player_id: playerId });
  };

  const handleRemoveDisconnected = () => {
    if (confirm("切断中のプレイヤーと投票者を一覧から削除しますか？（回答中なら番号は詰め直されます。それ以外は次のお題で詰めます）")) emit("remove_disconnected");
  };

  const startEditingName = (player: PublicPlayer) => {
    setEditingPlayerId(player.id);
    setEditingName(player.name);
  };

  const saveName = (playerId: string) => {
    if (editingName.trim()) emit("rename_player", { player_id: playerId, new_name: editingName.trim() });
    setEditingPlayerId(null);
  };

  const players = gameState.players;
  const phase = gameState.phase;
  const counts = {
    thinking: players.filter((p) => p.status === "thinking").length,
    answered: players.filter((p) => p.status === "answered").length,
    opened: players.filter((p) => p.status === "opened").length,
    offline: players.filter((p) => !p.connected).length + gameState.audience.filter((a) => !a.connected).length,
  };
  const keyword = search.trim().toLowerCase();
  const visiblePlayers = keyword
    ? players.filter((p) => p.name.toLowerCase().includes(keyword) || String(p.player_number) === keyword)
    : players;
  const bestPlayers = gameState.best
    .map((id) => players.find((p) => p.id === id))
    .filter((p): p is PublicPlayer => Boolean(p));

  return (
    <main className="min-h-screen bg-surface flex flex-col p-8 gap-8 font-sans">
      <header className="w-full max-w-5xl mx-auto flex justify-between items-center bg-white p-6 rounded-xl brutal-border brutal-shadow">
        <h1 className="text-3xl font-bold font-anton tracking-wide">ADMIN PANEL - ROOM: {room}</h1>
        <span className="font-bold brutal-border px-3 py-1 rounded bg-primary-container text-on-primary-container">
          {PHASE_LABELS[phase]}
        </span>
      </header>

      <section className="w-full max-w-5xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-8">
        {/* Game Controls */}
        <div className="bg-white p-6 rounded-xl brutal-border brutal-shadow flex flex-col gap-6">
          <h2 className="text-xl font-bold border-b-2 border-outline pb-2">進行管理 (Controls)</h2>

          <div className="flex flex-col gap-2">
            <label className="font-bold">新しいお題</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={topicInput}
                onChange={e => setTopicInput(e.target.value)}
                onKeyDown={e => { if (e.key === "Enter" && !e.nativeEvent.isComposing) handleSetTopic(); }}
                placeholder="お題を入力"
                maxLength={200}
                className="brutal-border px-4 py-2 flex-1 rounded-md"
              />
              <button onClick={handleSetTopic} className="bg-primary text-on-primary brutal-border brutal-shadow-sm px-4 py-2 font-bold rounded-md hover:translate-y-[-2px] transition-transform">設定</button>
            </div>
            <div className="text-sm text-outline-variant mt-1">現在のお題: {gameState.current_topic || "未設定"}</div>
          </div>

          <div className="flex gap-4 mt-4">
            <button onClick={() => emit("open_all")} disabled={phase !== "answering"} className="disabled:opacity-50 disabled:pointer-events-none flex-1 bg-secondary-container text-on-secondary-container brutal-border brutal-shadow-sm font-bold py-3 rounded-md hover:translate-y-[-2px] transition-transform">
              ALL OPEN (一斉オープン)
            </button>
            <button onClick={() => emit("reset_all")} className="flex-1 bg-error-container text-on-error-container brutal-border brutal-shadow-sm font-bold py-3 rounded-md hover:translate-y-[-2px] transition-transform">
              RESET (回答リセット)
            </button>
          </div>

          <button onClick={handleRemoveDisconnected} className="bg-surface text-on-surface brutal-border brutal-shadow-sm font-bold py-2 rounded-md hover:translate-y-[-2px] transition-transform">
            切断中を削除 ({counts.offline}人)
          </button>
        </div>

        {/* Voting */}
        <div className="bg-white p-6 rounded-xl brutal-border brutal-shadow flex flex-col gap-6">
          <h2 className="text-xl font-bold border-b-2 border-outline pb-2">投票 (Best Answer)</h2>

          {phase === "answering" && (
            <button
              onClick={() => emit("start_voting")}
              className="bg-primary-container text-on-primary-container brutal-border brutal-shadow-sm font-bold py-3 rounded-md hover:translate-y-[-2px] transition-transform"
            >
              投票開始（伏せている回答も一斉オープン）
            </button>
          )}

          {phase === "voting" && (
            <>
              <div className="bg-primary-container p-4 rounded-md brutal-border">
                <p className="font-bold mb-2">投票済み:</p>
                <p className="text-2xl font-anton text-on-primary-container">
                  {gameState.vote_progress.cast} / {gameState.vote_progress.total}
                </p>
              </div>
              <div className="flex gap-4">
                <button onClick={() => emit("close_voting")} className="flex-1 bg-secondary-container text-on-secondary-container brutal-border brutal-shadow-sm font-bold py-3 rounded-md hover:translate-y-[-2px] transition-transform">
                  締め切って発表
                </button>
                <button onClick={() => emit("cancel_voting")} className="flex-1 bg-surface text-on-surface brutal-border brutal-shadow-sm font-bold py-3 rounded-md hover:translate-y-[-2px] transition-transform">
                  投票を取り消す
                </button>
              </div>
            </>
          )}

          {phase === "result" && (
            <>
              <div className="bg-primary-container p-4 rounded-md brutal-border flex flex-col gap-2">
                <p className="font-bold">ベスト回答:</p>
                {bestPlayers.length === 0 && <p className="text-2xl font-anton text-on-primary-container">投票なし</p>}
                {bestPlayers.map((p) => (
                  <p key={p.id} className="text-2xl font-anton text-on-primary-container break-words">
                    {p.answer} <span className="text-base font-sans">— No.{p.player_number} {p.name} ({p.votes}票)</span>
                  </p>
                ))}
              </div>
              <button
                onClick={() => emit("set_best_visible", { visible: !gameState.best_visible })}
                className="bg-surface text-on-surface brutal-border brutal-shadow-sm font-bold py-2 rounded-md hover:translate-y-[-2px] transition-transform"
              >
                {gameState.best_visible ? "プロジェクターの発表を閉じる" : "プロジェクターに再表示"}
              </button>
            </>
          )}
        </div>
      </section>

      {/* Member Management */}
      <section className="w-full max-w-5xl mx-auto bg-white p-6 rounded-xl brutal-border brutal-shadow">
        <div className="flex flex-wrap justify-between items-center gap-4 border-b-2 border-outline pb-4 mb-4">
          <h2 className="text-xl font-bold">
            メンバー管理 (Players) - {players.length}/{gameState.max_players}人
          </h2>
          <input
            type="search"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="名前・番号で検索"
            className="brutal-border px-3 py-1 rounded-md"
          />
        </div>
        <div className="flex flex-wrap gap-2 mb-4 text-sm font-bold">
          <span className="px-2 py-1 rounded brutal-border bg-surface">考え中 {counts.thinking}</span>
          <span className="px-2 py-1 rounded brutal-border bg-primary-container text-on-primary-container">回答済 {counts.answered}</span>
          <span className="px-2 py-1 rounded brutal-border bg-tertiary-container text-on-tertiary-container">OPEN {counts.opened}</span>
        </div>

        <div className="overflow-auto max-h-[60vh]">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 z-10">
              <tr className="bg-surface border-b-2 border-outline">
                <th className="p-3 font-bold">No.</th>
                <th className="p-3 font-bold w-1/4">名前</th>
                <th className="p-3 font-bold">ステータス</th>
                <th className="p-3 font-bold w-1/3">回答 (オープン時のみ表示)</th>
                <th className="p-3 font-bold text-right">操作</th>
              </tr>
            </thead>
            <tbody>
              {visiblePlayers.map((player) => (
                <tr key={player.id} className={`border-b border-outline-variant hover:bg-surface/50 ${player.connected ? "" : "opacity-50"}`}>
                  <td className="p-3 font-anton">{player.player_number}</td>
                  <td className="p-3">
                    {editingPlayerId === player.id ? (
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={editingName}
                          onChange={(e) => setEditingName(e.target.value)}
                          maxLength={20}
                          className="brutal-border px-2 py-1 w-full text-sm"
                        />
                        <button onClick={() => saveName(player.id)} className="bg-primary text-white px-2 py-1 text-sm brutal-border">保存</button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <span className="font-bold">{player.name}</span>
                        {!player.connected && <span className="text-xs font-bold text-error">切断中</span>}
                        <button onClick={() => startEditingName(player)} className="text-xs bg-surface brutal-border px-2 py-1 rounded">✎</button>
                      </div>
                    )}
                  </td>
                  <td className="p-3">
                    <span className={`px-2 py-1 rounded text-sm font-bold brutal-border ${
                      player.status === 'thinking' ? 'bg-surface' :
                      player.status === 'answered' ? 'bg-primary-container text-on-primary-container' :
                      'bg-tertiary-container text-on-tertiary-container'
                    }`}>
                      {player.status === 'thinking' ? '考え中' :
                       player.status === 'answered' ? '回答済' : 'OPEN'}
                    </span>
                  </td>
                  <td className="p-3">
                    {player.status === 'opened' ? (
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate flex-1 font-bold">{player.answer}</span>
                        {phase === "result" && <span className="text-xs font-bold whitespace-nowrap">{player.votes}票</span>}
                      </div>
                    ) : (
                      <span className="text-outline-variant italic">
                        {player.status === 'answered' ? '(伏せ状態)' : '-'}
                      </span>
                    )}
                  </td>
                  <td className="p-3 text-right whitespace-nowrap">
                    <button
                      onClick={() => handleResetPlayer(player.id)}
                      className="bg-secondary-container text-on-secondary-container text-sm brutal-border px-3 py-1 rounded hover:translate-y-[-1px] transition-transform mr-2"
                    >
                      リセット
                    </button>
                    <button
                      onClick={() => handleKickPlayer(player.id)}
                      className="bg-error text-white text-sm brutal-border px-3 py-1 rounded hover:bg-red-600"
                    >
                      キック
                    </button>
                  </td>
                </tr>
              ))}
              {visiblePlayers.length === 0 && (
                <tr>
                  <td colSpan={5} className="p-6 text-center text-outline-variant font-bold">
                    {players.length === 0 ? "参加者はいません" : "該当するプレイヤーはいません"}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Audience Management */}
      <section className="w-full max-w-5xl mx-auto bg-white p-6 rounded-xl brutal-border brutal-shadow">
        <details>
          <summary className="text-xl font-bold cursor-pointer">
            投票のみの参加者 (Voters) - {gameState.audience.length}人
          </summary>
          <ul className="mt-4 flex flex-wrap gap-2">
            {gameState.audience.length === 0 && <li className="text-outline-variant font-bold">投票のみの参加者はいません</li>}
            {gameState.audience.map((member) => (
              <li key={member.id} className={`flex items-center gap-2 brutal-border rounded px-2 py-1 ${member.connected ? "" : "opacity-50"}`}>
                <span className="font-bold">{member.name}</span>
                {!member.connected && <span className="text-xs font-bold text-error">切断中</span>}
                <button onClick={() => handleKickAudience(member.id)} className="bg-error text-white text-xs brutal-border px-2 rounded hover:bg-red-600">
                  キック
                </button>
              </li>
            ))}
          </ul>
        </details>
      </section>
    </main>
  );
}

export default function AdminPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center font-sans text-2xl bg-surface">LOADING...</div>}>
      <AdminContent />
    </Suspense>
  );
}
