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

  // Computes a complete personal profile from 1 Mile, 5K, and/or 10K times
  // Uses Riegel (1.06) + Jack Daniels VDOT zone relationships
  function computeProfile(state) {
    const d1 = KM_PER_MI;
    const d5 = 5;
    const d10 = 10;

    // Anchor 5K equivalent from whichever distances the user provided
    const estimates5k = [];
    if (state.mileSec) estimates5k.push(state.mileSec * Math.pow(d5 / d1, 1.06));
    if (state.fiveKSec) estimates5k.push(state.fiveKSec);
    if (state.tenKSec) estimates5k.push(state.tenKSec * Math.pow(d5 / d10, 1.06));

    const anchor5k = estimates5k.length
      ? estimates5k.reduce((a, b) => a + b, 0) / estimates5k.length
      : 24 * 60 + 30; // 24:30 fallback

    const effectiveMile = state.mileSec || anchor5k * Math.pow(d1 / d5, 1.06);
    const effective5k = state.fiveKSec || anchor5k;
    const effective10k = state.tenKSec || anchor5k * Math.pow(d10 / d5, 1.06);

    // Detect runner tendency if both Mile and 10K (or 5K) are known
    let tendency = 'Balanced';
    if (state.mileSec && state.tenKSec) {
      const ratio = state.tenKSec / state.mileSec;
      // Riegel expected ratio (10 / 1.609344)^1.06 ≈ 6.95
      if (ratio > 7.18) tendency = 'Speed-Oriented (focus on aerobic endurance)';
      else if (ratio < 6.72) tendency = 'Endurance-Oriented (focus on VO2max speed)';
    }

    const base5kPaceKm = effective5k / 5;
    const base10kPaceKm = effective10k / 10;
    const baseMilePaceKm = effectiveMile / KM_PER_MI;

    // 5-Zone model grounded in Jack Daniels VDOT & 80/20 Polarized Training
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
        name: 'Zone 3 · Moderate / Marathon',
        color: 'var(--z3)',
        hr: '75–82% Max HR',
        lowKm: base5kPaceKm + 32,
        highKm: base5kPaceKm + 48,
        why: 'Steady aerobic power. Keep limited in 80/20 polarized weeks.'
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
        science: 'Jack Daniels Threshold (T) pace sits right around your 1-hour race effort. Training here teaches your muscles to clear lactate faster so your 5K and 10K paces feel sustainable longer.',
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
        tagline: 'Endurance durability anchored to Zone 2',
        paceLowKm: zones[1].lowKm - 5,
        paceHighKm: zones[1].highKm,
        hr: '70–78% Max HR',
        science: 'Even for a 5K, a weekly 50–70 minute aerobic long run strengthens slow-twitch muscle fibers, tendons, and glycogen efficiency so your form holds in the final kilometer.',
        svgType: 'long',
        workouts: [
          { title: '55-Min Steady Long', detail: 'Keep the entire run conversational in Zone 2.' },
          { title: '10 km Progressive', detail: '8 km @ Easy Zone 2, finish final 2 km @ Threshold.' },
          { title: '60-Min Out & Back', detail: 'Run 30 min relaxed out, negative-split 30 min back.' }
        ],
        signatureLaps: [
          { label: 'Km 1–4 Easy Start', km: 4.0, paceKm: zones[1].highKm },
          { label: 'Km 5–8 Steady Zone 2', km: 4.0, paceKm: zones[1].lowKm },
          { label: 'Km 9–10 Fast Finish', km: 2.0, paceKm: zones[3].highKm }
        ]
      },
      'race-pace': {
        slug: 'race-pace',
        name: 'Race Pace',
        tagline: 'Dialed-in splits for your 1 Mile, 5K & 10K goals',
        paceLowKm: base5kPaceKm - 2,
        paceHighKm: base5kPaceKm + 2,
        hr: '90–96% Max HR',
        science: 'Practicing exact goal race pace locks in neuromuscular cadence and prevents going out too fast in the first kilometer—the #1 cause of late-race fade.',
        svgType: 'race',
        workouts: [
          { title: '3 × 1 km @ 5K Pace', detail: '3 × 1 km locked on 5K pace with 2 min easy jog.' },
          { title: 'Mile + 5K Combo', detail: '2 × 800m @ 5K pace, then 2 × 400m @ 1-Mile pace.' },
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
      tendency,
      base5kPaceKm,
      base10kPaceKm,
      baseMilePaceKm,
      zones,
      methods
    };
  }

  function getMethodSvg(type) {
    const svgs = {
      easy: `<svg viewBox="0 0 220 72" width="100%" height="72" aria-hidden="true">
        <path d="M8 52 Q 60 46, 110 48 T 212 45" fill="none" stroke="#34d399" stroke-width="4" stroke-linecap="round"/>
        <path d="M8 52 Q 60 46, 110 48 T 212 45 L 212 68 L 8 68 Z" fill="rgba(52,211,153,0.14)"/>
      </svg>`,
      tempo: `<svg viewBox="0 0 220 72" width="100%" height="72" aria-hidden="true">
        <path d="M8 56 L 44 56 L 56 26 L 164 26 L 176 56 L 212 56" fill="none" stroke="#fb923c" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/>
        <path d="M56 26 L 164 26 L 176 56 L 44 56 Z" fill="rgba(251,146,60,0.14)"/>
      </svg>`,
      intervals: `<svg viewBox="0 0 220 72" width="100%" height="72" aria-hidden="true">
        <rect x="14" y="48" width="18" height="16" rx="3" fill="#34d399" opacity="0.6"/>
        <rect x="42" y="14" width="22" height="50" rx="4" fill="#fb7185"/>
        <rect x="72" y="50" width="14" height="14" rx="3" fill="#60a5fa" opacity="0.5"/>
        <rect x="94" y="14" width="22" height="50" rx="4" fill="#fb7185"/>
        <rect x="124" y="50" width="14" height="14" rx="3" fill="#60a5fa" opacity="0.5"/>
        <rect x="146" y="14" width="22" height="50" rx="4" fill="#fb7185"/>
        <rect x="176" y="48" width="24" height="16" rx="3" fill="#34d399" opacity="0.6"/>
      </svg>`,
      fartlek: `<svg viewBox="0 0 220 72" width="100%" height="72" aria-hidden="true">
        <path d="M8 52 L 32 52 L 42 20 L 58 20 L 68 48 L 86 48 L 96 16 L 116 16 L 126 48 L 144 48 L 154 22 L 172 22 L 182 52 L 212 52" fill="none" stroke="#a78bfa" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"/>
      </svg>`,
      long: `<svg viewBox="0 0 220 72" width="100%" height="72" aria-hidden="true">
        <path d="M8 54 C 70 52, 130 46, 165 36 C 185 30, 198 22, 212 18" fill="none" stroke="#38bdf8" stroke-width="4" stroke-linecap="round"/>
        <path d="M8 54 C 70 52, 130 46, 165 36 C 185 30, 198 22, 212 18 L 212 68 L 8 68 Z" fill="rgba(56,189,248,0.14)"/>
      </svg>`,
      race: `<svg viewBox="0 0 220 72" width="100%" height="72" aria-hidden="true">
        <line x1="10" y1="30" x2="210" y2="30" stroke="#f1f5f9" stroke-width="3.5" stroke-dasharray="10 6" stroke-linecap="round"/>
        <circle cx="40" cy="30" r="5" fill="#38bdf8"/>
        <circle cx="110" cy="30" r="5" fill="#38bdf8"/>
        <circle cx="180" cy="30" r="6" fill="#34d399"/>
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
