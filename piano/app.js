const TIME_UNITS_PER_SECOND = 480;
const TIME_UNITS_PER_MINUTE = TIME_UNITS_PER_SECOND * 60;
const MIDI_PULSES_PER_QUARTER = 480;
const MIN_NOTE_TICKS = 1;
const MIN_SECTION_TICKS = 60;
const MIN_SCROLL_TICK = 0;
const MIN_TIME_ZOOM_PX = 8;
const MAX_TIME_ZOOM_PX = 800;
const FOLLOW_RIGHT_RATIO = 2 / 3;
const FOLLOW_TARGET_RATIO = 0.62;
const FOLLOW_TIME_CONSTANT = 0.09;
const FOLLOW_PAUSE_MS = 1200;
const KEY_MOVE_TICKS_PER_SECOND = TIME_UNITS_PER_SECOND * 0.35;
const VELOCITY_RAMP_INTERVAL = 40;
const VELOCITY_RAMP_STEP = 1;
const PIANO_SAMPLE_START = 21;
const PIANO_SAMPLE_STEP = 3;
const PIANO_SAMPLE_COUNT = 30;
const STORAGE_KEY = "midi-roll-project";
const FILE_DB_NAME = "midi-roll-files";
const FILE_DB_VERSION = 1;
const FILE_STORE = "projects";
const CURRENT_FILE_KEY = "midi-roll-current-file";
const DRAFT_KEY = "midi-roll-draft";
const NOTE_MIN = 21;
const NOTE_MAX = 108;
const THEME_COLOR = "#4cc2ff";

const rollCanvas = document.getElementById("roll");
const keyboardCanvas = document.getElementById("keyboard");
const rulerCanvas = document.getElementById("time-ruler");
const rollCtx = rollCanvas.getContext("2d", { alpha: false });
const keyboardCtx = keyboardCanvas.getContext("2d", { alpha: false });
const rulerCtx = rulerCanvas.getContext("2d", { alpha: false });
const statusEl = document.getElementById("status");
const contextMenu = document.getElementById("context-menu");

const state = {
  notes: [],
  pedals: [],
  sections: [{ id: 1, lengthTicks: 0, bpm: 120, beatsPerBar: 4 }],
  nextId: 2,
  gridDivision: 4,
  selectedSectionId: null,
  hoverSectionId: null,
  shownSectionIndex: 0,
  currentFileId: null,
  currentFileName: "",
  currentFileCreatedAt: 0,
  fileSavedAt: 0,
  fileDirty: false,
  pedalSelectable: true,
  chordLabels: true,
  volume: 2,
  tool: "select",
  selected: new Set(),
  selectedPedals: new Set(),
  openPedalId: null,
  pedalDown: false,
  midiPedalDown: false,
  shiftPedalKeys: new Set(),
  clipboard: [],
  cursor: 0,
  running: false,
  recordingArmed: false,
  metronome: false,
  undoStack: [],
  redoStack: [],
  view: {
    scrollTick: 0,
    scrollPitch: 96,
    pxPerSecond: 160,
    rowHeight: 16,
    follow: false,
    followLastTick: 0,
    followPauseUntil: 0
  },
  interaction: null,
  midi: null,
  midiInput: null,
  fileMode: "json",
  importedMidi: null,
  audio: null,
  keyboardNotes: new Map(),
  activePitches: new Map(),
  sustainedPitches: new Map(),
  flashPitches: new Set(),
  playbackPitches: new Set(),
  playbackNoteIds: new Set(),
  keyboardMidiLayout: null,
  pianoSamples: new Map(),
  pianoSamplePromises: new Map(),
  pianoSampleFailures: new Set(),
  sustainedVoices: [],
  arrowKeys: new Set(),
  keyMove: {
    active: false,
    frame: null,
    lastTime: 0,
    left: false,
    right: false,
    undoPushed: false,
    appliedX: 0,
    notes: [],
    pedals: []
  }
};

const ui = {
  volume: document.getElementById('volume'),
  volumeValue: document.getElementById('volume-value'),
  bpm: document.getElementById("bpm"),
  beats: document.getElementById("beats-per-bar"),
  sectionLabel: document.getElementById("section-label"),
  addSection: document.getElementById("btn-add-section"),
  alignSection: document.getElementById("btn-align-section"),
  velocityDown: document.getElementById("btn-velocity-down"),
  velocityUp: document.getElementById("btn-velocity-up"),
  grid: document.getElementById("grid-division"),
  play: document.getElementById("btn-play"),
  record: document.getElementById("btn-record"),
  pedal: document.getElementById("btn-pedal"),
  pedalSelectable: document.getElementById("pedal-selectable"),
  chords: document.getElementById("btn-chord-labels"),
  metronome: document.getElementById("btn-metronome"),
  midi: document.getElementById("btn-midi"),
  midiDevice: document.getElementById("midi-device"),
  fileInput: document.getElementById("file-input"),
  trackModal: document.getElementById("midi-track-modal"),
  trackList: document.getElementById("midi-track-list"),
  trackCancel: document.getElementById("midi-track-cancel"),
  filesBtn: document.getElementById("btn-files"),
  fileModal: document.getElementById("file-modal"),
  fileName: document.getElementById("file-name"),
  fileStatus: document.getElementById("file-status"),
  fileList: document.getElementById("file-list"),
  fileNew: document.getElementById("file-new"),
  fileSave: document.getElementById("file-save"),
  fileSaveAs: document.getElementById("file-save-as"),
  fileDelete: document.getElementById("file-delete"),
  fileExport: document.getElementById("file-export"),
  fileClose: document.getElementById("file-close"),
  scrollBar: document.getElementById("view-scroll-bar"),
  scrollThumb: document.getElementById("view-scroll-thumb"),
  zoomControl: document.getElementById("time-zoom-control"),
  zoomTrack: document.getElementById("time-zoom-track"),
  zoomThumb: document.getElementById("time-zoom-thumb"),
  zoomIn: document.getElementById("time-zoom-in"),
  zoomOut: document.getElementById("time-zoom-out")
};

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function uid() {
  return state.nextId++;
}

function noteById(id) {
  return state.notes.find(note => note.id === id);
}

function pedalById(id) {
  return state.pedals.find(pedal => pedal.id === id);
}

function selectedNotes() {
  return state.notes.filter(note => state.selected.has(note.id));
}

function setStatus(text) {
  statusEl.textContent = text;
}

function sectionStarts() {
  const starts = [0];
  for (let index = 0; index < state.sections.length - 1; index++) {
    starts.push(starts[index] + Math.max(0, state.sections[index].lengthTicks));
  }
  return starts;
}

function sectionIndexAtTick(tick) {
  const starts = sectionStarts();
  if (tick <= 0) return 0;
  let low = 0;
  let high = starts.length - 1;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (starts[middle] <= tick) low = middle;
    else high = middle - 1;
  }
  return low;
}

function sectionAtTick(tick) {
  const starts = sectionStarts();
  const index = sectionIndexAtTick(tick);
  return {
    index,
    section: state.sections[index],
    start: starts[index],
    end: index + 1 < starts.length ? starts[index + 1] : Infinity
  };
}

function beatTicksOf(section) {
  return TIME_UNITS_PER_MINUTE / section.bpm;
}

function barTicksOf(section) {
  return beatTicksOf(section) * section.beatsPerBar;
}

function gridStepOf(section) {
  return TIME_UNITS_PER_MINUTE / (section.bpm * state.gridDivision);
}

function gridStepAt(tick) {
  return gridStepOf(sectionAtTick(tick).section);
}

function xOfTick(tick) {
  return (tick - state.view.scrollTick) * state.view.pxPerSecond / TIME_UNITS_PER_SECOND;
}

function tickAtX(x) {
  return state.view.scrollTick + x * TIME_UNITS_PER_SECOND / state.view.pxPerSecond;
}

function yOfPitch(pitch) {
  return (state.view.scrollPitch - pitch) * state.view.rowHeight;
}

function pitchAtY(y) {
  return clamp(Math.ceil(state.view.scrollPitch - y / state.view.rowHeight), 0, 127);
}

function canvasSize(canvas, ctx) {
  const rect = canvas.getBoundingClientRect();
  const ratio = window.devicePixelRatio || 1;
  const width = Math.max(1, Math.round(rect.width));
  const height = Math.max(1, Math.round(rect.height));
  if (canvas.width !== width * ratio || canvas.height !== height * ratio) {
    canvas.width = width * ratio;
    canvas.height = height * ratio;
  }
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  return { width, height };
}

function isBlackKey(pitch) {
  return [1, 3, 6, 8, 10].includes(((pitch % 12) + 12) % 12);
}

function pitchName(pitch) {
  const names = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
  return names[((pitch % 12) + 12) % 12] + (Math.floor(pitch / 12) - 1);
}

/* 和弦识别：模板库与判定函数沿用和弦编辑器中的实现。 */
const CHORD_NOTE_NAMES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];

const CHORD_SHAPES = [
  { symbol: "", title: "大三和弦", rank: 100, required: [4, 7] },
  { symbol: "m", title: "小三和弦", rank: 99, required: [3, 7] },
  { symbol: "", title: "大三和弦（省略五音）", rank: 80, required: [4] },
  { symbol: "m", title: "小三和弦（省略五音）", rank: 30, required: [3] },
  { symbol: "dim", title: "减三和弦", rank: 77, required: [3, 6] },
  { symbol: "+", title: "增三和弦", rank: 57, required: [4, 8] },
  { symbol: "sus4", title: "挂留四度和弦", rank: 74, required: [5, 7] },
  { symbol: "sus2", title: "挂留二度和弦", rank: 62, required: [2, 7] },
  { symbol: "5", title: "强力和弦", rank: 46, required: [7] },
  { symbol: "6", title: "大六和弦", rank: 76, required: [4, 7, 9] },
  { symbol: "m6", title: "小六和弦", rank: 53, required: [3, 9], optional: [7] },
  { symbol: "6/9", title: "六九和弦", rank: 49, required: [4, 7, 9, 14] },
  { symbol: "m6/9", title: "小六九和弦", rank: 84, required: [3, 7, 9, 14] },
  { symbol: "maj7", title: "大七和弦", rank: 91, required: [4, 11], optional: [7] },
  { symbol: "7", title: "属七和弦", rank: 93, required: [4, 10], optional: [7] },
  { symbol: "m7", title: "小七和弦", rank: 89, required: [3, 10], optional: [7] },
  { symbol: "mMaj7", title: "小主大七和弦", rank: 38, required: [3, 11], optional: [7] },
  { symbol: "ø7", title: "半减七和弦", rank: 66, required: [3, 6, 10] },
  { symbol: "o7", title: "减七和弦", rank: 70, required: [3, 6, 9] },
  { symbol: "o7♭9", title: "减七降九和弦", rank: 68, required: [3, 6, 9, 13] },
  { symbol: "7♯5", title: "增属七和弦", rank: 27, required: [4, 8, 10] },
  { symbol: "7♭5", title: "降五属七和弦", rank: 25, required: [4, 6, 10] },
  { symbol: "maj7♯5", title: "增大七和弦", rank: 21, required: [4, 8, 11] },
  { symbol: "maj7♭5", title: "降五大七和弦", rank: 19, required: [4, 6, 11] },
  { symbol: "add9", title: "加九和弦", rank: 81, required: [4, 14], optional: [7] },
  { symbol: "m(add9)", title: "小加九和弦", rank: 48, required: [3, 14], optional: [7] },
  { symbol: "add11", title: "加十一和弦", rank: 31, required: [4, 7, 17] },
  { symbol: "m(add11)", title: "小加十一和弦", rank: 24, required: [3, 7, 17] },
  { symbol: "m7add11", title: "小七加十一和弦", rank: 86, required: [3, 10, 17], optional: [7] },
  { symbol: "add♯11", title: "加升十一和弦", rank: 20, required: [4, 7, 18] },
  { symbol: "9", title: "九和弦", rank: 85, required: [4, 10, 14], optional: [7] },
  { symbol: "maj9", title: "大九和弦", rank: 83, required: [4, 11, 14], optional: [7] },
  { symbol: "m9", title: "小九和弦", rank: 76, required: [3, 10, 14], optional: [7] },
  { symbol: "mMaj9", title: "小主大九和弦", rank: 26, required: [3, 11, 14], optional: [7] },
  { symbol: "7(add9)", title: "属七附加九", rank: 34, required: [4, 10, 14], optional: [7] },
  { symbol: "7sus4", title: "七挂四和弦", rank: 71, required: [5, 10], optional: [7, 14] },
  { symbol: "9sus4", title: "九挂四和弦", rank: 44, required: [5, 10, 14], optional: [7] },
  { symbol: "7♭9", title: "降九属七和弦", rank: 39, required: [4, 10, 13], optional: [7] },
  { symbol: "7♯9", title: "升九属七和弦", rank: 33, required: [4, 10, 15], optional: [7] },
  { symbol: "7♭5(♯9)", title: "变化属七和弦", rank: 16, required: [4, 6, 10, 15] },
  { symbol: "maj11", title: "大十一和弦", rank: 47, required: [4, 11, 17], optional: [7, 14] },
  { symbol: "11", title: "十一和弦", rank: 42, required: [4, 10, 17], optional: [7, 14] },
  { symbol: "m11", title: "小十一和弦", rank: 51, required: [3, 10, 17], optional: [7, 14] },
  { symbol: "11sus4", title: "十一挂四和弦", rank: 28, required: [5, 10, 17], optional: [7, 14] },
  { symbol: "maj13", title: "大十三和弦", rank: 56, required: [4, 11, 21], optional: [7, 14, 18] },
  { symbol: "13", title: "十三和弦", rank: 59, required: [4, 10, 21], optional: [7, 14, 18] },
  { symbol: "m13", title: "小十三和弦", rank: 45, required: [3, 10, 21], optional: [7, 14] },
  { symbol: "13sus4", title: "十三挂四和弦", rank: 30, required: [5, 10, 21], optional: [7, 14] }
];

function analyzeTemplate(rootPitchClass, inputPitchClasses, shape) {
  const relativeIntervals = new Set(inputPitchClasses.map(pitchClass => ((pitchClass - rootPitchClass) % 12 + 12) % 12));
  const requiredIntervals = new Set(shape.required.map(interval => interval % 12));
  const optionalIntervals = new Set((shape.optional || []).map(interval => interval % 12));
  const missingRequired = [];
  const unknownNotes = [];
  for (const requiredInterval of requiredIntervals) {
    if (!relativeIntervals.has(requiredInterval)) missingRequired.push(requiredInterval);
  }
  for (const interval of relativeIntervals) {
    if (interval !== 0 && !requiredIntervals.has(interval) && !optionalIntervals.has(interval)) {
      unknownNotes.push(interval);
    }
  }
  return { missingRequired, unknownNotes };
}

function intervalDegreeText(interval) {
  const degreeNames = { 2: "9", 3: "♭3", 4: "3", 5: "11", 6: "♭5", 7: "5", 8: "♯5", 9: "13", 10: "♭7", 11: "7" };
  return degreeNames[interval] || `${interval}`;
}

function assessRoot(rootPitchClass, inputPitchClasses, bassPitchClass) {
  const candidates = [];
  for (const shape of CHORD_SHAPES) {
    const analysis = analyzeTemplate(rootPitchClass, inputPitchClasses, shape);
    const missingCount = analysis.missingRequired.length;
    const unknownCount = analysis.unknownNotes.length;
    const hasRootPitchClass = inputPitchClasses.some(pitchClass => ((pitchClass - rootPitchClass) % 12 + 12) % 12 === 0);
    let tier;
    let tags = [];
    let scoreAdjustment = 0;
    if (!hasRootPitchClass) {
      tier = "missing-root";
      tags = ["缺根音"];
      scoreAdjustment = -4;
    } else if (missingCount === 0 && unknownCount === 0) {
      tier = shape.optional ? "exact" : "perfect";
      tags = tier === "perfect" ? ["完美匹配"] : ["完整 voicing"];
      scoreAdjustment = tier === "perfect" ? 4 : 2.5;
    } else if (missingCount === 0 && unknownCount > 0 && unknownCount <= 2) {
      tier = "extended-fuzzy";
      tags = [`${unknownCount} 个附加色`];
      scoreAdjustment = -unknownCount * 0.52;
    } else if (missingCount === 1 && unknownCount <= 2 && inputPitchClasses.length >= 2) {
      tier = "approximate";
      tags = [`缺 ${intervalDegreeText(analysis.missingRequired[0])}`];
      scoreAdjustment = -2.2 - unknownCount * 8;
    } else {
      continue;
    }
    const rootPositionBonus = bassPitchClass === rootPitchClass ? 16 : 0;
    let label = `${CHORD_NOTE_NAMES[rootPitchClass]}${shape.symbol}`;
    if (bassPitchClass !== rootPitchClass) {
      if (!isChordTone(shape, rootPitchClass, bassPitchClass)) continue;
      if (isTriadShape(shape)) label += `/${CHORD_NOTE_NAMES[bassPitchClass]}`;
    }
    candidates.push({
      label,
      title: `${CHORD_NOTE_NAMES[rootPitchClass]}${shape.symbol}`,
      description: shape.title,
      tier,
      tags,
      score: shape.rank + scoreAdjustment + rootPositionBonus,
      unknownCount,
      shape,
      scoreRank: shape.rank,
      rootPitchClass,
      rootPosition: bassPitchClass === rootPitchClass
    });
  }
  return candidates;
}

function isChordTone(shape, rootPitchClass, pitchClass) {
  const relativeInterval = ((pitchClass - rootPitchClass) % 12 + 12) % 12;
  return shape.required.some(interval => interval % 12 === relativeInterval) ||
    (shape.optional || []).some(interval => interval % 12 === relativeInterval);
}

function isTriadShape(shape) {
  return shape.required.length === 2 && !(shape.optional && shape.optional.length);
}

function promoteSlashReadings(allResults, bassPitchClass, inputPitchClasses) {
  for (const result of allResults) {
    if (bassPitchClass === result.rootPitchClass) continue;
    const reducedPitchClasses = inputPitchClasses.filter(pitchClass => pitchClass !== bassPitchClass);
    if (reducedPitchClasses.length < 2) continue;
    const reducedResults = assessRoot(result.rootPitchClass, reducedPitchClasses, result.rootPitchClass);
    const viableBase = reducedResults.filter(candidate => {
      return ["perfect", "exact", "clean-exact"].includes(candidate.tier) &&
        candidate.scoreRank >= 70 &&
        isTriadShape(candidate.shape);
    }).filter(candidate => isChordTone(candidate.shape, result.rootPitchClass, bassPitchClass)).find(Boolean);
    if (viableBase && (result.tier === "extended-fuzzy" || result.tier === "clean-exact")) {
      result.label = viableBase.title;
      if (bassPitchClass !== result.rootPitchClass) result.label += `/${CHORD_NOTE_NAMES[bassPitchClass]}`;
      result.tier = "slash";
      result.tags = ["斜杠和弦"];
      result.score = Math.max(result.score, viableBase.scoreRank + 1);
      result.unknownCount = viableBase.unknownCount || 0;
    }
  }
}

function compareInterpretations(firstResult, secondResult) {
  const tierOrder = { perfect: 0, exact: 1, slash: 2, clean: 3, "extended-fuzzy": 4, approximate: 5, "missing-root": 6 };
  const hasPerfectBassCore = result => result.tier === "slash" && result.baseTier === "perfect";
  const effectiveTierOrder = result => {
    if (hasPerfectBassCore(result)) return tierOrder.exact;
    const baseTierOrder = tierOrder[result.tier] ?? 98;
    return result.tier === "perfect" && !result.rootPosition ? tierOrder.exact : baseTierOrder;
  };
  const firstTierOrder = effectiveTierOrder(firstResult);
  const secondTierOrder = effectiveTierOrder(secondResult);
  if (firstTierOrder !== secondTierOrder) return firstTierOrder - secondTierOrder;
  const slashCoreScore = result => result.scoreRank + 4;
  const firstScore = hasPerfectBassCore(firstResult) ? slashCoreScore(firstResult) : firstResult.score;
  const secondScore = hasPerfectBassCore(secondResult) ? slashCoreScore(secondResult) : secondResult.score;
  return secondScore - firstScore;
}

function collectSlashCandidates(inputPitchClasses, bassPitchClass) {
  const slashCandidates = [];
  for (let rootPitchClass = 0; rootPitchClass < 12; rootPitchClass++) {
    if (bassPitchClass === rootPitchClass) continue;
    const reducedPitchClasses = inputPitchClasses.filter(pitchClass => pitchClass !== bassPitchClass);
    if (reducedPitchClasses.length < 2) continue;
    const reducedResults = assessRoot(rootPitchClass, reducedPitchClasses, rootPitchClass);
    const bestBase = reducedResults.filter(candidate => {
      return ["perfect", "exact", "clean-exact"].includes(candidate.tier) &&
        candidate.scoreRank >= 70 &&
        isTriadShape(candidate.shape);
    }).filter(candidate => isChordTone(candidate.shape, rootPitchClass, bassPitchClass)).sort(compareInterpretations)[0];
    const hasSlashRoot = inputPitchClasses.some(pitchClass => ((pitchClass - rootPitchClass) % 12 + 12) % 12 === 0);
    if (!bestBase || !hasSlashRoot) continue;
    slashCandidates.push({
      label: `${bestBase.title}/${CHORD_NOTE_NAMES[bassPitchClass]}`,
      title: `${bestBase.title}/${CHORD_NOTE_NAMES[bassPitchClass]}`,
      description: `${bestBase.description} · 低音 ${CHORD_NOTE_NAMES[bassPitchClass]}`,
      tier: "slash",
      baseTier: bestBase.tier,
      tags: ["斜杠和弦"],
      score: bestBase.scoreRank + 2,
      unknownCount: bestBase.unknownCount || 0,
      shape: bestBase.shape,
      scoreRank: bestBase.scoreRank,
      rootPitchClass
    });
  }
  return slashCandidates;
}

/* 低音决定和声分段：新的最低音出现时切段，再用动态规划把相邻段合并成分解和弦。 */
const CHORD_MAX_SEGMENT_SPANS = 24;
const CHORD_MAX_SEGMENT_BEATS = 8;
const CHORD_MAX_SEGMENT_SECONDS = 12;
const CHORD_CONNECTION_GRACE_BEATS = 0.75;
const CHORD_SEGMENT_COST = 55;
const CHORD_SEGMENT_COVERAGE_BONUS = 16;
const CHORD_PARTIAL_SHAPE_PENALTY = 45;
const CHORD_BASS_CHORD_TONE_BONUS = 12;
const CHORD_THIRTEEN_PENALTY = 25;
const CHORD_UNKNOWN_NOTE_PENALTY = 8;
const CHORD_RECOMPUTE_INTERVAL_MS = 100;

const chordInterpretationCache = new Map();
const chordCache = {
  signature: "",
  segments: [],
  computedAt: -Infinity
};

function getChordInterpretationsFromPitchClasses(inputPitchClasses, bassPitchClass) {
  if (!inputPitchClasses.length) return [];
  let interpretations = [];
  for (let rootPitchClass = 0; rootPitchClass < 12; rootPitchClass++) {
    interpretations.push(...assessRoot(rootPitchClass, inputPitchClasses, bassPitchClass));
  }
  interpretations.push(...collectSlashCandidates(inputPitchClasses, bassPitchClass));
  interpretations = interpretations.filter(result =>
    ["perfect", "exact", "slash", "clean-exact", "extended-fuzzy"].includes(result.tier)
  );
  interpretations.sort(compareInterpretations);
  promoteSlashReadings(interpretations, bassPitchClass, inputPitchClasses);
  interpretations.sort(compareInterpretations);
  return interpretations;
}

function compareRollInterpretations(firstResult, secondResult, bassPitchClass) {
  const tierOrder = { perfect: 0, exact: 1, slash: 2, clean: 3, "extended-fuzzy": 4, approximate: 5, "missing-root": 6 };
  const hasPerfectBassCore = result => result.tier === "slash" && result.baseTier === "perfect";
  const isThirteen = result => result.tier !== "slash" && /13/.test(result.shape.symbol);
  const effectiveTierOrder = result => {
    if (isThirteen(result)) return tierOrder["extended-fuzzy"];
    if (hasPerfectBassCore(result)) return tierOrder.exact;
    const baseTierOrder = tierOrder[result.tier] ?? 98;
    return result.tier === "perfect" && !result.rootPosition ? tierOrder.exact : baseTierOrder;
  };
  const firstTierOrder = effectiveTierOrder(firstResult);
  const secondTierOrder = effectiveTierOrder(secondResult);
  if (firstTierOrder !== secondTierOrder) return firstTierOrder - secondTierOrder;
  const rollScore = result => {
    let score = hasPerfectBassCore(result) ? result.scoreRank + 4 : result.score;
    if (isThirteen(result)) score -= CHORD_THIRTEEN_PENALTY;
    score -= (result.unknownCount || 0) * CHORD_UNKNOWN_NOTE_PENALTY;
    if (isChordTone(result.shape, result.rootPitchClass, bassPitchClass)) {
      score += CHORD_BASS_CHORD_TONE_BONUS;
    }
    return score;
  };
  return rollScore(secondResult) - rollScore(firstResult);
}

function chordInterpretationFor(pitchClasses, bassPitchClass) {
  const sorted = [...pitchClasses].sort((a, b) => a - b);
  const key = `${sorted.join(",")}/${bassPitchClass}`;
  if (!chordInterpretationCache.has(key)) {
    const interpretations = getChordInterpretationsFromPitchClasses(sorted, bassPitchClass);
    interpretations.sort((first, second) => compareRollInterpretations(first, second, bassPitchClass));
    chordInterpretationCache.set(key, interpretations[0] || null);
  }
  return chordInterpretationCache.get(key);
}

function chordMaxHeapPush(heap, item) {
  heap.push(item);
  let index = heap.length - 1;
  while (index > 0) {
    const parent = (index - 1) >> 1;
    if (heap[parent].release >= heap[index].release) break;
    [heap[parent], heap[index]] = [heap[index], heap[parent]];
    index = parent;
  }
}

function chordMaxHeapPop(heap) {
  const top = heap[0];
  const last = heap.pop();
  if (heap.length) {
    heap[0] = last;
    let index = 0;
    while (true) {
      const left = index * 2 + 1;
      const right = left + 1;
      let largest = index;
      if (left < heap.length && heap[left].release > heap[largest].release) largest = left;
      if (right < heap.length && heap[right].release > heap[largest].release) largest = right;
      if (largest === index) break;
      [heap[index], heap[largest]] = [heap[largest], heap[index]];
      index = largest;
    }
  }
  return top;
}

function buildBassSpans(notes, releaseTickOf) {
  if (!notes.length) return [];
  const startsAt = new Map();
  const releasesAt = new Map();
  const times = new Set();
  const releases = new WeakMap();
  for (const note of notes) {
    const release = releaseTickOf(note);
    releases.set(note, release);
    times.add(note.start);
    times.add(release);
    if (!startsAt.has(note.start)) startsAt.set(note.start, []);
    startsAt.get(note.start).push(note);
    if (!releasesAt.has(release)) releasesAt.set(release, []);
    releasesAt.get(release).push(note);
  }
  const sortedTimes = [...times].sort((a, b) => a - b);
  const pitchCounts = new Int16Array(128);
  const classCounts = new Int16Array(12);
  const activeNotes = new Set();
  const releaseHeap = [];
  const spans = [];
  let spanBassPc = null;
  let spanStart = 0;
  let spanBassPitch = 0;
  let spanTopPitch = 0;
  let spanActiveMask = 0;
  let spanMaxRelease = -Infinity;

  const startSpan = time => {
    let bassPitch = -1;
    for (let pitch = 0; pitch < 128; pitch++) {
      if (pitchCounts[pitch] > 0) { bassPitch = pitch; break; }
    }
    let topPitch = -1;
    for (let pitch = 127; pitch >= 0; pitch--) {
      if (pitchCounts[pitch] > 0) { topPitch = pitch; break; }
    }
    let mask = 0;
    for (let pitchClass = 0; pitchClass < 12; pitchClass++) {
      if (classCounts[pitchClass] > 0) mask |= 1 << pitchClass;
    }
    spanStart = time;
    spanBassPitch = bassPitch;
    spanTopPitch = topPitch;
    spanActiveMask = mask;
    spanMaxRelease = releaseHeap.length ? releaseHeap[0].release : -Infinity;
  };

  const closeSpan = time => {
    if (spanBassPc === null) return;
    spans.push({
      start: spanStart,
      end: time,
      startBassPitch: spanBassPitch,
      startTopPitch: spanTopPitch,
      startActiveMask: spanActiveMask,
      startMaxRelease: spanMaxRelease,
      notesStarting: []
    });
  };

  for (const time of sortedTimes) {
    const startNotes = startsAt.get(time) || [];
    for (const note of releasesAt.get(time) || []) {
      pitchCounts[note.pitch]--;
      classCounts[note.pitch % 12]--;
      activeNotes.delete(note);
    }
    for (const note of startNotes) {
      pitchCounts[note.pitch]++;
      classCounts[note.pitch % 12]++;
      activeNotes.add(note);
      chordMaxHeapPush(releaseHeap, { release: releases.get(note), note });
    }
    while (releaseHeap.length && !activeNotes.has(releaseHeap[0].note)) chordMaxHeapPop(releaseHeap);
    let bassPitch = -1;
    for (let pitch = 0; pitch < 128; pitch++) {
      if (pitchCounts[pitch] > 0) { bassPitch = pitch; break; }
    }
    const bassPc = bassPitch >= 0 ? bassPitch % 12 : null;
    const startedLowest = bassPitch >= 0 && startNotes.some(note => note.pitch === bassPitch);
    if (bassPc === null) {
      closeSpan(time);
      spanBassPc = null;
      continue;
    }
    if (spanBassPc === null) {
      startSpan(time);
      spanBassPc = bassPc;
      continue;
    }
    if (bassPc !== spanBassPc && startedLowest) {
      closeSpan(time);
      startSpan(time);
      spanBassPc = bassPc;
    }
  }
  if (spanBassPc !== null) closeSpan(sortedTimes[sortedTimes.length - 1]);

  for (const note of notes) {
    let low = 0;
    let high = spans.length - 1;
    let found = -1;
    while (low <= high) {
      const middle = (low + high) >> 1;
      if (spans[middle].start <= note.start) {
        found = middle;
        low = middle + 1;
      } else {
        high = middle - 1;
      }
    }
    if (found >= 0 && note.start < spans[found].end) spans[found].notesStarting.push(note);
  }
  return spans;
}

function chordSegmentValue(interpretation, spanCount) {
  let value = interpretation.score;
  if (interpretation.shape.required.length === 1 && interpretation.shape.symbol !== "5") {
    value -= CHORD_PARTIAL_SHAPE_PENALTY;
  }
  value -= CHORD_SEGMENT_COST;
  value += spanCount * CHORD_SEGMENT_COVERAGE_BONUS;
  return value;
}

function chordSegmentDisplayable(interpretation, pitchClassCount, value) {
  if (value <= 0) return false;
  if (pitchClassCount >= 3) return true;
  return pitchClassCount === 2 && interpretation.shape.symbol === "5";
}

function detectChords() {
  const releaseCache = new WeakMap();
  const releaseTickOf = note => {
    if (!releaseCache.has(note)) releaseCache.set(note, pedalReleaseTick(note));
    return releaseCache.get(note);
  };
  const spans = buildBassSpans(state.notes, releaseTickOf);
  const count = spans.length;
  if (!count) return [];
  const best = new Array(count + 1).fill(-Infinity);
  const previous = new Array(count + 1).fill(-1);
  const picked = new Array(count + 1).fill(null);
  best[0] = 0;

  for (let startIndex = 0; startIndex < count; startIndex++) {
    if (best[startIndex] === -Infinity) continue;
    if (best[startIndex] > best[startIndex + 1]) {
      best[startIndex + 1] = best[startIndex];
      previous[startIndex + 1] = startIndex;
      picked[startIndex + 1] = null;
    }
    const section = sectionAtTick(spans[startIndex].start).section;
    const beatTicks = beatTicksOf(section);
    const maxSpan = Math.min(
      beatTicks * CHORD_MAX_SEGMENT_BEATS,
      TIME_UNITS_PER_SECOND * CHORD_MAX_SEGMENT_SECONDS
    );
    const graceTicks = beatTicks * CHORD_CONNECTION_GRACE_BEATS;
    const pitchClasses = new Set();
    for (let pitchClass = 0; pitchClass < 12; pitchClass++) {
      if (spans[startIndex].startActiveMask & (1 << pitchClass)) pitchClasses.add(pitchClass);
    }
    let lowestPitch = spans[startIndex].startBassPitch;
    let highestPitch = spans[startIndex].startTopPitch;
    let segmentEnd = spans[startIndex].startMaxRelease;
    for (let endIndex = startIndex; endIndex < count && endIndex - startIndex < CHORD_MAX_SEGMENT_SPANS; endIndex++) {
      if (spans[endIndex].start - spans[startIndex].start > maxSpan) break;
      if (endIndex > startIndex && spans[endIndex].start > segmentEnd + graceTicks) break;
      for (const note of spans[endIndex].notesStarting) {
        pitchClasses.add(((note.pitch % 12) + 12) % 12);
        if (note.pitch < lowestPitch) lowestPitch = note.pitch;
        if (note.pitch > highestPitch) highestPitch = note.pitch;
        segmentEnd = Math.max(segmentEnd, releaseTickOf(note));
      }
      if (pitchClasses.size < 2) continue;
      const interpretation = chordInterpretationFor(pitchClasses, ((lowestPitch % 12) + 12) % 12);
      if (!interpretation) continue;
      const value = chordSegmentValue(interpretation, endIndex - startIndex + 1);
      if (!chordSegmentDisplayable(interpretation, pitchClasses.size, value)) continue;
      const candidate = best[startIndex] + value;
      if (candidate > best[endIndex + 1]) {
        best[endIndex + 1] = candidate;
        previous[endIndex + 1] = startIndex;
        picked[endIndex + 1] = {
          start: spans[startIndex].start,
          end: segmentEnd,
          topPitch: highestPitch,
          bottomPitch: lowestPitch,
          pitchClasses: [...pitchClasses],
          interpretation,
          value
        };
      }
    }
  }

  const pickedSegments = [];
  let index = count;
  while (index > 0) {
    const item = picked[index];
    if (item) pickedSegments.push(item);
    index = previous[index];
  }
  pickedSegments.reverse();

  const segments = [];
  for (const segment of pickedSegments) {
    const previousSegment = segments[segments.length - 1];
    if (previousSegment &&
        previousSegment.interpretation.label === segment.interpretation.label &&
        segment.start < previousSegment.end - 1) {
      previousSegment.end = Math.max(previousSegment.end, segment.end);
      previousSegment.topPitch = Math.max(previousSegment.topPitch, segment.topPitch);
      previousSegment.bottomPitch = Math.min(previousSegment.bottomPitch, segment.bottomPitch);
      continue;
    }
    segments.push({ ...segment, label: segment.interpretation.label });
  }
  return segments;
}

function chordSignature() {
  let first = 2166136261;
  let second = 0;
  const mix = value => {
    first = Math.imul(first ^ value, 16777619);
    second = Math.imul(second ^ (value + 0x9e3779b9), 2246822519);
  };
  mix(state.notes.length);
  for (const note of state.notes) {
    mix(Math.round(note.start * 2));
    mix(Math.round(note.dur * 2));
    mix(note.pitch | 0);
  }
  mix(state.sections.length);
  for (const section of state.sections) {
    mix(section.bpm | 0);
    mix(section.beatsPerBar | 0);
    mix(Math.round(section.lengthTicks * 2));
  }
  mix(state.pedals.length);
  for (const pedal of state.pedals) {
    mix(Math.round(pedal.downTick * 2));
    mix(Number.isFinite(pedal.upTick) ? Math.round(pedal.upTick * 2) : 0);
  }
  return `${first}:${second}`;
}

function getChordSegments() {
  if (!state.chordLabels) return [];
  const signature = chordSignature();
  const now = performance.now();
  if (signature !== chordCache.signature && now - chordCache.computedAt >= CHORD_RECOMPUTE_INTERVAL_MS) {
    chordCache.signature = signature;
    chordCache.computedAt = now;
    chordCache.segments = detectChords();
  }
  return chordCache.segments;
}

function drawChordLabels(width, height) {
  const segments = getChordSegments();
  if (!segments.length) return;
  const rowHeight = state.view.rowHeight;
  const fontSize = Math.round(clamp(rowHeight * 1.85, 16, 42));
  rollCtx.save();
  rollCtx.font = `600 ${fontSize}px "Segoe UI", "Microsoft YaHei", sans-serif`;
  rollCtx.textAlign = "left";
  rollCtx.textBaseline = "alphabetic";
  rollCtx.fillStyle = "rgba(255, 255, 255, .38)";
  rollCtx.shadowColor = "rgba(0, 0, 0, .32)";
  rollCtx.shadowBlur = 5;
  const labelRects = [];
  for (const segment of segments) {
    const topY = yOfPitch(segment.topPitch);
    const bottomY = yOfPitch(segment.bottomPitch) + rowHeight;
    if (bottomY < 0 || topY > height) continue;
    const x = xOfTick(segment.start) + 4;
    if (x > width) continue;
    const labelWidth = rollCtx.measureText(segment.label).width;
    if (x + labelWidth < 0) continue;
    const baseline = Math.max(fontSize + 2, topY - 6);
    const rect = { left: x, right: x + labelWidth, top: baseline - fontSize, bottom: baseline + 4 };
    const overlaps = labelRects.some(other =>
      rect.left < other.right + 6 &&
      rect.right > other.left - 6 &&
      rect.top < other.bottom + 4 &&
      rect.bottom > other.top - 4
    );
    if (overlaps) continue;
    labelRects.push(rect);
    rollCtx.fillText(segment.label, x, baseline);
  }
  rollCtx.restore();
}

function currentLivePitches() {
  const pitches = new Set();
  for (const pitch of state.activePitches.keys()) pitches.add(pitch);
  for (const pitch of state.sustainedPitches.keys()) pitches.add(pitch);
  for (const pitch of state.flashPitches) pitches.add(pitch);
  for (const pitch of state.playbackPitches) pitches.add(pitch);
  return [...pitches].sort((a, b) => a - b);
}

function currentLiveChordLabel() {
  const pitches = currentLivePitches();
  if (pitches.length < 2) return "";
  const pitchClasses = new Set(pitches.map(pitch => ((pitch % 12) + 12) % 12));
  if (pitchClasses.size < 2) return "";
  const interpretation = chordInterpretationFor(pitchClasses, ((pitches[0] % 12) + 12) % 12);
  if (!interpretation) return "";
  if (pitchClasses.size < 3 && interpretation.shape.symbol !== "5") return "";
  return interpretation.label;
}

function drawLiveChord(width) {
  const label = currentLiveChordLabel();
  if (!label) return;
  let fontSize = 14;
  keyboardCtx.save();
  keyboardCtx.textAlign = "center";
  keyboardCtx.textBaseline = "middle";
  let textWidth = 0;
  for (; fontSize >= 8; fontSize--) {
    keyboardCtx.font = `600 ${fontSize}px "Segoe UI", "Microsoft YaHei", sans-serif`;
    textWidth = keyboardCtx.measureText(label).width;
    if (textWidth <= width - 12) break;
  }
  if (fontSize < 8) fontSize = 8;
  const boxWidth = Math.min(width - 4, Math.ceil(textWidth) + 10);
  const boxHeight = fontSize + 8;
  const boxX = Math.round((width - boxWidth) / 2);
  const boxY = 4;
  keyboardCtx.fillStyle = "rgba(10, 12, 16, .84)";
  keyboardCtx.fillRect(boxX, boxY, boxWidth, boxHeight);
  keyboardCtx.strokeStyle = "rgba(255, 255, 255, .14)";
  keyboardCtx.strokeRect(boxX + .5, boxY + .5, boxWidth - 1, boxHeight - 1);
  keyboardCtx.fillStyle = "#f5f7fb";
  keyboardCtx.fillText(label, width / 2, boxY + boxHeight / 2 + .5);
  keyboardCtx.restore();
}

function drawRuler() {
  const { width, height } = canvasSize(rulerCanvas, rulerCtx);
  rulerCtx.clearRect(0, 0, width, height);
  rulerCtx.fillStyle = "#16191f";
  rulerCtx.fillRect(0, 0, width, height);
  const endTick = tickAtX(width);
  const starts = sectionStarts();
  rulerCtx.font = "10px Segoe UI, sans-serif";
  rulerCtx.textBaseline = "middle";
  rulerCtx.textAlign = "left";

  for (let index = 0; index < state.sections.length; index++) {
    const section = state.sections[index];
    const sectionStart = starts[index];
    const sectionEnd = index + 1 < starts.length ? starts[index + 1] : Infinity;
    if (sectionEnd <= state.view.scrollTick || sectionStart >= endTick) continue;

    const beatTicks = beatTicksOf(section);
    const pixelsPerBeat = state.view.pxPerSecond * 60 / section.bpm;
    const barWidth = pixelsPerBeat * section.beatsPerBar;
    const from = Math.max(sectionStart, state.view.scrollTick);
    const to = Math.min(sectionEnd, endTick);
    const firstBeat = Math.max(0, Math.ceil((from - sectionStart) / beatTicks - 1e-9));
    const lastBeat = Math.floor((to - sectionStart) / beatTicks + 1e-9);

    for (let beat = firstBeat; beat <= lastBeat; beat++) {
      if (beat % section.beatsPerBar !== 0) continue;
      const tick = sectionStart + beat * beatTicks;
      if (tick >= sectionEnd) continue;
      const x = Math.round(xOfTick(tick)) + .5;
      if (x < -20 || x > width + 20) continue;
      rulerCtx.strokeStyle = "#495260";
      rulerCtx.beginPath();
      rulerCtx.moveTo(x, 24);
      rulerCtx.lineTo(x, height);
      rulerCtx.stroke();
      if (barWidth >= 26) {
        rulerCtx.fillStyle = "#a8adb6";
        rulerCtx.fillText(String(beat / section.beatsPerBar + 1), x + 4, 20);
      }
    }

    if (pixelsPerBeat >= 12) {
      for (let beat = firstBeat; beat <= lastBeat; beat++) {
        if (beat % section.beatsPerBar === 0) continue;
        const tick = sectionStart + beat * beatTicks;
        if (tick >= sectionEnd) continue;
        const x = Math.round(xOfTick(tick)) + .5;
        if (x < -20 || x > width + 20) continue;
        rulerCtx.strokeStyle = "#31363f";
        rulerCtx.beginPath();
        rulerCtx.moveTo(x, 30);
        rulerCtx.lineTo(x, height);
        rulerCtx.stroke();
      }
    }
  }

  for (let index = 0; index < starts.length; index++) {
    const x = Math.round(xOfTick(starts[index])) + .5;
    if (x < -12 || x > width + 12) continue;
    const selected = state.selectedSectionId === index;
    const showLabel = state.hoverSectionId !== null
      ? state.hoverSectionId === index
      : selected;
    rulerCtx.strokeStyle = selected ? "#c4b5fd" : "#a78bfa";
    rulerCtx.lineWidth = selected ? 2 : 1.4;
    rulerCtx.beginPath();
    rulerCtx.moveTo(x, 0);
    rulerCtx.lineTo(x, height);
    rulerCtx.stroke();
    rulerCtx.lineWidth = 1;
    rulerCtx.fillStyle = selected ? "#c4b5fd" : "#a78bfa";
    rulerCtx.beginPath();
    rulerCtx.moveTo(x, 0);
    rulerCtx.lineTo(x + 10, 0);
    rulerCtx.lineTo(x, 11);
    rulerCtx.closePath();
    rulerCtx.fill();
    if (showLabel) {
      const section = state.sections[index];
      const label = `第 ${index + 1} 节 · ${section.bpm} BPM · ${section.beatsPerBar}/4`;
      const labelWidth = rulerCtx.measureText(label).width;
      const labelX = x + 12 + labelWidth > width ? Math.max(0, x - 12 - labelWidth) : x + 12;
      rulerCtx.fillStyle = "#d8ccff";
      rulerCtx.fillText(label, labelX, 9);
    }
  }

  const cursorX = xOfTick(state.cursor);
  if (cursorX >= 0 && cursorX <= width) {
    rulerCtx.strokeStyle = THEME_COLOR;
    rulerCtx.lineWidth = 1.5;
    rulerCtx.beginPath();
    rulerCtx.moveTo(cursorX, 0);
    rulerCtx.lineTo(cursorX, height);
    rulerCtx.stroke();
    rulerCtx.lineWidth = 1;
  }
}

function drawKeyboard() {
  const { width, height } = canvasSize(keyboardCanvas, keyboardCtx);
  keyboardCtx.clearRect(0, 0, width, height);
  keyboardCtx.fillStyle = "#16191f";
  keyboardCtx.fillRect(0, 0, width, height);
  const topPitch = clamp(Math.ceil(state.view.scrollPitch), 0, 127);
  const bottomPitch = clamp(Math.floor(state.view.scrollPitch - height / state.view.rowHeight), 0, 127);
  keyboardCtx.textBaseline = "middle";
  keyboardCtx.font = "9px Segoe UI, sans-serif";

  for (let pitch = topPitch; pitch >= bottomPitch; pitch--) {
    if (pitch < NOTE_MIN - 12 || pitch > NOTE_MAX + 12) continue;
    const y = yOfPitch(pitch);
    const black = isBlackKey(pitch);
    const active = state.activePitches.has(pitch) ||
      state.sustainedPitches.has(pitch) ||
      state.flashPitches.has(pitch) ||
      state.playbackPitches.has(pitch);
    keyboardCtx.fillStyle = active
      ? (black ? "#1e40af" : "#93c5fd")
      : (black ? "#14161a" : "#d9dde3");
    keyboardCtx.fillRect(0, y, width - 1, state.view.rowHeight);
    keyboardCtx.strokeStyle = "#2b303a";
    keyboardCtx.beginPath();
    keyboardCtx.moveTo(0, y + .5);
    keyboardCtx.lineTo(width - 1, y + .5);
    keyboardCtx.stroke();
    if (pitch % 12 === 0) {
      keyboardCtx.fillStyle = "#4b515a";
      keyboardCtx.fillText(pitchName(pitch), width - 27, y + state.view.rowHeight / 2);
    }
  }

  keyboardCtx.strokeStyle = "#2b303a";
  keyboardCtx.beginPath();
  keyboardCtx.moveTo(width - .5, 0);
  keyboardCtx.lineTo(width - .5, height);
  keyboardCtx.stroke();
  drawLiveChord(width);
}

function drawGrid(width, height) {
  const startTick = state.view.scrollTick;
  const endTick = tickAtX(width);
  const drawLine = (tick, color, lineWidth = 1) => {
    const x = Math.round(xOfTick(tick)) + .5;
    if (x < -1 || x > width + 1) return;
    rollCtx.strokeStyle = color;
    rollCtx.lineWidth = lineWidth;
    rollCtx.beginPath();
    rollCtx.moveTo(x, 0);
    rollCtx.lineTo(x, height);
    rollCtx.stroke();
  };

  const starts = sectionStarts();
  for (let index = 0; index < state.sections.length; index++) {
    const section = state.sections[index];
    const sectionStart = starts[index];
    const sectionEnd = index + 1 < starts.length ? starts[index + 1] : Infinity;
    if (sectionEnd <= startTick || sectionStart >= endTick) continue;

    const beatTicks = beatTicksOf(section);
    const barTicks = barTicksOf(section);
    const pixelsPerBeat = state.view.pxPerSecond * 60 / section.bpm;
    const from = Math.max(sectionStart, startTick);
    const to = Math.min(sectionEnd, endTick);

    const firstBar = Math.max(0, Math.ceil((from - sectionStart) / barTicks - 1e-9));
    const lastBar = Math.floor((to - sectionStart) / barTicks + 1e-9);
    for (let bar = firstBar; bar <= lastBar; bar++) {
      const tick = sectionStart + bar * barTicks;
      if (tick >= sectionEnd) continue;
      drawLine(tick, "#3d434d", 1.3);
    }

    if (pixelsPerBeat > 18) {
      const firstBeat = Math.max(0, Math.ceil((from - sectionStart) / beatTicks - 1e-9));
      const lastBeat = Math.floor((to - sectionStart) / beatTicks + 1e-9);
      for (let beat = firstBeat; beat <= lastBeat; beat++) {
        if (beat % section.beatsPerBar === 0) continue;
        const tick = sectionStart + beat * beatTicks;
        if (tick >= sectionEnd) continue;
        drawLine(tick, "#2e333c");
      }
    }

    if (pixelsPerBeat / state.gridDivision > 10) {
      const step = beatTicks / state.gridDivision;
      const first = Math.max(0, Math.ceil((from - sectionStart) / step - 1e-9));
      const last = Math.floor((to - sectionStart) / step + 1e-9);
      for (let sub = first; sub <= last; sub++) {
        if (sub % state.gridDivision === 0) continue;
        const tick = sectionStart + sub * step;
        if (tick >= sectionEnd) continue;
        drawLine(tick, "#232830");
      }
    }
  }

  for (let octave = 1; octave <= 9; octave++) {
    const y = Math.round(yOfPitch(octave * 12) + state.view.rowHeight) + .5;
    if (y >= 0 && y <= height) {
      rollCtx.strokeStyle = "#272c34";
      rollCtx.beginPath();
      rollCtx.moveTo(0, y);
      rollCtx.lineTo(width, y);
      rollCtx.stroke();
    }
  }
}

function drawSectionFlags(width, height) {
  const starts = sectionStarts();
  rollCtx.save();
  rollCtx.globalAlpha = .72;
  rollCtx.strokeStyle = "#a78bfa";
  rollCtx.lineWidth = 1.2;
  for (const tick of starts) {
    const x = Math.round(xOfTick(tick)) + .5;
    if (x < -1 || x > width + 1) continue;
    rollCtx.beginPath();
    rollCtx.moveTo(x, 0);
    rollCtx.lineTo(x, height);
    rollCtx.stroke();
  }
  rollCtx.restore();
}

function drawPitchStripes(width, height) {
  const rowHeight = state.view.rowHeight;
  const firstPitch = Math.ceil(state.view.scrollPitch);
  const lastPitch = Math.ceil(state.view.scrollPitch - height / rowHeight);

  for (let pitch = firstPitch; pitch >= lastPitch; pitch--) {
    const y = yOfPitch(pitch);
    if (y + rowHeight < 0 || y > height) continue;
    rollCtx.fillStyle = isBlackKey(pitch)
      ? "rgba(0, 0, 0, .16)"
      : "rgba(255, 255, 255, .032)";
    rollCtx.fillRect(0, y, width, rowHeight);
  }
}

function noteRect(x, y, width, height) {
  rollCtx.beginPath();
  rollCtx.rect(x, y, width, height);
}

function drawNotes(width, height) {
  for (const note of state.notes) {
    const x = xOfTick(note.start);
    const noteWidth = Math.max(2.5, note.dur * state.view.pxPerSecond / TIME_UNITS_PER_SECOND);
    const y = yOfPitch(note.pitch) + 2;
    const rowBottom = y + state.view.rowHeight - 4;
    if (rowBottom < -10 || y > height + 10) continue;
    const velocityAlpha = 0.24 + (note.velocity / 127) * 0.76;
    const selected = state.selected.has(note.id);
    const playing = state.playbackNoteIds.has(note.id);
    const baseColor = selected ? THEME_COLOR : playing ? "#60a5fa" : "#dbeafe";
    const fillAlpha = playing ? Math.max(velocityAlpha, 0.7) : velocityAlpha;
    const releaseTick = note.start + note.dur;
    const sustainEndTick = state.pedals
      .filter(pedal => Number.isFinite(pedal.upTick) &&
        pedal.downTick <= releaseTick && pedal.upTick > releaseTick)
      .reduce((latest, pedal) => Math.max(latest, pedal.upTick), releaseTick);
    const sustainWidth = (sustainEndTick - releaseTick) * state.view.pxPerSecond / TIME_UNITS_PER_SECOND;
    if (sustainWidth > 0.5 && x + noteWidth < width + 10) {
      rollCtx.globalAlpha = fillAlpha * 0.16;
      rollCtx.fillStyle = note.warning ? "#fde68a" : baseColor;
      noteRect(x + noteWidth, y, sustainWidth, rowBottom - y);
      rollCtx.fill();
      rollCtx.globalAlpha = 1;
    }

    rollCtx.globalAlpha = fillAlpha;
    rollCtx.fillStyle = note.warning ? "#fde68a" : baseColor;
    noteRect(x, y, noteWidth, rowBottom - y);
    rollCtx.fill();
    rollCtx.globalAlpha = 1;

    if (selected || playing || noteWidth > 14) {
      rollCtx.strokeStyle = selected
        ? THEME_COLOR
        : playing ? "#93c5fd" : "rgba(15, 20, 26, .45)";
      noteRect(x + .5, y + .5, noteWidth - 1, rowBottom - y - 1);
      rollCtx.stroke();
    }

    if (note.warning && noteWidth > 9) {
      rollCtx.fillStyle = "#b45309";
      rollCtx.beginPath();
      rollCtx.arc(x + noteWidth - 7, y + 6, 4, 0, Math.PI * 2);
      rollCtx.fill();
      rollCtx.fillStyle = "#fffbeb";
      rollCtx.font = "bold 7px sans-serif";
      rollCtx.textAlign = "center";
      rollCtx.fillText("!", x + noteWidth - 7, y + 7);
      rollCtx.textAlign = "left";
    }
  }
}

function selectedPedals() {
  return state.pedals.filter(pedal => state.selectedPedals.has(pedal.id));
}

function selectionBounds() {
  const notes = selectedNotes();
  const pedals = selectedPedals().filter(pedal => Number.isFinite(pedal.upTick));
  const times = [
    ...notes.map(note => note.start),
    ...notes.map(note => note.start + note.dur),
    ...pedals.map(pedal => pedal.downTick),
    ...pedals.map(pedal => pedal.upTick)
  ];
  if (!times.length) return null;
  return {
    startTick: Math.min(...times),
    endTick: Math.max(...times),
    topPitch: notes.length ? notes.reduce((max, note) => Math.max(max, note.pitch), -Infinity) : 127,
    bottomPitch: notes.length ? notes.reduce((min, note) => Math.min(min, note.pitch), Infinity) : 0
  };
}

function nearSelectionScaleHandle(point) {
  const bounds = selectionBounds();
  if (!bounds) return false;
  const right = xOfTick(bounds.endTick);
  const top = yOfPitch(bounds.topPitch) - 4;
  const bottom = yOfPitch(bounds.bottomPitch) + state.view.rowHeight + 4;
  return point.x >= right - 7 && point.x <= right + 7 &&
    point.y >= top && point.y <= bottom;
}

function drawSelectionBounds(width) {
  const bounds = selectionBounds();
  if (!bounds) return;
  const left = xOfTick(bounds.startTick);
  const right = xOfTick(bounds.endTick);
  const top = yOfPitch(bounds.topPitch) - 4;
  const bottom = yOfPitch(bounds.bottomPitch) + state.view.rowHeight + 4;
  if (right < -10 || left > width + 10) return;

  rollCtx.save();
  rollCtx.setLineDash([6, 4]);
  rollCtx.strokeStyle = THEME_COLOR;
  rollCtx.lineWidth = 1.2;
  rollCtx.strokeRect(left, top, right - left, bottom - top);
  rollCtx.setLineDash([]);
  rollCtx.fillStyle = THEME_COLOR;
  rollCtx.fillRect(right - 1.25, top, 2.5, bottom - top);
  rollCtx.restore();
}

function drawCursor(width, height) {
  const x = xOfTick(state.cursor);
  rollCtx.strokeStyle = THEME_COLOR;
  rollCtx.lineWidth = 1.5;
  rollCtx.beginPath();
  rollCtx.moveTo(x, 0);
  rollCtx.lineTo(x, height);
  rollCtx.stroke();
  rollCtx.lineWidth = 1;
}

function pedalAt(point) {
  if (!state.pedalSelectable) return null;
  let result = null;
  let nearest = 7;
  for (const pedal of state.pedals) {
    const edges = [["down", pedal.downTick]];
    if (Number.isFinite(pedal.upTick)) edges.push(["up", pedal.upTick]);
    for (const [edge, tick] of edges) {
      const distance = Math.abs(xOfTick(tick) - point.x);
      if (distance <= nearest) {
        nearest = distance;
        result = { pedal, edge };
      }
    }
  }
  return result;
}

function drawPedals(width, height) {
  for (const pedal of state.pedals) {
    const downX = xOfTick(pedal.downTick);
    const selected = state.selectedPedals.has(pedal.id);
    if (Number.isFinite(pedal.upTick)) {
      const fillLeft = Math.min(downX, xOfTick(pedal.upTick));
      const fillRight = Math.max(downX, xOfTick(pedal.upTick));
      if (fillRight >= 0 && fillLeft <= width) {
        rollCtx.fillStyle = selected ? "rgba(255, 255, 255, .070)" : "rgba(255, 255, 255, .038)";
        rollCtx.fillRect(fillLeft, 0, fillRight - fillLeft, height);
      }
    }
  }
}

function drawMarquee(width, height) {
  const interaction = state.interaction;
  if (!interaction || interaction.mode !== "marquee") return;
  const x = Math.min(interaction.startX, interaction.currentX);
  const y = Math.min(interaction.startY, interaction.currentY);
  const w = Math.abs(interaction.currentX - interaction.startX);
  const h = Math.abs(interaction.currentY - interaction.startY);
  rollCtx.fillStyle = "rgba(125, 211, 252, .10)";
  rollCtx.fillRect(x, y, w, h);
  rollCtx.strokeStyle = "rgba(125, 211, 252, .70)";
  rollCtx.strokeRect(x + .5, y + .5, w, h);
}

function updatePlaybackState() {
  if (!state.running) {
    if (state.playbackPitches.size) state.playbackPitches.clear();
    if (state.playbackNoteIds.size) state.playbackNoteIds.clear();
    return;
  }
  state.playbackPitches.clear();
  state.playbackNoteIds.clear();
  const tick = state.cursor;
  for (const note of state.notes) {
    if (note.warning || note.start > tick) continue;
    if (tick < pedalReleaseTick(note)) {
      state.playbackNoteIds.add(note.id);
      state.playbackPitches.add(note.pitch);
    }
  }
}

function updatePlayheadFromAudio() {
  if (!state.running || !playback || !state.audio) return;
  const elapsed = Math.max(0, state.audio.currentTime - playback.startCtxTime);
  state.cursor = Math.max(0, playback.startTick + elapsed * TIME_UNITS_PER_SECOND);
  if (sectionIndexAtTick(state.cursor) !== state.shownSectionIndex) syncSectionControls();
}

function pauseFollow() {
  state.view.follow = false;
  state.view.followLastTick = state.cursor;
  state.view.followPauseUntil = performance.now() + FOLLOW_PAUSE_MS;
}

function followPlayhead(width, dt) {
  const view = state.view;
  if (!state.running || !playback) {
    view.follow = false;
    view.followLastTick = state.cursor;
    return;
  }
  if (state.interaction || performance.now() < view.followPauseUntil) {
    view.followLastTick = state.cursor;
    return;
  }

  const cursorX = xOfTick(state.cursor);
  if (!view.follow) {
    view.followLastTick = state.cursor;
    if (cursorX < width * FOLLOW_RIGHT_RATIO) return;
    view.follow = true;
  }

  const delta = state.cursor - view.followLastTick;
  view.followLastTick = state.cursor;
  if (delta > 0 && delta < TIME_UNITS_PER_SECOND * 0.5) {
    view.scrollTick += delta;
  }

  const targetScroll = state.cursor
    - width * FOLLOW_TARGET_RATIO * TIME_UNITS_PER_SECOND / view.pxPerSecond;
  const alpha = 1 - Math.exp(-Math.max(0.001, Math.min(0.1, dt)) / FOLLOW_TIME_CONSTANT);
  view.scrollTick += (targetScroll - view.scrollTick) * alpha;
}

let lastFrameTime = 0;

function render(timestamp) {
  const now = typeof timestamp === "number" ? timestamp : performance.now();
  const dt = lastFrameTime > 0
    ? Math.min(0.1, Math.max(0.001, (now - lastFrameTime) / 1000))
    : 1 / 60;
  lastFrameTime = now;
  const { width, height } = canvasSize(rollCanvas, rollCtx);
  updatePlayheadFromAudio();
  updatePlaybackState();
  followPlayhead(width, dt);
  rollCtx.clearRect(0, 0, width, height);
  rollCtx.fillStyle = "#12151a";
  rollCtx.fillRect(0, 0, width, height);
  drawPitchStripes(width, height);
  drawGrid(width, height);
  drawSectionFlags(width, height);
  drawNotes(width, height);
  drawSelectionBounds(width);
  drawPedals(width, height);
  drawChordLabels(width, height);
  drawCursor(width, height);
  drawMarquee(width, height);
  drawRuler();
  drawKeyboard();
  updateZoomControl();
  updateViewScrollBar();
  requestAnimationFrame(render);
}

function noteAt(x, y) {
  for (let index = state.notes.length - 1; index >= 0; index--) {
    const note = state.notes[index];
    const nx = xOfTick(note.start);
    const ny = yOfPitch(note.pitch);
    const nw = Math.max(3, note.dur * state.view.pxPerSecond / TIME_UNITS_PER_SECOND);
    if (x >= nx - 2 && x <= nx + nw + 2 && y >= ny && y <= ny + state.view.rowHeight) {
      return note;
    }
  }
  return null;
}

function recomputeOverlaps() {
  const sorted = [...state.notes].sort((a, b) =>
    a.pitch - b.pitch || a.start - b.start || a.id - b.id
  );
  for (const note of sorted) note.warning = false;
  for (let i = 0; i < sorted.length; i++) {
    for (let j = 0; j < i; j++) {
      const earlier = sorted[j];
      const later = sorted[i];
      if (earlier.pitch !== later.pitch) continue;
      if (later.start < earlier.start + earlier.dur) {
        later.warning = true;
        break;
      }
    }
  }
}

function sectionRelativeText(index) {
  if (index <= 0) return "第 1 节 · 起点";
  const starts = sectionStarts();
  const length = starts[index] - starts[index - 1];
  const seconds = length / TIME_UNITS_PER_SECOND;
  const beats = length * state.sections[index - 1].bpm / TIME_UNITS_PER_MINUTE;
  return `第 ${index + 1} 节 · 相对上一节 ${seconds.toFixed(2)} 秒 · ${beats.toFixed(2)} 拍`;
}

function syncSectionControls() {
  const info = sectionAtTick(state.cursor);
  state.shownSectionIndex = info.index;
  ui.bpm.value = info.section.bpm;
  ui.beats.value = info.section.beatsPerBar;
  ui.sectionLabel.textContent = `第 ${info.index + 1} 节`;
  ui.sectionLabel.classList.toggle("hidden", state.sections.length <= 1);
}

function syncProjectControls() {
  syncSectionControls();
  ui.grid.value = state.gridDivision;
  ui.pedalSelectable.checked = state.pedalSelectable;
  ui.volume.value = Math.round(state.volume * 100);
  ui.volumeValue.textContent = `${Math.round(state.volume * 100)}%`;
  document.getElementById("tool-select").classList.toggle("active", state.tool === "select");
  document.getElementById("tool-draw").classList.toggle("active", state.tool === "draw");
  ui.record.classList.toggle("active", state.recordingArmed);
  ui.chords.classList.toggle("active", state.chordLabels);
  ui.metronome.classList.toggle("active", state.metronome);
  ui.play.classList.toggle("active", state.running);
  ui.play.textContent = state.running ? "停止" : "播放";
}

function pointerPosition(event, canvas) {
  const rect = canvas.getBoundingClientRect();
  return { x: event.clientX - rect.left, y: event.clientY - rect.top };
}

function selectOnly(note) {
  state.selected.clear();
  state.selectedPedals.clear();
  if (note) state.selected.add(note.id);
}

function marqueeSelection(interaction) {
  const left = Math.min(interaction.startX, interaction.currentX);
  const right = Math.max(interaction.startX, interaction.currentX);
  const top = Math.min(interaction.startY, interaction.currentY);
  const bottom = Math.max(interaction.startY, interaction.currentY);
  const keep = new Set(interaction.initialSelected);
  const keepPedals = state.pedalSelectable ? new Set(interaction.initialPedals) : new Set();
  const leftTick = tickAtX(left);
  const rightTick = tickAtX(right);
  for (const note of state.notes) {
    const nx = xOfTick(note.start);
    const ny = yOfPitch(note.pitch);
    const nw = Math.max(2.5, note.dur * state.view.pxPerSecond / TIME_UNITS_PER_SECOND);
    const hit = nx < right && nx + nw > left && ny < bottom && ny + state.view.rowHeight > top;
    if (hit) keep.add(note.id);
  }
  for (const pedal of state.pedals) {
    if (!state.pedalSelectable) break;
    if (!Number.isFinite(pedal.upTick)) continue;
    const hit = pedal.downTick < rightTick && pedal.upTick > leftTick;
    if (hit) keepPedals.add(pedal.id);
  }
  state.selected = keep;
  state.selectedPedals = keepPedals;
}

function pointerDown(event) {
  const point = pointerPosition(event, rollCanvas);

  if (event.button === 1) {
    event.preventDefault();
    pauseFollow();
    state.interaction = {
      mode: "viewport-drag",
      startX: point.x,
      startY: point.y,
      startScrollTick: state.view.scrollTick,
      startScrollPitch: state.view.scrollPitch
    };
    rollCanvas.setPointerCapture(event.pointerId);
    rollCanvas.style.cursor = "grabbing";
    return;
  }

  if (event.button !== 0 && event.button !== 2) return;
  let target = noteAt(point.x, point.y);
  const pedalHit = state.tool === "select" ? pedalAt(point) : null;
  if (event.button === 0 && state.tool === "select" && nearSelectionScaleHandle(point)) {
    const bounds = selectionBounds();
    state.interaction = {
      mode: "scale-selection",
      anchorTick: bounds.startTick,
      rightTick: bounds.endTick,
      snapshot: selectedNotes().map(note => ({ id: note.id, start: note.start, dur: note.dur })),
      pedalSnapshot: selectedPedals().map(pedal => ({ id: pedal.id, downTick: pedal.downTick, upTick: pedal.upTick })),
      startX: point.x,
      startY: point.y,
      changed: false
    };
    rollCanvas.setPointerCapture(event.pointerId);
    return;
  }

  if (event.button === 0 && pedalHit) {
    if (event.shiftKey) {
      state.selectedPedals.add(pedalHit.pedal.id);
    } else {
      state.selected.clear();
      state.selectedPedals = new Set([pedalHit.pedal.id]);
    }
    state.interaction = {
      mode: "drag-pedal",
      pedalId: pedalHit.pedal.id,
      edge: pedalHit.edge,
      startX: point.x,
      startY: point.y,
      snapshot: { downTick: pedalHit.pedal.downTick, upTick: pedalHit.pedal.upTick },
      changed: false
    };
    rollCanvas.setPointerCapture(event.pointerId);
    return;
  }

  if (event.button === 2) {
    if (pedalHit) {
      state.selected.clear();
      state.selectedPedals = new Set([pedalHit.pedal.id]);
    } else {
      if (target && !state.selected.has(target.id)) selectOnly(target);
      if (!target) {
        state.selected.clear();
        state.selectedPedals.clear();
      }
    }
    showContextMenu(event.clientX, event.clientY);
    return;
  }

  hideContextMenu();
  let isResize = target && state.tool === "select" &&
    point.x > xOfTick(target.start) + Math.max(3, target.dur * state.view.pxPerSecond / TIME_UNITS_PER_SECOND) - 6;

  if (state.tool === "draw") {
    pushUndo();
    const pitch = pitchAtY(point.y);
    const start = Math.max(0, tickAtX(point.x));
    const note = {
      id: uid(),
      start,
      dur: gridStepAt(start) / 2,
      pitch,
      velocity: 100,
      warning: false
    };
    state.notes.push(note);
    selectOnly(note);
    recomputeOverlaps();
    state.interaction = { mode: "draw", noteId: note.id, startX: point.x, startY: point.y };
    rollCanvas.setPointerCapture(event.pointerId);
    playNote(pitch, 100);
    return;
  }

  if (target) {
    let operationNotes;
    let operationPedals;
    let undoPushed;
    if (event.altKey) {
      if (!state.selected.has(target.id)) {
        selectOnly(target);
      }
      pushUndo();
      undoPushed = true;
      isResize = false;
      const originals = selectedNotes();
      const clones = originals.map(note => ({
        ...note,
        id: uid(),
        warning: false
      }));
      state.notes.push(...clones);
      const pedalClones = selectedPedals().map(pedal => ({
        ...pedal,
        id: uid()
      }));
      state.pedals.push(...pedalClones);
      state.selected = new Set(clones.map(note => note.id));
      state.selectedPedals = new Set(pedalClones.map(pedal => pedal.id));
      operationNotes = clones;
      operationPedals = pedalClones;
      target = clones[originals.indexOf(target)] || clones[0];
      if (!target) return;
    } else {
      if (!state.selected.has(target.id)) {
        if (!event.shiftKey) {
          state.selected.clear();
          state.selectedPedals.clear();
        }
        state.selected.add(target.id);
      }
      undoPushed = false;
      operationNotes = selectedNotes();
      operationPedals = selectedPedals();
    }

    recomputeOverlaps();
    state.interaction = {
      mode: isResize ? "resize" : "move",
      undoPushed,
      startX: point.x,
      startY: point.y,
      snapshot: operationNotes.map(note => ({ id: note.id, start: note.start, dur: note.dur, pitch: note.pitch })),
      pedalSnapshot: operationPedals.map(pedal => ({ id: pedal.id, downTick: pedal.downTick, upTick: pedal.upTick })),
      changed: false
    };
    rollCanvas.setPointerCapture(event.pointerId);
    if (!isResize) playNote(target.pitch, target.velocity);
    return;
  }

  if (!event.shiftKey) state.selected.clear();
  state.selectedPedals.clear();
  state.interaction = {
    mode: "marquee",
    startX: point.x,
    startY: point.y,
    currentX: point.x,
    currentY: point.y,
    moved: false,
    initialSelected: new Set(state.selected),
    initialPedals: new Set(state.selectedPedals)
  };
  rollCanvas.setPointerCapture(event.pointerId);
}

function pointerMove(event) {
  const interaction = state.interaction;
  if (!interaction) {
    const point = pointerPosition(event, rollCanvas);
    if (state.tool === "select" && nearSelectionScaleHandle(point)) {
      rollCanvas.style.cursor = "ew-resize";
      return;
    }
    if (state.tool === "select" && pedalAt(point)) {
      rollCanvas.style.cursor = "ew-resize";
      return;
    }
    const note = noteAt(point.x, point.y);
    const nearEnd = note && state.tool === "select" &&
      point.x > xOfTick(note.start) + Math.max(3, note.dur * state.view.pxPerSecond / TIME_UNITS_PER_SECOND) - 6;
    rollCanvas.style.cursor = state.tool === "draw" ? "crosshair" : nearEnd ? "ew-resize" : note ? "move" : "default";
    return;
  }

  const point = pointerPosition(event, rollCanvas);
  if (interaction.mode === "drag-section") return;
  if (interaction.mode === "viewport-drag") {
    const deltaX = point.x - interaction.startX;
    const deltaY = point.y - interaction.startY;
    state.view.scrollTick = Math.max(
      MIN_SCROLL_TICK,
      Math.min(
        scrollRange().max,
        interaction.startScrollTick - deltaX * TIME_UNITS_PER_SECOND / state.view.pxPerSecond
      )
    );
    state.view.scrollPitch = clamp(
      interaction.startScrollPitch + deltaY / state.view.rowHeight,
      12,
      127
    );
    pauseFollow();
    return;
  }

  if (interaction.mode === "drag-pedal") {
    if (!interaction.changed) {
      pushUndo();
      interaction.changed = true;
    }
    const pedal = pedalById(interaction.pedalId);
    const target = Math.max(0, tickAtX(point.x));
    if (interaction.edge === "down") {
      pedal.downTick = Math.min(target, pedal.upTick - MIN_NOTE_TICKS);
    } else {
      pedal.upTick = Math.max(target, pedal.downTick + MIN_NOTE_TICKS);
    }
    return;
  }

  if (interaction.mode === "marquee") {
    const moved = Math.abs(point.x - interaction.startX) > 2 ||
      Math.abs(point.y - interaction.startY) > 2;
    interaction.moved = interaction.moved || moved;
    interaction.currentX = point.x;
    interaction.currentY = point.y;
    marqueeSelection(interaction);
    return;
  }

  if (interaction.mode === "draw") {
    const note = noteById(interaction.noteId);
    if (note) {
      note.dur = Math.max(MIN_NOTE_TICKS, tickAtX(point.x) - note.start);
      recomputeOverlaps();
    }
    return;
  }

  if (interaction.mode === "scale-selection") {
    if (!interaction.changed) {
      pushUndo();
      interaction.changed = true;
    }
    const anchor = interaction.anchorTick;
    const span = Math.max(0.000001, interaction.rightTick - anchor);
    const targetRight = Math.max(anchor + span * 0.02, tickAtX(point.x));
    const minimumFactor = interaction.snapshot.length
      ? MIN_NOTE_TICKS / Math.max(...interaction.snapshot.map(item => item.dur))
      : 0.02;
    const factor = Math.max((targetRight - anchor) / span, minimumFactor);
    for (const item of interaction.snapshot) {
      const note = noteById(item.id);
      if (!note) continue;
      note.start = Math.max(0, anchor + (item.start - anchor) * factor);
      note.dur = Math.max(MIN_NOTE_TICKS, item.dur * factor);
    }
    for (const item of interaction.pedalSnapshot) {
      const pedal = pedalById(item.id);
      if (!pedal) continue;
      pedal.downTick = Math.max(0, anchor + (item.downTick - anchor) * factor);
      if (Number.isFinite(item.upTick)) {
        pedal.upTick = Math.max(pedal.downTick + MIN_NOTE_TICKS, anchor + (item.upTick - anchor) * factor);
      }
    }
    recomputeOverlaps();
    return;
  }

  interaction.changed = true;
  const deltaTicks = tickAtX(point.x) - tickAtX(interaction.startX);
  const deltaPitch = Math.round((point.y - interaction.startY) / state.view.rowHeight);
  if (interaction.mode === "move" || interaction.mode === "resize") {
    interaction.undoPushed = interaction.undoPushed || pushUndo();
  }
  if (interaction.mode === "move") {
    const minStart = Math.min(
      ...interaction.snapshot.map(item => item.start),
      ...interaction.pedalSnapshot.map(item => item.downTick)
    );
    const safeDelta = Math.max(deltaTicks, -minStart);
    for (const item of interaction.snapshot) {
      const note = noteById(item.id);
      if (!note) continue;
      note.start = Math.max(0, item.start + safeDelta);
      note.pitch = clamp(item.pitch - deltaPitch, 0, 127);
    }
    for (const item of interaction.pedalSnapshot) {
      const pedal = pedalById(item.id);
      if (!pedal) continue;
      pedal.downTick = Math.max(0, item.downTick + safeDelta);
      if (Number.isFinite(item.upTick)) {
        pedal.upTick = Math.max(pedal.downTick + MIN_NOTE_TICKS, item.upTick + safeDelta);
      }
    }
  } else {
    const first = interaction.snapshot[0];
    const note = noteById(first.id);
    if (note) {
      note.dur = Math.max(MIN_NOTE_TICKS, tickAtX(point.x) - note.start);
      recomputeOverlaps();
    }
  }
  recomputeOverlaps();
}

function pointerUp() {
  const interaction = state.interaction;
  if (interaction && interaction.mode === "drag-section") return;
  if (interaction) {
    if (interaction.mode === "marquee" && !interaction.moved) {
      if (state.running) stopPlayback();
      state.cursor = Math.max(0, tickAtX(interaction.startX));
      syncSectionControls();
    }
    if (interaction.mode === "draw") {
      const note = noteById(interaction.noteId);
      if (note && note.dur < MIN_NOTE_TICKS) note.dur = gridStepAt(note.start) / 2;
    }
    recomputeOverlaps();
    scheduleSave();
  }
  state.interaction = null;
}

function wheelHandler(event) {
  event.preventDefault();
  const point = pointerPosition(event, rollCanvas);
  const horizontalDelta = event.shiftKey ? event.deltaY : event.deltaX;
  const verticalDelta = event.shiftKey ? 0 : event.deltaY;
  if (event.ctrlKey || event.metaKey) {
    const oldTick = tickAtX(point.x);
    const factor = event.deltaY < 0 ? 1.12 : 1 / 1.12;
    state.view.pxPerSecond = clamp(state.view.pxPerSecond * factor, MIN_TIME_ZOOM_PX, MAX_TIME_ZOOM_PX);
    state.view.scrollTick = oldTick - point.x * TIME_UNITS_PER_SECOND / state.view.pxPerSecond;
    pauseFollow();
  } else if (event.altKey) {
    const oldPitch = pitchAtY(point.y);
    const oldOffset = point.y / state.view.rowHeight;
    const factor = event.deltaY < 0 ? 1.12 : 1 / 1.12;
    state.view.rowHeight = clamp(state.view.rowHeight * factor, 6, 48);
    state.view.scrollPitch = clamp(oldPitch + oldOffset, 12, 127);
  } else {
    if (horizontalDelta) {
      state.view.scrollTick = clamp(
        state.view.scrollTick + horizontalDelta * 1.2 * TIME_UNITS_PER_SECOND / state.view.pxPerSecond,
        MIN_SCROLL_TICK,
        scrollRange().max
      );
      pauseFollow();
    }
    if (verticalDelta) {
      state.view.scrollPitch = clamp(state.view.scrollPitch - verticalDelta * .05, 12, 127);
    }
  }
}

function sectionFlagAt(point) {
  if (point.y > 18) return null;
  const starts = sectionStarts();
  for (let index = 0; index < starts.length; index++) {
    if (Math.abs(xOfTick(starts[index]) - point.x) <= 8) return index;
  }
  return null;
}

function rulerPointerDown(event) {
  if (event.button !== 0) return;
  const point = pointerPosition(event, rulerCanvas);
  if (state.running) stopPlayback();
  const index = sectionFlagAt(point);
  if (index !== null) {
    state.selectedSectionId = index;
    state.cursor = sectionStarts()[index];
    syncSectionControls();
    if (index > 0) setStatus(sectionRelativeText(index));
    if (index === 0) return;
    const startTick = sectionStarts()[index];
    state.interaction = {
      mode: "drag-section",
      index,
      startTick,
      baseLength: state.sections[index - 1].lengthTicks,
      startX: point.x,
      affectedNotes: state.notes
        .filter(note => note.start >= startTick)
        .map(note => ({ id: note.id, start: note.start })),
      affectedPedals: state.pedals
        .filter(pedal => pedal.downTick >= startTick)
        .map(pedal => ({ id: pedal.id, downTick: pedal.downTick, upTick: pedal.upTick })),
      changed: false
    };
    rulerCanvas.setPointerCapture(event.pointerId);
    return;
  }
  state.selectedSectionId = null;
  state.cursor = Math.max(0, tickAtX(point.x));
  syncSectionControls();
}

function rulerPointerMove(event) {
  const point = pointerPosition(event, rulerCanvas);
  const interaction = state.interaction;
  if (!interaction || interaction.mode !== "drag-section") {
    const index = sectionFlagAt(point);
    state.hoverSectionId = index;
    rulerCanvas.style.cursor = index !== null ? "ew-resize" : "pointer";
    return;
  }
  const starts = sectionStarts();
  const previousStart = starts[interaction.index - 1];
  const newStart = Math.max(previousStart + MIN_SECTION_TICKS, tickAtX(point.x));
  const delta = newStart - interaction.startTick;
  if (!interaction.changed && Math.abs(delta) < 1) return;
  if (!interaction.changed) {
    pushUndo();
    interaction.changed = true;
  }
  state.sections[interaction.index - 1].lengthTicks = interaction.baseLength + delta;
  for (const item of interaction.affectedNotes) {
    const note = noteById(item.id);
    if (note) note.start = item.start + delta;
  }
  for (const item of interaction.affectedPedals) {
    const pedal = pedalById(item.id);
    if (!pedal) continue;
    pedal.downTick = item.downTick + delta;
    if (Number.isFinite(item.upTick)) pedal.upTick = item.upTick + delta;
  }
  state.cursor = newStart;
  syncSectionControls();
  setStatus(sectionRelativeText(interaction.index));
}

function rulerPointerUp() {
  const interaction = state.interaction;
  if (!interaction || interaction.mode !== "drag-section") return;
  if (interaction.changed) {
    recomputeOverlaps();
    scheduleSave();
    setStatus(sectionRelativeText(interaction.index));
  }
  state.interaction = null;
}

function rulerContextMenu(event) {
  event.preventDefault();
  const point = pointerPosition(event, rulerCanvas);
  const index = sectionFlagAt(point);
  if (index === null) {
    hideContextMenu();
    return;
  }
  state.selectedSectionId = index;
  state.cursor = sectionStarts()[index];
  syncSectionControls();
  setStatus(sectionRelativeText(index));
  showContextMenu(event.clientX, event.clientY, "section");
}

function projectEndTick() {
  let end = 0;
  for (const note of state.notes) end = Math.max(end, note.start + note.dur);
  for (const pedal of state.pedals) {
    if (Number.isFinite(pedal.upTick)) end = Math.max(end, pedal.upTick);
  }
  const starts = sectionStarts();
  if (starts.length) end = Math.max(end, starts[starts.length - 1]);
  return end;
}

function scrollRange() {
  const width = rollCanvas.clientWidth || 1;
  const viewTicks = width * TIME_UNITS_PER_SECOND / state.view.pxPerSecond;
  const min = MIN_SCROLL_TICK;
  const max = Math.max(min + 1, Math.max(projectEndTick(), TIME_UNITS_PER_SECOND));
  return { min, max, viewTicks };
}

function scrollThumbWidth(trackWidth, viewTicks, min, max) {
  const visible = viewTicks / (max - min + viewTicks);
  return clamp(trackWidth * visible, 18, trackWidth);
}

function updateViewScrollBar() {
  const trackWidth = ui.scrollBar.clientWidth;
  if (!trackWidth) return;
  const { min, max, viewTicks } = scrollRange();
  const thumbWidth = scrollThumbWidth(trackWidth, viewTicks, min, max);
  ui.scrollThumb.style.width = `${thumbWidth}px`;
  const ratio = clamp((state.view.scrollTick - min) / (max - min), 0, 1);
  ui.scrollThumb.style.transform = `translateX(${ratio * (trackWidth - thumbWidth)}px)`;
}

function setScrollFromBar(event) {
  const rect = ui.scrollBar.getBoundingClientRect();
  const { min, max, viewTicks } = scrollRange();
  const thumbWidth = scrollThumbWidth(rect.width, viewTicks, min, max);
  const usable = Math.max(1, rect.width - thumbWidth);
  const x = clamp(event.clientX - rect.left - thumbWidth / 2, 0, usable);
  state.view.scrollTick = min + (x / usable) * (max - min);
  pauseFollow();
}

function scrollBarPointerDown(event) {
  if (event.button !== 0) return;
  event.preventDefault();
  ui.scrollBar.setPointerCapture(event.pointerId);
  setScrollFromBar(event);
}

function scrollBarPointerMove(event) {
  if (ui.scrollBar.hasPointerCapture(event.pointerId)) setScrollFromBar(event);
}

function scrollBarPointerUp(event) {
  if (ui.scrollBar.hasPointerCapture(event.pointerId)) {
    ui.scrollBar.releasePointerCapture(event.pointerId);
  }
}

function timeZoomRatio() {
  const range = Math.log(MAX_TIME_ZOOM_PX / MIN_TIME_ZOOM_PX);
  return Math.log(state.view.pxPerSecond / MIN_TIME_ZOOM_PX) / range;
}

function setZoomRatio(ratio) {
  const width = rollCanvas.clientWidth || 1;
  const anchorX = width / 2;
  const anchorTick = state.view.scrollTick + anchorX * TIME_UNITS_PER_SECOND / state.view.pxPerSecond;
  state.view.pxPerSecond = MIN_TIME_ZOOM_PX * Math.pow(MAX_TIME_ZOOM_PX / MIN_TIME_ZOOM_PX, clamp(ratio, 0, 1));
  state.view.scrollTick = clamp(
    anchorTick - anchorX * TIME_UNITS_PER_SECOND / state.view.pxPerSecond,
    MIN_SCROLL_TICK,
    scrollRange().max
  );
  pauseFollow();
}

function updateZoomControl() {
  const trackWidth = ui.zoomTrack.clientWidth;
  if (!trackWidth) return;
  const ratio = clamp(timeZoomRatio(), 0, 1);
  if (ratio === lastTimeZoomRatio && trackWidth === lastTimeZoomTrackWidth) return;
  lastTimeZoomRatio = ratio;
  lastTimeZoomTrackWidth = trackWidth;
  ui.zoomThumb.style.left = `${ratio * Math.max(0, trackWidth - 8)}px`;
}

function setZoomFromPointer(event) {
  const rect = ui.zoomTrack.getBoundingClientRect();
  setZoomRatio(clamp((event.clientX - rect.left) / rect.width, 0, 1));
}

function zoomTrackPointerDown(event) {
  if (event.button !== 0) return;
  event.preventDefault();
  ui.zoomTrack.setPointerCapture(event.pointerId);
  setZoomFromPointer(event);
}

function zoomTrackPointerMove(event) {
  if (ui.zoomTrack.hasPointerCapture(event.pointerId)) setZoomFromPointer(event);
}

function zoomTrackPointerUp(event) {
  if (ui.zoomTrack.hasPointerCapture(event.pointerId)) {
    ui.zoomTrack.releasePointerCapture(event.pointerId);
  }
}

function showContextMenu(x, y, kind = "note") {
  contextMenu.classList.toggle("flag-menu", kind === "section");
  const deleteSectionButton = contextMenu.querySelector('[data-action="delete-section"]');
  if (deleteSectionButton) {
    deleteSectionButton.disabled = kind === "section" && state.selectedSectionId === 0;
  }
  contextMenu.classList.remove("hidden");
  const rect = contextMenu.getBoundingClientRect();
  contextMenu.style.left = Math.min(x, window.innerWidth - rect.width - 8) + "px";
  contextMenu.style.top = Math.min(y, window.innerHeight - rect.height - 8) + "px";
}

function hideContextMenu() {
  contextMenu.classList.add("hidden");
}

function snapshot() {
  return JSON.stringify({
    sections: state.sections,
    gridDivision: state.gridDivision,
    nextId: state.nextId,
    openPedalId: state.openPedalId,
    notes: state.notes,
    pedals: state.pedals
  }, (key, value) => key === "voice" ? undefined : value);
}

function pushUndo() {
  const data = snapshot();
  if (!state.undoStack.length || state.undoStack[state.undoStack.length - 1] !== data) {
    state.undoStack.push(data);
    if (state.undoStack.length > 120) state.undoStack.shift();
    state.redoStack.length = 0;
    return true;
  }
  return false;
}

function applySnapshot(data) {
  const parsed = JSON.parse(data);
  state.sections = Array.isArray(parsed.sections) && parsed.sections.length
    ? parsed.sections
    : [{ id: 1, lengthTicks: 0, bpm: parsed.bpm || 120, beatsPerBar: parsed.beatsPerBar || 4 }];
  state.gridDivision = parsed.gridDivision || 4;
  state.nextId = parsed.nextId || 1;
  state.openPedalId = Number.isFinite(parsed.openPedalId) ? parsed.openPedalId : null;
  state.notes = parsed.notes || [];
  state.pedals = parsed.pedals || [];
  state.selectedSectionId = null;
  state.hoverSectionId = null;
  state.selectedPedals.clear();
  state.selected.clear();
  state.activePitches.clear();
  state.sustainedPitches.clear();
  state.flashPitches.clear();
  state.playbackPitches.clear();
  state.playbackNoteIds.clear();
  recomputeOverlaps();
  syncProjectControls();
  scheduleSave();
}

function undo() {
  if (!state.undoStack.length) return;
  state.redoStack.push(snapshot());
  applySnapshot(state.undoStack.pop());
  setStatus("已撤销");
}

function redo() {
  if (!state.redoStack.length) return;
  state.undoStack.push(snapshot());
  applySnapshot(state.redoStack.pop());
  setStatus("已重做");
}

rollCanvas.addEventListener("pointerdown", pointerDown);
rollCanvas.addEventListener("pointermove", pointerMove);
rollCanvas.addEventListener("pointerup", pointerUp);
rollCanvas.addEventListener("pointercancel", pointerUp);
rollCanvas.addEventListener("wheel", wheelHandler, { passive: false });
rollCanvas.addEventListener("contextmenu", event => event.preventDefault());
rulerCanvas.addEventListener("pointerdown", rulerPointerDown);
rulerCanvas.addEventListener("pointermove", rulerPointerMove);
rulerCanvas.addEventListener("pointerup", rulerPointerUp);
rulerCanvas.addEventListener("pointercancel", rulerPointerUp);
rulerCanvas.addEventListener("contextmenu", rulerContextMenu);
rulerCanvas.addEventListener("pointerleave", () => {
  state.hoverSectionId = null;
});
rulerCanvas.addEventListener("dblclick", event => {
  const point = pointerPosition(event, rulerCanvas);
  if (sectionFlagAt(point) !== null) return;
  state.cursor = Math.max(0, tickAtX(point.x));
  syncSectionControls();
  insertSectionAtCursor();
});
ui.scrollBar.addEventListener("pointerdown", scrollBarPointerDown);
ui.scrollBar.addEventListener("pointermove", scrollBarPointerMove);
ui.scrollBar.addEventListener("pointerup", scrollBarPointerUp);
ui.scrollBar.addEventListener("pointercancel", scrollBarPointerUp);
ui.zoomTrack.addEventListener("pointerdown", zoomTrackPointerDown);
ui.zoomTrack.addEventListener("pointermove", zoomTrackPointerMove);
ui.zoomTrack.addEventListener("pointerup", zoomTrackPointerUp);
ui.zoomTrack.addEventListener("pointercancel", zoomTrackPointerUp);
ui.zoomOut.addEventListener("click", () => setZoomRatio(clamp(timeZoomRatio() - 0.08, 0, 1)));
ui.zoomIn.addEventListener("click", () => setZoomRatio(clamp(timeZoomRatio() + 0.08, 0, 1)));
window.addEventListener("pointerdown", event => {
  if (!contextMenu.contains(event.target)) hideContextMenu();
});

contextMenu.addEventListener("click", event => {
  const action = event.target.dataset.action;
  if (!action) return;
  hideContextMenu();
  if (action === "align-section") {
    alignSection(state.selectedSectionId);
    return;
  }
  if (action === "delete-section") {
    deleteSection(state.selectedSectionId);
    return;
  }
  if (action === "delete-pedal") {
    deleteSelectedPedal();
    return;
  }
  const notes = selectedNotes();
  if (!notes.length) return;
  if (action === "delete") {
    pushUndo();
    state.notes = state.notes.filter(note => !state.selected.has(note.id));
    state.selected.clear();
    recomputeOverlaps();
    scheduleSave();
  } else if (action === "duplicate") {
    setStatus("按住 Alt 拖动音符即可拖动复制");
  }
});

window.addEventListener("resize", () => {
  canvasSize(rollCanvas, rollCtx);
});

function ensureAudio() {
  if (!state.audio) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    try {
      state.audio = new AudioContextClass({ latencyHint: 0 });
    } catch (error) {
      state.audio = new AudioContextClass();
    }
  }
  if (state.audio.state === "suspended") state.audio.resume();
  return state.audio;
}

const masterNodes = new WeakMap();

function masterNode(audio) {
  let master = masterNodes.get(audio);
  if (!master) {
    const gain = audio.createGain();
    const limiter = audio.createDynamicsCompressor();
    gain.gain.value = state.volume;
    limiter.threshold.value = -6;
    limiter.knee.value = 6;
    limiter.ratio.value = 12;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.12;
    gain.connect(limiter);
    limiter.connect(audio.destination);
    master = gain;
    masterNodes.set(audio, master);
  }
  return master;
}

function applyVolume() {
  if (!state.audio) return;
  masterNode(state.audio).gain.setTargetAtTime(state.volume, state.audio.currentTime, 0.02);
}

function pianoSamplePitch(pitch) {
  return clamp(
    PIANO_SAMPLE_START +
      Math.round((pitch - PIANO_SAMPLE_START) / PIANO_SAMPLE_STEP) * PIANO_SAMPLE_STEP,
    PIANO_SAMPLE_START,
    PIANO_SAMPLE_START + (PIANO_SAMPLE_COUNT - 1) * PIANO_SAMPLE_STEP
  );
}

function pianoSampleFile(samplePitch) {
  return `${pitchName(samplePitch).replace("#", "s")}.mp3`;
}

async function loadPianoSample(audio, pitch) {
  const samplePitch = pianoSamplePitch(pitch);
  if (state.pianoSamples.has(samplePitch)) return state.pianoSamples.get(samplePitch);
  if (state.pianoSampleFailures.has(samplePitch)) return null;
  if (state.pianoSamplePromises.has(samplePitch)) {
    return state.pianoSamplePromises.get(samplePitch);
  }

  const promise = (async () => {
    try {
      const response = await fetch(`piano-samples/${encodeURIComponent(pianoSampleFile(samplePitch))}`);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const buffer = await audio.decodeAudioData(await response.arrayBuffer());
      state.pianoSamples.set(samplePitch, buffer);
      return buffer;
    } catch (error) {
      state.pianoSampleFailures.add(samplePitch);
      return null;
    } finally {
      state.pianoSamplePromises.delete(samplePitch);
    }
  })();
  state.pianoSamplePromises.set(samplePitch, promise);
  return promise;
}

async function loadPianoSamplesForNotes(audio, notes) {
  const samplePitches = [...new Set(notes.map(note => pianoSamplePitch(note.pitch)))]
    .filter(pitch => !state.pianoSamples.has(pitch) && !state.pianoSampleFailures.has(pitch));
  if (!samplePitches.length) return;

  setStatus("钢琴采样加载中");
  let failures = 0;
  for (let index = 0; index < samplePitches.length; index += 4) {
    const buffers = await Promise.all(
      samplePitches.slice(index, index + 4).map(pitch => loadPianoSample(audio, pitch))
    );
    failures += buffers.filter(buffer => !buffer).length;
  }
  setStatus(failures ? "部分钢琴采样加载失败，已用内置音" : "钢琴采样已加载");
}

function midiPitchToFrequency(pitch) {
  return 440 * Math.pow(2, (pitch - 69) / 12);
}

function createSynthVoice(pitch, velocity, startTime, duration = null, audio = state.audio) {
  const output = audio.createGain();
  const oscillator1 = audio.createOscillator();
  const oscillator2 = audio.createOscillator();
  const volume = (velocity / 127) * 0.18;
  const release = 0.14;
  const safeDuration = duration === null ? 0.35 : Math.max(0.045, duration);
  const stopTime = duration === null
    ? startTime + 30
    : startTime + safeDuration + release;

  oscillator1.type = "triangle";
  oscillator2.type = "sine";
  oscillator1.frequency.value = midiPitchToFrequency(pitch);
  oscillator2.frequency.value = midiPitchToFrequency(pitch) * 2;
  output.gain.setValueAtTime(0.0001, startTime);
  output.gain.exponentialRampToValueAtTime(Math.max(0.001, volume), startTime + 0.012);
  output.gain.setTargetAtTime(volume * 0.55, startTime + 0.025, 0.2);
  output.gain.setTargetAtTime(0.0001, startTime + safeDuration, release / 3);

  oscillator1.connect(output);
  oscillator2.connect(output);
  output.connect(masterNode(audio));
  oscillator1.start(startTime);
  oscillator2.start(startTime);
  oscillator1.stop(stopTime);
  oscillator2.stop(stopTime);
  return {
    output,
    stop(time) {
      try {
        oscillator1.stop(time);
        oscillator2.stop(time);
      } catch (error) {
        // The oscillators may already have stopped.
      }
    }
  };
}

function createVoice(pitch, velocity, startTime, duration = null, audio = ensureAudio()) {
  const samplePitch = pianoSamplePitch(pitch);
  loadPianoSample(audio, samplePitch);
  const sampleBuffer = state.pianoSamples.get(samplePitch);
  if (!sampleBuffer) return createSynthVoice(pitch, velocity, startTime, duration, audio);

  const output = audio.createGain();
  const source = audio.createBufferSource();
  const volume = Math.pow(velocity / 127, 1.25) * 0.34;
  const release = duration === null ? 0.22 : 0.16;
  const safeDuration = duration === null ? null : Math.max(0.045, duration);

  source.buffer = sampleBuffer;
  source.playbackRate.value = Math.pow(2, (pitch - samplePitch) / 12);
  output.gain.setValueAtTime(Math.max(0.001, volume), startTime);
  if (safeDuration !== null) {
    output.gain.setTargetAtTime(0.0001, startTime + safeDuration, release / 3);
  }

  source.connect(output);
  output.connect(masterNode(audio));
  source.start(startTime);
  if (safeDuration !== null) {
    source.stop(startTime + safeDuration + release);
  }

  return {
    output,
    source,
    stop(time) {
      try {
        source.stop(time);
      } catch (error) {
        // The sample may already have finished.
      }
    }
  };
}

function setPitchActive(pitch, active) {
  const normalized = clamp(Math.round(pitch), 0, 127);
  const count = state.activePitches.get(normalized) || 0;
  if (active) {
    state.activePitches.set(normalized, count + 1);
  } else if (count <= 1) {
    state.activePitches.delete(normalized);
  } else {
    state.activePitches.set(normalized, count - 1);
  }
}

function addSustainedPitch(pitch) {
  const normalized = clamp(Math.round(pitch), 0, 127);
  state.sustainedPitches.set(normalized, (state.sustainedPitches.get(normalized) || 0) + 1);
}

function flashPitch(pitch) {
  const normalized = clamp(Math.round(pitch), 0, 127);
  state.flashPitches.add(normalized);
  setTimeout(() => state.flashPitches.delete(normalized), 220);
}

function playNote(pitch, velocity) {
  flashPitch(pitch);
  const audio = ensureAudio();
  loadPianoSample(audio, pitch);
  createVoice(pitch, velocity, audio.currentTime, 0.28);
}

function startLiveNote(pitch, velocity) {
  const audio = ensureAudio();
  loadPianoSample(audio, pitch);
  const voice = createVoice(pitch, velocity, audio.currentTime, null);
  return {
    ...voice,
    release() {
      const now = audio.currentTime;
      try {
        voice.output.gain.setTargetAtTime(0.0001, now, 0.045);
        voice.stop(now + 0.26);
      } catch (error) {
        // The voice may already have stopped.
      }
    }
  };
}

function playMetronomeClick(downbeat, startTime) {
  const audio = ensureAudio();
  const oscillator = audio.createOscillator();
  const gain = audio.createGain();
  oscillator.type = "square";
  oscillator.frequency.value = downbeat ? 1650 : 1100;
  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.exponentialRampToValueAtTime(downbeat ? 0.16 : 0.09, startTime + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.075);
  oscillator.connect(gain);
  gain.connect(masterNode(audio));
  oscillator.start(startTime);
  oscillator.stop(startTime + 0.1);
}

function scheduleRange(fromTick, toTick) {
  const audio = ensureAudio();
  const secondsPerTick = 1 / TIME_UNITS_PER_SECOND;
  for (const note of state.notes) {
    if (note.warning) continue;
    if (note.start >= fromTick && note.start < toTick) {
      const releaseTick = note.start + note.dur;
      const sustainedRelease = state.pedals
        .filter(pedal => pedal.downTick <= releaseTick && pedal.upTick > releaseTick)
        .reduce((latest, pedal) => Math.max(latest, pedal.upTick), releaseTick);
      createVoice(
        note.pitch,
        note.velocity,
        playback.startCtxTime + (note.start - playback.startTick) * secondsPerTick,
        Math.max(0.05, (sustainedRelease - note.start) * secondsPerTick)
      );
    }
  }

  if (state.metronome) {
    const starts = sectionStarts();
    for (let index = 0; index < state.sections.length; index++) {
      const section = state.sections[index];
      const sectionStart = starts[index];
      const sectionEnd = index + 1 < starts.length ? starts[index + 1] : Infinity;
      if (sectionEnd <= fromTick || sectionStart >= toTick) continue;
      const beatTicks = beatTicksOf(section);
      const visibleStart = Math.max(fromTick, sectionStart);
      const visibleEnd = Math.min(toTick, sectionEnd);
      const firstBeat = Math.max(0, Math.ceil((visibleStart - sectionStart) / beatTicks - 1e-9));
      const lastBeat = Math.floor((visibleEnd - sectionStart) / beatTicks + 1e-9);
      for (let beat = firstBeat; beat <= lastBeat; beat++) {
        const tick = sectionStart + beat * beatTicks;
        if (tick < fromTick || tick >= toTick || tick >= sectionEnd) continue;
        const downbeat = beat % section.beatsPerBar === 0;
        playMetronomeClick(
          downbeat,
          playback.startCtxTime + (tick - playback.startTick) * secondsPerTick
        );
      }
    }
  }
}

let playbackStarting = false;

async function startPlayback() {
  const audio = ensureAudio();
  if (state.running || playbackStarting) return;
  playbackStarting = true;
  try {
    await startPlaybackInternal(audio);
  } finally {
    playbackStarting = false;
  }
}

async function startPlaybackInternal(audio) {
  const initialNotes = state.notes.filter(note =>
    !note.warning &&
    note.start >= state.cursor &&
    note.start < state.cursor + 0.35 * TIME_UNITS_PER_SECOND
  );
  await loadPianoSamplesForNotes(audio, initialNotes);
  const now = audio.currentTime;
  playback = {
    startCtxTime: now + 0.06,
    startTick: state.cursor,
    scheduledUntilTick: state.cursor
  };
  state.view.follow = false;
  state.view.followLastTick = state.cursor;
  state.view.followPauseUntil = 0;
  state.running = true;
  syncProjectControls();
  schedulerTimer = setInterval(runScheduler, 25);
  runScheduler();
}

function stopPlayback() {
  const openPedal = pedalById(state.openPedalId);
  if (openPedal) {
    openPedal.upTick = Math.max(openPedal.downTick + MIN_NOTE_TICKS, state.cursor);
    state.openPedalId = null;
  }
  state.running = false;
  state.view.follow = false;
  state.playbackPitches.clear();
  state.playbackNoteIds.clear();
  syncProjectControls();
  if (schedulerTimer) {
    clearInterval(schedulerTimer);
    schedulerTimer = null;
  }
}

function runScheduler() {
  const audio = ensureAudio();
  const elapsed = Math.max(0, audio.currentTime - playback.startCtxTime);
  const currentTick = playback.startTick + elapsed * TIME_UNITS_PER_SECOND;
  const targetTick = currentTick + 0.35 * TIME_UNITS_PER_SECOND;
  loadPianoSamplesForNotes(
    audio,
    state.notes.filter(note =>
      !note.warning &&
      note.start >= playback.scheduledUntilTick &&
      note.start < currentTick + 1.2 * TIME_UNITS_PER_SECOND
    )
  );
  if (targetTick > playback.scheduledUntilTick) {
    scheduleRange(playback.scheduledUntilTick, targetTick);
    playback.scheduledUntilTick = targetTick;
  }
  state.cursor = Math.max(0, currentTick);
  if (sectionIndexAtTick(state.cursor) !== state.shownSectionIndex) syncSectionControls();
}

function togglePlay() {
  if (state.running) stopPlayback();
  else startPlayback();
}

let playback = null;
let schedulerTimer = null;
let lastTimeZoomRatio = null;
let lastTimeZoomTrackWidth = 0;
let velocityRampTimer = null;
let velocityRampDirection = 0;
let velocityRampUndoPushed = false;
let velocityRampChanged = false;

const MIDI_INPUT_KEY = "midi-roll-midi-input";
const VIRTUAL_MIDI_PATTERN = /loopbe|loopmidi|loop ?midi|virtual|internal midi|midi mapper|wavetable|iac (driver|bus)/i;

function midiPortName(port) {
  const name = (port.name || "").trim();
  return name || "未命名 MIDI 设备";
}

function isVirtualMidiPort(port) {
  return VIRTUAL_MIDI_PATTERN.test(port.name || "");
}

function readMidiPreference() {
  try {
    const raw = localStorage.getItem(MIDI_INPUT_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw);
    return value && typeof value === "object" ? value : null;
  } catch (error) {
    return null;
  }
}

function rememberMidiPort(port) {
  try {
    localStorage.setItem(MIDI_INPUT_KEY, JSON.stringify({ id: port.id, name: port.name || "" }));
  } catch (error) {
    // 存储失败不影响当前连接.
  }
}

function setMidiSelectMessage(text) {
  const select = ui.midiDevice;
  select.innerHTML = "";
  const option = new Option(text, "");
  option.disabled = true;
  select.add(option);
  select.classList.remove("connected");
}

function renderMidiSelect(ports, activeId) {
  const select = ui.midiDevice;
  if (!ports.length) {
    setMidiSelectMessage("无 MIDI 设备");
    return;
  }
  const previous = activeId ?? select.value;
  select.innerHTML = "";
  for (const port of ports) {
    const name = midiPortName(port);
    select.add(new Option(port.state === "connected" ? name : `${name}（已断开）`, port.id));
  }
  if (ports.some(port => port.id === previous)) select.value = previous;
}

function chooseMidiPort(ports) {
  const preference = readMidiPreference();
  if (preference) {
    const byName = ports.find(port => preference.name && port.name === preference.name);
    if (byName) return byName;
    const byId = ports.find(port => port.id === preference.id);
    if (byId) return byId;
  }
  const physical = ports.filter(port => !isVirtualMidiPort(port));
  const pool = physical.length ? physical : ports;
  const named = pool.find(port => /piano|keyboard|keys|键盘/i.test(port.name || ""));
  return named || pool.find(port => port.state === "connected") || pool[0];
}

function connectMidiPort(port) {
  const previous = state.midiInput;
  if (previous && previous !== port) {
    previous.onmidimessage = null;
    previous.close().catch(() => {});
  }
  state.midiInput = port;
  state.midiInputId = port.id;
  port.onmidimessage = handleMidiMessage;
  if (port.id) ui.midiDevice.value = port.id;

  const name = midiPortName(port);
  if (port.state !== "connected") {
    ui.midiDevice.classList.remove("connected");
    setStatus(`MIDI 输入 ${name} 已断开`);
    return;
  }
  port.open().then(() => {
    ui.midiDevice.classList.add("connected");
    rememberMidiPort(port);
    setStatus(`MIDI 输入：${name}`);
  }, () => {
    ui.midiDevice.classList.remove("connected");
    setStatus(`无法打开 MIDI 输入：${name}`);
  });
}

function syncMidiAccess(access) {
  state.midi = access;
  const ports = Array.from(access.inputs.values());
  if (!ports.length) {
    state.midiInput = null;
    state.midiInputId = null;
    renderMidiSelect([]);
    const outputs = Array.from(access.outputs.values()).map(port => midiPortName(port));
    setStatus(outputs.length
      ? `没有找到 MIDI 输入设备；浏览器检测到 ${outputs.length} 个输出设备：${outputs.join(" / ")}`
      : "没有找到 MIDI 输入设备，请检查数据线和设备电源");
    return false;
  }
  const current = ports.find(port => port.id === state.midiInputId);
  const target = current || chooseMidiPort(ports);
  renderMidiSelect(ports, target.id);
  connectMidiPort(target);
  return true;
}

function setupMidiAccess(access) {
  access.onstatechange = () => {
    const ports = Array.from(access.inputs.values());
    const current = ports.find(port => port.id === state.midiInputId);
    if (!current) {
      syncMidiAccess(access);
      return;
    }
    renderMidiSelect(ports, current.id);
    if (current.state === "connected") {
      current.onmidimessage = handleMidiMessage;
      current.open().catch(() => {});
      ui.midiDevice.classList.add("connected");
      setStatus(`MIDI 输入：${midiPortName(current)}`);
    } else {
      ui.midiDevice.classList.remove("connected");
      setStatus(`MIDI 输入 ${midiPortName(current)} 已断开`);
    }
  };
  syncMidiAccess(access);
}

function requestMidiAccess() {
  return navigator.requestMIDIAccess({ sysex: false }).then(access => {
    if (access.inputs.size === 0 && access.outputs.size === 0) {
      return navigator.requestMIDIAccess({ sysex: true });
    }
    return access;
  });
}

function connectMidi() {
  if (!navigator.requestMIDIAccess) {
    setMidiSelectMessage("浏览器不支持");
    setStatus(location.protocol === "file:"
      ? "Web MIDI 需要本地服务器：先运行 python serve.py，再从 http://127.0.0.1:8000 打开"
      : "当前浏览器不支持 Web MIDI，请使用 Edge 或 Chrome");
    return;
  }
  setMidiSelectMessage("正在连接");
  requestMidiAccess().then(setupMidiAccess, error => {
    setMidiSelectMessage("点击连接");
    setStatus(error && error.name === "NotAllowedError"
      ? "MIDI 权限被拒绝：请在地址栏的站点设置里允许 MIDI"
      : `MIDI 访问失败：${error && error.message ? error.message : "未知错误"}`);
  });
}

function autoConnectMidi() {
  if (!navigator.requestMIDIAccess) {
    setMidiSelectMessage("点击连接");
    return;
  }
  requestMidiAccess().then(setupMidiAccess, () => {
    // 需要用户手势才能授权时，保留可点击的入口.
    setMidiSelectMessage("点击连接");
  });
}

const KEYBOARD_MIDI_LAYOUT_FILE = 'keyboard-midi.json';

function normalizeKeyboardMidiLayout(data) {
  if (!data || typeof data !== 'object' || !data.layouts || typeof data.layouts !== 'object') return null;
  const defaultId = typeof data.defaultLayout === 'string' ? data.defaultLayout : '';
  const layout = data.layouts[defaultId] || Object.values(data.layouts)[0];
  if (!layout || typeof layout.keys !== 'object') return null;

  const keys = new Map();
  for (const [code, pitch] of Object.entries(layout.keys)) {
    const normalizedPitch = Math.round(Number(pitch));
    if (!code || !Number.isInteger(normalizedPitch)) continue;
    keys.set(code, clamp(normalizedPitch, 0, 127));
  }
  if (!keys.size) return null;

  const velocity = Math.round(Number(layout.velocity));
  return {
    name: typeof layout.name === 'string' && layout.name ? layout.name : '电脑键盘',
    velocity: Number.isFinite(velocity) ? clamp(velocity, 1, 127) : 100,
    keys
  };
}

async function loadKeyboardMidiLayout() {
  try {
    const response = await fetch(KEYBOARD_MIDI_LAYOUT_FILE, { cache: 'no-store' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const layout = normalizeKeyboardMidiLayout(await response.json());
    if (!layout) throw new Error('layout');
    state.keyboardMidiLayout = layout;
    await loadPianoSamplesForNotes(
      ensureAudio(),
      [...layout.keys.values()].map(pitch => ({ pitch }))
    );
  } catch (error) {
    setStatus('电脑键盘 MIDI 键位配置加载失败');
  }
}

function handleNoteInput(command, pitch, velocity, channel) {
  const key = `${channel}:${pitch}`;

  if (command === 0x90 && velocity > 0) {
    setPitchActive(pitch, true);
    if (state.recordingArmed && !state.running) startPlayback();
    const voice = startLiveNote(pitch, velocity);
    if (state.recordingArmed) {
      pushUndo();
      const note = {
        id: uid(),
        start: Math.max(0, state.cursor),
        dur: MIN_NOTE_TICKS,
        pitch,
        velocity,
        warning: false,
        voice
      };
      state.notes.push(note);
      if (!state.liveInputs) state.liveInputs = new Map();
      if (!state.liveInputs.has(key)) state.liveInputs.set(key, []);
      state.liveInputs.get(key).push(note);
      recomputeOverlaps();
      setStatus(`录制 ${pitchName(pitch)} 力度 ${velocity}`);
    } else {
      if (!state.liveInputs) state.liveInputs = new Map();
      if (!state.liveInputs.has(key)) state.liveInputs.set(key, []);
      state.liveInputs.get(key).push({ voice });
      setStatus(`MIDI 输入 ${pitchName(pitch)}`);
    }
    return;
  }

  setPitchActive(pitch, false);
  const entries = state.liveInputs && state.liveInputs.get(key);
  if (!entries || !entries.length) return;
  const entry = entries.pop();
  if (entry.id) {
    const note = noteById(entry.id);
    if (note) {
      note.dur = Math.max(MIN_NOTE_TICKS, state.cursor - note.start);
      recomputeOverlaps();
    }
  }
  if (state.pedalDown) {
    state.sustainedVoices.push(entry.voice);
    addSustainedPitch(pitch);
    setStatus('音符延音中');
  } else {
    entry.voice.release();
  }
  scheduleSave();
}

function handleKeyboardMidiKey(event) {
  const layout = state.keyboardMidiLayout;
  if (!layout) return false;
  const down = event.type === 'keydown';

  if (down && (isTypingTarget(event) || event.ctrlKey || event.metaKey || event.altKey)) return false;
  if (!layout.keys.has(event.code)) return false;

  event.preventDefault();
  if (down) {
    if (event.repeat || state.keyboardNotes.has(event.code)) return true;
    const pitch = layout.keys.get(event.code);
    state.keyboardNotes.set(event.code, pitch);
    handleNoteInput(0x90, pitch, layout.velocity, 0);
    return true;
  }

  if (!state.keyboardNotes.has(event.code)) return true;
  const pitch = state.keyboardNotes.get(event.code);
  state.keyboardNotes.delete(event.code);
  handleNoteInput(0x80, pitch, 0, 0);
  return true;
}

function releaseKeyboardNotes() {
  for (const [code, pitch] of state.keyboardNotes) {
    handleNoteInput(0x80, pitch, 0, 0);
    state.keyboardNotes.delete(code);
  }
}

function setSustainPedal(source, down) {
  const wasDown = state.pedalDown;
  if (source === 'midi') state.midiPedalDown = down;
  state.pedalDown = state.midiPedalDown || state.shiftPedalKeys.size > 0;
  if (wasDown === state.pedalDown) return;

  if (state.recordingArmed && !state.running) startPlayback();
  if (state.recordingArmed) {
    if (down && !state.openPedalId) {
      pushUndo();
      const pedal = {
        id: uid(),
        downTick: Math.max(0, state.cursor),
        upTick: null
      };
      state.pedals.push(pedal);
      state.openPedalId = pedal.id;
      state.selectedPedals.clear();
      setStatus(source === 'midi' ? '录制踏板踩下' : 'Shift 踏板踩下');
    } else if (!down && state.openPedalId) {
      const pedal = pedalById(state.openPedalId);
      if (pedal) {
        pedal.upTick = Math.max(pedal.downTick + MIN_NOTE_TICKS, state.cursor);
        state.openPedalId = null;
        setStatus(source === 'midi' ? '录制踏板松开' : 'Shift 踏板松开');
      }
    }
  } else {
    setStatus(source === 'midi'
      ? (down ? 'MIDI 踏板踩下' : 'MIDI 踏板松开')
      : (down ? 'Shift 踏板踩下' : 'Shift 踏板松开'));
  }
  if (!state.pedalDown) {
    state.sustainedVoices.forEach(voice => voice.release());
    state.sustainedVoices = [];
    state.sustainedPitches.clear();
  }
  scheduleSave();
}

function handleShiftPedal(event) {
  if (event.key !== 'Shift') return false;
  const down = event.type === 'keydown';

  if (down) {
    if (event.repeat || isTypingTarget(event)) return true;
    const wasDown = state.shiftPedalKeys.size > 0;
    state.shiftPedalKeys.add(event.code);
    if (!wasDown) setSustainPedal('shift', true);
    return true;
  }

  state.shiftPedalKeys.delete(event.code);
  if (!state.shiftPedalKeys.size) setSustainPedal('shift', false);
  return true;
}

function releaseShiftPedal() {
  const wasDown = state.shiftPedalKeys.size > 0;
  state.shiftPedalKeys.clear();
  if (wasDown) setSustainPedal('shift', false);
}

function handleMidiMessage(event) {
  const [statusByte, pitch = 0, velocity = 0] = event.data;
  const command = statusByte & 0xf0;
  const channel = statusByte & 0x0f;
  if (command === 0xb0) {
    const controller = pitch;
    const value = velocity;
    if (controller !== 64) return;
    setSustainPedal('midi', value >= 64);
    return;
  }

  if (command === 0x90 || command === 0x80) {
    handleNoteInput(command, pitch, velocity, channel);
  }
}

function serializeProject() {
  const firstSection = state.sections[0] || { bpm: 120, beatsPerBar: 4 };
  return {
    format: "midi-roll-project",
    version: 4,
    bpm: firstSection.bpm,
    beatsPerBar: firstSection.beatsPerBar,
    gridDivision: state.gridDivision,
    pedalSelectable: state.pedalSelectable,
    volume: state.volume,
    nextId: state.nextId,
    sections: state.sections.map(({ id, lengthTicks, bpm, beatsPerBar }) => ({
      id, lengthTicks, bpm, beatsPerBar
    })),
    notes: state.notes.map(({ id, start, dur, pitch, velocity }) => ({
      id, start, dur, pitch, velocity
    })),
    pedals: state.pedals.map(({ id, downTick, upTick }) => ({
      id, downTick, upTick
    }))
  };
}

function normalizeProject(data) {
  const savedBpm = clamp(Number(data.bpm) || 120, 20, 333);
  const savedBeats = clamp(Number(data.beatsPerBar) || 4, 1, 16);
  const modernTimeModel = Number(data.version) >= 3;
  const legacyTimeFactor = modernTimeModel ? 1 : 60 / savedBpm * TIME_UNITS_PER_SECOND;
  const savedVolume = Number(data.volume);
  state.volume = clamp(Number.isFinite(savedVolume) ? savedVolume : 2, 0, 3);
  state.gridDivision = [2, 4, 8].includes(Number(data.gridDivision)) ? Number(data.gridDivision) : 4;
  state.pedalSelectable = data.pedalSelectable !== false;

  if (Array.isArray(data.sections) && data.sections.length) {
    state.sections = data.sections.map(section => ({
      id: Number(section.id) || uid(),
      lengthTicks: Math.max(0, Number(section.lengthTicks) || 0),
      bpm: clamp(Math.round(Number(section.bpm)) || savedBpm, 20, 333),
      beatsPerBar: clamp(Math.round(Number(section.beatsPerBar)) || savedBeats, 1, 16)
    }));
    for (let index = 0; index < state.sections.length - 1; index++) {
      state.sections[index].lengthTicks = Math.max(MIN_SECTION_TICKS, state.sections[index].lengthTicks);
    }
  } else {
    state.sections = [{ id: uid(), lengthTicks: 0, bpm: savedBpm, beatsPerBar: savedBeats }];
  }

  state.notes = Array.isArray(data.notes) ? data.notes.map(note => ({
    id: Number(note.id) || uid(),
    start: Math.max(0, (Number(note.start) || 0) * legacyTimeFactor),
    dur: Math.max(MIN_NOTE_TICKS, (Number(note.dur) || (modernTimeModel ? MIN_NOTE_TICKS : 1)) * legacyTimeFactor),
    pitch: clamp(Math.round(Number(note.pitch)), 0, 127),
    velocity: clamp(Math.round(Number(note.velocity ?? note.vel) || 100), 1, 127),
    warning: false
  })) : [];
  state.pedals = Array.isArray(data.pedals) ? data.pedals.map(pedal => {
    const downTick = Math.max(0, (Number(pedal.downTick) || 0) * legacyTimeFactor);
    const upTick = Number(pedal.upTick) * legacyTimeFactor;
    if (!Number.isFinite(upTick) || upTick <= downTick) return null;
    return {
      id: Number(pedal.id) || uid(),
      downTick,
      upTick: Math.max(downTick + MIN_NOTE_TICKS, upTick)
    };
  }).filter(Boolean) : [];
  state.nextId = Math.max(
    Number(data.nextId) || 1,
    ...state.notes.map(note => note.id + 1),
    ...state.pedals.map(pedal => pedal.id + 1),
    ...state.sections.map(section => section.id + 1),
    1
  );
  state.selected.clear();
  state.selectedPedals.clear();
  state.selectedSectionId = null;
  state.hoverSectionId = null;
  state.activePitches.clear();
  state.sustainedPitches.clear();
  state.flashPitches.clear();
  state.playbackPitches.clear();
  state.playbackNoteIds.clear();
  state.openPedalId = null;
  recomputeOverlaps();
}

let saveTimer = null;
let fileDb = null;
let fileSaveChain = Promise.resolve();
let fileListRequest = 0;

function newFileId() {
  if (window.crypto && typeof window.crypto.randomUUID === "function") {
    return window.crypto.randomUUID();
  }
  return `file-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function blankProjectData() {
  return {
    format: "midi-roll-project",
    version: 4,
    bpm: 120,
    beatsPerBar: 4,
    gridDivision: 4,
    volume: 2,
    pedalSelectable: true,
    nextId: 2,
    sections: [{ id: 1, lengthTicks: 0, bpm: 120, beatsPerBar: 4 }],
    notes: [],
    pedals: []
  };
}

function formatFileTime(timestamp) {
  if (!timestamp) return "";
  return new Date(timestamp).toLocaleString("zh-CN", { hour12: false });
}

function readDraft() {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const draft = JSON.parse(raw);
    return draft && typeof draft === "object" ? draft : null;
  } catch (error) {
    return null;
  }
}

function writeDraft() {
  if (!state.currentFileId) return;
  try {
    const data = serializeProject();
    localStorage.setItem(DRAFT_KEY, JSON.stringify({
      fileId: state.currentFileId,
      savedAt: Date.now(),
      project: data
    }));
  } catch (error) {
    // 草稿写入失败不影响当前编辑.
  }
}

function setFileStatus(text) {
  if (ui.fileStatus) ui.fileStatus.textContent = text;
}

function updateFileNameInput(force = false) {
  if (!ui.fileName) return;
  if (force || document.activeElement !== ui.fileName) {
    ui.fileName.value = state.currentFileName || "";
  }
}

function openFileDb() {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const request = indexedDB.open(FILE_DB_NAME, FILE_DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(FILE_STORE)) {
        db.createObjectStore(FILE_STORE, { keyPath: "id" });
      }
    };
    request.onsuccess = () => {
      fileDb = request.result;
      resolve(fileDb);
    };
    request.onerror = () => reject(request.error || new Error("IndexedDB open failed"));
  });
}

function dbGet(id) {
  return new Promise((resolve, reject) => {
    const tx = fileDb.transaction(FILE_STORE, "readonly");
    const request = tx.objectStore(FILE_STORE).get(id);
    request.onsuccess = () => resolve(request.result || null);
    request.onerror = () => reject(request.error);
  });
}

function dbGetAll() {
  return new Promise((resolve, reject) => {
    const tx = fileDb.transaction(FILE_STORE, "readonly");
    const request = tx.objectStore(FILE_STORE).getAll();
    request.onsuccess = () => resolve(request.result || []);
    request.onerror = () => reject(request.error);
  });
}

function dbPut(record) {
  return new Promise((resolve, reject) => {
    const tx = fileDb.transaction(FILE_STORE, "readwrite");
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.objectStore(FILE_STORE).put(record);
  });
}

function dbDelete(id) {
  return new Promise((resolve, reject) => {
    const tx = fileDb.transaction(FILE_STORE, "readwrite");
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.objectStore(FILE_STORE).delete(id);
  });
}

async function uniqueFileName(base) {
  const clean = String(base || "").trim() || "未命名项目";
  if (!fileDb) return clean;
  const records = await dbGetAll();
  const names = new Set(records.map(record => record.name));
  if (!names.has(clean)) return clean;
  let index = 2;
  while (names.has(`${clean} ${index}`)) index++;
  return `${clean} ${index}`;
}

async function createFileRecord(data, name) {
  const now = Date.now();
  const record = {
    id: newFileId(),
    name,
    createdAt: now,
    updatedAt: now,
    data
  };
  await dbPut(record);
  return record;
}

function setCurrentFileRecord(record, dirty = false) {
  state.currentFileId = record.id;
  state.currentFileName = record.name || "未命名项目";
  state.currentFileCreatedAt = record.createdAt || Date.now();
  state.fileSavedAt = record.updatedAt || Date.now();
  state.fileDirty = dirty;
  try {
    localStorage.setItem(CURRENT_FILE_KEY, record.id);
  } catch (error) {
    // 当前文件标识写入失败不影响本次会话.
  }
  updateFileNameInput(true);
  setFileStatus(dirty
    ? "未保存"
    : (state.fileSavedAt ? `已保存 ${formatFileTime(state.fileSavedAt)}` : ""));
}

function applyFileRecord(record, dirty = false, closeModal = true) {
  if (state.running) stopPlayback();
  setCurrentFileRecord(record, dirty);
  normalizeProject(record.data || blankProjectData());
  state.cursor = 0;
  state.view.scrollTick = 0;
  state.view.follow = false;
  state.undoStack.length = 0;
  state.redoStack.length = 0;
  syncProjectControls();
  updateFileNameInput(true);
  if (dirty) scheduleSave();
  if (closeModal) closeFileModal();
}

function persistCurrentFile(manual = false) {
  if (!fileDb || !state.currentFileId) return Promise.resolve(false);
  const data = serializeProject();
  const dataJson = JSON.stringify(data);
  const id = state.currentFileId;
  const record = {
    id,
    name: state.currentFileName || "未命名项目",
    createdAt: state.currentFileCreatedAt || Date.now(),
    updatedAt: Date.now(),
    data
  };
  setFileStatus("保存中…");

  const run = async () => {
    try {
      await dbPut(record);
      if (state.currentFileId === id) {
        state.fileSavedAt = record.updatedAt;
        if (JSON.stringify(serializeProject()) === dataJson) {
          state.fileDirty = false;
          writeDraft();
          setFileStatus(`已保存 ${formatFileTime(record.updatedAt)}`);
        } else {
          setFileStatus("未保存");
        }
      }
      if (manual) setStatus("已保存到浏览器");
      if (ui.fileModal && !ui.fileModal.classList.contains("hidden")) refreshFileList();
      return true;
    } catch (error) {
      setFileStatus("保存失败");
      if (manual) setStatus("浏览器存储保存失败");
      return false;
    }
  };

  fileSaveChain = fileSaveChain.then(run, run);
  return fileSaveChain;
}

function scheduleSave() {
  state.fileDirty = true;
  setFileStatus("未保存");
  clearTimeout(saveTimer);
  if (!fileDb || !state.currentFileId) {
    saveTimer = setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(serializeProject()));
      } catch (error) {
        setStatus("本地自动保存失败");
      }
    }, 400);
    return;
  }
  saveTimer = setTimeout(() => {
    saveTimer = null;
    writeDraft();
    persistCurrentFile(false);
  }, 400);
}

async function saveCurrentFileNow() {
  clearTimeout(saveTimer);
  saveTimer = null;
  if (!fileDb) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(serializeProject()));
      setStatus("已保存到浏览器本地");
    } catch (error) {
      setStatus("保存失败");
    }
    return;
  }
  if (!state.currentFileId) {
    const record = await createFileRecord(serializeProject(), "未命名项目");
    setCurrentFileRecord(record, false);
    setStatus("已保存到浏览器");
    return;
  }
  writeDraft();
  await persistCurrentFile(true);
}

async function refreshFileList() {
  if (!ui.fileList) return;
  if (!fileDb) {
    ui.fileList.innerHTML = '<div class="file-empty">浏览器文件存储不可用</div>';
    return;
  }
  const requestId = ++fileListRequest;
  try {
    const records = (await dbGetAll()).sort((a, b) => b.updatedAt - a.updatedAt);
    if (requestId !== fileListRequest) return;
    ui.fileList.innerHTML = "";
    if (!records.length) {
      ui.fileList.innerHTML = '<div class="file-empty">还没有保存的文件</div>';
      return;
    }
    for (const record of records) {
      const item = document.createElement("div");
      item.className = "file-item" + (record.id === state.currentFileId ? " current" : "");

      const openButton = document.createElement("button");
      openButton.type = "button";
      openButton.className = "file-open";
      const name = document.createElement("span");
      name.className = "file-item-name";
      name.textContent = record.name || "未命名项目";
      const meta = document.createElement("span");
      meta.className = "file-item-meta";
      const count = Array.isArray(record.data && record.data.notes) ? record.data.notes.length : 0;
      meta.textContent = `${formatFileTime(record.updatedAt)} · ${count} 个音符`;
      openButton.append(name, meta);
      openButton.addEventListener("click", () => openBrowserFile(record.id));

      const deleteButton = document.createElement("button");
      deleteButton.type = "button";
      deleteButton.className = "file-item-delete";
      deleteButton.textContent = "删除";
      deleteButton.addEventListener("click", event => {
        event.stopPropagation();
        deleteFile(record.id);
      });

      item.append(openButton, deleteButton);
      ui.fileList.appendChild(item);
    }
  } catch (error) {
    ui.fileList.innerHTML = '<div class="file-empty">读取文件列表失败</div>';
  }
}

function openFileModal() {
  if (!ui.fileModal) return;
  ui.fileModal.classList.remove("hidden");
  updateFileNameInput(true);
  setFileStatus(!fileDb
    ? "浏览器文件存储不可用"
    : (state.fileDirty
      ? "未保存"
      : (state.fileSavedAt ? `已保存 ${formatFileTime(state.fileSavedAt)}` : "")));
  refreshFileList();
}

function closeFileModal() {
  if (ui.fileModal) ui.fileModal.classList.add("hidden");
}

async function openBrowserFile(id) {
  if (!fileDb) return;
  const record = await dbGet(id);
  if (!record) return;
  applyFileRecord(record, false, true);
  setStatus(`已打开 ${record.name}`);
}

async function createNewFile(name = "未命名项目") {
  if (!fileDb) {
    setStatus("浏览器文件存储不可用");
    return;
  }
  const unique = await uniqueFileName(name);
  const record = await createFileRecord(blankProjectData(), unique);
  applyFileRecord(record, false, false);
  if (ui.fileName) {
    ui.fileName.focus();
    ui.fileName.select();
  }
  refreshFileList();
  setStatus(`已新建 ${unique}`);
}

async function saveAsFile() {
  if (!fileDb) {
    setStatus("浏览器文件存储不可用");
    return;
  }
  if (!state.currentFileId) return;
  const name = await uniqueFileName(`${state.currentFileName || "未命名项目"} 副本`);
  const record = await createFileRecord(serializeProject(), name);
  applyFileRecord(record, false, false);
  if (ui.fileName) {
    ui.fileName.focus();
    ui.fileName.select();
  }
  refreshFileList();
  setStatus(`已另存为 ${name}`);
}

async function renameCurrentFile(name) {
  if (!fileDb) {
    setStatus("浏览器文件存储不可用");
    return;
  }
  if (!state.currentFileId) return;
  const trimmed = String(name || "").trim().slice(0, 80);
  if (!trimmed) {
    updateFileNameInput(true);
    return;
  }
  if (trimmed === state.currentFileName) {
    updateFileNameInput(true);
    return;
  }
  state.currentFileName = trimmed;
  await persistCurrentFile(true);
  setStatus(`文件名已改为 ${trimmed}`);
}

async function deleteFile(id) {
  if (!fileDb) {
    setStatus("浏览器文件存储不可用");
    return;
  }
  const record = await dbGet(id);
  if (!record) return;
  if (!confirm(`删除文件“${record.name || "未命名项目"}”？此操作无法撤销。`)) return;
  await dbDelete(id);
  if (state.currentFileId === id) {
    const records = (await dbGetAll()).sort((a, b) => b.updatedAt - a.updatedAt);
    if (records.length) {
      applyFileRecord(records[0], false, false);
    } else {
      const blank = await createFileRecord(blankProjectData(), "未命名项目");
      applyFileRecord(blank, false, false);
    }
  }
  refreshFileList();
  setStatus("文件已删除");
}

async function initializeFileStorage() {
  try {
    await openFileDb();
  } catch (error) {
    fileDb = null;
  }

  if (!fileDb) {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) normalizeProject(JSON.parse(saved));
    } catch (error) {
      // 读取旧版单文件失败时保持空白项目.
    }
    setStatus("浏览器文件存储不可用，已退回单文件保存");
    return;
  }

  let record = null;
  try {
    const storedId = localStorage.getItem(CURRENT_FILE_KEY);
    if (storedId) record = await dbGet(storedId);
    if (!record) {
      const records = (await dbGetAll()).sort((a, b) => b.updatedAt - a.updatedAt);
      record = records[0] || null;
    }
    if (!record) {
      let data = blankProjectData();
      try {
        const legacy = localStorage.getItem(STORAGE_KEY);
        if (legacy) data = JSON.parse(legacy);
      } catch (error) {
        // 旧版项目无法解析时使用空白项目.
      }
      record = await createFileRecord(data, "未命名项目");
    }
  } catch (error) {
    const recordFallback = await createFileRecord(blankProjectData(), "未命名项目");
    record = recordFallback;
  }

  const draft = readDraft();
  let usedDraft = false;
  if (draft && draft.fileId === record.id && draft.savedAt > (record.updatedAt || 0)) {
    try {
      if (JSON.stringify(draft.project) !== JSON.stringify(record.data)) {
        record.data = draft.project;
        usedDraft = true;
      }
    } catch (error) {
      // 草稿无法比较时忽略.
    }
  }

  applyFileRecord(record, usedDraft, false);
  if (usedDraft) scheduleSave();
  setStatus(usedDraft ? "已恢复未保存的草稿" : "文件已就绪");
}

function download(blob, filename) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function saveJson() {
  const blob = new Blob([JSON.stringify(serializeProject(), null, 2)], { type: "application/json" });
  download(blob, `midi-roll-${new Date().toISOString().slice(0, 10)}.json`);
  setStatus("已导出 JSON");
}

function exportMidi() {
  const bytes = buildMidiFile();
  download(new Blob([bytes], { type: "audio/midi" }), `midi-roll-${new Date().toISOString().slice(0, 10)}.mid`);
  setStatus("已导出 MIDI");
}

const MP3_BLOCK = 1152;
const MP3_BITRATE = 128;
const MP3_MAX_SECONDS = 10 * 60;

function projectSeconds() {
  let endTick = 0;
  for (const note of state.notes) {
    if (!note.warning) endTick = Math.max(endTick, note.start + note.dur);
  }
  for (const pedal of state.pedals) {
    if (Number.isFinite(pedal.upTick)) endTick = Math.max(endTick, pedal.upTick);
  }
  return endTick / TIME_UNITS_PER_SECOND;
}

function pedalReleaseTick(note) {
  const releaseTick = note.start + note.dur;
  return state.pedals
    .filter(pedal => pedal.downTick <= releaseTick && pedal.upTick > releaseTick)
    .reduce((latest, pedal) => Math.max(latest, pedal.upTick), releaseTick);
}

async function renderProjectAudio(seconds) {
  const liveRate = state.audio && state.audio.sampleRate ? state.audio.sampleRate : 44100;
  const sampleRate = liveRate === 48000 ? 48000 : 44100;
  const frames = Math.max(1, Math.ceil((seconds + 0.8) * sampleRate));
  const offline = new OfflineAudioContext(2, frames, sampleRate);
  for (const note of state.notes) {
    if (note.warning) continue;
    const releaseTick = pedalReleaseTick(note);
    createVoice(
      note.pitch,
      note.velocity,
      note.start / TIME_UNITS_PER_SECOND,
      Math.max(0.05, (releaseTick - note.start) / TIME_UNITS_PER_SECOND),
      offline
    );
  }
  return offline.startRendering();
}

function getAudioChannels(buffer) {
  const channels = [];
  for (let index = 0; index < buffer.numberOfChannels; index++) {
    channels.push(buffer.getChannelData(index));
  }
  return channels;
}

function toInt16(samples) {
  const output = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    const value = clamp(samples[i], -1, 1);
    output[i] = Math.round(value < 0 ? value * 0x8000 : value * 0x7fff);
  }
  return output;
}

async function encodeMp3(buffer) {
  if (!window.lamejs || !window.lamejs.Mp3Encoder) throw new Error("MP3 编码器未加载");
  const channels = getAudioChannels(buffer);
  const encoder = new lamejs.Mp3Encoder(channels.length, buffer.sampleRate, MP3_BITRATE);
  const left = channels[0];
  const right = channels[1] || null;
  const total = left.length;
  const parts = [];
  let nextYield = performance.now() + 40;

  for (let offset = 0; offset < total; offset += MP3_BLOCK) {
    const end = Math.min(total, offset + MP3_BLOCK);
    const encoded = right
      ? encoder.encodeBuffer(toInt16(left.subarray(offset, end)), toInt16(right.subarray(offset, end)))
      : encoder.encodeBuffer(toInt16(left.subarray(offset, end)));
    if (encoded.length) parts.push(encoded);
    if (performance.now() >= nextYield) {
      setStatus(`正在编码 MP3 ${Math.floor(end / total * 100)}%`);
      await new Promise(resolve => setTimeout(resolve, 0));
      nextYield = performance.now() + 40;
    }
  }

  const tail = encoder.flush();
  if (tail.length) parts.push(tail);
  return new Blob(parts, { type: "audio/mpeg" });
}

let exportingMp3 = false;

async function exportMp3() {
  if (exportingMp3) return;
  if (!state.notes.length) {
    setStatus("没有可导出的音符");
    return;
  }
  const seconds = projectSeconds();
  if (!(seconds > 0)) {
    setStatus("没有可导出的音符");
    return;
  }
  if (seconds > MP3_MAX_SECONDS) {
    setStatus("曲目超过 10 分钟，暂不支持导出 MP3");
    return;
  }

  const button = document.getElementById("btn-export-mp3");
  exportingMp3 = true;
  button.disabled = true;
  try {
    setStatus("正在准备钢琴采样");
    await loadPianoSamplesForNotes(ensureAudio(), state.notes);
    setStatus("正在渲染音频");
    const rendered = await renderProjectAudio(seconds);
    const blob = await encodeMp3(rendered);
    download(blob, `midi-roll-${new Date().toISOString().slice(0, 10)}.mp3`);
    setStatus(`已导出 MP3（${(blob.size / 1048576).toFixed(1)} MB）`);
  } catch (error) {
    setStatus(`MP3 导出失败：${error && error.message ? error.message : "未知错误"}`);
  } finally {
    exportingMp3 = false;
    button.disabled = false;
  }
}

function variableLength(value) {
  let amount = Math.max(0, Math.round(value));
  const bytes = [amount & 0x7f];
  amount >>= 7;
  while (amount > 0) {
    bytes.unshift((amount & 0x7f) | 0x80);
    amount >>= 7;
  }
  return bytes;
}

function buildMidiFile() {
  const starts = sectionStarts();
  const baseTicks = [0];
  for (let index = 0; index < state.sections.length - 1; index++) {
    const section = state.sections[index];
    baseTicks.push(Math.round(baseTicks[index] + section.lengthTicks * section.bpm / 60));
  }
  const midiTicksAt = tick => {
    const index = sectionIndexAtTick(tick);
    const section = state.sections[index];
    return baseTicks[index] + (tick - starts[index]) * section.bpm / 60;
  };

  const tempoEvents = [];
  for (let index = 0; index < state.sections.length; index++) {
    const section = state.sections[index];
    const microsecondsPerBeat = Math.round(60000000 / section.bpm);
    tempoEvents.push({
      tick: baseTicks[index],
      order: 0,
      bytes: [0xff, 0x51, 0x03, (microsecondsPerBeat >> 16) & 255, (microsecondsPerBeat >> 8) & 255, microsecondsPerBeat & 255]
    });
    tempoEvents.push({
      tick: baseTicks[index],
      order: 1,
      bytes: [0xff, 0x58, 0x04, section.beatsPerBar, 2, 24, 8]
    });
  }
  tempoEvents.push({ tick: 0, order: 2, bytes: [0xff, 0x03, 4, 0x52, 0x6f, 0x6c, 0x6c] });
  tempoEvents.sort((a, b) => a.tick - b.tick || a.order - b.order);

  const events = [];
  for (const note of state.notes) {
    const start = Math.max(0, Math.round(midiTicksAt(note.start)));
    const end = Math.max(start + 1, Math.round(midiTicksAt(note.start + note.dur)));
    events.push({ tick: start, order: 1, bytes: [0x90, note.pitch, clamp(note.velocity, 1, 127)] });
    events.push({ tick: end, order: 0, bytes: [0x80, note.pitch, 64] });
  }
  for (const pedal of state.pedals) {
    const downTick = Math.max(0, Math.round(midiTicksAt(pedal.downTick)));
    const upTick = Math.max(downTick + 1, Math.round(midiTicksAt(pedal.upTick)));
    events.push({ tick: downTick, order: 1, bytes: [0xb0, 64, 127] });
    events.push({ tick: upTick, order: 0, bytes: [0xb0, 64, 0] });
  }
  events.sort((a, b) => a.tick - b.tick || a.order - b.order);

  const track0 = writeTrackChunk(tempoEvents);
  const track1 = writeTrackChunk(events);
  const header = new Uint8Array([
    0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6,
    0, 1, 0, 2, MIDI_PULSES_PER_QUARTER >> 8, MIDI_PULSES_PER_QUARTER & 255
  ]);
  const result = new Uint8Array(header.length + track0.length + track1.length);
  result.set(header, 0);
  result.set(track0, header.length);
  result.set(track1, header.length + track0.length);
  return result;
}

function writeTrackChunk(eventList) {
  const bytes = [];
  let lastTick = 0;
  for (const event of eventList) {
    bytes.push(...variableLength(event.tick - lastTick), ...event.bytes);
    lastTick = event.tick;
  }
  bytes.push(0, 0xff, 0x2f, 0);
  const header = [0x4d, 0x54, 0x72, 0x6b, (bytes.length >> 24) & 255, (bytes.length >> 16) & 255, (bytes.length >> 8) & 255, bytes.length & 255];
  return new Uint8Array([...header, ...bytes]);
}

function readString(bytes, offset, length) {
  return Array.from(bytes.slice(offset, offset + length)).map(value => String.fromCharCode(value)).join("");
}

function readU32(bytes, offset) {
  return (bytes[offset] << 24) | (bytes[offset + 1] << 16) | (bytes[offset + 2] << 8) | bytes[offset + 3];
}

function readU16(bytes, offset) {
  return (bytes[offset] << 8) | bytes[offset + 1];
}

function readVariableLength(bytes, offset) {
  let value = 0;
  while (offset < bytes.length) {
    const byte = bytes[offset++];
    value = (value << 7) | (byte & 0x7f);
    if (!(byte & 0x80)) break;
  }
  return { value, offset };
}

function parseMidi(buffer) {
  const bytes = new Uint8Array(buffer);
  if (readString(bytes, 0, 4) !== "MThd") throw new Error("不是有效的 MIDI 文件");
  const headerLength = readU32(bytes, 4);
  const format = readU16(bytes, 8);
  const trackCount = readU16(bytes, 10);
  const division = readU16(bytes, 12);
  if (division & 0x8000) throw new Error("暂不支持 SMPTE 时间格式");
  const ppq = division || 480;
  let position = 8 + headerLength;
  let bpm = null;
  let numerator = null;
  let denominator = null;
  const tracks = [];

  for (let index = 0; index < trackCount && position < bytes.length; index++) {
    if (readString(bytes, position, 4) !== "MTrk") {
      const chunkLength = readU32(bytes, position + 4);
      position += 8 + chunkLength;
      continue;
    }
    const length = readU32(bytes, position + 4);
    const end = position + 8 + length;
    let cursor = position + 8;
    let tick = 0;
    let runningStatus = 0;
    const activeNotes = new Map();
    const notes = [];
    const activePedals = [];
    const pedals = [];

    while (cursor < end) {
      const delta = readVariableLength(bytes, cursor);
      tick += delta.value;
      cursor = delta.offset;
      let status = bytes[cursor];
      if (status & 0x80) {
        cursor++;
        runningStatus = status;
      } else {
        status = runningStatus;
      }
      if (!status) break;
      const command = status & 0xf0;

      if (status === 0xff) {
        const type = bytes[cursor++];
        const lengthInfo = readVariableLength(bytes, cursor);
        cursor = lengthInfo.offset;
        const data = bytes.slice(cursor, cursor + lengthInfo.value);
        cursor += lengthInfo.value;
        if (type === 0x51 && data.length >= 3) {
          const tempo = (data[0] << 16) | (data[1] << 8) | data[2];
          if (bpm === null) bpm = 60000000 / tempo;
        } else if (type === 0x58 && data.length >= 2) {
          if (numerator === null) {
            numerator = data[0];
            denominator = Math.pow(2, data[1]);
          }
        }
      } else if (status === 0xf0 || status === 0xf7) {
        const lengthInfo = readVariableLength(bytes, cursor);
        cursor = lengthInfo.offset + lengthInfo.value;
      } else if (command === 0xb0) {
        const controller = bytes[cursor++];
        const value = bytes[cursor++];
        if (controller === 64) {
          if (value >= 64) {
            activePedals.push({ downTick: tick });
          } else {
            const openPedal = activePedals.pop();
            if (openPedal) {
              pedals.push({
                downTick: openPedal.downTick,
                upTick: Math.max(openPedal.downTick + 1, tick)
              });
            }
          }
        }
      } else if (command === 0x90 || command === 0x80) {
        const pitch = bytes[cursor++];
        const velocity = bytes[cursor++];
        const key = `${status & 0x0f}:${pitch}`;
        if (command === 0x90 && velocity > 0) {
          if (!activeNotes.has(key)) activeNotes.set(key, []);
          activeNotes.get(key).push({ start: tick, velocity, pitch });
        } else {
          const stack = activeNotes.get(key);
          const startNote = stack && stack.pop();
          if (startNote) {
            notes.push({ start: startNote.start, dur: Math.max(1, tick - startNote.start), pitch, velocity: startNote.velocity });
          }
        }
      } else if (command === 0xc0 || command === 0xd0) {
        cursor++;
      } else if (command === 0xa0 || command === 0xb0 || command === 0xe0) {
        cursor += 2;
      } else {
        cursor++;
      }
    }

    for (const stack of activeNotes.values()) {
      for (const item of stack) {
        notes.push({ start: item.start, dur: ppq / 2, pitch: item.pitch, velocity: item.velocity });
      }
    }
    for (const openPedal of activePedals) {
      pedals.push({
        downTick: openPedal.downTick,
        upTick: Math.max(openPedal.downTick + 1, tick + ppq / 2)
      });
    }
    tracks.push({ index, noteCount: notes.length, notes, pedals });
    position = end;
  }

  return {
    format, ppq, bpm, numerator, denominator, tracks: tracks.filter(track => track.noteCount > 0)
  };
}

function showMidiTracks(parsed) {
  state.importedMidi = parsed;
  ui.trackList.innerHTML = "";
  parsed.tracks.forEach(track => {
    const button = document.createElement("button");
    button.textContent = `轨 ${track.index + 1}：${track.noteCount} 个音符`;
    button.addEventListener("click", () => importMidiTrack(track));
    ui.trackList.appendChild(button);
  });
  ui.trackModal.classList.remove("hidden");
}

function importMidiTrack(track) {
  pushUndo();
  const parsed = state.importedMidi;
  const importedBpm = parsed.bpm ? clamp(Math.round(parsed.bpm), 20, 333) : (state.sections[0]?.bpm || 120);
  const importedBeats = parsed.numerator && parsed.denominator ? clamp(parsed.numerator, 1, 16) : 4;
  const secondsPerPulse = 60 / importedBpm / parsed.ppq;
  const ratio = secondsPerPulse * TIME_UNITS_PER_SECOND;
  state.sections = [{ id: uid(), lengthTicks: 0, bpm: importedBpm, beatsPerBar: importedBeats }];
  state.notes = track.notes.map(note => ({
    id: uid(),
    start: note.start * ratio,
    dur: Math.max(MIN_NOTE_TICKS, note.dur * ratio),
    pitch: clamp(note.pitch, 0, 127),
    velocity: clamp(note.velocity, 1, 127),
    warning: false
  }));
  state.pedals = (track.pedals || []).map(pedal => ({
    id: uid(),
    downTick: Math.max(0, pedal.downTick * ratio),
    upTick: Math.max(1, pedal.upTick * ratio)
  }));
  state.nextId = Math.max(
    1,
    ...state.notes.map(note => note.id + 1),
    ...state.pedals.map(pedal => pedal.id + 1),
    ...state.sections.map(section => section.id + 1)
  );
  state.selected.clear();
  state.selectedPedals.clear();
  state.selectedSectionId = null;
  state.openPedalId = null;
  recomputeOverlaps();
  syncProjectControls();
  ui.trackModal.classList.add("hidden");
  state.importedMidi = null;
  scheduleSave();
  setStatus("MIDI 轨道已导入");
}

async function openJsonFile(file) {
  try {
    const text = await file.text();
    const data = JSON.parse(text);
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      throw new Error("invalid project");
    }
    if (!fileDb) {
      pushUndo();
      normalizeProject(data);
      syncProjectControls();
      recomputeOverlaps();
      scheduleSave();
      setStatus("JSON 已载入当前项目；浏览器文件存储不可用");
      return;
    }
    const base = String(file.name || "").replace(/\.json$/i, "").trim() || "导入项目";
    const name = await uniqueFileName(base);
    const record = await createFileRecord(data, name);
    applyFileRecord(record, false, true);
    refreshFileList();
    setStatus(`已导入为浏览器文件：${name}`);
  } catch (error) {
    setStatus("JSON 文件读取失败");
  }
}

function importMidiFile(file) {
  file.arrayBuffer().then(buffer => {
    const parsed = parseMidi(buffer);
    if (!parsed.tracks.length) {
      setStatus("MIDI 文件中没有音符轨");
      return;
    }
    showMidiTracks(parsed);
  }).catch(error => setStatus(error.message || "MIDI 文件读取失败"));
}

function handleFileChange(event) {
  const file = event.target.files[0];
  if (!file) return;
  if (state.fileMode === "json") openJsonFile(file);
  else importMidiFile(file);
  event.target.value = "";
}

function copySelection() {
  const notes = selectedNotes();
  if (!notes.length) return;
  const earliest = Math.min(...notes.map(note => note.start));
  state.clipboard = notes.map(({ start, dur, pitch, velocity }) => ({
    start: start - earliest, dur, pitch, velocity
  }));
  setStatus(`已复制 ${notes.length} 个音符`);
}

function pasteClipboard() {
  if (!state.clipboard.length) return;
  pushUndo();
  const pasted = state.clipboard.map(note => ({
    ...note,
    id: uid(),
    start: Math.max(0, state.cursor + note.start),
    warning: false
  }));
  state.notes.push(...pasted);
  state.selected = new Set(pasted.map(note => note.id));
  recomputeOverlaps();
  scheduleSave();
  setStatus(`已粘贴 ${pasted.length} 个音符`);
}

function deleteSelection() {
  if (!state.selected.size && !state.selectedPedals.size) return;
  pushUndo();
  state.notes = state.notes.filter(note => !state.selected.has(note.id));
  state.pedals = state.pedals.filter(pedal => !state.selectedPedals.has(pedal.id));
  if (state.openPedalId !== null && state.selectedPedals.has(state.openPedalId)) {
    state.openPedalId = null;
  }
  state.selected.clear();
  state.selectedPedals.clear();
  recomputeOverlaps();
  scheduleSave();
}

function addPedalAtCursor() {
  pushUndo();
  const downTick = Math.max(0, state.cursor);
  const pedal = {
    id: uid(),
    downTick,
    upTick: downTick + TIME_UNITS_PER_SECOND / 2
  };
  state.pedals.push(pedal);
  state.selected.clear();
  state.selectedPedals = state.pedalSelectable ? new Set([pedal.id]) : new Set();
  scheduleSave();
  setStatus("已添加踏板信号");
}

function deleteSelectedPedal() {
  if (!state.selectedPedals.size) return;
  pushUndo();
  state.pedals = state.pedals.filter(pedal => !state.selectedPedals.has(pedal.id));
  if (state.openPedalId !== null && state.selectedPedals.has(state.openPedalId)) {
    state.openPedalId = null;
  }
  state.selectedPedals.clear();
  scheduleSave();
  setStatus("已删除踏板信号");
}

function currentSectionIndex() {
  return sectionAtTick(state.cursor).index;
}

function insertSectionAtCursor() {
  const tick = Math.max(0, state.cursor);
  const info = sectionAtTick(tick);
  const left = tick - info.start;
  if (left < MIN_SECTION_TICKS) {
    setStatus("距离本节旗子太近");
    return;
  }
  if (Number.isFinite(info.end) && info.end - tick < MIN_SECTION_TICKS) {
    setStatus("距离下一个旗子太近");
    return;
  }
  if (state.running) stopPlayback();
  pushUndo();
  const right = Number.isFinite(info.end) ? info.section.lengthTicks - left : 0;
  info.section.lengthTicks = left;
  state.sections.splice(info.index + 1, 0, {
    id: uid(),
    lengthTicks: Math.max(0, right),
    bpm: info.section.bpm,
    beatsPerBar: info.section.beatsPerBar
  });
  state.selectedSectionId = info.index + 1;
  state.hoverSectionId = null;
  state.cursor = tick;
  syncProjectControls();
  scheduleSave();
  setStatus(`已插入第 ${info.index + 2} 节`);
}

function deleteSection(index) {
  if (!Number.isInteger(index) || index <= 0 || index >= state.sections.length) return;
  if (state.running) stopPlayback();
  pushUndo();
  const removed = state.sections[index];
  const previous = state.sections[index - 1];
  if (index === state.sections.length - 1) {
    previous.lengthTicks = 0;
  } else {
    previous.lengthTicks += removed.lengthTicks;
  }
  state.sections.splice(index, 1);
  state.selectedSectionId = null;
  state.hoverSectionId = null;
  syncProjectControls();
  scheduleSave();
  setStatus(`已删除第 ${index + 1} 节`);
}

function sectionSnapTick(tick, info) {
  const step = gridStepOf(info.section);
  const relative = tick - info.start;
  let snapped = info.start + Math.round(relative / step) * step;
  if (snapped < info.start) snapped = info.start;
  if (Number.isFinite(info.end) && snapped >= info.end) {
    const lastIndex = Math.max(0, Math.floor((info.end - info.start - 1e-6) / step));
    snapped = info.start + lastIndex * step;
  }
  return snapped;
}

function alignSection(index) {
  if (!Number.isInteger(index) || index < 0 || index >= state.sections.length) return;
  const starts = sectionStarts();
  const start = starts[index];
  const end = index + 1 < starts.length ? starts[index + 1] : Infinity;
  const info = { index, section: state.sections[index], start, end };
  const notes = state.notes.filter(note => note.start >= start && note.start < end);
  if (notes.length === 0) {
    setStatus(`第 ${index + 1} 节没有音符`);
    return;
  }
  if (state.running) stopPlayback();
  pushUndo();
  for (const note of notes) note.start = sectionSnapTick(note.start, info);
  recomputeOverlaps();
  scheduleSave();
  setStatus(`已对齐第 ${index + 1} 节的 ${notes.length} 个音符`);
}

function alignNotes(onlySelected) {
  const notes = onlySelected ? selectedNotes() : state.notes;
  if (!notes.length) return;
  if (state.running) stopPlayback();
  pushUndo();
  for (const note of notes) {
    note.start = sectionSnapTick(note.start, sectionAtTick(note.start));
  }
  recomputeOverlaps();
  scheduleSave();
  setStatus(onlySelected ? "选中音符已对齐" : "全部音符已对齐");
}

function isTypingTarget(event) {
  return ["INPUT", "SELECT", "TEXTAREA"].includes(event.target.tagName);
}

function beginArrowUndo() {
  if (state.keyMove.undoPushed) return;
  pushUndo();
  state.keyMove.undoPushed = true;
}

function moveSelectedPitch(delta) {
  const notes = selectedNotes();
  if (!notes.length) return;
  beginArrowUndo();
  for (const note of notes) note.pitch = clamp(note.pitch + delta, 0, 127);
  recomputeOverlaps();
  scheduleSave();
  setStatus(delta > 0 ? "选中音符上移半音" : "选中音符下移半音");
}

function beginHorizontalMove() {
  if (state.keyMove.active) return;
  const notes = selectedNotes();
  const pedals = state.pedalSelectable ? selectedPedals() : [];
  if (!notes.length && !pedals.length) return;
  beginArrowUndo();
  state.keyMove.notes = notes.map(note => ({ id: note.id, start: note.start }));
  state.keyMove.pedals = pedals.map(pedal => ({
    id: pedal.id,
    downTick: pedal.downTick,
    upTick: pedal.upTick
  }));
  state.keyMove.appliedX = 0;
  state.keyMove.lastTime = performance.now();
  state.keyMove.active = true;
  state.keyMove.frame = requestAnimationFrame(stepHorizontalMove);
}

function applyHorizontalMove(target) {
  const move = state.keyMove;
  let minStart = Infinity;
  for (const item of move.notes) minStart = Math.min(minStart, item.start);
  for (const item of move.pedals) minStart = Math.min(minStart, item.downTick);
  if (!Number.isFinite(minStart)) return;

  const applied = Math.max(target, -minStart);
  move.appliedX = applied;
  for (const item of move.notes) {
    const note = noteById(item.id);
    if (note) note.start = item.start + applied;
  }
  for (const item of move.pedals) {
    const pedal = pedalById(item.id);
    if (!pedal) continue;
    pedal.downTick = item.downTick + applied;
    if (Number.isFinite(item.upTick)) pedal.upTick = item.upTick + applied;
  }
}

function stepHorizontalMove(timestamp) {
  const move = state.keyMove;
  if (!move.active) return;
  const dt = move.lastTime
    ? Math.min(0.05, Math.max(0.001, (timestamp - move.lastTime) / 1000))
    : 1 / 60;
  move.lastTime = timestamp;
  const direction = (move.right ? 1 : 0) - (move.left ? 1 : 0);
  if (direction === 0) {
    finishHorizontalMove();
    return;
  }
  applyHorizontalMove(move.appliedX + direction * KEY_MOVE_TICKS_PER_SECOND * dt);
  move.frame = requestAnimationFrame(stepHorizontalMove);
}

function finishHorizontalMove() {
  const move = state.keyMove;
  if (move.frame) {
    cancelAnimationFrame(move.frame);
    move.frame = null;
  }
  if (!move.active) return;
  move.active = false;
  const moved = Math.abs(move.appliedX) > 0.5;
  move.notes = [];
  move.pedals = [];
  move.appliedX = 0;
  if (moved) {
    recomputeOverlaps();
    scheduleSave();
    setStatus("选中元素已水平移动");
  }
}

function cancelArrowMove() {
  const moved = state.keyMove.active && Math.abs(state.keyMove.appliedX) > 0.5;
  if (state.keyMove.frame) {
    cancelAnimationFrame(state.keyMove.frame);
    state.keyMove.frame = null;
  }
  state.keyMove.active = false;
  state.keyMove.left = false;
  state.keyMove.right = false;
  state.keyMove.undoPushed = false;
  state.keyMove.appliedX = 0;
  state.keyMove.notes = [];
  state.keyMove.pedals = [];
  state.arrowKeys.clear();
  if (moved) {
    recomputeOverlaps();
    scheduleSave();
  }
}

function handleArrowKey(event) {
  if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)) return false;
  if (isTypingTarget(event)) return false;
  if (!state.selected.size && !state.selectedPedals.size) return false;
  event.preventDefault();
  state.arrowKeys.add(event.key);

  if (event.key === "ArrowUp" || event.key === "ArrowDown") {
    moveSelectedPitch(event.key === "ArrowUp" ? 1 : -1);
    return true;
  }

  state.keyMove.left = state.arrowKeys.has("ArrowLeft");
  state.keyMove.right = state.arrowKeys.has("ArrowRight");
  beginHorizontalMove();
  return true;
}

function handleArrowKeyUp(event) {
  if (!state.arrowKeys.has(event.key)) return false;
  state.arrowKeys.delete(event.key);
  state.keyMove.left = state.arrowKeys.has("ArrowLeft");
  state.keyMove.right = state.arrowKeys.has("ArrowRight");
  if (state.keyMove.left || state.keyMove.right) beginHorizontalMove();
  else finishHorizontalMove();
  if (!state.arrowKeys.size) state.keyMove.undoPushed = false;
  return true;
}

function adjustSelectedVelocity(delta) {
  const notes = selectedNotes();
  if (!notes.length) return false;
  let changed = false;
  for (const note of notes) {
    if (clamp(note.velocity + delta, 1, 127) !== note.velocity) {
      changed = true;
      break;
    }
  }
  if (!changed) return false;
  if (!velocityRampUndoPushed) {
    pushUndo();
    velocityRampUndoPushed = true;
  }
  for (const note of notes) {
    note.velocity = clamp(note.velocity + delta, 1, 127);
  }
  velocityRampChanged = true;
  scheduleSave();
  return true;
}

function stopVelocityRamp(message = "") {
  if (velocityRampTimer) {
    clearInterval(velocityRampTimer);
    velocityRampTimer = null;
  }
  velocityRampDirection = 0;
  velocityRampUndoPushed = false;
  const changed = velocityRampChanged;
  velocityRampChanged = false;
  if (message) setStatus(message);
  else if (changed) setStatus("力度已调整");
}

function startVelocityRamp(direction) {
  if (!selectedNotes().length) {
    setStatus("请先选择音符");
    return;
  }
  stopVelocityRamp();
  velocityRampDirection = direction;
  velocityRampChanged = false;
  if (!adjustSelectedVelocity(direction * VELOCITY_RAMP_STEP)) {
    setStatus(direction > 0 ? "力度已到上限" : "力度已到下限");
    velocityRampDirection = 0;
    velocityRampUndoPushed = false;
    return;
  }
  setStatus(direction > 0 ? "正在提高力度" : "正在降低力度");
  velocityRampTimer = setInterval(() => {
    if (!adjustSelectedVelocity(direction * VELOCITY_RAMP_STEP)) {
      stopVelocityRamp(direction > 0 ? "力度已到上限" : "力度已到下限");
    }
  }, VELOCITY_RAMP_INTERVAL);
}

function bindVelocityButton(button, direction) {
  button.addEventListener("pointerdown", event => {
    if (event.button !== 0) return;
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    startVelocityRamp(direction);
  });
  button.addEventListener("pointerup", event => {
    if (button.hasPointerCapture(event.pointerId)) {
      button.releasePointerCapture(event.pointerId);
    }
    stopVelocityRamp();
  });
  button.addEventListener("pointercancel", () => stopVelocityRamp());
  button.addEventListener("lostpointercapture", () => stopVelocityRamp());
  button.addEventListener("click", event => {
    if (event.detail !== 0) return;
    if (!selectedNotes().length) {
      setStatus("请先选择音符");
      return;
    }
    adjustSelectedVelocity(direction * VELOCITY_RAMP_STEP);
    velocityRampUndoPushed = false;
    velocityRampChanged = false;
  });
}

function keyHandler(event) {
  if (handleShiftPedal(event)) return;
  if (handleKeyboardMidiKey(event)) return;
  const control = event.ctrlKey || event.metaKey;
  if (control && event.key.toLowerCase() === "s") {
    event.preventDefault();
    saveCurrentFileNow();
    return;
  }
  if (isTypingTarget(event)) return;
  if (handleArrowKey(event)) return;
  if (event.code === "Space") {
    event.preventDefault();
    togglePlay();
  } else if (control && event.key.toLowerCase() === "c") {
    copySelection();
  } else if (control && event.key.toLowerCase() === "v") {
    pasteClipboard();
  } else if (control && event.key.toLowerCase() === "z" && !event.shiftKey) {
    event.preventDefault();
    undo();
  } else if ((control && event.key.toLowerCase() === "y") || (control && event.shiftKey && event.key.toLowerCase() === "z")) {
    event.preventDefault();
    redo();
  } else if (control && event.key.toLowerCase() === "a") {
    event.preventDefault();
    state.selected = new Set(state.notes.map(note => note.id));
    state.selectedPedals = state.pedalSelectable
      ? new Set(state.pedals.map(pedal => pedal.id))
      : new Set();
  } else if (event.key === "Delete" || event.key === "Backspace") {
    event.preventDefault();
    deleteSelection();
  } else if (event.key === "Escape") {
    state.selected.clear();
    state.selectedPedals.clear();
    state.selectedSectionId = null;
    hideContextMenu();
    closeFileModal();
  }
}

document.getElementById("tool-select").addEventListener("click", () => {
  state.tool = "select";
  syncProjectControls();
});
document.getElementById("tool-draw").addEventListener("click", () => {
  state.tool = "draw";
  syncProjectControls();
});
ui.chords.addEventListener("click", () => {
  state.chordLabels = !state.chordLabels;
  syncProjectControls();
});
ui.record.addEventListener("click", () => {
  state.recordingArmed = !state.recordingArmed;
  syncProjectControls();
  setStatus(state.recordingArmed ? "录音待命：等待第一个 MIDI 音符" : "录音已取消");
});
ui.play.addEventListener("click", togglePlay);
ui.metronome.addEventListener("click", () => {
  state.metronome = !state.metronome;
  syncProjectControls();
});
ui.midi.addEventListener("click", connectMidi);
ui.midiDevice.addEventListener("click", () => {
  if (!state.midi) connectMidi();
});
ui.midiDevice.addEventListener("change", () => {
  if (!state.midi) return;
  const port = Array.from(state.midi.inputs.values()).find(item => item.id === ui.midiDevice.value);
  if (port) connectMidiPort(port);
});
ui.pedal.addEventListener("click", addPedalAtCursor);
ui.pedalSelectable.addEventListener("change", () => {
  state.pedalSelectable = ui.pedalSelectable.checked;
  if (!state.pedalSelectable) {
    state.selectedPedals.clear();
    cancelArrowMove();
  }
  syncProjectControls();
  scheduleSave();
  setStatus(state.pedalSelectable ? "踏板可被选中" : "踏板不可被选中");
});
function bindSectionNumberControl(input, key, fallback, min, max) {
  let undoPushed = false;

  input.addEventListener("focus", () => {
    undoPushed = false;
  });

  input.addEventListener("input", () => {
    const value = input.valueAsNumber;
    if (!Number.isFinite(value)) return;
    const section = sectionAtTick(state.cursor).section;
    const normalized = clamp(Math.round(value) || fallback, min, max);
    if (normalized === section[key]) return;
    if (!undoPushed) {
      pushUndo();
      undoPushed = true;
    }
    const wasRunning = state.running;
    if (wasRunning) stopPlayback();
    section[key] = normalized;
    if (wasRunning) syncSectionControls();
    scheduleSave();
  });

  input.addEventListener("change", () => {
    undoPushed = false;
    syncProjectControls();
  });
}

bindSectionNumberControl(ui.bpm, "bpm", 120, 20, 333);
bindSectionNumberControl(ui.beats, "beatsPerBar", 4, 1, 16);
ui.addSection.addEventListener("click", insertSectionAtCursor);
ui.alignSection.addEventListener("click", () => alignSection(currentSectionIndex()));
bindVelocityButton(ui.velocityDown, -1);
bindVelocityButton(ui.velocityUp, 1);
ui.grid.addEventListener("change", () => {
  state.gridDivision = Number(ui.grid.value);
  scheduleSave();
});
document.getElementById("btn-align-selected").addEventListener("click", () => alignNotes(true));
document.getElementById("btn-align-all").addEventListener("click", () => alignNotes(false));
document.getElementById("btn-select-before").addEventListener("click", () => {
  state.selected = new Set(state.notes.filter(note => note.start < state.cursor).map(note => note.id));
  state.selectedPedals = state.pedalSelectable
    ? new Set(state.pedals.filter(pedal => pedal.downTick < state.cursor).map(pedal => pedal.id))
    : new Set();
});
document.getElementById("btn-select-after").addEventListener("click", () => {
  state.selected = new Set(state.notes.filter(note => note.start >= state.cursor).map(note => note.id));
  state.selectedPedals = state.pedalSelectable
    ? new Set(state.pedals.filter(pedal => pedal.downTick >= state.cursor).map(pedal => pedal.id))
    : new Set();
});
document.getElementById("btn-select-all").addEventListener("click", () => {
  state.selected = new Set(state.notes.map(note => note.id));
  state.selectedPedals = state.pedalSelectable
    ? new Set(state.pedals.map(pedal => pedal.id))
    : new Set();
});
document.getElementById("btn-undo").addEventListener("click", undo);
document.getElementById("btn-redo").addEventListener("click", redo);
document.getElementById("btn-save-json").addEventListener("click", saveJson);
document.getElementById("btn-open-json").addEventListener("click", () => {
  state.fileMode = "json";
  ui.fileInput.accept = ".json";
  ui.fileInput.click();
});
document.getElementById("btn-export-midi").addEventListener("click", exportMidi);
document.getElementById("btn-export-mp3").addEventListener("click", exportMp3);
document.getElementById("btn-import-midi").addEventListener("click", () => {
  state.fileMode = "midi";
  ui.fileInput.accept = ".mid,.midi";
  ui.fileInput.click();
});
ui.fileInput.addEventListener("change", handleFileChange);
ui.trackCancel.addEventListener("click", () => {
  ui.trackModal.classList.add("hidden");
  state.importedMidi = null;
});
ui.filesBtn.addEventListener("click", openFileModal);
ui.fileClose.addEventListener("click", closeFileModal);
ui.fileNew.addEventListener("click", () => createNewFile());
ui.fileSave.addEventListener("click", saveCurrentFileNow);
ui.fileSaveAs.addEventListener("click", saveAsFile);
ui.fileDelete.addEventListener("click", () => deleteFile(state.currentFileId));
ui.fileExport.addEventListener("click", saveJson);
ui.fileName.addEventListener("change", () => renameCurrentFile(ui.fileName.value));
ui.fileName.addEventListener("keydown", event => {
  if (event.key === "Enter") {
    event.preventDefault();
    ui.fileName.blur();
  }
});
keyboardCanvas.addEventListener("pointerdown", event => {
  const point = pointerPosition(event, keyboardCanvas);
  playNote(pitchAtY(point.y), 100);
});
window.addEventListener("keydown", keyHandler);
window.addEventListener("keyup", event => {
  if (handleShiftPedal(event)) return;
  if (handleArrowKeyUp(event)) return;
  handleKeyboardMidiKey(event);
});
window.addEventListener("blur", () => {
  releaseKeyboardNotes();
  releaseShiftPedal();
  cancelArrowMove();
  stopVelocityRamp();
  state.activePitches.clear();
  state.flashPitches.clear();
});
window.addEventListener("beforeunload", () => {
  try {
    if (state.currentFileId && fileDb) writeDraft();
    else localStorage.setItem(STORAGE_KEY, JSON.stringify(serializeProject()));
  } catch (error) {
    // Ignore storage failures on close.
  }
});

ui.volume.addEventListener('input', () => {
  state.volume = clamp(ui.volume.valueAsNumber / 100, 0, 3);
  applyVolume();
  syncProjectControls();
  scheduleSave();
});

async function initialize() {
  try {
    await initializeFileStorage();
  } catch (error) {
    setStatus("浏览器文件存储初始化失败");
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) normalizeProject(JSON.parse(saved));
    } catch (fallbackError) {
      // 保持空白项目.
    }
  }
  syncProjectControls();
  recomputeOverlaps();
  requestAnimationFrame(render);
  try {
    ensureAudio();
  } catch (error) {
    setStatus('音频引擎初始化失败');
  }
  loadKeyboardMidiLayout();
  autoConnectMidi();
}

initialize();
