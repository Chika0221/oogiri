"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function Home() {
  const [roomId, setRoomId] = useState("default");
  const [name, setName] = useState("");
  const router = useRouter();

  const query = (withName: boolean) => {
    const params = new URLSearchParams({ room: roomId });
    if (withName) params.set("name", name);
    return params.toString();
  };

  return (
    <main className="flex-1 flex flex-col items-center justify-center p-4 bg-background">
      <div className="bg-surface brutal-border brutal-shadow p-8 max-w-md w-full flex flex-col gap-8 rounded-xl">
        <h1 className="font-anton text-5xl text-center text-primary">大喜利</h1>

        <div className="flex flex-col gap-6">
          <label className="flex flex-col gap-2 font-space-grotesk font-bold text-on-surface-variant text-sm tracking-widest">
            ROOM ID
            <input
              type="text"
              value={roomId}
              onChange={e => setRoomId(e.target.value)}
              className="brutal-border p-4 font-sans text-xl outline-none focus:brutal-shadow-sm bg-white rounded-md"
            />
          </label>

          <label className="flex flex-col gap-2 font-space-grotesk font-bold text-on-surface-variant text-sm tracking-widest">
            YOUR NAME（必須）
            <input
              type="text"
              value={name}
              onChange={e => setName(e.target.value)}
              maxLength={20}
              className="brutal-border p-4 font-sans text-xl outline-none focus:brutal-shadow-sm bg-white rounded-md"
              placeholder="プレイヤー名"
            />
          </label>
        </div>

        <div className="flex flex-col gap-4 mt-2">
          <button
            onClick={() => router.push(`/player?${query(true)}`)}
            disabled={!name.trim() || !roomId.trim()}
            className="bg-primary-container brutal-border brutal-shadow brutal-interactive text-on-primary-container font-anton text-2xl py-5 rounded-md disabled:opacity-50 disabled:pointer-events-none"
          >
            JOIN AS PLAYER
            <span className="block font-sans text-sm mt-1">回答して投票もする</span>
          </button>

          <button
            onClick={() => router.push(`/vote?${query(true)}`)}
            disabled={!name.trim() || !roomId.trim()}
            className="bg-white brutal-border brutal-shadow brutal-interactive text-on-background font-anton text-2xl py-5 rounded-md disabled:opacity-50 disabled:pointer-events-none"
          >
            JOIN AS VOTER
            <span className="block font-sans text-sm mt-1">回答はせず投票だけする</span>
          </button>

          <button
            onClick={() => router.push(`/projector?${query(false)}`)}
            className="bg-secondary-container brutal-border brutal-shadow brutal-interactive text-on-secondary-container font-anton text-2xl py-5 rounded-md"
          >
            OPEN PROJECTOR
          </button>
        </div>
      </div>
    </main>
  );
}
