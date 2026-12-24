(function () {
  const STORAGE_KEY = 'pacepro_v1';
  const KM_PER_MI = 1.609344;

  const DEFAULT_DATA = {
    unit: 'km',
    mileSec: null,
    fiveKSec: null,
    tenKSec: null,
    onboarded: false,
    activePlan: '5k'
  };

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { ...DEFAULT_DATA };
      return { ...DEFAULT_DATA, ...JSON.parse(raw) };
    } catch {
      return { ...DEFAULT_DATA };
    }
  }

  function saveState(state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore storage errors
    }
  }

  function parseTimeStr(str) {
    if (!str || !String(str).trim()) return null;
    const clean = String(str).trim().replace(/[.\s]+/g, ':');
    if (/^\d+$/.test(clean)) {
      if (clean.length <= 2) return Number(clean) * 60;
      if (clean.length === 3 || clean.length === 4) {
        const sec = Number(clean.slice(-2));
        const min = Number(clean.slice(0, -2));
        return min * 60 + sec;
      }
      if (clean.length >= 5) {
        const sec = Number(clean.slice(-2));
        const min = Number(clean.slice(-4, -2));
        const hr = Number(clean.slice(0, -4));
        return hr * 3600 + min * 60 + sec;
      }
    }
    const parts = clean.split(':').map(p => Number(p.trim()));
    if (parts.some(n => Number.isNaN(n) || n < 0)) return null;
    if (parts.length === 1) return parts[0] * 60;
    if (parts.length === 2) return parts[0] * 60 + parts[1];
    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    return null;
  }

  function formatHMS(totalSec) {
    const s = Math.max(0, Math.round(totalSec));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
    return `${m}:${String(sec).padStart(2, '0')}`;
  }

  function formatPace(secPerKm, unit) {
    const sec = unit === 'mi' ? secPerKm * KM_PER_MI : secPerKm;
    const r = Math.round(sec);
    const m = Math.floor(r / 60);
    const s = r % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  function computeProfile(state) {
    const d1 = KM_PER_MI;
    const d5 = 5;
    const d10 = 10;
    const dHalf = 21.0975;

    const estimates5k = [];
    if (state.mileSec) estimates5k.push(state.mileSec * Math.pow(d5 / d1, 1.06));
    if (state.fiveKSec) estimates5k.push(state.fiveKSec);
    if (state.tenKSec) estimates5k.push(state.tenKSec * Math.pow(d5 / d10, 1.06));

    const anchor5k = estimates5k.length
      ? estimates5k.reduce((a, b) => a + b, 0) / estimates5k.length
      : 24 * 60 + 30;

    const effectiveMile = state.mileSec || anchor5k * Math.pow(d1 / d5, 1.06);
    const effective5k = state.fiveKSec || anchor5k;
    const effective10k = state.tenKSec || anchor5k * Math.pow(d10 / d5, 1.06);
    const effectiveHalf = state.tenKSec
      ? state.tenKSec * Math.pow(dHalf / d10, 1.06)
      : effective5k * Math.pow(dHalf / d5, 1.06);

    let tendency = 'Balanced';
    if (state.mileSec && state.tenKSec) {
      const ratio = state.tenKSec / state.mileSec;
      if (ratio > 7.18) tendency = 'Speed-Oriented (build aerobic endurance)';
      else if (ratio < 6.72) tendency = 'Endurance-Oriented (build VO2max speed)';
    }

    const base5kPaceKm = effective5k / 5;
    const base10kPaceKm = effective10k / 10;
    const baseHalfPaceKm = effectiveHalf / dHalf;
    const baseMilePaceKm = effectiveMile / KM_PER_MI;

    const zones = [
      {
        id: 'z1',
        name: 'Zone 1 · Recovery',
        color: 'var(--z1)',
        hr: '50–60% Max HR',
        lowKm: base5kPaceKm + 82,
        highKm: base5kPaceKm + 105,
        why: 'Very light jog or walk-jog. Keeps blood moving with zero stress.'
      },
      {
        id: 'z2',
        name: 'Zone 2 · Easy / Base',
        color: 'var(--z2)',
        hr: '60–75% Max HR',
        lowKm: base5kPaceKm + 55,
        highKm: base5kPaceKm + 80,
        why: 'Most of your weekly runs. Builds stamina so you can run further.'
      },
      {
        id: 'z3',
        name: 'Zone 3 · Steady / Half',
        color: 'var(--z3)',
        hr: '75–82% Max HR',
        lowKm: base5kPaceKm + 28,
        highKm: base5kPaceKm + 42,
        why: 'Half-marathon rhythm. Great for strong finishes on long runs.'
      },
      {
        id: 'z4',
        name: 'Zone 4 · Threshold (Tempo)',
        color: 'var(--z4)',
        hr: '83–90% Max HR',
        lowKm: base5kPaceKm + 10,
        highKm: base5kPaceKm + 22,
        why: 'Comfortably hard (~1-hr race effort). Stops you from fading late.'
      },
      {
        id: 'z5',
        name: 'Zone 5 · VO2max / Speed',
        color: 'var(--z5)',
        hr: '91–100% Max HR',
        lowKm: Math.min(baseMilePaceKm - 2, base5kPaceKm - 12),
        highKm: base5kPaceKm + 2,
        why: 'Fast 5K to 1-Mile effort. Builds top-end speed & power.'
      }
    ];

    const methods = {
      easy: {
        slug: 'easy',
        name: 'Easy / Zone 2',
        tagline: 'Slow, comfortable running so your body builds stamina without getting tired.',
        paceLowKm: zones[1].lowKm,
        paceHighKm: zones[1].highKm,
        hr: '60–75% Max HR',
        talkTest: 'Full sentences — you can chat normally with a friend.',
        rpe: '2–3 / 10 (Feels super relaxed)',
        science: 'Think of Easy runs as charging your battery. Running slow teaches your heart, lungs, and legs to go longer without wearing you down—so you still have fresh legs for your fast days.',
        howTo: [
          'Start slower than you think you need to for the first 5 minutes.',
          'Check your breathing: if you cannot speak a full sentence, slow down.',
          'Walk up steep hills if your heart rate spikes—that still counts!'
        ],
        avoid: 'Running too fast on easy days. Most runners go 20–30 sec/km too fast, which just makes them tired without making them faster.',
        svgType: 'easy',
        workouts: [
          { title: '40-Min Base Run', detail: '40 min at a relaxed, chatty pace. Zero pressure on speed.' },
          { title: '45-Min + 4 Strides', detail: '40 min easy, then 4 × 20s smooth fast-ish bursts with 40s walk.' },
          { title: '30-Min Shakeout', detail: 'Gentle recovery jog the day after a hard workout.' }
        ],
        signatureLaps: [
          { label: 'Km 1–2 Warmup', km: 2, paceKm: zones[0].lowKm },
          { label: 'Km 3–5 Steady Easy', km: 3, paceKm: (zones[1].lowKm + zones[1].highKm) / 2 },
          { label: 'Final Km Relaxed', km: 1, paceKm: zones[1].highKm }
        ]
      },
      tempo: {
        slug: 'tempo',
        name: 'Tempo / Threshold',
        tagline: 'Steady "comfortably hard" running so you don’t fade late in a race.',
        paceLowKm: zones[3].lowKm,
        paceHighKm: zones[3].highKm,
        hr: '83–90% Max HR',
        talkTest: 'Short phrases only — you can say 3–4 words, not a full story.',
        rpe: '5–6 / 10 (Hard, but in control)',
        science: 'Tempo is your "I can hold this for an hour if I really had to" pace. It trains your legs to handle burning and fatigue so your 5K or 10K pace feels much easier.',
        howTo: [
          'Always jog easy for 10 minutes first to warm up your legs.',
          'Lock into a steady, strong rhythm—not an all-out sprint.',
          'Finish with 5–10 minutes of slow jogging to cool down.'
        ],
        avoid: 'Turning a Tempo run into a race. If you are gasping and dying after 5 minutes, you started too fast.',
        svgType: 'tempo',
        workouts: [
          { title: '22-Min Tempo Run', detail: '10 min easy warmup, 22 min steady @ Tempo, 10 min cooldown.' },
          { title: '3 × 6 Min Cruise', detail: '6 min @ Tempo, 90s easy jog, repeat 3 times.' },
          { title: '2 × 2 km Threshold', detail: '2 km @ Tempo, 2 min rest, 2 km @ Tempo.' }
        ],
        signatureLaps: [
          { label: 'Warmup', km: 1.5, paceKm: zones[1].lowKm },
          { label: 'Tempo Block 1', km: 2.0, paceKm: (zones[3].lowKm + zones[3].highKm) / 2 },
          { label: '1-Min Easy Jog', km: 0.2, paceKm: zones[0].lowKm },
          { label: 'Tempo Block 2', km: 2.0, paceKm: (zones[3].lowKm + zones[3].highKm) / 2 },
          { label: 'Cooldown', km: 1.0, paceKm: zones[0].lowKm }
        ]
      },
      intervals: {
        slug: 'intervals',
        name: 'Intervals (Speed)',
        tagline: 'Short bursts of fast running with rest breaks in between to boost top speed.',
        paceLowKm: base5kPaceKm - 10,
        paceHighKm: base5kPaceKm,
        hr: '92–100% Max HR',
        talkTest: '1–2 words max — you’re focused on breathing and counting seconds.',
        rpe: '8–9 / 10 (Tough, fast repeats)',
        science: 'Instead of running fast nonstop, Intervals break hard running into bite-sized pieces (like 400m or 800m) with rest breaks. That lets you spend more total time running fast and builds your top-end engine.',
        howTo: [
          'Warm up with 10 minutes of easy jogging so your muscles are ready.',
          'Run the fast rep at your target pace—aim for the same speed on rep #1 and the last rep.',
          'Walk or jog super slowly during the rest break so you catch your breath.'
        ],
        avoid: 'Sprinting the first rep like a maniac and crashing on the rest. Even splits beat heroic starts.',
        svgType: 'intervals',
        workouts: [
          { title: '6 × 800m Classic', detail: '6 × 800m fast with 90s–2m easy jog/walk between each.' },
          { title: '5 × 1 km Builder', detail: '5 × 1 km @ 5K pace with 2 min easy jog recovery.' },
          { title: '8 × 400m Sharpener', detail: '8 × 400m fast with 90s walk/jog recovery.' }
        ],
        signatureLaps: [
          { label: 'Warmup', km: 1.5, paceKm: zones[1].lowKm },
          { label: '800m Rep 1', km: 0.8, paceKm: base5kPaceKm - 6 },
          { label: '800m Rep 2', km: 0.8, paceKm: base5kPaceKm - 6 },
          { label: '800m Rep 3', km: 0.8, paceKm: base5kPaceKm - 6 },
          { label: '800m Rep 4', km: 0.8, paceKm: base5kPaceKm - 6 },
          { label: 'Cooldown', km: 1.0, paceKm: zones[0].lowKm }
        ]
      },
      fartlek: {
        slug: 'fartlek',
        name: 'Fartlek (Speed Play)',
        tagline: 'Fun, flexible fast-and-slow running without worrying about a track.',
        paceLowKm: base5kPaceKm - 6,
        paceHighKm: zones[3].highKm,
        hr: '80–93% Max HR',
        talkTest: '1–2 words during surges, full sentences during the easy floats.',
        rpe: '7–8 / 10 on surges, 3 / 10 on floats',
        science: 'Fartlek means "speed play" in Swedish. You run fast for a bit (like 1 minute or to the next streetlamp), then jog easy—no stopping, no track needed. It’s the most fun way to build speed.',
        howTo: [
          'Warm up 10 minutes easy.',
          'Pick a time (e.g. 1 minute fast, 1 minute easy) or a landmark (fast to that tree, easy to the corner).',
          'Keep jogging during the "easy" parts—don’t come to a dead stop.'
        ],
        avoid: 'Checking your watch every 5 seconds. Fartlek is meant to be run by feel!',
        svgType: 'fartlek',
        workouts: [
          { title: '10 × (1m On / 1m Float)', detail: '1 min fast + 1 min easy jog, repeated 10 times.' },
          { title: 'Pyramid Speed Play', detail: '1-2-3-2-1 min fast with equal easy jogging in between.' },
          { title: 'Landmark Game', detail: 'Run fast between every 2nd streetlamp for 20 minutes.' }
        ],
        signatureLaps: [
          { label: 'Warmup', km: 1.5, paceKm: zones[1].lowKm },
          { label: 'Surge Block (4 × 1m)', km: 1.0, paceKm: base5kPaceKm - 4 },
          { label: 'Float Block (4 × 1m)', km: 0.7, paceKm: zones[1].lowKm },
          { label: 'Cooldown', km: 1.0, paceKm: zones[0].lowKm }
        ]
      },
      'long-run': {
        slug: 'long-run',
        name: 'Long Run',
        tagline: 'Your longest, slowest run of the week to build real endurance.',
        paceLowKm: zones[1].lowKm - 5,
        paceHighKm: zones[1].highKm,
        hr: '70–78% Max HR',
        talkTest: 'Full sentences — keep it chill, especially in the first half.',
        rpe: '3–4 / 10 (Steady & patient)',
        science: 'Once a week, you go a little longer than usual at an easy pace. This toughens your legs, feet, and mind so a 5K, 10K, or Half Marathon feels much shorter on race day.',
        howTo: [
          'Start very easy—the first half should feel almost too slow.',
          'Bring water if you’re running longer than 60 minutes.',
          'Only pick up the pace in the final 10–15 minutes if you feel great.'
        ],
        avoid: 'Racing your long run. The goal is time on your feet, not setting a speed record.',
        svgType: 'long',
        workouts: [
          { title: '60-Min Steady Long', detail: '1 hour at a relaxed, conversational pace.' },
          { title: '12 km Progressive', detail: '9 km easy, finish the last 3 km a bit quicker.' },
          { title: '80-Min Half Builder', detail: 'Steady easy run with the final 15 min at Half pace.' }
        ],
        signatureLaps: [
          { label: 'Km 1–4 Easy Start', km: 4.0, paceKm: zones[1].highKm },
          { label: 'Km 5–8 Steady Easy', km: 4.0, paceKm: zones[1].lowKm },
          { label: 'Km 9–10 Strong Finish', km: 2.0, paceKm: zones[2].lowKm }
        ]
      },
      'race-pace': {
        slug: 'race-pace',
        name: 'Race Pace',
        tagline: 'Practicing the exact speed you want to run on race day.',
        paceLowKm: base5kPaceKm - 2,
        paceHighKm: base5kPaceKm + 2,
        hr: '90–96% Max HR',
        talkTest: '1–2 words — focused, rhythmic breathing.',
        rpe: '8 / 10 (Locked in)',
        science: 'Your brain and legs need to know what your goal pace actually feels like. Practicing short chunks at race pace stops you from going out way too fast in kilometer 1 and blowing up later.',
        howTo: [
          'Warm up 10 minutes easy first.',
          'Run 1 km or 1 mile chunks right at your goal race pace.',
          'Focus on relaxed shoulders, smooth arms, and steady breathing.'
        ],
        avoid: 'Going faster than goal pace in training—train your body to hit the exact target.',
        svgType: 'race',
        workouts: [
          { title: '4 × 1 km @ 5K Pace', detail: '4 × 1 km right on goal 5K pace with 2 min easy jog.' },
          { title: '3 × 2 km @ Half Pace', detail: '3 × 2 km at Half Marathon pace with 90s easy jog.' },
          { title: 'Race-Week Sharpener', detail: '3 × 400m @ 5K pace with 90s rest, 3 days before race.' }
        ],
        signatureLaps: [
          { label: 'Km 1 (Controlled)', km: 1.0, paceKm: base5kPaceKm + 2 },
          { label: 'Km 2 (Rhythm)', km: 1.0, paceKm: base5kPaceKm },
          { label: 'Km 3 (Hold Form)', km: 1.0, paceKm: base5kPaceKm },
          { label: 'Km 4 (Dig In)', km: 1.0, paceKm: base5kPaceKm - 1 },
          { label: 'Km 5 (Kick)', km: 1.0, paceKm: base5kPaceKm - 4 }
        ]
      }
    };

    return {
      anchor5k,
      effectiveMile,
      effective5k,
      effective10k,
      effectiveHalf,
      tendency,
      base5kPaceKm,
      base10kPaceKm,
      baseHalfPaceKm,
      baseMilePaceKm,
      zones,
      methods
    };
  }

  // Human, warm, expressive SVG illustrations
  function getMethodSvg(type) {
    const svgs = {
      easy: `<svg viewBox="0 0 240 96" width="100%" height="92" aria-hidden="true">
        <defs><linearGradient id="gEasy" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#34d399" stop-opacity="0.28"/><stop offset="100%" stop-color="#34d399" stop-opacity="0"/></linearGradient></defs>
        <circle cx="194" cy="24" r="14" fill="#fbbf24" opacity="0.25"/>
        <circle cx="194" cy="24" r="8" fill="#fbbf24" opacity="0.75"/>
        <path d="M8 76 Q 65 56, 125 64 T 232 54 L 232 92 L 8 92 Z" fill="url(#gEasy)"/>
        <path d="M8 76 Q 65 56, 125 64 T 232 54" fill="none" stroke="#34d399" stroke-width="3" stroke-linecap="round"/>
        <g transform="translate(88, 22)" stroke="#f8f5f0" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" fill="none">
          <circle cx="14" cy="6" r="4.5" fill="#f8f5f0" stroke="none"/>
          <path d="M13 12 L 10 26 L 2 38 M 10 26 L 20 35 L 24 41 M 12 16 L 22 19 M 12 16 L 4 21"/>
        </g>
      </svg>`,
      tempo: `<svg viewBox="0 0 240 96" width="100%" height="92" aria-hidden="true">
        <path d="M10 78 L 52 78 L 68 42 L 172 42 L 188 78 L 230 78" fill="none" stroke="#fb923c" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"/>
        <path d="M52 78 L 68 42 L 172 42 L 188 78 Z" fill="rgba(251,146,60,0.16)"/>
        <g transform="translate(106, 6)" stroke="#f8f5f0" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" fill="none">
          <circle cx="15" cy="5" r="4.5" fill="#f8f5f0" stroke="none"/>
          <path d="M14 11 L 9 23 L 1 33 M 9 23 L 20 30 L 25 36 M 12 15 L 22 14 M 12 15 L 3 19"/>
        </g>
      </svg>`,
      intervals: `<svg viewBox="0 0 240 96" width="100%" height="92" aria-hidden="true">
        <rect x="18" y="62" width="22" height="22" rx="5" fill="#34d399" opacity="0.45"/>
        <rect x="48" y="26" width="26" height="58" rx="6" fill="#f43f5e" opacity="0.85"/>
        <rect x="82" y="64" width="16" height="20" rx="5" fill="#6ee7b7" opacity="0.4"/>
        <rect x="106" y="22" width="26" height="62" rx="6" fill="#f43f5e"/>
        <rect x="140" y="64" width="16" height="20" rx="5" fill="#6ee7b7" opacity="0.4"/>
        <rect x="164" y="26" width="26" height="58" rx="6" fill="#f43f5e" opacity="0.85"/>
        <rect x="198" y="62" width="24" height="22" rx="5" fill="#34d399" opacity="0.45"/>
        <path d="M104 12 L 134 12" stroke="#fbbf24" stroke-width="2.5" stroke-linecap="round" stroke-dasharray="4 4"/>
      </svg>`,
      fartlek: `<svg viewBox="0 0 240 96" width="100%" height="92" aria-hidden="true">
        <path d="M10 72 C 30 72, 34 30, 54 30 C 74 30, 76 68, 96 68 C 116 68, 120 22, 140 22 C 160 22, 162 68, 182 68 C 202 68, 206 36, 230 36" fill="none" stroke="#fbbf24" stroke-width="3.5" stroke-linecap="round"/>
        <circle cx="54" cy="30" r="4.5" fill="#f97316"/>
        <circle cx="140" cy="22" r="5" fill="#f43f5e"/>
        <circle cx="230" cy="36" r="4.5" fill="#34d399"/>
      </svg>`,
      long: `<svg viewBox="0 0 240 96" width="100%" height="92" aria-hidden="true">
        <circle cx="56" cy="30" r="16" fill="#f97316" opacity="0.22"/>
        <circle cx="56" cy="30" r="9" fill="#fbbf24" opacity="0.85"/>
        <path d="M8 76 C 68 74, 125 60, 175 42 C 198 34, 214 28, 232 24" fill="none" stroke="#fb923c" stroke-width="3.5" stroke-linecap="round"/>
        <path d="M8 76 C 68 74, 125 60, 175 42 C 198 34, 214 28, 232 24 L 232 90 L 8 90 Z" fill="rgba(249,115,22,0.12)"/>
      </svg>`,
      race: `<svg viewBox="0 0 240 96" width="100%" height="92" aria-hidden="true">
        <line x1="184" y1="14" x2="184" y2="82" stroke="#f8f5f0" stroke-width="2.5" stroke-dasharray="5 4" opacity="0.6"/>
        <path d="M12 64 L 184 52" stroke="#34d399" stroke-width="3.5" stroke-linecap="round"/>
        <path d="M184 52 Q 204 46, 224 54" stroke="#f97316" stroke-width="3" stroke-linecap="round" fill="none"/>
        <g transform="translate(154, 14)" stroke="#f8f5f0" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" fill="none">
          <circle cx="15" cy="5" r="4.5" fill="#f8f5f0" stroke="none"/>
          <path d="M14 11 L 10 23 L 2 34 M 10 23 L 21 29 L 26 36 M 12 15 L 24 12 M 12 15 L 3 20"/>
        </g>
      </svg>`
    };
    return svgs[type] || svgs.easy;
  }

  window.PacePro = {
    loadState,
    saveState,
    parseTimeStr,
    formatHMS,
    formatPace,
    computeProfile,
    getMethodSvg,
    KM_PER_MI
  };
})();
