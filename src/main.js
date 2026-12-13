import './style.css';
import { memories } from './config/memories.js';
import { TitleReveal } from './scenes/titleReveal.js';
import { Game2D } from './game/game.js';

const $ = (s) => document.querySelector(s);

const stageStart = $('#stage-start');
const stageVideo = $('#stage-video');
const stageTitle = $('#stage-title');
const stageWorld = $('#stage-world');
const videoEl = $('#video-el');
const titleEmbers = $('#title-embers');
const choices = $('#stage-choices');
const btnEnterWorld = $('#btn-enter-world');
const worldCanvas = $('#world-canvas');
const interactPrompt = $('#interact-prompt');
const toast = $('#toast');
const fade = $('#fade-overlay');
const loadingCard = $('#loading-card');
const loadingFill = loadingCard.querySelector('.lc-fill');
const winScreen = $('#win-screen');
const winStats = $('#win-stats');
const winRank = $('#win-rank');
const failScreen = $('#fail-screen');
const failCause = $('#fail-cause');
const failStats = $('#fail-stats');
const btnReplay = $('#btn-replay');
const btnRetry = $('#btn-retry');
const btnWinMashup = $('#btn-win-mashup');
const btnArchive = $('#btn-archive');
const skipAllBtn = $('#btn-skip-all');
const btnFullscreen = $('#btn-fullscreen');
const btnResume = $('#btn-resume');

let audioCtx = null;
let ceremony = null;
let world = null;
let stageSwitched = false;
let toastTimer = 0;
let videoGuardTimer = 0;
let videoStallTimer = 0;
let lastWinStats = null;

function unlockAudio() {
  try {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
  } catch {}
  return audioCtx;
}

function setFade(active, ms = 600) {
  fade.style.transitionDuration = `${ms}ms`;
  fade.classList.toggle('active', active);
  return new Promise((r) => setTimeout(r, ms + 40));
}

function showToast(msg, ms = 2200) {
  clearTimeout(toastTimer);
  toast.textContent = msg;
  toast.classList.remove('stage-hidden');
  toastTimer = setTimeout(() => toast.classList.add('stage-hidden'), ms);
}

function formatHits(hitsByBoss) {
  const parts = Object.entries(hitsByBoss || {})
    .filter(([, n]) => n > 0)
    .map(([name, n]) => `${name}×${n}`);
  return parts.length ? parts.join(' · ') : '无';
}

/* ---------- 开场视频（防卡死） ---------- */

stageStart.addEventListener('pointerdown', startOpening, { once: true });

function playGuarded(src, onDone, fallbackMs) {
  clearTimeout(videoGuardTimer);
  clearTimeout(videoStallTimer);
  let advanced = false;
  const advance = () => {
    if (advanced) return;
    advanced = true;
    clearTimeout(videoGuardTimer);
    clearTimeout(videoStallTimer);
    onDone();
  };
  videoEl.onerror = advance;
  videoEl.onended = advance;
  videoEl.ontimeupdate = () => {
    if (videoEl.duration && videoEl.currentTime >= videoEl.duration - 0.35) advance();
  };
  videoEl.src = src;
  videoEl.play().catch(() => {});
  /* 开头视频卡死兜底：9 秒内元数据未就绪或始终没起播就跳过（避免长时间黑屏） */
  videoStallTimer = setTimeout(() => {
    if (videoEl.readyState < 1 || videoEl.currentTime < 0.2) advance();
  }, 9000);
  videoGuardTimer = setTimeout(advance, fallbackMs);
}

function startOpening() {
  unlockAudio();
  stageStart.classList.add('stage-hidden');
  stageVideo.classList.remove('stage-hidden');
  skipAllBtn.classList.remove('stage-hidden');
  playGuarded('assets/opening.mp4?v=3', onOpeningDone, 28000);
}

skipAllBtn.addEventListener('click', () => {
  clearTimeout(videoGuardTimer);
  clearTimeout(videoStallTimer);
  skipEverythingToWorld();
});

async function skipEverythingToWorld() {
  skipAllBtn.classList.add('stage-hidden');
  clearTimeout(videoGuardTimer);
  clearTimeout(videoStallTimer);
  if (ceremony) {
    ceremony.dispose();
    ceremony = null;
  }
  videoEl.onended = null;
  videoEl.ontimeupdate = null;
  videoEl.pause();
  stageVideo.classList.add('stage-hidden');
  stageTitle.classList.add('stage-hidden');
  choices.classList.remove('show');
  videoEl.removeAttribute('src');
  videoEl.load();
  await enterWorld();
}

function onOpeningDone() {
  if (stageSwitched) return;
  stageSwitched = true;
  clearTimeout(videoGuardTimer);
  clearTimeout(videoStallTimer);
  videoEl.ontimeupdate = null;
  videoEl.onended = null;

  stageTitle.classList.remove('stage-hidden');
  ceremony = new TitleReveal(titleEmbers, {
    audioCtx,
    onReady: () => choices.classList.add('show'),
  });
  ceremony.start();

  videoEl.pause();
  stageVideo.classList.add('stage-hidden');
  videoEl.removeAttribute('src');
  videoEl.load();
}

/* ---------- 标题页主入口（直接进游戏；51s 混剪移至胜利结算彩蛋） ---------- */

btnEnterWorld.addEventListener('click', () => enterWorld());

/* ---------- 2D 大世界 ---------- */

function createWorld() {
  return new Game2D(worldCanvas, memories, {
    audioCtx,
    onPrompt: (text) => {
      if (text) {
        interactPrompt.textContent = text;
        interactPrompt.classList.remove('stage-hidden');
      } else {
        interactPrompt.classList.add('stage-hidden');
      }
    },
    onOpenCard: () => {},
    onToast: showToast,
    onLoading: (v) => loadingCard.classList.toggle('stage-hidden', !v),
    onLoadProgress: (p) => {
      loadingFill.style.width = `${Math.round(Math.max(0, Math.min(1, p)) * 100)}%`;
    },
    onRescue: () => {},
    onWin: (stats) => {
      lastWinStats = stats;
      const rank = stats.rank || 'B';
      if (winRank) {
        winRank.textContent = rank;
        winRank.dataset.rank = rank;
      }
      winStats.textContent = `用时 ${stats.time}s · 评级 ${rank} · 点亮放映机 ${stats.deciphered}/3 · 受击 ${stats.hits} 次（${formatHits(
        stats.hitsByBoss
      )}）`;
      winScreen.classList.remove('stage-hidden');
    },
    onFail: (stats) => {
      failCause.textContent = `被【${stats.cause}】的威压击倒`;
      failStats.textContent = `用时 ${stats.time}s · 点亮放映机 ${stats.deciphered}/3 · 受击记录：${formatHits(
        stats.hitsByBoss
      )}`;
      failScreen.classList.remove('stage-hidden');
    },
  });
}

async function enterWorld() {
  if (world) return;
  clearTimeout(videoGuardTimer);
  await setFade(true, 650);
  skipAllBtn.classList.add('stage-hidden');
  videoEl.onended = null;
  videoEl.ontimeupdate = null;
  videoEl.pause();
  stageVideo.classList.add('stage-hidden');
  videoEl.removeAttribute('src');
  videoEl.load();
  if (ceremony) {
    ceremony.dispose();
    ceremony = null;
  }
  stageTitle.classList.add('stage-hidden');
  choices.classList.remove('show');

  stageWorld.classList.remove('stage-hidden');
  world = createWorld();
  world.start();
  await setFade(false, 900);
}

async function disposeWorld() {
  if (world) {
    world.dispose();
    world = null;
  }
}

async function restartWorld() {
  winScreen.classList.add('stage-hidden');
  failScreen.classList.add('stage-hidden');
  document.body.classList.remove('speed-boost');
  await setFade(true, 500);
  await disposeWorld();
  world = createWorld();
  world.start();
  await setFade(false, 700);
}

async function replayMashupThenWorld() {
  winScreen.classList.add('stage-hidden');
  failScreen.classList.add('stage-hidden');
  document.body.classList.remove('speed-boost');
  await setFade(true, 500);
  await disposeWorld();
  stageWorld.classList.add('stage-hidden');
  stageVideo.classList.remove('stage-hidden');
  await setFade(false, 350);
  playGuarded('assets/mashup.mp4?v=2', () => enterWorld(), 53000);
}

btnReplay.addEventListener('click', restartWorld);
btnRetry.addEventListener('click', restartWorld);
btnWinMashup.addEventListener('click', replayMashupThenWorld);

btnResume.addEventListener('click', (e) => {
  e.preventDefault();
  e.stopPropagation();
  if (world) world._resumeFromPause();
});

btnFullscreen.addEventListener('click', async () => {
  try {
    if (!document.fullscreenElement) await document.documentElement.requestFullscreen();
    else await document.exitFullscreen();
  } catch {}
});

/* ---------- 童年重启档案卡 PNG ---------- */

function saveArchiveCard() {
  const stats = lastWinStats || { time: 0, hits: 0, deciphered: 3, rank: 'B' };
  const W = 760;
  const H = 1020;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const c = cv.getContext('2d');

  const bg = c.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#0c1226');
  bg.addColorStop(1, '#05070f');
  c.fillStyle = bg;
  c.fillRect(0, 0, W, H);

  c.strokeStyle = 'rgba(251,191,36,0.5)';
  c.lineWidth = 2;
  c.strokeRect(26, 26, W - 52, H - 52);
  c.strokeStyle = 'rgba(125,211,252,0.25)';
  c.strokeRect(38, 38, W - 76, H - 76);

  for (let i = 0; i < 90; i++) {
    c.fillStyle = `rgba(160,200,255,${0.04 + Math.random() * 0.1})`;
    c.fillRect(Math.random() * W, Math.random() * H, 1.5, 1.5);
  }

  c.textAlign = 'center';
  c.fillStyle = '#ffe9a8';
  c.font = '900 40px "Microsoft YaHei", sans-serif';
  c.shadowColor = 'rgba(251,191,36,0.6)';
  c.shadowBlur = 24;
  c.fillText('童年重启档案卡', W / 2, 130);
  c.shadowBlur = 0;

  c.fillStyle = 'rgba(159,179,217,0.8)';
  c.font = '400 16px "Microsoft YaHei", sans-serif';
  c.fillText('重生之 · 我在童年动画里躲 DDL · 暗夜星轨', W / 2, 168);

  /* 评级徽章 */
  const rank = stats.rank || 'B';
  const cx = W / 2;
  const cy = 320;
  const ring = c.createRadialGradient(cx, cy, 10, cx, cy, 110);
  ring.addColorStop(0, 'rgba(251,191,36,0.25)');
  ring.addColorStop(1, 'rgba(251,191,36,0)');
  c.fillStyle = ring;
  c.beginPath();
  c.arc(cx, cy, 110, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = 'rgba(251,191,36,0.8)';
  c.lineWidth = 3;
  c.beginPath();
  c.arc(cx, cy, 84, 0, Math.PI * 2);
  c.stroke();
  c.fillStyle = '#ffe9a8';
  c.font = '900 92px "Microsoft YaHei", sans-serif';
  c.shadowColor = 'rgba(251,191,36,0.8)';
  c.shadowBlur = 30;
  c.fillText(rank, cx, cy + 32);
  c.shadowBlur = 0;
  c.fillStyle = 'rgba(159,179,217,0.75)';
  c.font = '400 15px "Microsoft YaHei", sans-serif';
  c.fillText('本局评级', cx, cy + 118);

  /* 数据 */
  const lines = [
    ['逃生用时', `${stats.time} 秒`],
    ['点亮记忆', `${stats.deciphered} / 3`],
    ['受击记录', formatHits(stats.hitsByBoss)],
    ['终结压力', stats.lastBoss || '无（全身而退）'],
  ];
  c.font = '400 20px "Microsoft YaHei", sans-serif';
  lines.forEach(([k, v], i) => {
    const y = 520 + i * 54;
    c.textAlign = 'left';
    c.fillStyle = 'rgba(130,150,190,0.85)';
    c.fillText(k, 130, y);
    c.textAlign = 'right';
    c.fillStyle = '#dbe7ff';
    c.fillText(v, W - 130, y);
    c.strokeStyle = 'rgba(125,211,252,0.12)';
    c.beginPath();
    c.moveTo(130, y + 18);
    c.lineTo(W - 130, y + 18);
    c.stroke();
  });

  c.textAlign = 'center';
  c.fillStyle = '#ffe9a8';
  c.font = '400 17px "Microsoft YaHei", sans-serif';
  c.fillText('「童年不是逃避现实的避风港，', W / 2, 800);
  c.fillText('而是随时重启勇气的存档点。」', W / 2, 832);

  c.fillStyle = 'rgba(120,140,180,0.6)';
  c.font = '400 13px "Microsoft YaHei", sans-serif';
  c.fillText(new Date().toLocaleDateString('zh-CN') + ' · 暗夜星轨档案系统', W / 2, 940);

  const a = document.createElement('a');
  a.href = cv.toDataURL('image/png');
  a.download = `童年重启档案卡_${rank}.png`;
  a.click();
}

btnArchive.addEventListener('click', saveArchiveCard);
