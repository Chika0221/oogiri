import { createServer as createHttpServer } from "node:http";
import { createServer as createHttpsServer } from "node:https";
import { readFileSync } from "node:fs";
import { networkInterfaces } from "node:os";
import { randomUUID } from "node:crypto";
import next from "next";
import { Server } from "socket.io";

const dev = process.env.NODE_ENV !== "production";
const hostname = "localhost";
const port = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;
// スマホの傾きセンサーと Wake Lock は https でないと動かないため、証明書があれば https で起動する
const sslKeyFile = process.env.SSL_KEY_FILE;
const sslCertFile = process.env.SSL_CERT_FILE;
const useHttps = Boolean(sslKeyFile && sslCertFile);
const app = next({ dev, hostname, port });
const handler = app.getRequestHandler();

const MAX_PLAYERS = 100;
const MAX_AUDIENCE = 500;
const MAX_ROOMS = 100;
const MAX_ROOM_ID_LENGTH = 50;
const MAX_NAME_LENGTH = 20;
const MAX_ANSWER_LENGTH = 100;
const MAX_TOPIC_LENGTH = 200;
const MAX_TOKEN_LENGTH = 100;
// 100人が同時に送信しても毎回全員へ配信しないよう、配信をまとめる間隔
const BROADCAST_INTERVAL_MS = 80;
// 誰も接続していないルームを消すまでの時間と、その確認間隔
const ROOM_IDLE_MS = 30 * 60 * 1000;
const ROOM_SWEEP_INTERVAL_MS = 5 * 60 * 1000;

/**
 * phase: 'answering' | 'voting' | 'result'
 * players: 回答する参加者（最大100人）
 * audience: 回答はせず投票だけする参加者
 * token は本人だけが知る再接続用の秘密ID、id は公開用ID。
 * admin_token は最初に管理画面を開いた人だけが持つ秘密ID。
 */
const rooms = new Map();

function createRoom(roomId) {
  const room = {
    id: roomId,
    admin_token: null,
    current_topic: "",
    phase: "answering",
    best: [],
    best_visible: false,
    players: [],
    audience: [],
    last_active: Date.now(),
  };
  rooms.set(roomId, room);
  return room;
}

function clean(value, maxLength) {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

function renumber(room) {
  room.players.forEach((p, index) => {
    p.player_number = index + 1;
  });
}

function nextPlayerNumber(room) {
  return Math.max(0, ...room.players.map((p) => p.player_number)) + 1;
}

function allVoters(room) {
  return [...room.players, ...room.audience];
}

function clearVotes(room) {
  allVoters(room).forEach((v) => {
    v.vote = null;
  });
}

function resetAnswers(room) {
  room.phase = "answering";
  room.best = [];
  room.best_visible = false;
  room.players.forEach((p) => {
    p.answer = "";
    p.status = "thinking";
  });
  clearVotes(room);
  // ラウンドの切れ目なので、キックなどで空いた番号をここで詰める
  renumber(room);
}

function isCandidate(player) {
  return player.status === "opened" && player.answer !== "";
}

function tallyVotes(room) {
  const tally = {};
  allVoters(room).forEach((v) => {
    if (v.vote) tally[v.vote] = (tally[v.vote] || 0) + 1;
  });
  return tally;
}

// 最多得票をベスト回答にする。同票なら並んだ全員
function decideBest(room) {
  const tally = tallyVotes(room);
  const max = Math.max(0, ...Object.values(tally));
  room.best = max > 0 ? room.players.filter((p) => isCandidate(p) && tally[p.id] === max).map((p) => p.id) : [];
}

// 対象プレイヤーへの票を無効にする（回答リセット・キック時）。結果発表中ならベスト回答も決め直す
function dropVotesFor(room, playerIds) {
  allVoters(room).forEach((v) => {
    if (playerIds.has(v.vote)) v.vote = null;
  });
  if (room.phase === "result") decideBest(room);
}

// 全員に同じものを送る状態。forAdmin でない限り、名前はベスト回答に選ばれた人の分しか送らない
function publicState(room, forAdmin = false) {
  const showVotes = room.phase === "result";
  const tally = showVotes ? tallyVotes(room) : {};
  const voters = allVoters(room).filter((v) => v.connected);
  return {
    id: room.id,
    current_topic: room.current_topic,
    phase: room.phase,
    max_players: MAX_PLAYERS,
    best: room.best,
    best_visible: room.best_visible,
    vote_progress: {
      cast: voters.filter((v) => v.vote).length,
      total: voters.length,
    },
    audience: forAdmin
      ? room.audience.map((a) => ({ id: a.id, name: a.name, connected: a.connected }))
      : [],
    players: room.players.map((p) => ({
      id: p.id,
      name: forAdmin || room.best.includes(p.id) ? p.name : "",
      player_number: p.player_number,
      status: p.status,
      connected: p.connected,
      // OPEN前の回答は本人以外に送らない
      answer: p.status === "opened" ? p.answer : "",
      votes: showVotes ? tally[p.id] || 0 : null,
    })),
  };
}

// 本人にだけ送る情報
function selfState(member, role) {
  return {
    id: member.id,
    role,
    name: member.name,
    answer: role === "player" ? member.answer : "",
    vote: member.vote,
  };
}

function lanAddresses() {
  return Object.values(networkInterfaces())
    .flat()
    .filter((net) => net && net.family === "IPv4" && !net.internal)
    .map((net) => net.address);
}

app.prepare().then(() => {
  const httpServer = useHttps
    ? createHttpsServer({ key: readFileSync(sslKeyFile), cert: readFileSync(sslCertFile) }, handler)
    : createHttpServer(handler);
  const io = new Server(httpServer);
  const pendingBroadcasts = new Map();

  const viewersRoom = (roomId) => `${roomId}:viewers`;
  const adminRoom = (roomId) => `${roomId}:admin`;

  function broadcastNow(roomId) {
    const room = rooms.get(roomId);
    if (!room) return;
    // 共通の状態は1回だけシリアライズしてまとめて送り、本人用の情報は変わった人にだけ送る
    io.to(viewersRoom(roomId)).emit("room_state", publicState(room));
    io.to(adminRoom(roomId)).emit("room_state", publicState(room, true));
    const sendSelf = (member, role) => {
      if (!member.socket_id) return;
      const you = selfState(member, role);
      const serialized = JSON.stringify(you);
      if (serialized === member.last_sent_self) return;
      member.last_sent_self = serialized;
      io.to(member.socket_id).emit("self_state", you);
    };
    room.players.forEach((p) => sendSelf(p, "player"));
    room.audience.forEach((a) => sendSelf(a, "audience"));
  }

  function broadcast(roomId) {
    const room = rooms.get(roomId);
    if (room) room.last_active = Date.now();
    if (pendingBroadcasts.has(roomId)) return;
    pendingBroadcasts.set(
      roomId,
      setTimeout(() => {
        pendingBroadcasts.delete(roomId);
        broadcastNow(roomId);
      }, BROADCAST_INTERVAL_MS),
    );
  }

  function hasConnections(room) {
    const sockets = io.sockets.adapter.rooms;
    return (
      (sockets.get(viewersRoom(room.id))?.size ?? 0) > 0 ||
      (sockets.get(adminRoom(room.id))?.size ?? 0) > 0 ||
      allVoters(room).some((m) => m.connected)
    );
  }

  // 誰もいなくなって時間がたったルームを消して、メモリを使い続けないようにする
  setInterval(() => {
    const now = Date.now();
    for (const room of rooms.values()) {
      if (!hasConnections(room) && now - room.last_active > ROOM_IDLE_MS) {
        rooms.delete(room.id);
      }
    }
  }, ROOM_SWEEP_INTERVAL_MS).unref();

  // socket を部屋や枠から切り離す（ルームの移動・別タブでの開き直し・キック・切断時）
  function detachSocket(socket) {
    const { room_id: roomId, role } = socket.data;
    socket.data = {};
    if (!roomId) return;
    socket.leave(viewersRoom(roomId));
    socket.leave(adminRoom(roomId));
    const room = rooms.get(roomId);
    if (!room) return;
    const list = role === "audience" ? room.audience : role === "player" ? room.players : null;
    const self = list?.find((m) => m.socket_id === socket.id);
    if (self) {
      self.socket_id = null;
      self.connected = false;
      self.last_sent_self = null;
    }
    broadcast(roomId);
  }

  function detachSocketById(socketId) {
    const target = io.sockets.sockets.get(socketId);
    if (target) detachSocket(target);
  }

  function findSelf(socket) {
    const room = rooms.get(socket.data.room_id);
    if (!room) return {};
    const list = socket.data.role === "audience" ? room.audience : room.players;
    const self = list.find((p) => p.socket_id === socket.id);
    return { room, self };
  }

  io.on("connection", (socket) => {
    // 不正な値が届いてもサーバーごと落ちないよう、ペイロードを確かめて例外を握りつぶす
    function on(event, fn) {
      socket.on(event, (payload) => {
        try {
          fn(payload && typeof payload === "object" ? payload : {});
        } catch (err) {
          console.error(`[${event}]`, err);
        }
      });
    }

    on("join_room", ({ room_id, name, role, token, admin_token }) => {
      if (!["player", "audience", "projector", "admin"].includes(role)) {
        socket.emit("join_error", { reason: "invalid" });
        return;
      }
      const roomId = clean(room_id, MAX_ROOM_ID_LENGTH) || "default";
      const isMember = role === "player" || role === "audience";
      const memberToken = clean(token, MAX_TOKEN_LENGTH);
      const memberName = clean(name, MAX_NAME_LENGTH);
      if (isMember && !memberToken) {
        socket.emit("join_error", { reason: "invalid" });
        return;
      }
      if (isMember && !memberName) {
        socket.emit("join_error", { reason: "name_required" });
        return;
      }

      let room = rooms.get(roomId);
      if (!room) {
        if (rooms.size >= MAX_ROOMS) {
          socket.emit("join_error", { reason: "rooms_full" });
          return;
        }
        room = createRoom(roomId);
      }

      // 管理者：最初に開いた人にトークンを発行し、以降はそのトークンを持つ人だけ通す
      if (role === "admin") {
        const presented = clean(admin_token, MAX_TOKEN_LENGTH);
        if (!room.admin_token) {
          room.admin_token = presented || randomUUID();
        } else if (presented !== room.admin_token) {
          socket.emit("join_error", { reason: "admin_denied" });
          return;
        }
        if (presented !== room.admin_token) socket.emit("admin_token", { token: room.admin_token });
      }

      let member = null;
      if (isMember) {
        const list = role === "player" ? room.players : room.audience;
        const max = role === "player" ? MAX_PLAYERS : MAX_AUDIENCE;
        member = list.find((m) => m.token === memberToken);
        if (!member && list.length >= max) {
          socket.emit("join_error", { reason: "full", max });
          return;
        }
      }

      // 同じ socket で別のルームや役割に入り直したら、前の参加を片付ける
      detachSocket(socket);
      socket.data = { room_id: roomId, role };

      if (!isMember) {
        const isAdmin = role === "admin";
        socket.join(isAdmin ? adminRoom(roomId) : viewersRoom(roomId));
        socket.emit("room_state", publicState(room, isAdmin));
        return;
      }

      if (member) {
        // 再接続：同じ枠に戻す。別タブで開き直した場合は古い方を切り離す。
        // 名前は管理者が変えている場合があるので上書きしない
        if (member.socket_id && member.socket_id !== socket.id) {
          io.to(member.socket_id).emit("replaced");
          detachSocketById(member.socket_id);
        }
        member.socket_id = socket.id;
        member.connected = true;
        member.last_sent_self = null;
      } else {
        member = {
          id: randomUUID(),
          token: memberToken,
          socket_id: socket.id,
          connected: true,
          name: memberName,
          vote: null,
          last_sent_self: null,
        };
        if (role === "player") {
          Object.assign(member, {
            player_number: nextPlayerNumber(room),
            answer: "",
            status: "thinking", // 'thinking' | 'answered' | 'opened'
          });
          room.players.push(member);
        } else {
          room.audience.push(member);
        }
      }
      socket.join(viewersRoom(roomId));
      socket.emit("room_state", publicState(room));
      broadcast(roomId);
    });

    // ---- プレイヤー・観客の操作 ----

    on("submit_answer", ({ answer }) => {
      if (socket.data.role !== "player") return;
      const { room, self } = findSelf(socket);
      const text = clean(answer, MAX_ANSWER_LENGTH);
      if (!self || room.phase !== "answering" || !text) return;
      if (self.status === "opened") return;
      self.answer = text;
      self.status = "answered";
      broadcast(room.id);
    });

    on("open_answer", () => {
      if (socket.data.role !== "player") return;
      const { room, self } = findSelf(socket);
      if (!self || room.phase !== "answering") return;
      if (self.status !== "answered") return;
      self.status = "opened";
      broadcast(room.id);
    });

    on("cast_vote", ({ target_id }) => {
      if (socket.data.role !== "player" && socket.data.role !== "audience") return;
      const { room, self } = findSelf(socket);
      if (!self || room.phase !== "voting") return;
      const target = room.players.find((p) => p.id === target_id);
      if (!target || target.id === self.id || !isCandidate(target)) return;
      self.vote = target.id;
      broadcast(room.id);
    });

    // ---- 管理者操作 ----

    // phases を渡すと、そのフェーズのときだけ受け付ける
    function adminAction(event, fn, phases) {
      on(event, (payload) => {
        const room = rooms.get(socket.data.room_id);
        if (!room || socket.data.role !== "admin") return;
        if (phases && !phases.includes(room.phase)) return;
        fn(room, payload);
        broadcast(room.id);
      });
    }

    adminAction("set_topic", (room, { topic }) => {
      room.current_topic = clean(topic, MAX_TOPIC_LENGTH);
      resetAnswers(room);
    });

    adminAction(
      "open_all",
      (room) => {
        room.players.forEach((p) => {
          if (p.status === "answered") p.status = "opened";
        });
      },
      ["answering"],
    );

    adminAction("reset_all", (room) => resetAnswers(room));

    adminAction("reset_player", (room, { player_id }) => {
      const player = room.players.find((p) => p.id === player_id);
      if (!player) return;
      player.answer = "";
      player.status = "thinking";
      dropVotesFor(room, new Set([player.id]));
    });

    adminAction(
      "start_voting",
      (room) => {
        // 伏せたままの回答も一斉にオープンしてから投票に入る
        room.players.forEach((p) => {
          if (p.status === "answered") p.status = "opened";
        });
        clearVotes(room);
        room.phase = "voting";
        room.best = [];
        room.best_visible = false;
      },
      ["answering"],
    );

    adminAction(
      "cancel_voting",
      (room) => {
        clearVotes(room);
        room.phase = "answering";
        room.best = [];
        room.best_visible = false;
      },
      ["voting"],
    );

    adminAction(
      "close_voting",
      (room) => {
        decideBest(room);
        room.phase = "result";
        room.best_visible = true;
      },
      ["voting"],
    );

    adminAction(
      "set_best_visible",
      (room, { visible }) => {
        room.best_visible = Boolean(visible);
      },
      ["result"],
    );

    // 番号はラウンド中に変わると混乱するので、キックしても詰め直さない（次のお題で詰める）
    adminAction("kick_player", (room, { player_id }) => {
      const index = room.players.findIndex((p) => p.id === player_id);
      if (index === -1) return;
      const [player] = room.players.splice(index, 1);
      if (player.socket_id) {
        io.to(player.socket_id).emit("kicked");
        detachSocketById(player.socket_id);
      }
      dropVotesFor(room, new Set([player.id]));
    });

    adminAction("kick_audience", (room, { audience_id }) => {
      const index = room.audience.findIndex((a) => a.id === audience_id);
      if (index === -1) return;
      const [member] = room.audience.splice(index, 1);
      if (member.socket_id) {
        io.to(member.socket_id).emit("kicked");
        detachSocketById(member.socket_id);
      }
      if (room.phase === "result") decideBest(room);
    });

    adminAction("remove_disconnected", (room) => {
      const removed = new Set(room.players.filter((p) => !p.connected).map((p) => p.id));
      room.players = room.players.filter((p) => p.connected);
      room.audience = room.audience.filter((a) => a.connected);
      dropVotesFor(room, removed);
      if (room.phase === "answering") renumber(room);
    });

    adminAction("rename_player", (room, { player_id, new_name }) => {
      const player = room.players.find((p) => p.id === player_id);
      const name = clean(new_name, MAX_NAME_LENGTH);
      if (player && name) {
        player.name = name;
        player.last_sent_self = null;
      }
    });

    socket.on("disconnect", () => {
      // リロードや通信の瞬断で番号がずれないよう、枠は残して切断中にする
      detachSocket(socket);
    });
  });

  httpServer
    .once("error", (err) => {
      console.error(err);
      process.exit(1);
    })
    .listen(port, () => {
      const scheme = useHttps ? "https" : "http";
      console.log(`> Ready on ${scheme}://${hostname}:${port}`);
      lanAddresses().forEach((address) => console.log(`> LAN:      ${scheme}://${address}:${port}`));
      if (!useHttps) {
        console.log("> http で起動しています。スマホの伏せ検知・画面スリープ防止を使うには README の https の手順を参照してください");
      }
    });
});
