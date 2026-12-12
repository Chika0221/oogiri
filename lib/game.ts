"use client";

import { useEffect, useMemo, useState } from "react";
import { io, Socket } from "socket.io-client";

export type Phase = "answering" | "voting" | "result";
export type PlayerStatus = "thinking" | "answered" | "opened";
export type Role = "player" | "audience" | "projector" | "admin";

export type PublicPlayer = {
  id: string;
  name: string;
  player_number: number;
  status: PlayerStatus;
  connected: boolean;
  answer: string;
  votes: number | null;
};

export type PublicAudience = {
  id: string;
  name: string;
  connected: boolean;
};

export type SelfState = {
  id: string;
  role: "player" | "audience";
  name: string;
  answer: string;
  vote: string | null;
};

export type RoomState = {
  id: string;
  current_topic: string;
  phase: Phase;
  max_players: number;
  best: string[];
  best_visible: boolean;
  vote_progress: { cast: number; total: number };
  audience: PublicAudience[];
  players: PublicPlayer[];
  you?: SelfState;
};

export type ConnectionError =
  | "full"
  | "kicked"
  | "replaced"
  | "invalid"
  | "name_required"
  | "rooms_full"
  | "admin_denied";

function randomToken() {
  // crypto.randomUUID は https / localhost でしか使えないので、LAN内のhttp接続用に代替を用意する
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
}

// 管理者トークンはタブを閉じても残るよう localStorage に置く
const adminTokenKey = (room: string) => `oogiri:admin:${room}`;

// タブごとに保持する再接続用トークン。リロードしても同じ枠に戻れる
function getToken(room: string, role: Role) {
  const key = `oogiri:${role}:${room}`;
  let token = sessionStorage.getItem(key);
  if (!token) {
    token = randomToken();
    sessionStorage.setItem(key, token);
  }
  return token;
}

export function useRoomSocket(room: string, role: Role, name?: string) {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [roomState, setRoomState] = useState<RoomState | null>(null);
  const [you, setYou] = useState<SelfState | null>(null);
  const [error, setError] = useState<ConnectionError | null>(null);

  useEffect(() => {
    const newSocket = io();
    const needsToken = role === "player" || role === "audience";
    const token = needsToken ? getToken(room, role) : undefined;
    let stopped = false;

    // 再接続のたびに参加し直す（socket.io が自動再接続すると新しいsocketになるため）
    const join = () => {
      if (stopped) return;
      const adminToken = role === "admin" ? localStorage.getItem(adminTokenKey(room)) ?? undefined : undefined;
      newSocket.emit("join_room", { room_id: room, role, name, token, admin_token: adminToken });
    };

    newSocket.on("connect", () => {
      setSocket(newSocket);
      join();
    });
    newSocket.on("room_state", (next: RoomState) => {
      setRoomState(next);
      setError(null);
    });
    newSocket.on("self_state", (next: SelfState) => setYou(next));
    newSocket.on("admin_token", ({ token: issued }: { token: string }) => {
      localStorage.setItem(adminTokenKey(room), issued);
    });
    newSocket.on("join_error", ({ reason }: { reason: ConnectionError }) => setError(reason));
    newSocket.on("kicked", () => {
      stopped = true;
      if (token) sessionStorage.removeItem(`oogiri:${role}:${room}`);
      setError("kicked");
      newSocket.disconnect();
    });
    newSocket.on("replaced", () => {
      stopped = true;
      setError("replaced");
      newSocket.disconnect();
    });

    return () => {
      stopped = true;
      newSocket.disconnect();
    };
  }, [room, role, name]);

  const state = useMemo(
    () => (roomState ? { ...roomState, you: you ?? undefined } : null),
    [roomState, you],
  );

  return { socket, state, error };
}

export const ERROR_MESSAGES: Record<ConnectionError, string> = {
  full: "満員のため参加できません",
  kicked: "管理者により退出させられました",
  replaced: "別のタブで開き直されたため、この画面は切断しました",
  invalid: "参加情報が正しくありません",
  name_required: "名前を入力してから参加してください",
  rooms_full: "サーバーのルーム数が上限に達しています。しばらくしてから試してください",
  admin_denied: "このルームの管理画面は、最初に開いた端末からしか操作できません",
};
