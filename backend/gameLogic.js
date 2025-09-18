//exporting constants for the game logic
 const rows = 6;
const columns = 7;
const emptyCell = 0;
const player1 = 'R'; // Red
const player2 = 'Y'; // Yellow

//creating a 2D array to represent the game board
 const createBoard = () => {
  return Array.from({ length: rows }, () => Array(columns).fill(emptyCell));
};

const dropPiece = (board, column, player) => {
  // 1. VALIDATE FIRST (before doing anything)
  if (column < 0 || column >= columns) {
    return null;
  }
  
  if (board[0][column] !== emptyCell) {
    return {
      success: false,
      reason: "Column full",
      newBoard: board
    };
  }
  
  // 2. CREATE COPY
  const newBoard = board.map(row => [...row]);
  
  // 3. MODIFY THE COPY
  for(let row = rows - 1; row >= 0; row--) {
    if (newBoard[row][column] === emptyCell) {
      newBoard[row][column] = player;
      return {
        success: true,
        reason: null,
        newBoard: newBoard,
        row,
        col: column
      };
    }
  }
}

// Check for a win condition
const checkWin = (board, player) => {
  // check horizontal wins
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col <= columns - 4; col++) {
      if (board[row][col] === player &&
        board[row][col + 1] === player &&
        board[row][col + 2] === player &&
        board[row][col + 3] === player) {
      return player; // Winner found!
        }
    }
  }

  // check vertical wins
  for (let col = 0; col < columns; col++){
    for (let row = 0; row <= rows - 4; row++){
      if (board[row][col] === player &&
        board[row + 1][col] === player &&
        board[row + 2][col] === player &&
        board[row + 3][col] === player) {
      return player; // Winner found!
    } 
    }
  }

  // check diagonal wins (top-left to bottom-right) ↘
for (let row = 0; row <= rows - 4; row++) {
  for (let col = 0; col <= columns - 4; col++) {
    if (board[row][col] === player &&
        board[row + 1][col + 1] === player &&
        board[row + 2][col + 2] === player &&
        board[row + 3][col + 3] === player) {
      return player; // Winner found!
    }
  }
}

// check diagonal wins (top-right to bottom-left) ↙
for (let row = 0; row <= rows - 4; row++) {
  for (let col = 3; col < columns; col++) { 
    if (board[row][col] === player &&
        board[row + 1][col - 1] === player &&
        board[row + 2][col - 2] === player &&
        board[row + 3][col - 3] === player) {
      return player; // Winner found!
    }
  }
}
}

module.exports = { rows, columns, emptyCell, player1, player2, createBoard, dropPiece, checkWin };