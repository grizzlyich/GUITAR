/* script.js: генерация риффов, отрисовка грифа/табулатуры, Web Audio playback, MIDI export и localStorage. */
const NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const TUNING = [64, 59, 55, 50, 45, 40]; // 1-я струна E4 -> 6-я струна E2
const STRING_NAMES = ['e', 'B', 'G', 'D', 'A', 'E'];
const SCALE_INTERVALS = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10] };
const DIFFICULTY_LABELS = { beginner: 'Начальный', intermediate: 'Средний', advanced: 'Продвинутый' };
const DIFFICULTY = {
  beginner: { steps: 8, maxFret: 5, rests: .18, techniques: [''], subdivision: 2 },
  intermediate: { steps: 12, maxFret: 8, rests: .12, techniques: ['', 'hammer', 'slide'], subdivision: 3 },
  advanced: { steps: 16, maxFret: 12, rests: .08, techniques: ['', 'hammer', 'slide', 'bend'], subdivision: 4 }
};
const STYLE_PATTERNS = {
  rock: { strings: [3, 4, 5], accents: [0, 3, 6], density: .78, feel: 'плотные квинтовые ходы' },
  blues: { strings: [2, 3, 4, 5], accents: [0, 2, 5], density: .62, feel: 'шаффл и блюзовые ответы' },
  metal: { strings: [4, 5], accents: [0, 4, 8, 12], density: .92, feel: 'быстрые шестнадцатые на низких струнах' },
  funk: { strings: [1, 2, 3, 4], accents: [1, 4, 7, 10], density: .68, feel: 'синкопы и короткие паузы' },
  reggae: { strings: [1, 2, 3], accents: [2, 6, 10, 14], density: .52, feel: 'оффбитовые аккордовые удары' },
  punk: { strings: [3, 4, 5], accents: [0, 2, 4, 6], density: .86, feel: 'прямые энергичные восьмые' }
};

const els = {
  style: document.querySelector('#styleSelect'), root: document.querySelector('#rootSelect'), mode: document.querySelector('#modeSelect'),
  tempo: document.querySelector('#tempoRange'), tempoValue: document.querySelector('#tempoValue'), generate: document.querySelector('#generateBtn'),
  fretboard: document.querySelector('#fretboard'), tab: document.querySelector('#tab'), title: document.querySelector('#riffTitle'), meta: document.querySelector('#riffMeta'),
  play: document.querySelector('#playBtn'), pause: document.querySelector('#pauseBtn'), stop: document.querySelector('#stopBtn'), status: document.querySelector('#playStatus'),
  favorite: document.querySelector('#favoriteBtn'), favorites: document.querySelector('#favoritesList'), midi: document.querySelector('#midiBtn')
};
let currentRiff = null;
let audioCtx, timers = [], isPaused = false, pauseStarted = 0, startAt = 0;
let favorites = JSON.parse(localStorage.getItem('riffFavorites') || '[]');

// Генерация риффа: выбирает ноты из гаммы, учитывает стиль, плотность, сложность и техники.
function generateRiff() {
  const difficulty = document.querySelector('input[name="difficulty"]:checked').value;
  const cfg = DIFFICULTY[difficulty], style = STYLE_PATTERNS[els.style.value];
  const rootMidi = 40 + NOTES.indexOf(els.root.value);
  const scale = buildScale(rootMidi, els.mode.value, 3);
  const events = Array.from({ length: cfg.steps }, (_, step) => {
    const accented = style.accents.includes(step % 16);
    if (!accented && Math.random() > style.density + (cfg.subdivision - 2) * .04) return { rest: true, step };
    const string = style.strings[Math.floor(Math.random() * style.strings.length)];
    const playable = scale.map(midi => ({ midi, fret: midi - TUNING[string], string })).filter(n => n.fret >= 0 && n.fret <= cfg.maxFret);
    const note = playable[Math.floor(Math.random() * playable.length)] || { midi: TUNING[string], fret: 0, string };
    const technique = Math.random() < .24 ? cfg.techniques[Math.floor(Math.random() * cfg.techniques.length)] : '';
    return { ...note, step, duration: 1, velocity: accented ? .95 : .68, technique, rest: false };
  });
  currentRiff = { id: crypto.randomUUID(), created: Date.now(), style: els.style.value, root: els.root.value, mode: els.mode.value, tempo: +els.tempo.value, difficulty, events };
  renderRiff();
  saveLastRiff();
}

function buildScale(rootMidi, mode, octaves) {
  const pcs = SCALE_INTERVALS[mode].map(i => (rootMidi + i) % 12);
  const notes = [];
  for (let midi = 40; midi <= 76 + octaves * 3; midi++) if (pcs.includes(midi % 12)) notes.push(midi);
  return notes;
}

// Отрисовка грифа: 6 струн, 12 ладов и цветные точки текущих нот.
function renderRiff(activeStep = -1) {
  if (!currentRiff) return;
  els.title.textContent = `${label(els.style, currentRiff.style)} — ${currentRiff.root} ${currentRiff.mode === 'major' ? 'мажор' : 'минор'}`;
  els.meta.textContent = `${currentRiff.tempo} BPM · ${DIFFICULTY_LABELS[currentRiff.difficulty]} · ${STYLE_PATTERNS[currentRiff.style].feel}`;
  const width = Math.max(900, els.fretboard.clientWidth);
  els.fretboard.innerHTML = '';
  for (let s = 0; s < 6; s++) addDiv('string', { top: `${12 + s * 16}%` });
  for (let f = 0; f <= 12; f++) { addDiv('fret', { left: `${f / 12 * 100}%` }); const n = addDiv('fret-number', { left: `${(f + .5) / 12 * 100}%` }); n.textContent = f + 1; }
  currentRiff.events.filter(e => !e.rest).forEach(e => {
    const dot = addDiv(`note-dot dot-${e.string}${e.step === activeStep ? ' active' : ''}`, { left: `${(e.fret + .5) / 12 * 100}%`, top: `${12 + e.string * 16}%` });
    dot.textContent = e.technique ? e.technique[0].toUpperCase() : e.fret;
    dot.title = `${STRING_NAMES[e.string]}${e.fret} · шаг ${e.step + 1}`;
  });
  els.fretboard.style.minWidth = `${width}px`;
  renderTab(activeStep);
}
function addDiv(className, styles) { const d = document.createElement('div'); d.className = className; Object.assign(d.style, styles); els.fretboard.append(d); return d; }

function renderTab(activeStep = -1) {
  const cells = currentRiff.events.map((e, i) => ({ e, mark: i === activeStep ? '*' : '-' }));
  els.tab.textContent = STRING_NAMES.map((name, string) => `${name}|` + cells.map(({ e, mark }, i) => {
    if (i % 4 === 0 && i) return '|';
    if (e.rest || e.string !== string) return `${mark}${mark}`;
    const tech = e.technique === 'hammer' ? 'h' : e.technique === 'slide' ? '/' : e.technique === 'bend' ? 'b' : '';
    return String(e.fret).padStart(2, tech || '-');
  }).join('') + '|').join('\n');
}

// Воспроизведение звука: Web Audio API создаёт короткие pluck-сэмплы нот и 2 такта метронома.
function playRiff(riff = currentRiff) {
  if (!riff) return;
  stopRiff(); currentRiff = riff; audioCtx = audioCtx || new AudioContext();
  const beat = 60 / riff.tempo, stepDur = beat / 2, countIn = beat * 8;
  startAt = audioCtx.currentTime + .08;
  els.status.textContent = 'Метроном';
  for (let i = 0; i < 8; i++) scheduleClick(startAt + i * beat, i % 4 === 0 ? 1200 : 850);
  riff.events.forEach((e, i) => { if (!e.rest) scheduleGuitarNote(e.midi, startAt + countIn + i * stepDur, stepDur * .9, e.velocity); });
  riff.events.forEach((_, i) => timers.push(setTimeout(() => { els.status.textContent = `Шаг ${i + 1}`; renderRiff(i); }, (countIn + i * stepDur) * 1000)));
  timers.push(setTimeout(() => { els.status.textContent = 'Остановлено'; renderRiff(); }, (countIn + riff.events.length * stepDur + .2) * 1000));
}
function scheduleClick(time, freq) { const osc = audioCtx.createOscillator(), gain = audioCtx.createGain(); osc.frequency.value = freq; gain.gain.setValueAtTime(.001, time); gain.gain.exponentialRampToValueAtTime(.35, time + .01); gain.gain.exponentialRampToValueAtTime(.001, time + .08); osc.connect(gain).connect(audioCtx.destination); osc.start(time); osc.stop(time + .09); }
function scheduleGuitarNote(midi, time, dur, velocity) { const source = audioCtx.createBufferSource(), gain = audioCtx.createGain(), filter = audioCtx.createBiquadFilter(); source.buffer = createPluckSample(midi, Math.max(dur, .22)); filter.type = 'lowpass'; filter.frequency.setValueAtTime(2600, time); filter.frequency.exponentialRampToValueAtTime(720, time + dur); gain.gain.setValueAtTime(.001, time); gain.gain.exponentialRampToValueAtTime(.8 * velocity, time + .012); gain.gain.exponentialRampToValueAtTime(.001, time + dur); source.connect(filter).connect(gain).connect(audioCtx.destination); source.start(time); source.stop(time + dur + .04); }
function createPluckSample(midi, seconds) { const rate = audioCtx.sampleRate, length = Math.floor(rate * seconds), buffer = audioCtx.createBuffer(1, length, rate), data = buffer.getChannelData(0), freq = 440 * 2 ** ((midi - 69) / 12), period = Math.max(2, Math.floor(rate / freq)); const ring = Array.from({ length: period }, () => Math.random() * 2 - 1); for (let i = 0; i < length; i++) { const next = .498 * (ring[i % period] + ring[(i + 1) % period]); ring[i % period] = next; data[i] = next * Math.exp(-3.8 * i / length); } return buffer; }
function pauseRiff() { if (audioCtx && audioCtx.state === 'running') { audioCtx.suspend(); isPaused = true; pauseStarted = performance.now(); els.status.textContent = 'Пауза'; } }
function stopRiff() { timers.forEach(clearTimeout); timers = []; if (audioCtx && audioCtx.state !== 'closed') audioCtx.close(); audioCtx = null; isPaused = false; els.status.textContent = 'Остановлено'; renderRiff(); }

// Избранное: сериализация риффов в localStorage, восстановление, удаление и быстрый запуск.
function saveFavorite() { if (!currentRiff) return; favorites.unshift({ ...currentRiff, id: crypto.randomUUID(), created: Date.now() }); persistFavorites(); renderFavorites(); }
function persistFavorites() { localStorage.setItem('riffFavorites', JSON.stringify(favorites)); }
function saveLastRiff() { localStorage.setItem('lastRiff', JSON.stringify(currentRiff)); }
function renderFavorites() { els.favorites.innerHTML = favorites.length ? '' : '<p class="empty">Пока нет сохранённых риффов.</p>'; favorites.forEach(r => { const card = document.createElement('article'); card.className = 'favorite-card'; card.innerHTML = `<h3>${label(els.style, r.style)} · ${r.root} ${r.mode === 'major' ? 'мажор' : 'минор'}</h3><p>${r.tempo} BPM · ${new Date(r.created).toLocaleString('ru-RU')}</p><div class="favorite-actions"><button data-act="load">Открыть</button><button data-act="play">Слушать</button><button data-act="midi">MIDI</button><button data-act="delete">Удалить</button></div>`; card.querySelectorAll('button').forEach(b => b.addEventListener('click', () => favoriteAction(b.dataset.act, r.id))); els.favorites.append(card); }); }
function favoriteAction(action, id) { const riff = favorites.find(r => r.id === id); if (!riff) return; if (action === 'delete') { favorites = favorites.filter(r => r.id !== id); persistFavorites(); renderFavorites(); } if (action === 'load') { currentRiff = riff; applySettings(riff); renderRiff(); } if (action === 'play') playRiff(riff); if (action === 'midi') exportMidi(riff); }
function applySettings(r) { els.style.value = r.style; els.root.value = r.root; els.mode.value = r.mode; els.tempo.value = r.tempo; els.tempoValue.textContent = r.tempo; document.querySelector(`input[value="${r.difficulty}"]`).checked = true; }

// MIDI export: создаёт минимальный SMF-файл type 0 с tempo meta event и Note On/Off событиями.
function exportMidi(riff = currentRiff) { if (!riff) return; const tpq = 480, stepTicks = 240, tempo = Math.round(60000000 / riff.tempo); let track = [...varLen(0), 0xff, 0x51, 0x03, (tempo>>16)&255, (tempo>>8)&255, tempo&255]; let pending = 0; riff.events.forEach(e => { if (e.rest) { pending += stepTicks; return; } track.push(...varLen(pending), 0x90, e.midi, Math.round(100 * e.velocity), ...varLen(stepTicks), 0x80, e.midi, 0); pending = 0; }); track.push(...varLen(pending), 0xff, 0x2f, 0); const bytes = [...str('MThd'),0,0,0,6,0,0,0,1,tpq>>8,tpq&255,...str('MTrk'),...int32(track.length),...track]; const blob = new Blob([new Uint8Array(bytes)], { type: 'audio/midi' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `riff-${riff.style}-${riff.root}.mid`; a.click(); URL.revokeObjectURL(a.href); }
function varLen(v) { let b = v & 127; while ((v >>= 7)) b = ((v & 127) | 128) << 8 | b; const out = []; for (;;) { out.push(b & 255); if (b & 128) b >>= 8; else break; } return out; }
function str(s) { return [...s].map(c => c.charCodeAt(0)); }
function int32(n) { return [(n>>24)&255, (n>>16)&255, (n>>8)&255, n&255]; }
function label(select, value) { return [...select.options].find(o => o.value === value)?.textContent || value; }

els.tempo.addEventListener('input', () => els.tempoValue.textContent = els.tempo.value);
els.generate.addEventListener('click', generateRiff); els.play.addEventListener('click', () => isPaused && audioCtx ? (audioCtx.resume(), isPaused = false, els.status.textContent = 'Играет') : playRiff());
els.pause.addEventListener('click', pauseRiff); els.stop.addEventListener('click', stopRiff); els.favorite.addEventListener('click', saveFavorite); els.midi.addEventListener('click', () => exportMidi());
const saved = localStorage.getItem('lastRiff'); currentRiff = saved ? JSON.parse(saved) : null; if (currentRiff) { applySettings(currentRiff); renderRiff(); } else generateRiff(); renderFavorites();
