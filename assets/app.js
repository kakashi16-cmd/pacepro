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
    const clean = String(str).trim();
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
    const effectiveHalf = anchor5k * Math.pow(dHalf / d5, 1.06);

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
        lowKm: base5kPaceKm + 80,
        highKm: base5kPaceKm + 105,
        why: 'Active recovery & warmups. Keeps blood flowing with zero stress.'
      },
      {
        id: 'z2',
        name: 'Zone 2 · Easy / Base',
        color: 'var(--z2)',
        hr: '60–75% Max HR',
        lowKm: base5kPaceKm + 55,
        highKm: base5kPaceKm + 80,
        why: '80% of your weekly volume. Builds capillaries & aerobic engine.'
      },
      {
        id: 'z3',
        name: 'Zone 3 · Half / Steady',
        color: 'var(--z3)',
        hr: '75–82% Max HR',
        lowKm: baseHalfPaceKm + 4,
        highKm: baseHalfPaceKm + 16,
        why: 'Half-marathon rhythm. Use purposefully in long-run finishes.'
      },
      {
        id: 'z4',
        name: 'Zone 4 · Threshold (T)',
        color: 'var(--z4)',
        hr: '83–90% Max HR',
        lowKm: base10kPaceKm + 4,
        highKm: base10kPaceKm + 16,
        why: 'Comfortably hard (~1-hr race effort). Raises lactate threshold.'
      },
      {
        id: 'z5',
        name: 'Zone 5 · VO2max / Speed',
        color: 'var(--z5)',
        hr: '91–100% Max HR',
        lowKm: baseMilePaceKm - 4,
        highKm: base5kPaceKm + 2,
        why: 'Max aerobic power & running economy (5K to 1-Mile effort).'
      }
    ];

    const methods = {
      easy: {
        slug: 'easy',
        name: 'Easy / Zone 2',
        tagline: 'Conversational aerobic base (80% of your week)',
        paceLowKm: zones[1].lowKm,
        paceHighKm: zones[1].highKm,
        hr: '60–75% Max HR',
        science: 'Based on 80/20 Polarized Training and Jack Daniels Easy (E) pace: running comfortably slow stimulates mitochondrial density and capillary growth without spiking cortisol or delaying recovery for your hard days.',
        svgType: 'easy',
        workouts: [
          { title: '35-Min Base Run', detail: '35 min steady in Zone 2. Walk steep hills if HR drifts above 75%.' },
          { title: '45-Min + Strides', detail: '40 min Zone 2 + 4 × 20s relaxed strides with 40s walk.' },
          { title: '25-Min Shakeout', detail: 'Light Zone 1–2 recovery jog the day after intervals.' }
        ],
        signatureLaps: [
          { label: 'Km 1–2 Warmup', km: 2, paceKm: zones[0].lowKm },
          { label: 'Km 3–5 Steady Zone 2', km: 3, paceKm: (zones[1].lowKm + zones[1].highKm) / 2 },
          { label: 'Final Km Relaxed', km: 1, paceKm: zones[1].highKm }
        ]
      },
      tempo: {
        slug: 'tempo',
        name: 'Tempo / Threshold',
        tagline: 'Comfortably hard pace anchored to your 10K fitness',
        paceLowKm: zones[3].lowKm,
        paceHighKm: zones[3].highKm,
        hr: '83–90% Max HR',
        science: 'Jack Daniels Threshold (T) pace sits right around your 1-hour race effort. Training here teaches your muscles to clear lactate faster so your 5K, 10K, and Half Marathon paces feel sustainable longer.',
        svgType: 'tempo',
        workouts: [
          { title: '20-Min Continuous Tempo', detail: '10 min Easy warmup, 20 min @ Threshold, 10 min Easy cooldown.' },
          { title: 'Cruise Intervals (4 × 5m)', detail: '4 × 5 min @ Threshold with 1 min easy jog between.' },
          { title: '2 × 2 km Threshold', detail: '2 km @ Threshold, 2 min rest, 2 km @ Threshold.' }
        ],
        signatureLaps: [
          { label: 'Warmup', km: 1.5, paceKm: zones[1].lowKm },
          { label: 'Threshold Block 1', km: 2.0, paceKm: (zones[3].lowKm + zones[3].highKm) / 2 },
          { label: '1-Min Float', km: 0.2, paceKm: zones[0].lowKm },
          { label: 'Threshold Block 2', km: 2.0, paceKm: (zones[3].lowKm + zones[3].highKm) / 2 },
          { label: 'Cooldown', km: 1.0, paceKm: zones[0].lowKm }
        ]
      },
      intervals: {
        slug: 'intervals',
        name: 'Intervals (VO2max)',
        tagline: 'High-impact speed repeats anchored to your 5K & Mile',
        paceLowKm: base5kPaceKm - 10,
        paceHighKm: base5kPaceKm,
        hr: '92–100% Max HR',
        science: 'Jack Daniels Interval (I) training targets 95–100% of VO2max using 3–5 minute repeats with equal or slightly shorter jog recoveries. This maximizes oxygen uptake and 5K race speed.',
        svgType: 'intervals',
        workouts: [
          { title: '5 × 800m Classic', detail: '5 × 800m @ Interval pace with 90s–2m easy jog recovery.' },
          { title: '4 × 1000m 5K Builder', detail: '4 × 1000m @ 5K–Interval pace with 400m jog recovery.' },
          { title: '8 × 400m Speed', detail: '8 × 400m @ Mile–5K pace with 200m walk/jog.' }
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
        name: 'Fartlek',
        tagline: 'Playful surge-and-float intervals without track pressure',
        paceLowKm: base5kPaceKm - 6,
        paceHighKm: zones[3].highKm,
        hr: '80–93% Max HR',
        science: 'Swedish for "speed play", Fartlek alternates fast surges with aerobic floats. It trains your body to clear lactate while still moving and builds mental resilience for mid-race surges.',
        svgType: 'fartlek',
        workouts: [
          { title: '8 × (1m On / 1m Float)', detail: '1 min fast surge + 1 min easy float, repeated 8 times.' },
          { title: 'Pyramid Fartlek', detail: '1-2-3-2-1 min hard surges with equal easy jogging.' },
          { title: 'Mona Fartlek', detail: '2×90s, 4×60s, 4×30s, 4×15s hard with equal floats.' }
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
        tagline: 'Endurance durability anchored to Zone 2 & Half pace',
        paceLowKm: zones[1].lowKm - 5,
        paceHighKm: zones[1].highKm,
        hr: '70–78% Max HR',
        science: 'A weekly 50–95 minute aerobic long run strengthens slow-twitch muscle fibers, tendons, and glycogen efficiency so your form holds in the final kilometers of a 5K, 10K, or Half Marathon.',
        svgType: 'long',
        workouts: [
          { title: '55-Min Steady Long', detail: 'Keep the entire run conversational in Zone 2.' },
          { title: '12 km Progressive', detail: '9 km @ Easy Zone 2, finish final 3 km @ Half/Tempo.' },
          { title: '75-Min Half Builder', detail: 'Steady Zone 2 with 2 × 10 min @ Half Marathon pace.' }
        ],
        signatureLaps: [
          { label: 'Km 1–4 Easy Start', km: 4.0, paceKm: zones[1].highKm },
          { label: 'Km 5–8 Steady Zone 2', km: 4.0, paceKm: zones[1].lowKm },
          { label: 'Km 9–10 Fast Finish', km: 2.0, paceKm: zones[2].lowKm }
        ]
      },
      'race-pace': {
        slug: 'race-pace',
        name: 'Race Pace',
        tagline: 'Dialed-in splits for your 1 Mile, 5K, 10K & Half goals',
        paceLowKm: base5kPaceKm - 2,
        paceHighKm: base5kPaceKm + 2,
        hr: '90–96% Max HR',
        science: 'Practicing exact goal race pace locks in neuromuscular cadence and prevents going out too fast in the first kilometer—the #1 cause of late-race fade.',
        svgType: 'race',
        workouts: [
          { title: '3 × 1 km @ 5K Pace', detail: '3 × 1 km locked on 5K pace with 2 min easy jog.' },
          { title: 'Half Pace Cruise', detail: '3 × 2 km @ Half Marathon pace with 90s easy jog.' },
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
