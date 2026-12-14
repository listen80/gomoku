/**
 * sound.js —— 轻量提示音（无外部素材，WebAudio 振荡器合成）
 *
 * 懒初始化：首次用户手势后才创建 AudioContext，避免浏览器自动播放限制报错；
 * 环境不支持时静默降级，不影响对局。
 */

let ctx = null;

function audioCtx() {
  try {
    if (!ctx && window.AudioContext) ctx = new window.AudioContext();
    if (ctx && ctx.state === "suspended") ctx.resume();
    return ctx;
  } catch (err) {
    return null;
  }
}

/**
 * 播放一声短提示音。
 * @param {"move"|"win"|"lose"|"forbidden"} kind 音型
 */
export function blip(kind = "move") {
  const ac = audioCtx();
  if (!ac) return;

  const notes = {
    move: [440],
    win: [523, 659, 784],
    lose: [300],
    forbidden: [220],
  }[kind] || [440];
  const dur = kind === "win" ? 0.14 : kind === "lose" ? 0.2 : 0.07;
  const type = kind === "forbidden" ? "square" : "sine";

  notes.forEach((freq, i) => {
    const t0 = ac.currentTime + i * 0.11;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (kind === "lose" || kind === "forbidden") {
      osc.frequency.exponentialRampToValueAtTime(140, t0 + dur);
    }
    gain.gain.setValueAtTime(0.08, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(t0);
    osc.stop(t0 + dur);
  });
}
