/* ═══════════════════════════════════════════════════════════
   Sequence — Build the Chain
   script.js — Complete game engine
   ───────────────────────────────────────────────────────────
   Modules (in order):
   1.  Constants & helpers
   2.  Settings
   3.  ScreenManager
   4.  SoundManager
   5.  Deck
   6.  Board
   7.  GameState
   8.  BoardRenderer
   9.  HandRenderer
   10. InfoPanel
   11. ChainDetector
   12. WinChecker
   13. TurnEngine
   14. AIEngine
   15. WinScreen / Confetti
   16. ModeSelect
   17. ConfirmDialog
   18. Boot / wiring
═══════════════════════════════════════════════════════════ */

'use strict';

/* ═══════════════════════════════════════════════════════════
   1. CONSTANTS & HELPERS
═══════════════════════════════════════════════════════════ */
const SUITS  = ['hearts', 'diamonds', 'spades', 'clubs'];
const RANKS  = ['A','2','3','4','5','6','7','8','9','10','Q','K'];  // J excluded from board
const ALL_RANKS = ['A','2','3','4','5','6','7','8','9','10','J','Q','K'];
const SUIT_SYMBOLS = { hearts:'♥', diamonds:'♦', spades:'♠', clubs:'♣' };
const SUIT_CLASS   = { hearts:'red', diamonds:'red', spades:'dark', clubs:'dark' };

const HAND_SIZE   = 5;
const BOARD_ROWS  = 10;
const BOARD_COLS  = 10;
const CHAIN_LEN   = 5;

// One-eyed Jacks (SABOTAGE): hearts J, diamonds J
// Two-eyed Jacks (WILD):     spades J, clubs J
const ONE_EYED_JACKS = ['hearts-J', 'diamonds-J'];
const TWO_EYED_JACKS = ['spades-J', 'clubs-J'];

const PLAYER_COLORS  = ['#4f7ef8','#e05252','#3ecf8e','#f0c040'];
const PLAYER_COLOR_NAMES = ['Blue','Red','Green','Yellow'];
const PLAYER_CSS     = ['p1','p2','p3','p4'];
const PLAYER_SYMBOLS = ['●','■','▲','◆'];

// 10×10 board layout — canonical Sequence-style snake arrangement.
// Suits snake across rows in order: ♠ → ♦ → ♣ → ♥ → ♠ → ♣ → ♣ → ♦ → ♥ → ♠
// Each of the 48 non-Jack cards (A,2–10,Q,K × 4 suits) appears exactly twice.
// Verified: 96 card cells + 4 FREE corners = 100 total. No missing cards.
// prettier-ignore
const BOARD_LAYOUT = [
  // Row 0  — ♠ 2..9 (first copy)
  'FREE',          'spades-2',      'spades-3',      'spades-4',      'spades-5',
  'spades-6',      'spades-7',      'spades-8',      'spades-9',      'FREE',
  // Row 1  — ♦ 6..A, ♣ 2..3
  'diamonds-6',    'diamonds-7',    'diamonds-8',    'diamonds-9',    'diamonds-10',
  'diamonds-Q',    'diamonds-K',    'diamonds-A',    'clubs-2',       'clubs-3',
  // Row 2  — ♣ 4..A
  'clubs-4',       'clubs-5',       'clubs-6',       'clubs-7',       'clubs-8',
  'clubs-9',       'clubs-10',      'clubs-Q',       'clubs-K',       'clubs-A',
  // Row 3  — ♥ A..4 (right-to-left)
  'hearts-A',      'hearts-K',      'hearts-Q',      'hearts-10',     'hearts-9',
  'hearts-8',      'hearts-7',      'hearts-6',      'hearts-5',      'hearts-4',
  // Row 4  — ♥ 3..2, ♠ A..6 (right-to-left)
  'hearts-3',      'hearts-2',      'spades-A',      'spades-K',      'spades-Q',
  'spades-10',     'spades-9',      'spades-8',      'spades-7',      'spades-6',
  // Row 5  — ♠ 5..2, ♣ A..8 (right-to-left)
  'spades-5',      'spades-4',      'spades-3',      'spades-2',      'clubs-A',
  'clubs-K',       'clubs-Q',       'clubs-10',      'clubs-9',       'clubs-8',
  // Row 6  — ♣ 7..2, ♦ A..10 (right-to-left)
  'clubs-7',       'clubs-6',       'clubs-5',       'clubs-4',       'clubs-3',
  'clubs-2',       'diamonds-A',    'diamonds-K',    'diamonds-Q',    'diamonds-10',
  // Row 7  — ♦ 9..2, ♥ A..K (right-to-left)
  'diamonds-9',    'diamonds-8',    'diamonds-7',    'diamonds-6',    'diamonds-5',
  'diamonds-4',    'diamonds-3',    'diamonds-2',    'hearts-A',      'hearts-K',
  // Row 8  — ♥ Q..2 (right-to-left)
  'hearts-Q',      'hearts-10',     'hearts-9',      'hearts-8',      'hearts-7',
  'hearts-6',      'hearts-5',      'hearts-4',      'hearts-3',      'hearts-2',
  // Row 9  — ♠ A,K,Q,10 + ♦ 2..5 (second copies completing the layout)
  'FREE',          'spades-A',      'spades-K',      'spades-Q',      'spades-10',
  'diamonds-2',    'diamonds-3',    'diamonds-4',    'diamonds-5',    'FREE',
];

/** Shuffle array in-place using Fisher-Yates */
function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function cardKey(suit, rank) { return `${suit}-${rank}`; }
function cardLabel(key) {
  const [suit, rank] = key.split('-');
  return { suit, rank, symbol: SUIT_SYMBOLS[suit], cls: SUIT_CLASS[suit] };
}

/* ═══════════════════════════════════════════════════════════
   2. SETTINGS
═══════════════════════════════════════════════════════════ */
const Settings = {
  _defaults: { sound: true, music: false, aiDifficulty: 'normal', animations: true, playerName: '' },
  _data: {},

  load() {
    try {
      const saved = JSON.parse(localStorage.getItem('sequenceSettings') || '{}');
      this._data = Object.assign({}, this._defaults, saved);
    } catch { this._data = Object.assign({}, this._defaults); }
  },

  save() {
    try { localStorage.setItem('sequenceSettings', JSON.stringify(this._data)); } catch {}
  },

  get(key) { return this._data[key] ?? this._defaults[key]; },

  set(key, value) {
    this._data[key] = value;
    this.save();
  }
};

/* ═══════════════════════════════════════════════════════════
   3. SCREEN MANAGER
═══════════════════════════════════════════════════════════ */
const ScreenManager = {
  show(id) {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    const el = document.getElementById(`screen-${id}`);
    if (el) el.classList.add('active');
  }
};

/* ═══════════════════════════════════════════════════════════
   4. SOUND MANAGER (Web Audio API)
═══════════════════════════════════════════════════════════ */
const SoundManager = {
  _ctx: null,

  _getCtx() {
    if (!this._ctx) {
      try { this._ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch {}
    }
    if (this._ctx && this._ctx.state === 'suspended') this._ctx.resume();
    return this._ctx;
  },

  _tone(freq, type, duration, volume = 0.25, delay = 0) {
    if (!Settings.get('sound')) return;
    const ctx = this._getCtx();
    if (!ctx) return;
    const osc  = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain); gain.connect(ctx.destination);
    osc.type = type; osc.frequency.value = freq;
    const t = ctx.currentTime + delay;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(volume, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    osc.start(t); osc.stop(t + duration + 0.01);
  },

  play(name) {
    if (!Settings.get('sound')) return;
    switch (name) {
      case 'cardSelect':  this._tone(440, 'sine',     0.1, 0.2); break;
      case 'place':       this._tone(330, 'triangle', 0.15, 0.3);
                          this._tone(440, 'triangle', 0.1,  0.2, 0.08); break;
      case 'chain':       this._tone(523, 'sine', 0.15, 0.35);
                          this._tone(659, 'sine', 0.15, 0.35, 0.12);
                          this._tone(784, 'sine', 0.25, 0.4,  0.25); break;
      case 'win':         [523,659,784,1047].forEach((f,i)=>this._tone(f,'sine',0.3,0.4,i*0.15)); break;
      case 'sabotage':    this._tone(200, 'sawtooth', 0.2, 0.3);
                          this._tone(150, 'sawtooth', 0.25, 0.25, 0.15); break;
      case 'wild':        this._tone(600, 'sine', 0.08, 0.2);
                          this._tone(800, 'sine', 0.1,  0.2, 0.08);
                          this._tone(1000,'sine', 0.15, 0.2, 0.16); break;
      case 'invalid':     this._tone(180, 'square', 0.12, 0.15); break;
      case 'turnChange':  this._tone(380, 'sine', 0.1, 0.18); break;
    }
  }
};

/* ═══════════════════════════════════════════════════════════
   5. DECK
═══════════════════════════════════════════════════════════ */
const Deck = {
  drawPile:    [],
  discardPile: [],

  _createFull() {
    const cards = [];
    for (const suit of SUITS) {
      for (const rank of ALL_RANKS) {
        const key  = cardKey(suit, rank);
        let type = 'normal';
        if (ONE_EYED_JACKS.includes(key)) type = 'sabotage';
        else if (TWO_EYED_JACKS.includes(key)) type = 'wild';
        cards.push({ suit, rank, key, type });
      }
    }
    return cards;
  },

  reset() {
    this.drawPile    = shuffle(this._createFull());
    this.discardPile = [];
  },

  draw() {
    if (this.drawPile.length === 0) this._reshuffleDiscard();
    return this.drawPile.pop() || null;
  },

  deal(n) {
    const hand = [];
    for (let i = 0; i < n; i++) {
      const c = this.draw();
      if (c) hand.push(c);
    }
    return hand;
  },

  discard(card) { this.discardPile.push(card); },

  _reshuffleDiscard() {
    if (this.discardPile.length === 0) return;
    this.drawPile = shuffle([...this.discardPile]);
    this.discardPile = [];
  },

  get remaining() { return this.drawPile.length; }
};

/* ═══════════════════════════════════════════════════════════
   6. BOARD
═══════════════════════════════════════════════════════════ */
const Board = {
  cells: [],  // flat array, index = row*10 + col

  init() {
    this.cells = BOARD_LAYOUT.map((cardKey, idx) => ({
      id:        idx,
      row:       Math.floor(idx / BOARD_COLS),
      col:       idx % BOARD_COLS,
      cardKey:   cardKey,
      isFree:    cardKey === 'FREE',
      token:     null,   // null | playerIndex (0-3)
      inChain:   false   // true if part of a completed winning chain
    }));
  },

  getCell(row, col) { return this.cells[row * BOARD_COLS + col]; },

  getCellsByCardKey(key) {
    return this.cells.filter(c => c.cardKey === key);
  },

  placeToken(cellId, playerIndex) {
    const cell = this.cells[cellId];
    if (!cell || (cell.token !== null && !cell.isFree)) return false;
    cell.token = playerIndex;
    return true;
  },

  removeToken(cellId) {
    const cell = this.cells[cellId];
    if (!cell) return false;
    if (cell.inChain) return false;  // Protected
    if (cell.isFree)  return false;  // Cannot remove FREE corners
    cell.token = null;
    return true;
  },

  reset() { this.init(); },

  serialize() {
    return this.cells.map(c => ({ token: c.token, inChain: c.inChain }));
  },

  deserialize(data) {
    this.init();
    data.forEach((d, i) => {
      this.cells[i].token  = d.token;
      this.cells[i].inChain = d.inChain;
    });
  }
};

/* ═══════════════════════════════════════════════════════════
   7. GAME STATE
═══════════════════════════════════════════════════════════ */
const GameState = {
  players:            [],
  currentPlayerIndex: 0,
  status:             'idle',  // idle | playing | ended
  turn:               0,
  _lastConfig:        null,

  init(config) {
    this._lastConfig        = config;
    this.currentPlayerIndex = 0;
    this.status             = 'playing';
    this.turn               = 0;

    Board.init();
    Deck.reset();

    this.players = config.players.map((p, i) => {
      const ci = (p.colorIndex !== undefined) ? p.colorIndex : i;
      return {
        id:         i,
        name:       p.name || `Player ${i + 1}`,
        isAI:       !!p.isAI,
        color:      PLAYER_COLORS[ci],
        cssClass:   PLAYER_CSS[ci],
        colorIndex: ci,
        symbol:     PLAYER_SYMBOLS[i],
        hand:       Deck.deal(HAND_SIZE),
        hasWon:     false,
        chainCells: []   // flat list of cell IDs in the winning chain
      };
    });
  },

  restart() {
    if (this._lastConfig) this.init(this._lastConfig);
  },

  getCurrentPlayer() { return this.players[this.currentPlayerIndex]; },

  nextTurn() {
    this.currentPlayerIndex = (this.currentPlayerIndex + 1) % this.players.length;
    this.turn++;
  },

  save() {
    try {
      const data = {
        config:  this._lastConfig,
        turn:    this.turn,
        status:  this.status,
        current: this.currentPlayerIndex,
        players: this.players.map(p => ({
          id: p.id, name: p.name, isAI: p.isAI, colorIndex: p.colorIndex,
          hand: p.hand, hasWon: p.hasWon, chainCells: p.chainCells
        })),
        board: Board.serialize()
      };
      localStorage.setItem('sequenceSave', JSON.stringify(data));
      return true;
    } catch { return false; }
  },

  load() {
    try {
      const data = JSON.parse(localStorage.getItem('sequenceSave') || 'null');
      if (!data) return false;
      this._lastConfig        = data.config;
      this.turn               = data.turn;
      this.status             = data.status;
      this.currentPlayerIndex = data.current;
      Deck.reset(); // reshuffle — exact deck state not saved
      this.players = data.players.map((p, i) => {
        const ci = (p.colorIndex !== undefined) ? p.colorIndex : i;
        return {
          id: p.id, name: p.name, isAI: p.isAI, colorIndex: ci,
          color:    PLAYER_COLORS[ci],
          cssClass: PLAYER_CSS[ci],
          symbol:   PLAYER_SYMBOLS[i],
          hand:     p.hand,
          hasWon:   p.hasWon,
          chainCells: p.chainCells
        };
      });
      Board.deserialize(data.board);
      return true;
    } catch { return false; }
  },

  hasSave() {
    return !!localStorage.getItem('sequenceSave');
  },

  clearSave() {
    localStorage.removeItem('sequenceSave');
  }
};

/* ═══════════════════════════════════════════════════════════
   8. BOARD RENDERER
═══════════════════════════════════════════════════════════ */
const BoardRenderer = {
  _container: null,
  _cellEls:   [],
  _clickCb:   null,

  render(board, onCellClick) {
    this._container = document.getElementById('board-container');
    this._clickCb   = onCellClick;
    this._container.innerHTML = '';
    this._cellEls = [];

    board.cells.forEach(cell => {
      const el = document.createElement('div');
      el.className = 'board-cell';
      el.dataset.id = cell.id;
      if (cell.isFree) {
        el.classList.add('free-corner');
        el.innerHTML = `<span class="free-label">FREE</span>`;
      } else {
        const { rank, symbol, cls } = cardLabel(cell.cardKey);
        el.innerHTML = `
          <span class="cell-rank ${cls}">${rank}</span>
          <span class="cell-suit ${cls}">${symbol}</span>`;
      }
      el.addEventListener('click', () => this._handleCellClick(cell.id));
      this._cellEls[cell.id] = el;
      this._container.appendChild(el);
    });

    // Restore any existing tokens
    board.cells.forEach(cell => {
      if (cell.token !== null) this.updateToken(cell.id, cell.token, cell.inChain);
    });
  },

  updateToken(cellId, playerIndex, inChain = false) {
    const el = this._cellEls[cellId];
    if (!el) return;
    // Remove old overlay
    const old = el.querySelector('.token-overlay');
    if (old) old.remove();
    if (playerIndex === null) return;

    const p = GameState.players[playerIndex];
    if (!p) return;
    const overlay = document.createElement('div');
    overlay.className = 'token-overlay';
    const circle = document.createElement('div');
    circle.className = `token-circle ${p.cssClass}`;
    circle.textContent = p.symbol;
    overlay.appendChild(circle);
    el.appendChild(overlay);

    if (inChain) el.classList.add('chain-cell');
  },

  clearHighlights() {
    this._cellEls.forEach(el => {
      if (el) el.classList.remove('highlight', 'sabotage-target', 'chain-animate');
    });
  },

  highlightCells(cellIds, type = 'highlight') {
    this.clearHighlights();
    cellIds.forEach(id => {
      const el = this._cellEls[id];
      if (el) el.classList.add(type === 'sabotage' ? 'sabotage-target' : 'highlight');
    });
  },

  animateChain(cellIds) {
    if (!Settings.get('animations')) return;
    cellIds.forEach((id, i) => {
      const el = this._cellEls[id];
      if (!el) return;
      el.classList.remove('chain-animate');
      setTimeout(() => {
        el.classList.add('chain-animate', 'chain-cell');
        const circle = el.querySelector('.token-circle');
        if (circle) circle.classList.add('placing');
      }, i * 80);
    });
  },

  _handleCellClick(cellId) {
    if (this._clickCb) this._clickCb(cellId);
  }
};

/* ═══════════════════════════════════════════════════════════
   9. HAND RENDERER
═══════════════════════════════════════════════════════════ */
const HandRenderer = {
  _container:      null,
  _actionsEl:      null,
  _selectedIndex:  -1,
  _onSelectCb:     null,
  _onDiscardCb:    null,
  _disabled:       false,

  render(player, onSelect, onDiscard, disabled = false) {
    this._container     = document.getElementById('hand-container');
    this._actionsEl     = document.getElementById('hand-actions');
    this._onSelectCb    = onSelect;
    this._onDiscardCb   = onDiscard;
    this._selectedIndex = -1;
    this._disabled      = disabled;

    document.getElementById('hand-label').textContent =
      disabled ? '—' : `${player.name}'s Hand (${player.hand.length} cards)`;

    this._container.innerHTML = '';
    this._actionsEl.innerHTML = '';

    if (disabled) return;

    player.hand.forEach((card, idx) => {
      const el = this._buildCardEl(card, idx, player);
      this._container.appendChild(el);
    });

    this._renderActions(player);
  },

  _buildCardEl(card, idx, player) {
    const el = document.createElement('div');
    el.classList.add('play-card');
    el.dataset.index = idx;
    el.setAttribute('tabindex', '0');
    el.setAttribute('aria-label', this._cardAriaLabel(card));

    if (card.type === 'wild') {
      el.classList.add('wild-card-ui');
      el.innerHTML = `
        <span class="card-label">WILD</span>
        <span class="card-center">★</span>
        <span class="card-label">${SUIT_SYMBOLS[card.suit]}J</span>`;
    } else if (card.type === 'sabotage') {
      el.classList.add('sabotage-card-ui');
      el.innerHTML = `
        <span class="card-label">SABOTAGE</span>
        <span class="card-center">✂</span>
        <span class="card-label">${SUIT_SYMBOLS[card.suit]}J</span>`;
    } else {
      const cls = SUIT_CLASS[card.suit];
      el.innerHTML = `
        <div class="card-corner-tl card-${cls}">${card.rank}<br>${SUIT_SYMBOLS[card.suit]}</div>
        <span class="card-center card-${cls}">${SUIT_SYMBOLS[card.suit]}</span>
        <div class="card-corner-br card-${cls}">${card.rank}<br>${SUIT_SYMBOLS[card.suit]}</div>`;

      // Check if card is playable
      const cells = Board.getCellsByCardKey(card.key);
      const available = cells.filter(c => c.token === null);
      if (available.length === 0) el.classList.add('disabled');
    }

    el.addEventListener('click', () => {
      if (this._disabled) return;
      this._selectCard(idx, player);
    });
    el.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (!this._disabled) this._selectCard(idx, player);
      }
    });
    return el;
  },

  _selectCard(idx, player) {
    // Deselect
    if (this._selectedIndex === idx) {
      this._selectedIndex = -1;
      this._updateSelection();
      if (this._onSelectCb) this._onSelectCb(null);
      return;
    }
    SoundManager.play('cardSelect');
    this._selectedIndex = idx;
    this._updateSelection();
    if (this._onSelectCb) this._onSelectCb(idx);
  },

  _updateSelection() {
    const cards = this._container.querySelectorAll('.play-card');
    cards.forEach((el, i) => {
      el.classList.toggle('selected', i === this._selectedIndex);
    });
  },

  clearSelection() {
    this._selectedIndex = -1;
    this._updateSelection();
  },

  _renderActions(player) {
    // Show discard button if any non-special card is unplayable
    const hasUnplayable = player.hand.some(card => {
      if (card.type !== 'normal') return false;
      const cells = Board.getCellsByCardKey(card.key);
      return cells.every(c => c.token !== null);
    });
    if (hasUnplayable) {
      const btn = document.createElement('button');
      btn.className = 'btn btn-ghost btn-sm';
      btn.textContent = '↺ Discard unplayable';
      btn.title = 'Discard a card that cannot be played and draw a replacement';
      btn.addEventListener('click', () => {
        if (this._onDiscardCb) this._onDiscardCb();
      });
      this._actionsEl.appendChild(btn);
    }
  },

  _cardAriaLabel(card) {
    if (card.type === 'wild')     return 'WILD card — place on any empty space';
    if (card.type === 'sabotage') return 'SABOTAGE card — remove any opponent token';
    return `${card.rank} of ${card.suit}`;
  }
};

/* ═══════════════════════════════════════════════════════════
   10. INFO PANEL
═══════════════════════════════════════════════════════════ */
const InfoPanel = {
  render(gameState) {
    const playersEl = document.getElementById('panel-players');
    const deckEl    = document.getElementById('panel-deck');
    const discardEl = document.getElementById('panel-discard');

    playersEl.innerHTML = `<div class="panel-label">Players</div>`;
    gameState.players.forEach(p => {
      const row = document.createElement('div');
      row.className = 'player-row';
      if (p.id === gameState.currentPlayerIndex) row.classList.add('active-turn');
      row.innerHTML = `
        <div class="player-dot" style="background:${p.color}"></div>
        <div class="player-info">
          <div class="player-name">${p.name}${p.isAI ? ' 🤖' : ''}</div>
          <div class="player-stats">Cards: ${p.hand.length} ${p.hasWon ? '🏆' : ''}</div>
        </div>`;
      playersEl.appendChild(row);
    });

    deckEl.textContent    = Deck.drawPile.length;
    discardEl.textContent = Deck.discardPile.length;

    // Turn indicator
    const p = gameState.getCurrentPlayer();
    document.getElementById('turn-text').textContent =
      gameState.status === 'ended' ? 'Game Over' : `${p.name.toUpperCase()}'S TURN`;
    const dot = document.getElementById('turn-dot');
    if (dot) dot.style.background = p.color;
  }
};

/* ═══════════════════════════════════════════════════════════
   11. CHAIN DETECTOR
   Checks all 4 directions for a run of CHAIN_LEN (5) tokens.
   FREE corner cells count as the current player being checked.
═══════════════════════════════════════════════════════════ */
const ChainDetector = {
  DIRS: [
    [0,1],   // horizontal
    [1,0],   // vertical
    [1,1],   // diagonal ↘
    [1,-1]   // diagonal ↙
  ],

  /**
   * Check the board for a new winning chain belonging to playerIndex.
   * Returns the array of cell IDs forming the chain, or null if none found.
   */
  check(playerIndex) {
    const existingChainSet = new Set(GameState.players[playerIndex].chainCells);

    for (const [dr, dc] of this.DIRS) {
      for (let r = 0; r < BOARD_ROWS; r++) {
        for (let c = 0; c < BOARD_COLS; c++) {
          const chain = this._getChain(r, c, dr, dc, playerIndex);
          if (chain && chain.length >= CHAIN_LEN) {
            // Check it's not already recorded
            if (!chain.some(id => existingChainSet.has(id)) ||
                existingChainSet.size === 0) {
              // Verify it's genuinely new (all 5 cells not all in existing chain)
              const newCells = chain.filter(id => !existingChainSet.has(id));
              if (newCells.length > 0) return chain;
            }
          }
        }
      }
    }
    return null;
  },

  /**
   * Walk from (r,c) in direction (dr,dc) and collect up to CHAIN_LEN cells
   * that belong to playerIndex (or are FREE).
   */
  _getChain(startR, startC, dr, dc, playerIndex) {
    const chain = [];
    for (let i = 0; i < CHAIN_LEN; i++) {
      const r = startR + dr * i;
      const c = startC + dc * i;
      if (r < 0 || r >= BOARD_ROWS || c < 0 || c >= BOARD_COLS) return null;
      const cell = Board.getCell(r, c);
      if (!cell) return null;
      const ownedByPlayer = cell.token === playerIndex;
      const isFreeCorner  = cell.isFree;  // FREE counts for current player
      if (!ownedByPlayer && !isFreeCorner) return null;
      chain.push(cell.id);
    }
    return chain.length === CHAIN_LEN ? chain : null;
  }
};

/* ═══════════════════════════════════════════════════════════
   12. WIN CHECKER
═══════════════════════════════════════════════════════════ */
const WinChecker = {
  check(playerIndex) {
    const chain = ChainDetector.check(playerIndex);
    if (!chain) return false;

    const player = GameState.players[playerIndex];
    player.hasWon    = true;
    player.chainCells = chain;

    // Mark cells as inChain (protect from SABOTAGE)
    chain.forEach(id => {
      Board.cells[id].inChain = true;
      BoardRenderer.updateToken(id, playerIndex, true);
    });

    SoundManager.play('chain');
    BoardRenderer.animateChain(chain);

    // Short delay then show win screen
    setTimeout(() => {
      GameState.status = 'ended';
      WinScreen.show(player, chain);
    }, Settings.get('animations') ? 900 : 100);

    return true;
  }
};

/* ═══════════════════════════════════════════════════════════
   13. TURN ENGINE
   Orchestrates: card select → highlight → place → check → draw → next
═══════════════════════════════════════════════════════════ */
const TurnEngine = {
  _selectedCardIndex: -1,
  _mode: 'idle',   // idle | card-selected | wild | sabotage

  startTurn() {
    if (GameState.status === 'ended') return;
    const player = GameState.getCurrentPlayer();
    BoardRenderer.clearHighlights();
    this._selectedCardIndex = -1;
    this._mode = 'idle';

    InfoPanel.render(GameState);

    if (player.isAI) {
      this._runAITurn(player);
    } else {
      HandRenderer.render(
        player,
        idx => this.onCardSelect(idx),
        ()  => this.onDiscardUnplayable(),
        false
      );
    }
  },

  onCardSelect(cardIndex) {
    if (GameState.status === 'ended') return;
    const player = GameState.getCurrentPlayer();
    if (cardIndex === null) {
      // Deselected
      this._selectedCardIndex = -1;
      this._mode = 'idle';
      BoardRenderer.clearHighlights();
      return;
    }

    const card = player.hand[cardIndex];
    if (!card) return;
    this._selectedCardIndex = cardIndex;

    if (card.type === 'wild') {
      this._mode = 'wild';
      // Highlight all empty non-free cells
      const emptyCells = Board.cells
        .filter(c => !c.isFree && c.token === null)
        .map(c => c.id);
      BoardRenderer.highlightCells(emptyCells, 'highlight');
      SoundManager.play('wild');
      showToast('WILD: Place on any empty space', 'info');

    } else if (card.type === 'sabotage') {
      this._mode = 'sabotage';
      const currentIdx = GameState.currentPlayerIndex;
      // Highlight removable opponent tokens
      const targets = Board.cells.filter(c =>
        c.token !== null &&
        c.token !== currentIdx &&
        !c.inChain &&
        !c.isFree
      ).map(c => c.id);

      if (targets.length === 0) {
        showToast('No opponent tokens to remove', 'error');
        SoundManager.play('invalid');
        HandRenderer.clearSelection();
        this._selectedCardIndex = -1;
        this._mode = 'idle';
        return;
      }
      BoardRenderer.highlightCells(targets, 'sabotage');
      SoundManager.play('sabotage');
      showToast('SABOTAGE: Select an opponent token to remove', 'info');

    } else {
      this._mode = 'card-selected';
      const cells = Board.getCellsByCardKey(card.key);
      const available = cells.filter(c => c.token === null).map(c => c.id);
      if (available.length === 0) {
        showToast('All spaces for this card are taken — discard it or choose another', 'error');
        SoundManager.play('invalid');
        HandRenderer.clearSelection();
        this._selectedCardIndex = -1;
        this._mode = 'idle';
        return;
      }
      BoardRenderer.highlightCells(available, 'highlight');
    }
  },

  onCellClick(cellId) {
    if (GameState.status === 'ended') return;
    const player = GameState.getCurrentPlayer();
    if (player.isAI) return;  // Block clicks during AI turn
    if (this._mode === 'idle') { showToast('Select a card first', 'error'); return; }

    const cell = Board.cells[cellId];
    if (!cell) return;

    if (this._mode === 'sabotage') {
      const el = document.querySelector(`.board-cell[data-id="${cellId}"]`);
      if (!el || !el.classList.contains('sabotage-target')) {
        showToast('Choose a highlighted opponent token', 'error');
        SoundManager.play('invalid');
        return;
      }
      // Remove the token
      const removed = Board.removeToken(cellId);
      if (!removed) { showToast('Cannot remove that token', 'error'); return; }
      BoardRenderer.updateToken(cellId, null);
      BoardRenderer.clearHighlights();
      this._playCard(this._selectedCardIndex);

    } else {
      // Normal or wild placement
      const el = document.querySelector(`.board-cell[data-id="${cellId}"]`);
      if (!el || !el.classList.contains('highlight')) {
        showToast('Choose a highlighted space', 'error');
        SoundManager.play('invalid');
        return;
      }
      if (cell.token !== null) {
        showToast('That space is already occupied', 'error');
        SoundManager.play('invalid');
        return;
      }
      Board.placeToken(cellId, GameState.currentPlayerIndex);
      BoardRenderer.updateToken(cellId, GameState.currentPlayerIndex);
      if (Settings.get('animations')) {
        const circle = document.querySelector(`.board-cell[data-id="${cellId}"] .token-circle`);
        if (circle) circle.classList.add('placing');
      }
      SoundManager.play('place');
      BoardRenderer.clearHighlights();
      this._playCard(this._selectedCardIndex);

      // Check for win
      const won = WinChecker.check(GameState.currentPlayerIndex);
      if (won) return;  // WinScreen handles next steps
    }

    this._endTurn();
  },

  onDiscardUnplayable() {
    const player = GameState.getCurrentPlayer();
    // Find first unplayable normal card
    const idx = player.hand.findIndex(card => {
      if (card.type !== 'normal') return false;
      const cells = Board.getCellsByCardKey(card.key);
      return cells.every(c => c.token !== null);
    });
    if (idx === -1) { showToast('No unplayable card to discard', 'error'); return; }
    const [removed] = player.hand.splice(idx, 1);
    Deck.discard(removed);
    const newCard = Deck.draw();
    if (newCard) player.hand.push(newCard);
    showToast('Discarded unplayable card — new card drawn', 'info');
    HandRenderer.render(player, idx => this.onCardSelect(idx), () => this.onDiscardUnplayable(), false);
    InfoPanel.render(GameState);
  },

  _playCard(cardIndex) {
    const player = GameState.getCurrentPlayer();
    if (cardIndex < 0 || cardIndex >= player.hand.length) return;
    const [used] = player.hand.splice(cardIndex, 1);
    Deck.discard(used);
    const newCard = Deck.draw();
    if (newCard) player.hand.push(newCard);
    this._selectedCardIndex = -1;
    this._mode = 'idle';
  },

  _endTurn() {
    if (GameState.status === 'ended') return;
    SoundManager.play('turnChange');
    GameState.nextTurn();
    setTimeout(() => this.startTurn(), 50);
  },

  _runAITurn(player) {
    document.getElementById('ai-overlay').style.display = 'flex';
    HandRenderer.render(player, null, null, true);

    const delay = 800 + Math.random() * 600;
    setTimeout(() => {
      const move = AIEngine.chooseMoves(GameState, player.id);
      this._applyAIMove(move, player);
      document.getElementById('ai-overlay').style.display = 'none';
    }, delay);
  },

  _applyAIMove(move, player) {
    if (!move) { this._endTurn(); return; }
    const card = player.hand[move.cardIndex];
    if (!card) { this._endTurn(); return; }

    if (card.type === 'sabotage') {
      Board.removeToken(move.cellId);
      BoardRenderer.updateToken(move.cellId, null);
      SoundManager.play('sabotage');
    } else {
      Board.placeToken(move.cellId, player.id);
      BoardRenderer.updateToken(move.cellId, player.id);
      if (Settings.get('animations')) {
        const circle = document.querySelector(`.board-cell[data-id="${move.cellId}"] .token-circle`);
        if (circle) circle.classList.add('placing');
      }
      SoundManager.play('place');

      const won = WinChecker.check(player.id);
      if (won) {
        this._playCard(move.cardIndex);
        return;
      }
    }

    this._playCard(move.cardIndex);
    this._endTurn();
  }
};

/* ═══════════════════════════════════════════════════════════
   14. AI ENGINE
   Difficulty: easy | normal | hard
═══════════════════════════════════════════════════════════ */
const AIEngine = {
  /**
   * Choose a move for the AI player.
   * Returns { cardIndex, cellId } or null.
   */
  chooseMoves(gameState, playerIndex) {
    const difficulty = Settings.get('aiDifficulty');
    const player     = gameState.players[playerIndex];
    const moves      = this._getLegalMoves(player, playerIndex);
    if (moves.length === 0) return null;

    if (difficulty === 'easy') return this._pickRandom(moves);
    if (difficulty === 'normal') return this._pickNormal(moves, gameState, playerIndex);
    return this._pickHard(moves, gameState, playerIndex);
  },

  /** Build all legal moves for the AI player */
  _getLegalMoves(player, playerIndex) {
    const moves = [];
    player.hand.forEach((card, cardIndex) => {
      if (card.type === 'wild') {
        // Wild: any empty non-free cell
        Board.cells
          .filter(c => !c.isFree && c.token === null)
          .forEach(c => moves.push({ cardIndex, cellId: c.id, type: 'wild' }));

      } else if (card.type === 'sabotage') {
        // Sabotage: any opponent non-chain token
        Board.cells
          .filter(c => c.token !== null && c.token !== playerIndex && !c.inChain && !c.isFree)
          .forEach(c => moves.push({ cardIndex, cellId: c.id, type: 'sabotage' }));

      } else {
        // Normal: matching available cells
        Board.getCellsByCardKey(card.key)
          .filter(c => c.token === null)
          .forEach(c => moves.push({ cardIndex, cellId: c.id, type: 'normal' }));
      }
    });
    return moves;
  },

  _pickRandom(moves) {
    return moves[Math.floor(Math.random() * moves.length)];
  },

  /** Normal: win → block → extend chain → random */
  _pickNormal(moves, gameState, playerIndex) {
    // 1. Winning move
    const winMove = this._findWinningMove(moves, playerIndex);
    if (winMove) return winMove;

    // 2. Block opponent win
    const blockMove = this._findBlockMove(moves, gameState, playerIndex);
    if (blockMove) return blockMove;

    // 3. Highest scoring move
    return this._pickByScore(moves, gameState, playerIndex);
  },

  /** Hard: same as normal but also considers forks and sabotage priority */
  _pickHard(moves, gameState, playerIndex) {
    // 1. Winning move
    const winMove = this._findWinningMove(moves, playerIndex);
    if (winMove) return winMove;

    // 2. Block any opponent who is 4-in-a-row
    const blockMove = this._findBlockMove(moves, gameState, playerIndex, 4);
    if (blockMove) return blockMove;

    // 3. Best scored move (includes fork detection)
    return this._pickByScore(moves, gameState, playerIndex, true);
  },

  /** Simulate placing each normal/wild move and check if it wins */
  _findWinningMove(moves, playerIndex) {
    for (const move of moves) {
      if (move.type === 'sabotage') continue;
      // Simulate
      const cell = Board.cells[move.cellId];
      cell.token = playerIndex;
      const chain = ChainDetector.check(playerIndex);
      cell.token = null;
      if (chain) return move;
    }
    return null;
  },

  /** Find a move that blocks an opponent from winning next turn */
  _findBlockMove(moves, gameState, playerIndex, depth = 5) {
    for (const opp of gameState.players) {
      if (opp.id === playerIndex) continue;
      // Find cells where placing for opp would create a chain
      const oppWinCells = this._findWinCells(opp.id);
      if (oppWinCells.length === 0) continue;

      // Can we sabotage something threatening?
      for (const move of moves) {
        if (move.type === 'sabotage' && oppWinCells.includes(move.cellId)) return move;
      }
      // Can we place on a winning cell?
      for (const move of moves) {
        if (move.type !== 'sabotage' && oppWinCells.includes(move.cellId)) return move;
      }
    }
    return null;
  },

  /** Find board cells where placing an opp token would create a chain */
  _findWinCells(oppIndex) {
    const winCells = [];
    Board.cells.forEach(c => {
      if (c.token !== null || c.isFree) return;
      c.token = oppIndex;
      const chain = ChainDetector.check(oppIndex);
      c.token = null;
      if (chain) winCells.push(c.id);
    });
    return winCells;
  },

  /** Score each move and pick the best */
  _pickByScore(moves, gameState, playerIndex, forkDetect = false) {
    let best = null, bestScore = -Infinity;
    // Limit evaluation to avoid slowdown
    const sample = moves.length > 40 ? shuffle([...moves]).slice(0, 40) : moves;

    for (const move of sample) {
      const score = this._scoreMove(move, gameState, playerIndex, forkDetect);
      if (score > bestScore) { bestScore = score; best = move; }
    }
    return best || this._pickRandom(moves);
  },

  _scoreMove(move, gameState, playerIndex, forkDetect) {
    if (move.type === 'sabotage') {
      // Score sabotage by how long the opponent chain would be disrupted
      const cell = Board.cells[move.cellId];
      const oppIdx = cell.token;
      // Count longest line through this cell for the opponent
      return 5 + this._longestLineThrough(move.cellId, oppIdx);
    }

    // Simulate placement
    const cell = Board.cells[move.cellId];
    cell.token = playerIndex;
    let score = 0;

    // How many lines of length 1..4 does this extend?
    score += this._countPotentialChains(playerIndex) * 3;

    // Fork bonus (contributes to 2+ potential lines)
    if (forkDetect) {
      score += this._forkScore(move.cellId, playerIndex) * 5;
    }

    // Board control: center cells are more valuable
    const r = Math.floor(move.cellId / BOARD_COLS);
    const c = move.cellId % BOARD_COLS;
    const center = Math.abs(r - 4.5) + Math.abs(c - 4.5);
    score += Math.max(0, 6 - center);

    cell.token = null;
    return score;
  },

  /** Count how many potential chains of 2..4 exist for playerIndex */
  _countPotentialChains(playerIndex) {
    let count = 0;
    for (const [dr, dc] of ChainDetector.DIRS) {
      for (let r = 0; r < BOARD_ROWS; r++) {
        for (let c = 0; c < BOARD_COLS; c++) {
          let run = 0;
          for (let i = 0; i < CHAIN_LEN; i++) {
            const rr = r + dr * i, cc = c + dc * i;
            if (rr < 0 || rr >= BOARD_ROWS || cc < 0 || cc >= BOARD_COLS) break;
            const cell = Board.getCell(rr, cc);
            if (!cell) break;
            if (cell.token === playerIndex || cell.isFree) run++;
            else if (cell.token !== null) { run = 0; break; }
          }
          if (run >= 2) count += run;
        }
      }
    }
    return count;
  },

  /** Bonus if this cell appears in multiple independent winning lines */
  _forkScore(cellId, playerIndex) {
    let lines = 0;
    const r = Math.floor(cellId / BOARD_COLS);
    const c = cellId % BOARD_COLS;
    for (const [dr, dc] of ChainDetector.DIRS) {
      // Count how many tokens in this line
      let run = 0, blocked = false;
      for (let i = -(CHAIN_LEN - 1); i <= 0; i++) {
        let lineCount = 0;
        for (let j = 0; j < CHAIN_LEN; j++) {
          const rr = r + dr * (i + j), cc = c + dc * (i + j);
          if (rr < 0 || rr >= BOARD_ROWS || cc < 0 || cc >= BOARD_COLS) { lineCount = -1; break; }
          const cell = Board.getCell(rr, cc);
          if (!cell) { lineCount = -1; break; }
          if (cell.token === playerIndex || cell.isFree) lineCount++;
          else if (cell.token !== null) { lineCount = -1; break; }
        }
        if (lineCount >= 2) { run = Math.max(run, lineCount); }
      }
      if (run >= 2) lines++;
    }
    return lines;
  },

  _longestLineThrough(cellId, playerIndex) {
    const r = Math.floor(cellId / BOARD_COLS);
    const c = cellId % BOARD_COLS;
    let max = 0;
    for (const [dr, dc] of ChainDetector.DIRS) {
      let len = 1;
      for (const sign of [-1, 1]) {
        let rr = r + dr * sign, cc = c + dc * sign;
        while (rr >= 0 && rr < BOARD_ROWS && cc >= 0 && cc < BOARD_COLS) {
          const cell = Board.getCell(rr, cc);
          if (!cell || (cell.token !== playerIndex && !cell.isFree)) break;
          len++; rr += dr * sign; cc += dc * sign;
        }
      }
      max = Math.max(max, len);
    }
    return max;
  }
};

/* ═══════════════════════════════════════════════════════════
   15. WIN SCREEN & CONFETTI
═══════════════════════════════════════════════════════════ */
const WinScreen = {
  _confettiInterval: null,

  show(player, chainCells) {
    SoundManager.play('win');
    GameState.clearSave();

    document.getElementById('win-title').textContent = `${player.name.toUpperCase()} WINS!`;
    document.getElementById('win-subtitle').textContent = `5 in a Row — Chain Complete!`;

    // Chain preview — show the actual card labels (rank + suit) from the board
    const preview = document.getElementById('win-chain-preview');
    preview.innerHTML = '';
    chainCells.forEach(id => {
      const cell = Board.cells[id];
      const el = document.createElement('div');
      el.className = 'win-cell';
      el.style.background = player.color;
      if (cell.isFree) {
        el.textContent = '★';
      } else {
        const { rank, symbol } = cardLabel(cell.cardKey);
        el.innerHTML = `<span style="font-size:0.7em;font-weight:900;line-height:1">${rank}</span><span style="font-size:0.9em;line-height:1">${symbol}</span>`;
      }
      preview.appendChild(el);
    });

    ScreenManager.show('win');
    this._startConfetti(player.color);
  },

  _startConfetti(color) {
    const canvas = document.getElementById('confetti-canvas');
    const ctx    = canvas.getContext('2d');
    canvas.width  = window.innerWidth;
    canvas.height = window.innerHeight;

    const particles = Array.from({ length: 120 }, () => ({
      x:   Math.random() * canvas.width,
      y:   Math.random() * -canvas.height,
      vx:  (Math.random() - 0.5) * 3,
      vy:  2 + Math.random() * 3,
      w:   6 + Math.random() * 8,
      h:   8 + Math.random() * 10,
      rot: Math.random() * Math.PI * 2,
      rv:  (Math.random() - 0.5) * 0.15,
      hue: Math.random() * 360
    }));

    if (this._confettiInterval) clearInterval(this._confettiInterval);

    let ticks = 0;
    const animate = () => {
      if (ticks++ > 300) { clearInterval(this._confettiInterval); ctx.clearRect(0,0,canvas.width,canvas.height); return; }
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      particles.forEach(p => {
        p.x  += p.vx; p.y  += p.vy; p.rot += p.rv;
        if (p.y > canvas.height) { p.y = -20; p.x = Math.random() * canvas.width; }
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = `hsl(${p.hue},80%,60%)`;
        ctx.fillRect(-p.w/2, -p.h/2, p.w, p.h);
        ctx.restore();
      });
    };
    this._confettiInterval = setInterval(animate, 16);
  }
};

/* ═══════════════════════════════════════════════════════════
   16. PEER MANAGER — WebRTC online multiplayer via PeerJS
   ─────────────────────────────────────────────────────────
   Architecture:
   • HOST: creates a Peer with a short room code as peer ID.
     Up to 4 players (host + 3 guests). Initialises GameState,
     broadcasts full state on every turn.
   • GUESTs: connect to host peer ID. Each guest sends their
     name + chosen colorIndex in the lobby, then sends moves.
   Messages are JSON strings with a { type, payload } envelope.
═══════════════════════════════════════════════════════════ */
const PeerManager = {
  _peer:       null,    // local Peer instance
  _conns:      [],      // array of DataConnections (host side, up to 3)
  _conn:       null,    // single DataConnection (guest side → host)
  _isHost:     false,
  _roomCode:   null,
  _myIndex:    0,       // which player slot am I? (0 = host, 1-3 = guests)
  // Lobby state (host only): array of { name, colorIndex, conn|null }
  _lobbySlots: [],
  // Guest lobby state: chosen colorIndex, last known lobby snapshot
  _guestColorIndex: 1,
  _lastLobby:  [],     // most recent lobby snapshot received from host

  // ── Generate a 6-char alphanumeric room code ──────────────
  _genCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
    return code;
  },

  // ═════════════════════════════════════════════════════════
  //  HOST SIDE
  // ═════════════════════════════════════════════════════════

  hostGame() {
    ScreenManager.show('online-host');
    const hostStatus  = document.getElementById('host-status');
    const codeBox     = document.getElementById('room-code-box');
    const codeDisplay = document.getElementById('room-code-display');
    const startBtn    = document.getElementById('btn-host-start');
    const selfSetup   = document.getElementById('host-self-setup');
    const playersLbl  = document.getElementById('host-players-label');
    const playersList = document.getElementById('host-players-list');

    hostStatus.style.display  = 'flex';
    codeBox.style.display     = 'none';
    selfSetup.style.display   = 'none';
    playersLbl.style.display  = 'none';
    playersList.innerHTML     = '';
    startBtn.disabled         = true;

    // Destroy previous peer if any
    if (this._peer) { try { this._peer.destroy(); } catch {} }
    this._peer      = null;
    this._conns     = [];
    this._conn      = null;
    this._isHost    = true;
    this._myIndex   = 0;
    this._lobbySlots = [];

    const code = this._genCode();
    this._roomCode = code;

    let peer;
    try { peer = new Peer('seq-' + code); }
    catch (e) {
      hostStatus.querySelector('span').textContent = 'PeerJS not available. Check your connection.';
      return;
    }
    this._peer = peer;

    peer.on('open', () => {
      hostStatus.style.display = 'none';
      codeBox.style.display    = 'block';
      codeDisplay.textContent  = code;
      selfSetup.style.display  = 'block';

      // Pre-fill host name from settings
      const nameInput = document.getElementById('host-name-input');
      nameInput.value = Settings.get('playerName') || '';
      nameInput.placeholder = Settings.get('playerName') || 'Your name';

      // Seed host slot
      this._lobbySlots = [{ name: nameInput.value.trim() || nameInput.placeholder, colorIndex: 0, conn: null }];

      // Build host color swatches
      this._buildHostSwatches();

      // Update name live
      nameInput.addEventListener('input', () => {
        this._lobbySlots[0].name = nameInput.value.trim() || nameInput.placeholder;
        this._broadcastLobby();
      });
    });

    peer.on('connection', conn => {
      // Max 4 players (host + 3 guests)
      if (this._conns.length >= 3) { conn.close(); return; }
      this._conns.push(conn);
      const slotIndex = this._conns.length; // 1, 2, or 3

      conn.on('open', () => {
        // Tell guest their assigned slot and current lobby state
        this._lobbySlots[slotIndex] = { name: `Player ${slotIndex + 1}`, colorIndex: slotIndex, conn };
        conn.send(JSON.stringify({ type: 'hello', payload: { slotIndex, lobby: this._lobbySnapshot() } }));
        conn.on('data', raw => this._onHostReceive(raw, slotIndex));
        this._refreshHostPlayersList();
        this._broadcastLobby();
      });

      conn.on('close',  () => this._onGuestDisconnect(slotIndex, conn));
      conn.on('error',  () => this._onGuestDisconnect(slotIndex, conn));
    });

    peer.on('error', err => {
      hostStatus.style.display = 'flex';
      hostStatus.querySelector('span').textContent =
        err.type === 'unavailable-id' ? 'Room code taken — try again.' : 'Connection error: ' + err.type;
      codeBox.style.display = 'none';
    });
  },

  // Build / refresh host's own color swatches
  _buildHostSwatches() {
    const container = document.getElementById('host-color-swatches');
    container.innerHTML = '';
    PLAYER_COLORS.forEach((color, ci) => {
      const sw = document.createElement('div');
      sw.className = 'color-swatch';
      sw.style.background = color;
      sw.title = PLAYER_COLOR_NAMES[ci];
      sw.dataset.ci = ci;
      sw.addEventListener('click', () => {
        if (sw.classList.contains('taken')) return;
        this._lobbySlots[0].colorIndex = ci;
        this._broadcastLobby();
        this._refreshHostSwatches();
      });
      container.appendChild(sw);
    });
    this._refreshHostSwatches();
  },

  _refreshHostSwatches() {
    const taken = new Set(this._lobbySlots.map(s => s.colorIndex));
    document.querySelectorAll('#host-color-swatches .color-swatch').forEach(sw => {
      const ci = parseInt(sw.dataset.ci, 10);
      sw.classList.toggle('selected', ci === this._lobbySlots[0].colorIndex);
      sw.classList.toggle('taken', ci !== this._lobbySlots[0].colorIndex && taken.has(ci));
    });
  },

  _refreshHostPlayersList() {
    const list  = document.getElementById('host-players-list');
    const label = document.getElementById('host-players-label');
    const guests = this._lobbySlots.slice(1).filter(Boolean);
    if (guests.length === 0) {
      list.innerHTML  = '';
      label.style.display = 'none';
      document.getElementById('btn-host-start').disabled = true;
      return;
    }
    label.style.display = 'block';
    list.innerHTML = guests.map(s =>
      `<div class="online-player-row">
        <span class="online-player-dot" style="background:${PLAYER_COLORS[s.colorIndex]}"></span>
        <span>${s.name}</span>
      </div>`
    ).join('');
    document.getElementById('btn-host-start').disabled = false;
  },

  // Snapshot of lobby for broadcasting
  _lobbySnapshot() {
    return this._lobbySlots.filter(Boolean).map(s => ({
      name: s.name, colorIndex: s.colorIndex
    }));
  },

  // Broadcast updated lobby state to all guests
  _broadcastLobby() {
    const snap = this._lobbySnapshot();
    this._conns.forEach((conn, i) => {
      if (conn && conn.open) {
        conn.send(JSON.stringify({ type: 'lobby', payload: { lobby: snap, yourSlot: i + 1 } }));
      }
    });
    this._refreshHostSwatches();
    this._refreshHostPlayersList();
  },

  // ── HOST: receive messages from a guest ───────────────────
  _onHostReceive(raw, slotIndex) {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }

    if (msg.type === 'profile') {
      // Guest updated their name or color
      const { name, colorIndex } = msg.payload;
      // Validate color isn't taken by another slot
      const taken = new Set(
        this._lobbySlots.filter((s, i) => s && i !== slotIndex).map(s => s.colorIndex)
      );
      const finalColor = taken.has(colorIndex) ? this._lobbySlots[slotIndex].colorIndex : colorIndex;
      this._lobbySlots[slotIndex] = {
        ...this._lobbySlots[slotIndex],
        name: name || `Player ${slotIndex + 1}`,
        colorIndex: finalColor
      };
      this._broadcastLobby();
    }

    if (msg.type === 'move') {
      const { cardIndex, cellId, discard, fromSlot } = msg.payload;
      if (discard) {
        TurnEngine.onDiscardUnplayable();
      } else {
        TurnEngine.onCardSelect(cardIndex);
        setTimeout(() => TurnEngine.onCellClick(cellId), 80);
      }
    }
  },

  // ── HOST: start game from lobby ───────────────────────────
  startOnlineGame() {
    const players = this._lobbySlots.filter(Boolean).map((s, i) => ({
      name:       s.name,
      isAI:       false,
      colorIndex: s.colorIndex
    }));

    GameState.init({ players });
    GameState._isOnline = true;

    // Tell all guests to start
    const stateData = this._buildStateMsg();
    this._conns.forEach((conn, i) => {
      if (conn && conn.open) {
        conn.send(JSON.stringify({ type: 'start', payload: { ...stateData, yourSlot: i + 1 } }));
      }
    });

    ModeSelect._launchGame(true);
    this._hookTurnBroadcast();
    // Show "Back to Lobby" on win screen for online
    document.getElementById('btn-play-again').style.display = 'none';
    document.getElementById('btn-win-lobby').style.display  = 'inline-flex';
  },

  // ── HOST: broadcast full state after each turn ────────────
  _hookTurnBroadcast() {
    const origEndTurn = TurnEngine._endTurn.bind(TurnEngine);
    TurnEngine._endTurn = () => {
      origEndTurn();
      const snap = this._buildStateMsg();
      this._conns.forEach((conn, i) => {
        if (conn && conn.open) {
          conn.send(JSON.stringify({ type: 'state', payload: { ...snap, yourSlot: i + 1 } }));
        }
      });
      // Show/hide waiting overlay based on whose turn it is
      const cp = GameState.getCurrentPlayer();
      if (cp && cp.id > 0) {
        document.getElementById('waiting-overlay').style.display = 'flex';
        document.getElementById('waiting-text').textContent = `Waiting for ${cp.name}…`;
      } else {
        document.getElementById('waiting-overlay').style.display = 'none';
      }
    };
  },

  // ── Build serialisable state snapshot ─────────────────────
  _buildStateMsg() {
    return {
      board:   Board.serialize(),
      players: GameState.players.map(p => ({
        id: p.id, name: p.name, isAI: p.isAI, colorIndex: p.colorIndex,
        hand: p.hand, hasWon: p.hasWon, chainCells: p.chainCells
      })),
      current: GameState.currentPlayerIndex,
      turn:    GameState.turn,
      status:  GameState.status
    };
  },

  // ── HOST: return all guests to lobby ──────────────────────
  returnToLobby() {
    // Tell guests to go back to join screen / lobby
    this._conns.forEach(conn => {
      if (conn && conn.open) conn.send(JSON.stringify({ type: 'return-lobby', payload: {} }));
    });
    // Host goes back to their lobby screen
    WinScreen._confettiInterval && clearInterval(WinScreen._confettiInterval);
    document.getElementById('btn-play-again').style.display = '';
    document.getElementById('btn-win-lobby').style.display  = 'none';
    // Re-open the host lobby (re-use existing peer + connections)
    this._reopenHostLobby();
  },

  _reopenHostLobby() {
    ScreenManager.show('online-host');
    const selfSetup  = document.getElementById('host-self-setup');
    const codeBox    = document.getElementById('room-code-box');
    selfSetup.style.display = 'block';
    codeBox.style.display   = 'block';
    document.getElementById('host-status').style.display = 'none';
    // Restore host swatches and player list
    this._buildHostSwatches();
    this._refreshHostPlayersList();
    // Re-enable start button if guests are connected
    const hasGuests = this._lobbySlots.slice(1).some(Boolean);
    document.getElementById('btn-host-start').disabled = !hasGuests;
  },

  // ═════════════════════════════════════════════════════════
  //  GUEST SIDE
  // ═════════════════════════════════════════════════════════

  joinGame(code) {
    const joinStatus = document.getElementById('join-status');
    const joinText   = document.getElementById('join-status-text');
    joinStatus.style.display = 'flex';
    joinText.textContent     = 'Connecting…';

    if (this._peer) { try { this._peer.destroy(); } catch {} }
    this._isHost  = false;
    this._myIndex = 1;
    this._roomCode = code.toUpperCase().trim();

    let peer;
    try { peer = new Peer(); }
    catch (e) { joinText.textContent = 'PeerJS not available.'; return; }
    this._peer = peer;

    peer.on('open', () => {
      joinText.textContent = 'Reaching host…';
      const conn = peer.connect('seq-' + this._roomCode, { reliable: true });
      this._conn = conn;

      const timeout = setTimeout(() => {
        joinText.textContent = 'Could not reach host. Check the code.';
        joinStatus.className = 'online-status toast-error';
      }, 8000);

      conn.on('open', () => {
        clearTimeout(timeout);
        joinText.textContent = 'Connected!';
        conn.on('data', raw => this._onGuestReceive(raw));
      });

      conn.on('close',  () => this._onHostDisconnect());
      conn.on('error',  () => { joinText.textContent = 'Connection error.'; });
    });

    peer.on('error', err => { joinText.textContent = 'Error: ' + err.type; });
  },

  // ── GUEST: send profile update to host ────────────────────
  _guestSendProfile() {
    const nameInput = document.getElementById('guest-name-input');
    const name = nameInput.value.trim() || nameInput.placeholder;
    this._send({ type: 'profile', payload: { name, colorIndex: this._guestColorIndex } });
  },

  // ── GUEST: receive messages from host ─────────────────────
  _onGuestReceive(raw) {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }

    if (msg.type === 'hello') {
      // Server acknowledged — show lobby step
      this._myIndex = msg.payload.slotIndex;
      this._guestColorIndex = msg.payload.slotIndex; // default to assigned slot color
      this._showGuestLobby(msg.payload.lobby);
      // Send initial profile
      this._guestSendProfile();
    }

    if (msg.type === 'lobby') {
      // Host broadcast lobby update
      this._updateGuestLobbyView(msg.payload.lobby, msg.payload.yourSlot);
    }

    if (msg.type === 'start') {
      this._applyStateAndLaunch(msg.payload, true);
      document.getElementById('btn-play-again').style.display = 'none';
      document.getElementById('btn-win-lobby').style.display  = 'inline-flex';
    }

    if (msg.type === 'state') {
      this._applyStateFromHost(msg.payload);
    }

    if (msg.type === 'return-lobby') {
      // Host ended game — guest goes back to join lobby view
      WinScreen._confettiInterval && clearInterval(WinScreen._confettiInterval);
      document.getElementById('btn-play-again').style.display = '';
      document.getElementById('btn-win-lobby').style.display  = 'none';
      ScreenManager.show('online-join');
      // Re-show lobby step (connection is still alive)
      const lobby = GameState.players.map(p => ({ name: p.name, colorIndex: p.colorIndex }));
      this._showGuestLobby(lobby);
    }
  },

  // Show the guest lobby step (name + color + player list)
  _showGuestLobby(lobby) {
    document.getElementById('join-step-code').style.display    = 'none';
    document.getElementById('join-step-lobby').style.display   = 'block';
    document.getElementById('join-waiting-status').style.display = 'none';
    document.getElementById('btn-join-connect').style.display  = 'none';
    document.getElementById('btn-join-ready').style.display    = 'inline-flex';
    document.getElementById('btn-join-ready').disabled         = false;

    // Pre-fill name
    const nameInput = document.getElementById('guest-name-input');
    nameInput.value       = Settings.get('playerName') || '';
    nameInput.placeholder = `Player ${this._myIndex + 1}`;

    // Build guest color swatches
    this._buildGuestSwatches(lobby);
    this._updateGuestLobbyView(lobby, this._myIndex);

    // Name change → send profile
    nameInput.oninput = () => this._guestSendProfile();
  },

  _buildGuestSwatches(lobby) {
    const container = document.getElementById('guest-color-swatches');
    container.innerHTML = '';
    PLAYER_COLORS.forEach((color, ci) => {
      const sw = document.createElement('div');
      sw.className = 'color-swatch';
      sw.style.background = color;
      sw.title = PLAYER_COLOR_NAMES[ci];
      sw.dataset.ci = ci;
      sw.addEventListener('click', () => {
        if (sw.classList.contains('taken')) return;
        this._guestColorIndex = ci;
        this._guestSendProfile();
        this._refreshGuestSwatches();
      });
      container.appendChild(sw);
    });
    this._refreshGuestSwatches();
  },

  _refreshGuestSwatches() {
    // Use last known lobby to determine taken colors
    const mySlot = this._myIndex;
    const takenByOthers = new Set(
      this._lastLobby.filter((_, i) => i !== mySlot).map(p => p.colorIndex)
    );
    document.querySelectorAll('#guest-color-swatches .color-swatch').forEach(sw => {
      const ci = parseInt(sw.dataset.ci, 10);
      sw.classList.toggle('selected', ci === this._guestColorIndex);
      sw.classList.toggle('taken', ci !== this._guestColorIndex && takenByOthers.has(ci));
    });
  },

  _updateGuestLobbyView(lobby, mySlot) {
    this._lastLobby = lobby; // cache for swatch refresh
    const list = document.getElementById('guest-players-list');
    if (!list) return;
    list.innerHTML = lobby.map((p, i) =>
      `<div class="online-player-row">
        <span class="online-player-dot" style="background:${PLAYER_COLORS[p.colorIndex]}"></span>
        <span${i === mySlot ? ' class="online-player-you"' : ''}>${p.name}${i === mySlot ? ' (You)' : i === 0 ? ' (Host)' : ''}</span>
      </div>`
    ).join('');

    // Refresh swatch taken state from lobby
    const takenByOthers = new Set(lobby.filter((_, i) => i !== mySlot).map(p => p.colorIndex));
    document.querySelectorAll('#guest-color-swatches .color-swatch').forEach(sw => {
      const ci = parseInt(sw.dataset.ci, 10);
      sw.classList.toggle('selected', ci === this._guestColorIndex);
      sw.classList.toggle('taken', ci !== this._guestColorIndex && takenByOthers.has(ci));
    });

    const waitingEl = document.getElementById('join-waiting-status');
    if (waitingEl) waitingEl.style.display = 'flex';
  },

  // ── GUEST: apply full state from host & launch ────────────
  _applyStateAndLaunch(data, firstLaunch) {
    Board.deserialize(data.board);
    Deck.reset();
    GameState._lastConfig = {
      players: data.players.map(p => ({ name: p.name, isAI: false, colorIndex: p.colorIndex }))
    };
    GameState.currentPlayerIndex = data.current;
    GameState.turn               = data.turn;
    GameState.status             = data.status;
    GameState._isOnline          = true;
    this._myIndex                = data.yourSlot ?? this._myIndex;
    GameState.players = data.players.map((p, i) => {
      const ci = p.colorIndex ?? i;
      return {
        id: p.id, name: p.name, isAI: false, colorIndex: ci,
        color:    PLAYER_COLORS[ci],
        cssClass: PLAYER_CSS[ci],
        symbol:   PLAYER_SYMBOLS[i],
        hand:     p.hand,
        hasWon:   p.hasWon,
        chainCells: p.chainCells
      };
    });

    if (firstLaunch) {
      ModeSelect._launchGame(true);
      this._updateGuestTurnLock();
    }
  },

  // ── GUEST: apply incremental state update ─────────────────
  _applyStateFromHost(data) {
    document.getElementById('waiting-overlay').style.display = 'none';
    this._applyStateAndLaunch(data, false);
    BoardRenderer.render(Board, cellId => TurnEngine.onCellClick(cellId));
    InfoPanel.render(GameState);
    this._updateGuestTurnLock();
  },

  // ── GUEST: lock/unlock input based on whose turn it is ────
  _updateGuestTurnLock() {
    const myIndex  = this._myIndex;
    const isMyTurn = GameState.currentPlayerIndex === myIndex;
    const cp       = GameState.players[myIndex];
    if (!cp) return;

    if (isMyTurn) {
      document.getElementById('waiting-overlay').style.display = 'none';
      HandRenderer.render(
        cp,
        idx => this._guestSendMove(idx),
        ()  => this._guestSendDiscard(),
        false
      );
    } else {
      const activeName = GameState.getCurrentPlayer()?.name || 'opponent';
      document.getElementById('waiting-overlay').style.display = 'flex';
      document.getElementById('waiting-text').textContent = `Waiting for ${activeName}…`;
      HandRenderer.render(cp, () => {}, () => {}, true);
    }
  },

  // ── GUEST: send move to host ──────────────────────────────
  _guestSendMove(cardIndex) {
    TurnEngine.onCardSelect(cardIndex);
    BoardRenderer._clickCb = (cellId) => {
      this._send({ type: 'move', payload: { cardIndex, cellId, fromSlot: this._myIndex } });
      BoardRenderer._clickCb = cellId2 => TurnEngine.onCellClick(cellId2);
      document.getElementById('waiting-overlay').style.display = 'flex';
      document.getElementById('waiting-text').textContent = 'Waiting for host to process…';
    };
  },

  _guestSendDiscard() {
    this._send({ type: 'move', payload: { discard: true, fromSlot: this._myIndex } });
    document.getElementById('waiting-overlay').style.display = 'flex';
    document.getElementById('waiting-text').textContent = 'Waiting for host to process…';
  },

  // ── Helpers ───────────────────────────────────────────────
  _send(obj) {
    if (this._conn) this._conn.send(JSON.stringify(obj));
  },

  _onGuestDisconnect(slotIndex, conn) {
    this._conns = this._conns.filter(c => c !== conn);
    const slotName = this._lobbySlots[slotIndex]?.name || 'A player';
    if (this._lobbySlots[slotIndex]) delete this._lobbySlots[slotIndex];
    showToast(`${slotName} disconnected`, 'error');
    this._refreshHostPlayersList();
    this._broadcastLobby();
  },

  _onHostDisconnect() {
    showToast('Host disconnected', 'error');
    document.getElementById('waiting-overlay').style.display = 'none';
  },

  destroy() {
    if (this._peer) { try { this._peer.destroy(); } catch {} this._peer = null; }
    this._conns  = [];
    this._conn   = null;
    this._isHost = false;
  }
};

/* ═══════════════════════════════════════════════════════════
   17. MODE SELECT
═══════════════════════════════════════════════════════════ */
const ModeSelect = {
  _mode:        'single',
  _playerCount: 0,
  // Stores { name, colorIndex } for each player slot, set from lobby rows
  _lobbyConfig: [],

  show() {
    this._mode        = 'single';
    this._playerCount = 0;
    this._lobbyConfig = [];
    document.getElementById('btn-start-game').disabled = true;
    document.querySelectorAll('.mode-tab').forEach(t => {
      t.classList.toggle('active', t.dataset.mode === 'single');
    });
    this._renderOptions('single');
    ScreenManager.show('mode');
  },

  _renderOptions(mode) {
    const container = document.getElementById('mode-options');
    container.innerHTML = '';
    this._lobbyConfig = [];

    if (mode === 'online') {
      // Online multiplayer — show Create Room / Join Room buttons
      document.getElementById('btn-start-game').disabled = true;
      const grid = document.createElement('div');
      grid.className = 'mode-option-grid';
      container.appendChild(grid);

      const createBtn = document.createElement('button');
      createBtn.className = 'mode-option-btn';
      createBtn.innerHTML = `<span class="opt-icon">🏠</span><span class="opt-label">Create Room</span><span class="opt-desc">Host a game & invite friend</span>`;
      createBtn.addEventListener('click', () => PeerManager.hostGame());
      grid.appendChild(createBtn);

      const joinBtn = document.createElement('button');
      joinBtn.className = 'mode-option-btn';
      joinBtn.innerHTML = `<span class="opt-icon">🔗</span><span class="opt-label">Join Room</span><span class="opt-desc">Enter a room code</span>`;
      joinBtn.addEventListener('click', () => ScreenManager.show('online-join'));
      grid.appendChild(joinBtn);
      return;
    }

    const grid = document.createElement('div');
    grid.className = 'mode-option-grid';
    container.appendChild(grid);

    const opts = mode === 'single'
      ? [
          { count: 2, label: 'vs 1 AI',   desc: 'You vs 1 opponent',  icon: '🤖' },
          { count: 3, label: 'vs 2 AI',   desc: 'You vs 2 opponents', icon: '🤖🤖' },
          { count: 4, label: 'vs 3 AI',   desc: 'You vs 3 opponents', icon: '🤖🤖🤖' }
        ]
      : [
          { count: 2, label: '2 Players', desc: 'Player 1 vs Player 2',  icon: '👤👤' },
          { count: 3, label: '3 Players', desc: '3 players take turns',  icon: '👤👤👤' },
          { count: 4, label: '4 Players', desc: '4 players take turns',  icon: '👥👥' }
        ];

    opts.forEach(opt => {
      const btn = document.createElement('button');
      btn.className = 'mode-option-btn';
      btn.innerHTML = `<span class="opt-icon">${opt.icon}</span><span class="opt-label">${opt.label}</span><span class="opt-desc">${opt.desc}</span>`;
      btn.addEventListener('click', () => {
        container.querySelectorAll('.mode-option-btn').forEach(b => b.classList.remove('selected'));
        btn.classList.add('selected');
        this._playerCount = opt.count;
        document.getElementById('btn-start-game').disabled = false;
        this._renderLobbySetup(mode, opt.count, container);
      });
      grid.appendChild(btn);
    });
  },

  // ── Render name + color-picker rows after a player count is chosen ──
  _renderLobbySetup(mode, count, container) {
    // Remove existing lobby section if any
    const old = container.querySelector('.lobby-setup');
    if (old) old.remove();

    this._lobbyConfig = Array.from({ length: count }, (_, i) => ({
      name: '',
      colorIndex: i
    }));

    const setup = document.createElement('div');
    setup.className = 'lobby-setup';

    for (let i = 0; i < count; i++) {
      const isAI = (mode === 'single' && i > 0);
      const row  = document.createElement('div');
      row.className = 'lobby-player-row';

      // Slot label
      const lbl = document.createElement('span');
      lbl.className = 'lobby-player-num';
      lbl.textContent = isAI ? `AI ${i}` : `Player ${i + 1}`;
      row.appendChild(lbl);

      if (!isAI) {
        // Name input
        const input = document.createElement('input');
        input.type        = 'text';
        input.className   = 'lobby-name-input';
        input.placeholder = (i === 0 && mode === 'single')
          ? (Settings.get('playerName') || 'Player 1')
          : `Player ${i + 1}`;
        input.maxLength   = 16;
        input.value       = (i === 0) ? (Settings.get('playerName') || '') : '';
        const idx = i;
        input.addEventListener('input', () => {
          this._lobbyConfig[idx].name = input.value.trim();
        });
        // Initialise default name
        this._lobbyConfig[i].name = input.value.trim();
        row.appendChild(input);
      } else {
        // AI label placeholder
        const aiSpan = document.createElement('span');
        aiSpan.className = 'lobby-ai-badge';
        aiSpan.textContent = '🤖 AI';
        row.appendChild(aiSpan);
      }

      // Color swatches
      const swatches = document.createElement('div');
      swatches.className = 'color-swatches';
      PLAYER_COLORS.forEach((color, ci) => {
        const sw = document.createElement('div');
        sw.className  = `color-swatch`;
        sw.style.background = color;
        sw.title      = PLAYER_COLOR_NAMES[ci];
        sw.dataset.ci = ci;
        if (ci === i) sw.classList.add('selected');
        const slotIdx = i;
        sw.addEventListener('click', () => {
          if (sw.classList.contains('taken')) return;
          this._lobbyConfig[slotIdx].colorIndex = ci;
          this._refreshSwatches(setup);
        });
        swatches.appendChild(sw);
      });
      row.appendChild(swatches);
      setup.appendChild(row);
    }

    this._refreshSwatches(setup);
    container.appendChild(setup);
  },

  // ── Refresh taken/selected state on all swatch elements ──
  _refreshSwatches(setup) {
    const takenSet = new Set(this._lobbyConfig.map(c => c.colorIndex));
    const rows = setup.querySelectorAll('.lobby-player-row');
    rows.forEach((row, i) => {
      const cfg = this._lobbyConfig[i];
      row.querySelectorAll('.color-swatch').forEach(sw => {
        const ci = parseInt(sw.dataset.ci, 10);
        const isMine  = (ci === cfg.colorIndex);
        const isOther = !isMine && takenSet.has(ci);
        sw.classList.toggle('selected', isMine);
        sw.classList.toggle('taken', isOther);
      });
    });
  },

  startGame() {
    const mode  = this._mode;
    const count = this._playerCount;
    if (count < 2) return;

    const players = [];
    for (let i = 0; i < count; i++) {
      const isAI      = (mode === 'single' && i > 0);
      const cfg       = this._lobbyConfig[i] || {};
      const colorIndex = (cfg.colorIndex !== undefined) ? cfg.colorIndex : i;
      let name;
      if (isAI) {
        name = `AI ${i}`;
      } else {
        name = cfg.name || '';
        if (!name) {
          // fall back to placeholder text
          name = (i === 0) ? (Settings.get('playerName') || `Player 1`) : `Player ${i + 1}`;
        }
      }
      players.push({ name, isAI, colorIndex });
    }

    GameState.init({ players });
    this._launchGame();
  },

  _launchGame(isOnline = false) {
    ScreenManager.show('game');
    BoardRenderer.render(Board, cellId => TurnEngine.onCellClick(cellId));
    TurnEngine.startTurn();
    InfoPanel.render(GameState);
    // Show online badge if relevant
    document.getElementById('online-badge').style.display = isOnline ? 'inline' : 'none';
    document.getElementById('panel-online-info').style.display = isOnline ? 'block' : 'none';
    // Show resume check
    document.getElementById('menu-resume').style.display = GameState.hasSave() ? 'block' : 'none';
  }
};

/* ═══════════════════════════════════════════════════════════
   TOAST HELPER
═══════════════════════════════════════════════════════════ */
function showToast(msg, type = 'info') {
  const container = document.getElementById('toast-container');
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  el.textContent = msg;
  container.appendChild(el);
  setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity 0.3s'; }, 2000);
  setTimeout(() => el.remove(), 2350);
}

/* ═══════════════════════════════════════════════════════════
   17. CONFIRM DIALOG
═══════════════════════════════════════════════════════════ */
const ConfirmDialog = {
  _cb: null,

  show(text, onYes) {
    document.getElementById('confirm-text').textContent = text;
    document.getElementById('confirm-modal').style.display = 'flex';
    this._cb = onYes;
  },

  close() { document.getElementById('confirm-modal').style.display = 'none'; }
};

/* ═══════════════════════════════════════════════════════════
   SETTINGS UI HELPERS
═══════════════════════════════════════════════════════════ */
function applySettingsToUI() {
  document.getElementById('setting-sound').checked = Settings.get('sound');
  document.getElementById('setting-music').checked = Settings.get('music');
  document.getElementById('setting-animations').checked = Settings.get('animations');
  const diff = Settings.get('aiDifficulty');
  document.querySelectorAll('[name="difficulty"]').forEach(r => {
    r.checked = (r.value === diff);
  });
  document.getElementById('setting-playername').value = Settings.get('playerName') || '';
}

/* ═══════════════════════════════════════════════════════════
   18. BOOT & WIRING
═══════════════════════════════════════════════════════════ */
(function boot() {
  Settings.load();

  // ── Main menu ──
  document.getElementById('btn-play').addEventListener('click', () => ModeSelect.show());
  document.getElementById('btn-rules').addEventListener('click', () => ScreenManager.show('rules'));
  document.getElementById('btn-settings').addEventListener('click', () => {
    applySettingsToUI();
    ScreenManager.show('settings');
  });
  document.getElementById('btn-resume').addEventListener('click', () => {
    const loaded = GameState.load();
    if (loaded) {
      ScreenManager.show('game');
      BoardRenderer.render(Board, cellId => TurnEngine.onCellClick(cellId));
      InfoPanel.render(GameState);
      const currentPlayer = GameState.getCurrentPlayer();
      if (currentPlayer.isAI) {
        TurnEngine.startTurn();
      } else {
        HandRenderer.render(
          currentPlayer,
          idx => TurnEngine.onCardSelect(idx),
          ()  => TurnEngine.onDiscardUnplayable(),
          false
        );
      }
    } else {
      showToast('Could not load saved game', 'error');
    }
  });

  // Resume button visibility
  if (GameState.hasSave()) {
    document.getElementById('menu-resume').style.display = 'block';
  }

  // ── Mode select ──
  document.querySelectorAll('.mode-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.mode-tab').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      ModeSelect._mode = tab.dataset.mode;
      ModeSelect._playerCount = 0;
      document.getElementById('btn-start-game').disabled = true;
      ModeSelect._renderOptions(tab.dataset.mode);
    });
  });
  document.getElementById('btn-mode-back').addEventListener('click', () => ScreenManager.show('menu'));
  document.getElementById('btn-start-game').addEventListener('click', () => ModeSelect.startGame());

  // ── In-game buttons ──
  document.getElementById('btn-new-game').addEventListener('click', () => {
    ConfirmDialog.show('Start a new game? Current progress will be lost.', () => {
      ConfirmDialog.close();
      GameState.clearSave();
      ModeSelect.show();
    });
  });
  document.getElementById('btn-save-game').addEventListener('click', () => {
    const ok = GameState.save();
    showToast(ok ? 'Game saved!' : 'Save failed', ok ? 'success' : 'error');
    document.getElementById('menu-resume').style.display = 'block';
  });
  document.getElementById('btn-toggle-panel').addEventListener('click', () => {
    document.getElementById('info-panel').classList.toggle('open');
  });

  // ── Win screen ──
  document.getElementById('btn-play-again').addEventListener('click', () => {
    WinScreen._confettiInterval && clearInterval(WinScreen._confettiInterval);
    GameState.restart();
    ScreenManager.show('game');
    BoardRenderer.render(Board, cellId => TurnEngine.onCellClick(cellId));
    TurnEngine.startTurn();
    InfoPanel.render(GameState);
  });
  document.getElementById('btn-win-lobby').addEventListener('click', () => {
    PeerManager.returnToLobby();
  });
  document.getElementById('btn-win-menu').addEventListener('click', () => {
    WinScreen._confettiInterval && clearInterval(WinScreen._confettiInterval);
    if (GameState._isOnline) {
      PeerManager.destroy();
      GameState._isOnline = false;
    }
    // Reset win screen buttons
    document.getElementById('btn-play-again').style.display = '';
    document.getElementById('btn-win-lobby').style.display  = 'none';
    ScreenManager.show('menu');
    document.getElementById('menu-resume').style.display = 'none';
  });

  // ── Rules ──
  document.getElementById('btn-rules-back').addEventListener('click', () => ScreenManager.show('menu'));

  // ── Settings ──
  document.getElementById('btn-settings-back').addEventListener('click', () => ScreenManager.show('menu'));
  document.getElementById('setting-sound').addEventListener('change', e => Settings.set('sound', e.target.checked));
  document.getElementById('setting-music').addEventListener('change', e => Settings.set('music', e.target.checked));
  document.getElementById('setting-animations').addEventListener('change', e => Settings.set('animations', e.target.checked));
  document.querySelectorAll('[name="difficulty"]').forEach(r => {
    r.addEventListener('change', e => { if (e.target.checked) Settings.set('aiDifficulty', e.target.value); });
  });
  document.getElementById('setting-playername').addEventListener('input', e => Settings.set('playerName', e.target.value));

  // ── Online — Host lobby ──
  document.getElementById('btn-copy-code').addEventListener('click', () => {
    const code = document.getElementById('room-code-display').textContent;
    navigator.clipboard.writeText(code).then(
      () => showToast('Room code copied!', 'success'),
      () => showToast('Code: ' + code, 'info')
    );
  });
  document.getElementById('btn-host-cancel').addEventListener('click', () => {
    PeerManager.destroy();
    ScreenManager.show('mode');
    ModeSelect._mode = 'online';
    document.querySelectorAll('.mode-tab').forEach(t =>
      t.classList.toggle('active', t.dataset.mode === 'online'));
    ModeSelect._renderOptions('online');
  });
  document.getElementById('btn-host-start').addEventListener('click', () => {
    PeerManager.startOnlineGame();
  });

  // ── Online — Join lobby ──
  document.getElementById('btn-join-cancel').addEventListener('click', () => {
    PeerManager.destroy();
    // Reset join screen to code-entry state
    document.getElementById('join-step-code').style.display    = 'block';
    document.getElementById('join-step-lobby').style.display   = 'none';
    document.getElementById('btn-join-connect').style.display  = 'inline-flex';
    document.getElementById('btn-join-ready').style.display    = 'none';
    document.getElementById('join-status').style.display       = 'none';
    document.getElementById('join-code-input').value           = '';
    ScreenManager.show('mode');
    ModeSelect._mode = 'online';
    document.querySelectorAll('.mode-tab').forEach(t =>
      t.classList.toggle('active', t.dataset.mode === 'online'));
    ModeSelect._renderOptions('online');
  });
  document.getElementById('btn-join-connect').addEventListener('click', () => {
    const code = document.getElementById('join-code-input').value.trim();
    if (code.length < 4) { showToast('Enter a valid room code', 'error'); return; }
    PeerManager.joinGame(code);
  });
  document.getElementById('join-code-input').addEventListener('keydown', e => {
    if (e.key === 'Enter') document.getElementById('btn-join-connect').click();
  });
  // Ready button (guest lobby — profile already sent live, just confirms readiness visually)
  document.getElementById('btn-join-ready').addEventListener('click', () => {
    PeerManager._guestSendProfile();
    showToast('Profile updated — waiting for host to start…', 'info');
  });

  // ── Confirm dialog ──
  document.getElementById('confirm-yes').addEventListener('click', () => {
    if (ConfirmDialog._cb) ConfirmDialog._cb();
  });
  document.getElementById('confirm-no').addEventListener('click', () => ConfirmDialog.close());

  // ── Wake AudioContext on first interaction ──
  document.body.addEventListener('click', () => SoundManager._getCtx(), { once: true });

  // ── Keyboard: Escape to deselect card / close panels ──
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      if (document.getElementById('confirm-modal').style.display !== 'none') {
        ConfirmDialog.close(); return;
      }
      if (TurnEngine._mode !== 'idle') {
        TurnEngine.onCardSelect(null);
        HandRenderer.clearSelection();
      }
    }
  });

})();
