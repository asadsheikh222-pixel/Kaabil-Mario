/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Volume2, VolumeX, Play, RotateCcw, ArrowLeft, ArrowRight, ArrowUp, Activity, Cpu } from 'lucide-react';

// --- Constants ---
const CANVAS_WIDTH = 800;
const CANVAS_HEIGHT = 500;
const GRAVITY = 0.6;
const JUMP_FORCE = -14;
const MOVE_SPEED = 6;
const FRICTION = 0.85;
const COLORS = {
  player: '#00ffff',
  playerGlow: '#00ffff',
  platform: '#8e24aa',
  platformEdge: '#e1bee7',
  ground: '#4a148c',
  enemy: '#ff1744',
  coin: '#ffd600',
  text: '#ffffff',
  bg: ['#04040a', '#100a1f', '#0a0a14'],
};

// --- Types ---
type GameState = 'MENU' | 'PLAYING' | 'GAME_OVER';

// --- Particles ---
class Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;

  constructor(x: number, y: number, color: string) {
    this.x = x;
    this.y = y;
    this.vx = (Math.random() - 0.5) * 8;
    this.vy = (Math.random() - 0.5) * 8;
    this.maxLife = 20 + Math.random() * 20;
    this.life = this.maxLife;
    this.color = color;
    this.size = 2 + Math.random() * 3;
  }

  update() {
    this.x += this.vx;
    this.y += this.vy;
    this.vy += 0.1; // Slight gravity for particles
    this.life--;
  }

  draw(ctx: CanvasRenderingContext2D, scrollX: number) {
    const alpha = this.life / this.maxLife;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = this.color;
    ctx.shadowBlur = 10;
    ctx.shadowColor = this.color;
    ctx.beginPath();
    ctx.arc(this.x - scrollX, this.y, this.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1.0;
    ctx.shadowBlur = 0;
  }
}

class Entity {
  x: number;
  y: number;
  width: number;
  height: number;
  vx: number = 0;
  vy: number = 0;

  constructor(x: number, y: number, width: number, height: number) {
    this.x = x;
    this.y = y;
    this.width = width;
    this.height = height;
  }

  collidesWith(other: Entity) {
    return (
      this.x < other.x + other.width &&
      this.x + this.width > other.x &&
      this.y < other.y + other.height &&
      this.y + this.height > other.y
    );
  }
}

class Player extends Entity {
  onGround: boolean = false;
  
  update() {
    this.vy += GRAVITY;
    this.x += this.vx;
    this.y += this.vy;
    this.vx *= FRICTION;
    
    if (this.x < 0) this.x = 0;
  }

  draw(ctx: CanvasRenderingContext2D, scrollX: number, time: number) {
    ctx.save();
    ctx.translate(-scrollX, 0);
    
    // Stretch/Squash effect based on velocity
    const stretchY = 1 + Math.abs(this.vy) * 0.02;
    const stretchX = 1 - Math.abs(this.vy) * 0.01;
    
    ctx.translate(this.x + this.width / 2, this.y + this.height / 2);
    ctx.scale(stretchX, stretchY);
    ctx.translate(-(this.x + this.width / 2), -(this.y + this.height / 2));

    // Glow effect
    ctx.shadowBlur = 20;
    ctx.shadowColor = COLORS.playerGlow;
    
    // Body
    ctx.fillStyle = COLORS.player;
    ctx.beginPath();
    ctx.roundRect(this.x, this.y, this.width, this.height, 8);
    ctx.fill();
    
    // Eyes
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#0a0a14';
    const blink = Math.sin(time * 0.005) > 0.98 ? 0 : 4;
    const eyeOffset = 6;
    ctx.fillRect(this.x + eyeOffset, this.y + 8, 4, blink);
    ctx.fillRect(this.x + this.width - eyeOffset - 4, this.y + 8, 4, blink);
    
    ctx.restore();
  }
}

class Platform extends Entity {
  color: string;

  constructor(x: number, y: number, width: number, height: number, color = COLORS.platform) {
    super(x, y, width, height);
    this.color = color;
  }

  draw(ctx: CanvasRenderingContext2D, scrollX: number) {
    ctx.save();
    ctx.translate(-scrollX, 0);
    
    // Neon edge
    ctx.strokeStyle = COLORS.platformEdge;
    ctx.lineWidth = 1;
    ctx.shadowBlur = 10;
    ctx.shadowColor = COLORS.platformEdge;
    
    ctx.fillStyle = this.color;
    ctx.beginPath();
    ctx.rect(this.x, this.y, this.width, this.height);
    ctx.fill();
    ctx.stroke();
    
    // Grid pattern on platform
    ctx.strokeStyle = 'rgba(255,255,255,0.05)';
    ctx.lineWidth = 1;
    ctx.shadowBlur = 0;
    for(let i = this.x; i < this.x + this.width; i += 20) {
      ctx.beginPath();
      ctx.moveTo(i, this.y);
      ctx.lineTo(i, this.y + this.height);
      ctx.stroke();
    }
    
    ctx.restore();
  }
}

class Coin extends Entity {
  collected: boolean = false;
  bobOffset: number = Math.random() * Math.PI * 2;

  constructor(x: number, y: number) {
    super(x, y, 24, 24);
  }

  draw(ctx: CanvasRenderingContext2D, scrollX: number, time: number) {
    if (this.collected) return;
    
    const bob = Math.sin(time * 0.005 + this.bobOffset) * 8;
    
    ctx.save();
    ctx.translate(-scrollX, bob);
    
    ctx.shadowBlur = 20;
    ctx.shadowColor = COLORS.coin;
    ctx.fillStyle = COLORS.coin;
    
    ctx.beginPath();
    ctx.arc(this.x + this.width / 2, this.y + this.height / 2, this.width / 2, 0, Math.PI * 2);
    ctx.fill();
    
    // Shine effect
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(this.x + this.width / 2, this.y + this.height / 2, (this.width / 2) * (0.8 + Math.sin(time * 0.01) * 0.1), 0, Math.PI * 2);
    ctx.stroke();
    
    ctx.restore();
  }
}

class Enemy extends Entity {
  startX: number;
  range: number;
  direction: number = 1;
  speed: number = 2;

  constructor(x: number, y: number, range: number) {
    super(x, y, 32, 32);
    this.startX = x;
    this.range = range;
  }

  update() {
    this.x += this.direction * this.speed;
    if (Math.abs(this.x - this.startX) > this.range) {
      this.direction *= -1;
    }
  }

  draw(ctx: CanvasRenderingContext2D, scrollX: number) {
    ctx.save();
    ctx.translate(-scrollX, 0);
    
    ctx.shadowBlur = 15;
    ctx.shadowColor = COLORS.enemy;
    ctx.fillStyle = COLORS.enemy;
    
    ctx.beginPath();
    ctx.roundRect(this.x, this.y, this.width, this.height, 4);
    ctx.fill();
    
    // Core
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(this.x + this.width / 2, this.y + this.height / 2, 4, 0, Math.PI * 2);
    ctx.fill();
    
    ctx.restore();
  }
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [gameState, setGameState] = useState<GameState>('MENU');
  const [score, setScore] = useState(0);
  const [highScore, setHighScore] = useState(() => Number(localStorage.getItem('kaabilMario_highScore') || 0));
  const [isMuted, setIsMuted] = useState(false);
  
  const playerRef = useRef(new Player(100, 300, 32, 32));
  const platformsRef = useRef<Platform[]>([]);
  const coinsRef = useRef<Coin[]>([]);
  const enemiesRef = useRef<Enemy[]>([]);
  const particlesRef = useRef<Particle[]>([]);
  const scrollXRef = useRef(0);
  const screenShakeRef = useRef(0);
  const lastGeneratedXRef = useRef(0);
  const difficultyRef = useRef(1); // Difficulty multiplier (starts at 1)
  const keysRef = useRef<Record<string, boolean>>({});
  const audioCtxRef = useRef<AudioContext | null>(null);

  const initAudio = () => {
    if (!audioCtxRef.current) {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx) audioCtxRef.current = new AudioCtx();
    }
  };

  const playSound = (freq: number, type: OscillatorType, duration: number, volume: number = 0.1) => {
    if (isMuted || !audioCtxRef.current) return;
    try {
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') ctx.resume();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.01, ctx.currentTime + duration);
      gain.gain.setValueAtTime(volume, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + duration);
    } catch (e) { console.error(e); }
  };

  const generateChunk = (startX: number, count: number = 5) => {
    let currentX = startX;
    const diff = difficultyRef.current;

    for (let i = 0; i < count; i++) {
      // Gap size increases with difficulty (max 250)
      const gap = Math.min(100 + Math.random() * 100 * diff, 250);
      currentX += gap;

      // Platform width (decreases slightly with difficulty, min 100)
      const width = Math.max(300 - Math.random() * 50 * diff, 100);
      
      // Platform height (randomize Y within playable range)
      const y = Math.max(150, Math.min(400, 200 + Math.random() * 250));
      
      const isGround = y > 400;
      const color = isGround ? COLORS.ground : COLORS.platform;
      
      platformsRef.current.push(new Platform(currentX, y, width, isGround ? 100 : 24, color));

      // Add Coins
      if (Math.random() > 0.3) {
        const coinY = y - 40 - Math.random() * 40;
        coinsRef.current.push(new Coin(currentX + width / 2 - 12, coinY));
      }

      // Add Enemy on some platforms
      if (Math.random() > 0.6 && width > 150) {
        const enemy = new Enemy(currentX + 20, y - 32, width - 40);
        // Enemies get faster with difficulty
        enemy.speed = Math.min(2 + diff * 0.5, 6);
        enemiesRef.current.push(enemy);
      }

      currentX += width;
    }
    lastGeneratedXRef.current = currentX;
  };

  const resetGame = () => {
    playerRef.current = new Player(100, 300, 32, 32);
    scrollXRef.current = 0;
    particlesRef.current = [];
    screenShakeRef.current = 0;
    difficultyRef.current = 1;
    setScore(0);
    
    // Initial starting area
    platformsRef.current = [
      new Platform(0, 450, 600, 100, COLORS.ground)
    ];
    coinsRef.current = [];
    enemiesRef.current = [];
    
    lastGeneratedXRef.current = 600;
    generateChunk(600, 8); // Pre-generate some chunks

    setGameState('PLAYING');
    initAudio();
  };

  const spawnParticles = (x: number, y: number, color: string, count: number = 8) => {
    for(let i=0; i<count; i++) {
      particlesRef.current.push(new Particle(x, y, color));
    }
  };

  const update = useCallback((time: number) => {
    if (gameState !== 'PLAYING') return;

    const player = playerRef.current;
    if (keysRef.current['ArrowLeft']) player.vx -= MOVE_SPEED * 0.15;
    if (keysRef.current['ArrowRight']) player.vx += MOVE_SPEED * 0.15;
    
    player.update();

    // Procedural generation trigger
    if (player.x > lastGeneratedXRef.current - 2000) {
      generateChunk(lastGeneratedXRef.current, 5);
      // Slowly increase difficulty
      difficultyRef.current += 0.05;
    }

    // Performance Cleanup: Remove off-screen entities (far behind player)
    const cleanupThreshold = player.x - 1000;
    platformsRef.current = platformsRef.current.filter(p => p.x + p.width > cleanupThreshold);
    coinsRef.current = coinsRef.current.filter(c => c.x + c.width > cleanupThreshold);
    enemiesRef.current = enemiesRef.current.filter(e => e.x + e.width > cleanupThreshold);
    particlesRef.current = particlesRef.current.filter(p => p.x + 100 > cleanupThreshold);

    // Platforms
    let landedThisFrame = false;
    platformsRef.current.forEach(p => {
      if (player.collidesWith(p)) {
        if (player.vy > 0 && player.y + player.height - player.vy <= p.y + 10) {
          if (!player.onGround) {
            spawnParticles(player.x + player.width/2, p.y, COLORS.player, 4);
            landedThisFrame = true;
          }
          player.y = p.y - player.height;
          player.vy = 0;
          player.onGround = true;
        } else if (player.vy < 0 && player.y - player.vy >= p.y + p.height - 10) {
          player.y = p.y + p.height;
          player.vy = 0;
        } else {
          if (player.x + player.width/2 < p.x + p.width/2) player.x = p.x - player.width;
          else player.x = p.x + p.width;
          player.vx = 0;
        }
      }
    });
    if (!landedThisFrame && player.onGround && player.vy > 1) player.onGround = false;

    // Coins
    coinsRef.current.forEach(c => {
      if (!c.collected && player.collidesWith(c)) {
        c.collected = true;
        spawnParticles(c.x + c.width/2, c.y + c.height/2, COLORS.coin, 12);
        setScore(prev => {
          const ns = prev + 1;
          if (ns > highScore) {
            setHighScore(ns);
            localStorage.setItem('kaabilMario_highScore', String(ns));
          }
          return ns;
        });
        playSound(800, 'sine', 0.1, 0.2);
        screenShakeRef.current = 5;
      }
    });

    // Enemies
    enemiesRef.current.forEach(e => {
      e.update();
      if (player.collidesWith(e)) {
        setGameState('GAME_OVER');
        playSound(150, 'sawtooth', 0.5);
      }
    });

    // Death plane
    if (player.y > CANVAS_HEIGHT + 100) {
       setGameState('GAME_OVER');
       playSound(150, 'sawtooth', 0.5);
    }

    // Particles
    particlesRef.current = particlesRef.current.filter(p => p.life > 0);
    particlesRef.current.forEach(p => p.update());

    // Shake
    if (screenShakeRef.current > 0) screenShakeRef.current *= 0.9;

    // Camera
    const targetX = player.x - CANVAS_WIDTH / 2 + player.width / 2;
    scrollXRef.current += (targetX - scrollXRef.current) * 0.1;
    if (scrollXRef.current < 0) scrollXRef.current = 0;
  }, [gameState, highScore]);

  const draw = useCallback((time: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Canvas Shake
    ctx.save();
    if (screenShakeRef.current > 0.5) {
      const sx = (Math.random() - 0.5) * screenShakeRef.current;
      const sy = (Math.random() - 0.5) * screenShakeRef.current;
      ctx.translate(sx, sy);
    }

    // BG
    const grad = ctx.createLinearGradient(0, 0, 0, CANVAS_HEIGHT);
    grad.addColorStop(0, COLORS.bg[0]);
    grad.addColorStop(1, COLORS.bg[1]);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    // Grid Floor Perspective
    ctx.strokeStyle = 'rgba(255,255,255,0.03)';
    ctx.lineWidth = 1;
    for(let i=0; i<CANVAS_WIDTH; i+=40) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, CANVAS_HEIGHT);
      ctx.stroke();
    }
    for(let i=0; i<CANVAS_HEIGHT; i+=40) {
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(CANVAS_WIDTH, i);
      ctx.stroke();
    }

    // Elements
    platformsRef.current.forEach(p => p.draw(ctx, scrollXRef.current));
    coinsRef.current.forEach(c => c.draw(ctx, scrollXRef.current, time));
    enemiesRef.current.forEach(e => e.draw(ctx, scrollXRef.current));
    particlesRef.current.forEach(p => p.draw(ctx, scrollXRef.current));
    playerRef.current.draw(ctx, scrollXRef.current, time);

    ctx.restore();
  }, [gameState]);

  useEffect(() => {
    let frameId: number;
    const loop = (time: number) => {
      update(time);
      draw(time);
      frameId = requestAnimationFrame(loop);
    };
    if (gameState === 'PLAYING') frameId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frameId);
  }, [gameState, update, draw]);

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      keysRef.current[e.code] = true;
      if ((e.code === 'Space' || e.code === 'ArrowUp') && playerRef.current.onGround && gameState === 'PLAYING') {
        playerRef.current.vy = JUMP_FORCE;
        playerRef.current.onGround = false;
        playSound(400, 'square', 0.2);
        spawnParticles(playerRef.current.x + playerRef.current.width/2, playerRef.current.y + playerRef.current.height, COLORS.player, 6);
      }
    };
    const ku = (e: KeyboardEvent) => keysRef.current[e.code] = false;
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    return () => { window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); };
  }, [gameState, isMuted]);

  return (
    <div className="min-h-screen bg-[#04040a] flex flex-col items-center justify-center font-sans text-white p-6 relative overflow-hidden select-none">
      {/* Immersive Background Elements */}
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute top-[-10%] left-[-5%] w-[40%] h-[40%] bg-purple-900/30 rounded-full blur-[120px]" />
        <div className="absolute bottom-[-10%] right-[-5%] w-[40%] h-[40%] bg-cyan-900/20 rounded-full blur-[120px]" />
        <div className="absolute inset-0 bg-[url('https://grainy-gradients.vercel.app/noise.svg')] opacity-20 contrast-150 brightness-150 mix-blend-overlay" />
      </div>

      <AnimatePresence mode="wait">
        {gameState === 'MENU' && (
          <motion.div 
            key="menu"
            initial={{ opacity: 0, scale: 1.1 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="z-50 relative flex flex-col items-center"
          >
            <div className="mb-12 flex flex-col items-center">
              <motion.div 
                initial={{ y: 20, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: 0.2 }}
                className="flex items-center gap-2 mb-2"
              >
                <div className="h-[1px] w-12 bg-cyan-500/50" />
                <span className="text-cyan-400 font-mono text-[10px] tracking-[0.5em] uppercase font-bold">Grid Protocol Active</span>
                <div className="h-[1px] w-12 bg-cyan-500/50" />
              </motion.div>
              <h1 className="text-9xl font-black italic tracking-tighter text-transparent bg-clip-text bg-gradient-to-b from-white via-white to-white/20 select-none drop-shadow-[0_0_40px_rgba(255,255,255,0.15)] leading-none">
                KAABIL<br/>MARIO
              </h1>
            </div>

            <motion.button 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.5 }}
              onClick={resetGame}
              className="group relative px-12 py-5 bg-white text-black font-black text-2xl italic tracking-tighter rounded-full overflow-hidden hover:scale-105 active:scale-95 transition-all shadow-[0_0_50px_rgba(255,255,255,0.3)]"
            >
              <div className="absolute inset-0 bg-gradient-to-r from-cyan-400 to-purple-600 opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
              <div className="relative z-10 flex items-center gap-3 group-hover:text-white transition-colors">
                <Play fill="currentColor" className="w-6 h-6" />
                INITIALIZE MISSION
              </div>
            </motion.button>

            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.7 }}
              className="mt-16 flex gap-16"
            >
              <div className="flex flex-col items-center gap-2 opacity-30 hover:opacity-100 transition-opacity">
                <div className="flex gap-1">
                  <kbd className="px-3 py-1.5 bg-white/5 border border-white/10 rounded font-mono text-xs">←</kbd>
                  <kbd className="px-3 py-1.5 bg-white/5 border border-white/10 rounded font-mono text-xs">→</kbd>
                </div>
                <span className="text-[10px] uppercase tracking-widest font-bold">Thrust</span>
              </div>
              <div className="flex flex-col items-center gap-2 opacity-30 hover:opacity-100 transition-opacity">
                <kbd className="px-4 py-1.5 bg-white/5 border border-white/10 rounded font-mono text-xs uppercase">Space</kbd>
                <span className="text-[10px] uppercase tracking-widest font-bold">Boost</span>
              </div>
            </motion.div>
          </motion.div>
        )}

        {gameState !== 'MENU' && (
          <motion.div 
            key="hud"
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            className="absolute top-0 inset-x-0 p-8 flex justify-between items-start pointer-events-none z-40"
          >
            <div className="flex flex-col gap-1 items-start bg-black/40 backdrop-blur-md p-4 rounded-xl border border-white/10">
              <div className="flex items-center gap-2 text-cyan-400 font-mono text-[9px] tracking-widest uppercase font-bold">
                <Activity size={10} />
                Neural Score
              </div>
              <div className="text-5xl font-black italic tracking-tighter leading-none">{score}</div>
            </div>

            <div className="flex flex-col gap-1 items-end bg-black/40 backdrop-blur-md p-4 rounded-xl border border-white/10">
              <div className="flex items-center gap-2 text-purple-400 font-mono text-[9px] tracking-widest uppercase font-bold">
                Archive High
                <Cpu size={10} />
              </div>
              <div className="text-2xl font-black italic tracking-tighter leading-none opacity-60">{highScore}</div>
            </div>
          </motion.div>
        )}

        {gameState === 'GAME_OVER' && (
          <motion.div 
            key="gameover"
            initial={{ opacity: 0, backdropFilter: 'blur(0px)' }}
            animate={{ opacity: 1, backdropFilter: 'blur(20px)' }}
            className="absolute inset-0 z-[60] bg-black/80 flex flex-col items-center justify-center"
          >
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="text-center"
            >
              <h2 className="text-8xl font-black italic tracking-tighter text-red-500 mb-2 drop-shadow-[0_0_30px_rgba(239,68,68,0.5)]">
                TERMINATED
              </h2>
              <p className="text-red-500/40 font-mono text-[10px] tracking-[0.5em] uppercase mb-12">Session Expired</p>
              
              <div className="mb-12 bg-white/5 p-12 rounded-3xl border border-white/10 backdrop-blur-md">
                <div className="text-white/20 text-[10px] font-mono uppercase tracking-widest mb-2">Final Data Packet</div>
                <div className="text-7xl font-black tracking-tighter italic">{score}</div>
              </div>

              <button 
                onClick={resetGame}
                className="flex items-center gap-3 bg-red-600 text-white px-10 py-5 rounded-full font-black text-xl italic hover:bg-red-500 hover:scale-105 active:scale-95 transition-all shadow-[0_0_40px_rgba(220,38,38,0.3)]"
              >
                <RotateCcw size={24} />
                RE-INITIALIZE
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="relative p-1.5 rounded-[2rem] bg-gradient-to-br from-white/20 via-transparent to-white/5 shadow-2xl">
        <div className="absolute inset-x-0 bottom-[-1px] h-32 bg-gradient-to-t from-cyan-500/10 to-transparent blur-3xl pointer-events-none" />
        <canvas
          ref={canvasRef}
          width={CANVAS_WIDTH}
          height={CANVAS_HEIGHT}
          className="rounded-[1.8rem] bg-black shadow-inner border border-white/5 overflow-hidden block"
        />
        {/* Scanline CRT overlay */}
        <div className="absolute inset-0 pointer-events-none rounded-[1.8rem] overflow-hidden opacity-10 bg-[linear-gradient(rgba(18,16,16,0)_50%,rgba(0,0,0,0.25)_50%),linear-gradient(90deg,rgba(255,0,0,0.06),rgba(0,255,0,0.02),rgba(0,0,255,0.06))] bg-[length:100%_4px,3px_100%]" />
      </div>

      {/* Mute toggle */}
      <button 
        onClick={() => setIsMuted(!isMuted)}
        className="fixed bottom-8 right-8 p-4 rounded-full bg-black/40 border border-white/10 hover:bg-white/10 transition-all z-[70] backdrop-blur-xl"
      >
        {isMuted ? <VolumeX size={20} className="text-white/40" /> : <Volume2 size={20} className="text-cyan-400" />}
      </button>

      {/* Mobile Controls */}
      {gameState === 'PLAYING' && (
        <div className="md:hidden mt-8 flex justify-between w-full max-w-[800px] gap-8 px-4 z-40 relative">
          <div className="flex gap-4">
            <button 
              onTouchStart={(e) => { e.preventDefault(); keysRef.current['ArrowLeft'] = true; }}
              onTouchEnd={(e) => { e.preventDefault(); keysRef.current['ArrowLeft'] = false; }}
              className="w-20 h-20 rounded-3xl bg-white/5 border border-white/10 flex items-center justify-center active:bg-white/20 active:scale-90 transition-all touch-none select-none"
            >
              <ArrowLeft size={32} />
            </button>
            <button 
              onTouchStart={(e) => { e.preventDefault(); keysRef.current['ArrowRight'] = true; }}
              onTouchEnd={(e) => { e.preventDefault(); keysRef.current['ArrowRight'] = false; }}
              className="w-20 h-20 rounded-3xl bg-white/5 border border-white/10 flex items-center justify-center active:bg-white/20 active:scale-90 transition-all touch-none select-none"
            >
              <ArrowRight size={32} />
            </button>
          </div>
          <button 
            onTouchStart={(e) => {
              e.preventDefault();
              if (playerRef.current.onGround && gameState === 'PLAYING') {
                playerRef.current.vy = JUMP_FORCE;
                playerRef.current.onGround = false;
                playSound(400, 'square', 0.2);
                spawnParticles(playerRef.current.x + playerRef.current.width/2, playerRef.current.y + playerRef.current.height, COLORS.player, 6);
              }
            }}
            className="w-24 h-24 rounded-full bg-cyan-500 text-black flex items-center justify-center active:scale-90 transition-all shadow-xl touch-none select-none"
          >
            <ArrowUp size={40} strokeWidth={3} />
          </button>
        </div>
      )}

      <footer className="mt-8 text-white/10 font-mono text-[9px] tracking-[0.4em] uppercase text-center max-w-sm leading-relaxed mix-blend-plus-lighter">
        System Ver 4.2.0 // Neural Link Active // No Copyright Infringement Intended
      </footer>
    </div>
  );
}
