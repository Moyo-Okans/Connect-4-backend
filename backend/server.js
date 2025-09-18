const { createBoard, dropPiece, checkWin, player1, player2 } = require('./gameLogic');
const express = require('express');
const http = require('http');
const cors = require('cors');
const { Server } = require('socket.io');

const app = express();
app.use(cors({
  origin: [
    "http://localhost:5174",
    "https://connect-4-jet.vercel.app/"
  ]
}));

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: ["http://localhost:5174", "https://connect-4-jet.vercel.app/"],
    methods: ["GET", "POST"]
  }
});

const games = new Map(); // Store active games
let waitingPlayer = null; // Player waiting for opponent

io.on('connection', (socket) => {
  console.log(`User connected: ${socket.id}`);

  // Handle join game
  socket.on("join-game", () => {
    if (waitingPlayer) {
      const roomId = socket.id + "#" + waitingPlayer.id;
      socket.join(roomId);
      waitingPlayer.join(roomId);

      const board = createBoard();
      games.set(roomId, {
        id: roomId,
        board,
        currentPlayer: player1,
        players: [socket.id, waitingPlayer.id],
      });

      // Tell players their roles
      io.to(waitingPlayer.id).emit("game-started", {
        board,
        currentPlayer: player1,
        role: "R", // first player
        scores: games.get(roomId).scores, // ✅ Send initial scores
      });

      io.to(socket.id).emit("game-started", {
        board,
        currentPlayer: player1,
        role: "Y", // second player
        scores: games.get(roomId).scores, // ✅ Send initial scores
      });

      waitingPlayer = null;
    } else {
      waitingPlayer = socket;
      socket.emit("waiting-for-player");
    }
  });

  // Handle moves
  socket.on('make-move', (data) => {
    console.log('Received move from', socket.id, ':', data);

    // Find game this player belongs to
    let currentGame = null;
    for (let game of games.values()) {
      if (game.players.includes(socket.id)) {
        currentGame = game;
        break;
      }
    }

    if (!currentGame) {
      console.log('Player not in any game');
      return;
    }

    // Only allow move if it's this player's turn
    if (data.player !== currentGame.currentPlayer) {
      socket.emit('move-result', {
        success: false,
        reason: "Not your turn"
      });
      return;
    }

    // Try to make the move
    const result = dropPiece(currentGame.board, data.column, data.player);

    if (result && result.success) {
      currentGame.board = result.newBoard;

      const winner = checkWin(result.newBoard, data.player);

      if (winner) {
        // Update scores on server
        currentGame.scores[winner] += 1;
        
        // Mark game as ended but DON'T delete it yet (allow restart)
        currentGame.gameEnded = true;
        currentGame.winner = winner;
        
        io.to(currentGame.id).emit('game-over', {
          winner: winner,
          newBoard: result.newBoard,
          scores: currentGame.scores, // ✅ Send updated scores to both players
        });
      } else {
        const nextPlayer = data.player === player1 ? player2 : player1;
        currentGame.currentPlayer = nextPlayer;

        console.log("Emitting move to room:", currentGame.id);

        io.to(currentGame.id).emit('move-result', {
          success: true,
          newBoard: result.newBoard,
          nextPlayer: nextPlayer
        });
      }
    } else {
      socket.emit('move-result', {
        success: false,
        reason: result ? result.reason : 'Invalid move'
      });
    }
  });

  // Restart handler - IMPROVED
  socket.on("request_restart", () => {
    console.log(`Restart requested by ${socket.id}`);
    console.log(`Socket rooms:`, Array.from(socket.rooms));
    
    // Find game this player belongs to
    let currentGame = null;
    let roomId = null;
    
    for (let [gameId, game] of games.entries()) {
      if (game.players.includes(socket.id)) {
        currentGame = game;
        roomId = gameId;
        break;
      }
    }

    if (!currentGame || !roomId) {
      console.log(`No game found for player ${socket.id}`);
      socket.emit("restart-failed", { reason: "Game not found" });
      return;
    }

    console.log(`Restarting game ${roomId}`);

    const newBoard = createBoard();
    const startingPlayer = player1;

    // Update game state
    games.set(roomId, {
      id: roomId,
      board: newBoard,
      currentPlayer: startingPlayer,
      players: currentGame.players,
      gameEnded: false, // Reset game ended flag
      winner: null
    });

    // Send restart confirmation to both players
    console.log(`Sending restart to players: ${currentGame.players}`);
    
    io.to(currentGame.players[0]).emit("game-restarted", {
      board: newBoard,
      currentPlayer: startingPlayer,
      role: "R",
    });

    io.to(currentGame.players[1]).emit("game-restarted", {
      board: newBoard,
      currentPlayer: startingPlayer,
      role: "Y",
    });

    console.log(`Game ${roomId} restarted successfully`);
  });

  // Full restart handler (reset scores too)
  socket.on("request_full_restart", () => {
    console.log(`Full restart requested by ${socket.id}`);
    
    let currentGame = null;
    let roomId = null;
    
    for (let [gameId, game] of games.entries()) {
      if (game.players.includes(socket.id)) {
        currentGame = game;
        roomId = gameId;
        break;
      }
    }

    if (!currentGame || !roomId) {
      socket.emit("restart-failed", { reason: "Game not found" });
      return;
    }

    const newBoard = createBoard();
    const startingPlayer = player1;
    const resetScores = {
      [player1]: 0,
      [player2]: 0,
      draws: 0,
    };

    // Update game state with reset scores
    games.set(roomId, {
      id: roomId,
      board: newBoard,
      currentPlayer: startingPlayer,
      players: currentGame.players,
      gameEnded: false,
      winner: null,
      scores: resetScores,
    });

    // Send full restart to both players
    io.to(roomId).emit("game-restarted", {
      board: newBoard,
      currentPlayer: startingPlayer,
      scores: resetScores,
    });

    // Send individual roles
    io.to(currentGame.players[0]).emit("player-role", { role: "R" });
    io.to(currentGame.players[1]).emit("player-role", { role: "Y" });

    console.log(`Game ${roomId} fully restarted (scores reset)`);
  });

  // Handle disconnection
  socket.on('disconnect', () => {
    console.log(`User disconnected: ${socket.id}`);
    
    // If this was the waiting player, clear it
    if (waitingPlayer && waitingPlayer.id === socket.id) {
      waitingPlayer = null;
    }

    // Find and clean up any games this player was in
    for (let [roomId, game] of games.entries()) {
      if (game.players.includes(socket.id)) {
        // Notify the other player
        const otherPlayerId = game.players.find(id => id !== socket.id);
        if (otherPlayerId) {
          io.to(otherPlayerId).emit('player-disconnected');
        }
        games.delete(roomId);
        break;
      }
    }
  });
});

server.listen(3000, () => {
  console.log('Server is running on port 3000');
});