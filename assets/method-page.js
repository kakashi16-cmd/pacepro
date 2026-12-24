(function () {
  const P = window.PacePro;
  const slug = document.body.dataset.method;
  let state = P.loadState();

  function render() {
    const prof = P.computeProfile(state);
    const method = prof.methods[slug] || prof.methods.easy;
    const unitLabel = state.unit === 'mi' ? '/mi' : '/km';
    const distUnit = state.unit === 'mi' ? 'mi' : 'km';

    document.querySelectorAll('.unit-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.unit === state.unit);
    });

    document.getElementById('methodTitle').textContent = method.name;
    document.getElementById('methodTagline').textContent = method.tagline;
    document.getElementById('methodPaceRange').textContent =
      `${P.formatPace(method.paceLowKm, state.unit)} – ${P.formatPace(method.paceHighKm, state.unit)} ${unitLabel}`;
    document.getElementById('methodHr').textContent = `${method.hr} · Effort: ${method.rpe}`;
    document.getElementById('methodSvg').innerHTML = P.getMethodSvg(method.svgType);

    document.getElementById('methodScience').innerHTML = `
      <p style="margin: 0 0 14px; font-size: 15px; color: var(--text);">${method.science}</p>
      <div class="profile-banner" style="grid-template-columns: repeat(2, minmax(0, 1fr)); margin-bottom: 14px;">
        <div class="stat-tile">
          <div class="stat-k">🗣️ Talk Test</div>
          <div style="font-size: 14px; margin-top: 4px; color: var(--text);">${method.talkTest}</div>
        </div>
        <div class="stat-tile">
          <div class="stat-k">⚠️ Common Mistake to Avoid</div>
          <div style="font-size: 14px; margin-top: 4px; color: var(--text);">${method.avoid}</div>
        </div>
      </div>
      <div class="stat-tile">
        <div class="stat-k">✅ How To Do It (Step-by-Step)</div>
        <ol style="margin: 8px 0 0; padding-left: 20px; display: flex; flex-direction: column; gap: 6px; font-size: 14px; color: var(--text-muted);">
          ${method.howTo.map(step => `<li>${step}</li>`).join('')}
        </ol>
      </div>
    `;

    document.getElementById('workoutsGrid').innerHTML = method.workouts.map(w => `
      <div class="workout-card">
        <h3>${w.title}</h3>
        <p>${w.detail}</p>
      </div>
    `).join('');

    let elapsed = 0;
    document.getElementById('splitsBody').innerHTML = method.signatureLaps.map((lap, idx) => {
      const splitSec = lap.km * lap.paceKm;
      elapsed += splitSec;
      const distVal = state.unit === 'mi' ? (lap.km / P.KM_PER_MI).toFixed(2) : lap.km.toFixed(2);
      return `
        <tr>
          <td class="mono">${idx + 1}</td>
          <td>${lap.label}</td>
          <td class="mono">${distVal} ${distUnit}</td>
          <td class="mono">${P.formatPace(lap.paceKm, state.unit)} ${unitLabel}</td>
          <td class="mono"><strong>${P.formatHMS(splitSec)}</strong></td>
          <td class="mono">${P.formatHMS(elapsed)}</td>
        </tr>
      `;
    }).join('');
  }

  document.querySelectorAll('.unit-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      state.unit = btn.dataset.unit;
      P.saveState(state);
      render();
    });
  });

  render();
})();
