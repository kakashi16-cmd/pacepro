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
    document.getElementById('methodHr').textContent = method.hr;
    document.getElementById('methodSvg').innerHTML = P.getMethodSvg(method.svgType);
    document.getElementById('methodScience').textContent = method.science;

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
