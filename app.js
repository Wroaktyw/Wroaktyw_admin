(() => {
  const cfg = window.WROAKTYW_CONFIG || {};
  const statusEl = document.getElementById('conn-status');
  const toastEl = document.getElementById('toast');
  const pageTitle = document.getElementById('page-title');

  const TITLES = {
    sports: 'Sporty i przeliczniki WRON',
    leagues: 'Ligi i konfiguracja gry',
    windows: 'Okienka Bonusowe 2×',
    golden: 'Złote Punkty (20 m)',
    corporate: 'Ligi Firmowe (B2B)',
    clubs: 'Kluby WZPN i składy',
    vouchers: 'Vouchery i Oferty QR'
  };

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(window.__t);
    window.__t = setTimeout(() => toastEl.classList.remove('show'), 3200);
  }

  function formatWrony(halfUnits) {
    const n = Number(halfUnits) || 0;
    const whole = Math.floor(Math.abs(n) / 2);
    const hasHalf = Math.abs(n) % 2 === 1;
    const sign = n < 0 ? '-' : '';
    if (whole === 0 && hasHalf) return `${sign}pół`;
    if (hasHalf) return `${sign}${whole} i pół`;
    return `${sign}${whole}`;
  }

  const vUrl = cfg.VOUCHERS_ADMIN_URL || 'https://kasa.wroaktyw.pl/admin-vouchery.html';
  document.getElementById('voucher-iframe').src = vUrl;
  document.getElementById('voucher-ext-link').href = vUrl;

  document.querySelectorAll('#nav button').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#nav button').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      const tab = btn.dataset.tab;
      document.getElementById(`tab-${tab}`).classList.add('active');
      pageTitle.textContent = TITLES[tab] || 'WROAKTYW Admin';
    });
  });

  if (!cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY) {
    statusEl.textContent = 'Brak danych w config.js';
    statusEl.className = 'status-pill err';
    return;
  }

  const sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);

  async function loadAll() {
    const { error } = await sb.from('sport_rates').select('sport_key').limit(1);
    if (error) {
      statusEl.textContent = 'Błąd połączenia z Supabase';
      statusEl.className = 'status-pill err';
      showToast('Błąd Supabase: ' + error.message);
      return;
    }
    statusEl.textContent = 'Połączono z wroaktyw_prod';
    statusEl.className = 'status-pill ok';
    await Promise.all([loadSports(), loadLeagues(), loadConfig(), loadWindows(), loadGolden(), loadCorporate(), loadClubs()]);
  }

  async function loadSports() {
    const { data, error } = await sb.from('sport_rates').select('*').order('effort_tier').order('display_name');
    if (error) return showToast(error.message);
    document.getElementById('sports-count').textContent = data.length;
    const tb = document.getElementById('sports-tbody');
    tb.innerHTML = data.map(r => `
      <tr>
        <td><code>${r.sport_key}</code></td>
        <td><input data-f="display_name" value="${r.display_name}"></td>
        <td><span class="badge ${r.requires_gps ? 'gps' : ''}">${r.effort_tier}</span></td>
        <td><strong>${formatWrony(r.half_wron_per_unit)}</strong> / ${r.unit_minutes} min · limit <strong>${formatWrony(r.daily_cap_half_wron)}</strong></td>
        <td style="white-space:nowrap;">
          <input data-f="half_wron_per_unit" type="number" min="1" value="${r.half_wron_per_unit}" style="width:54px;"> /
          <input data-f="unit_minutes" type="number" min="5" value="${r.unit_minutes}" style="width:60px;">
        </td>
        <td><input data-f="daily_cap_half_wron" type="number" min="1" value="${r.daily_cap_half_wron}" style="width:64px;"></td>
        <td><button class="btn sm" data-save-sport="${r.sport_key}">Zapisz</button></td>
      </tr>
    `).join('');

    tb.querySelectorAll('[data-save-sport]').forEach(b => b.addEventListener('click', async () => {
      const tr = b.closest('tr');
      const key = b.dataset.saveSport;
      const payload = {
        display_name: tr.querySelector('[data-f="display_name"]').value.trim(),
        half_wron_per_unit: Number(tr.querySelector('[data-f="half_wron_per_unit"]').value),
        unit_minutes: Number(tr.querySelector('[data-f="unit_minutes"]').value),
        daily_cap_half_wron: Number(tr.querySelector('[data-f="daily_cap_half_wron"]').value),
        updated_at: new Date().toISOString()
      };
      const { error } = await sb.from('sport_rates').update(payload).eq('sport_key', key);
      if (error) return showToast('Błąd zapisu: ' + error.message);
      showToast(`Zapisano sport: ${key}`);
      loadSports();
    }));
  }

  document.getElementById('form-sport').addEventListener('submit', async e => {
    e.preventDefault();
    const f = new FormData(e.target);
    const payload = {
      sport_key: f.get('sport_key').trim().toLowerCase(),
      display_name: f.get('display_name').trim(),
      effort_tier: f.get('effort_tier'),
      half_wron_per_unit: Number(f.get('half_wron_per_unit')),
      unit_minutes: Number(f.get('unit_minutes')),
      daily_cap_half_wron: Number(f.get('daily_cap_half_wron')),
      requires_gps: f.get('requires_gps') === 'true',
      updated_at: new Date().toISOString()
    };
    const { error } = await sb.from('sport_rates').upsert(payload, { onConflict: 'sport_key' });
    if (error) return showToast('Błąd: ' + error.message);
    e.target.reset();
    showToast('Sport zapisany');
    loadSports();
  });

  async function loadLeagues() {
    const { data, error } = await sb.from('league_thresholds').select('*').order('sort_order');
    if (error) return;
    const tb = document.getElementById('leagues-tbody');
    tb.innerHTML = data.map(r => `
      <tr>
        <td><strong>${r.display_name}</strong> (<code>${r.tier}</code>)</td>
        <td><input data-f="promo" type="number" value="${r.min_half_wron_promotion}" style="width:90px;"> <span class="hint">(${formatWrony(r.min_half_wron_promotion)})</span></td>
        <td><input data-f="stay" type="number" value="${r.min_half_wron_stay}" style="width:90px;"> <span class="hint">(${formatWrony(r.min_half_wron_stay)})</span></td>
        <td><button class="btn sm" data-save-league="${r.id}">Zapisz</button></td>
      </tr>
    `).join('');
    tb.querySelectorAll('[data-save-league]').forEach(b => b.addEventListener('click', async () => {
      const tr = b.closest('tr');
      const { error } = await sb.from('league_thresholds').update({
        min_half_wron_promotion: Number(tr.querySelector('[data-f="promo"]').value),
        min_half_wron_stay: Number(tr.querySelector('[data-f="stay"]').value),
        updated_at: new Date().toISOString()
      }).eq('id', b.dataset.saveLeague);
      if (error) return showToast(error.message);
      showToast('Zapisano próg ligi');
      loadLeagues();
    }));
  }

  async function loadConfig() {
    const { data, error } = await sb.from('game_config').select('*').order('key');
    if (error) return;
    const tb = document.getElementById('config-tbody');
    tb.innerHTML = data.map(r => `
      <tr>
        <td><code>${r.key}</code></td>
        <td><input data-f="value" value="${r.value}"></td>
        <td class="hint" style="margin:0;">${r.description || ''}</td>
        <td><button class="btn sm" data-save-cfg="${r.key}">Zapisz</button></td>
      </tr>
    `).join('');
    tb.querySelectorAll('[data-save-cfg]').forEach(b => b.addEventListener('click', async () => {
      const val = b.closest('tr').querySelector('[data-f="value"]').value;
      const { error } = await sb.from('game_config').update({ value: val, updated_at: new Date().toISOString() }).eq('key', b.dataset.saveCfg);
      if (error) return showToast(error.message);
      showToast('Zapisano parametr');
    }));
  }

  async function loadWindows() {
    const { data, error } = await sb.from('bonus_windows').select('*').order('starts_at', { ascending: false });
    if (error) return;
    const tb = document.getElementById('windows-tbody');
    tb.innerHTML = data.map(r => `
      <tr>
        <td>${r.title}</td>
        <td><strong>${r.multiplier}×</strong></td>
        <td>${new Date(r.starts_at).toLocaleString('pl-PL')}</td>
        <td>${new Date(r.ends_at).toLocaleString('pl-PL')}</td>
        <td><button class="btn danger sm" data-del-win="${r.id}">Usuń</button></td>
      </tr>
    `).join('');
    tb.querySelectorAll('[data-del-win]').forEach(b => b.addEventListener('click', async () => {
      const { error } = await sb.from('bonus_windows').delete().eq('id', b.dataset.delWin);
      if (error) return showToast(error.message);
      loadWindows();
    }));
  }

  document.getElementById('form-window').addEventListener('submit', async e => {
    e.preventDefault();
    const f = new FormData(e.target);
    const { error } = await sb.from('bonus_windows').insert({
      title: f.get('title').trim(),
      multiplier: Number(f.get('multiplier')),
      starts_at: new Date(f.get('starts_at')).toISOString(),
      ends_at: new Date(f.get('ends_at')).toISOString()
    });
    if (error) return showToast(error.message);
    e.target.reset();
    showToast('Dodano okienko bonusowe');
    loadWindows();
  });

  async function loadGolden() {
    const { data, error } = await sb.from('golden_points').select('*').order('created_at', { ascending: false });
    if (error) return;
    const tb = document.getElementById('golden-tbody');
    tb.innerHTML = data.map(r => `
      <tr>
        <td><strong>${r.name}</strong></td>
        <td><code>${r.latitude}, ${r.longitude}</code></td>
        <td>${r.radius_meters} m</td>
        <td>+${formatWrony(r.reward_half_wron)} WRON</td>
        <td><button class="btn danger sm" data-del-gp="${r.id}">Usuń</button></td>
      </tr>
    `).join('');
    tb.querySelectorAll('[data-del-gp]').forEach(b => b.addEventListener('click', async () => {
      const { error } = await sb.from('golden_points').delete().eq('id', b.dataset.delGp);
      if (error) return showToast(error.message);
      loadGolden();
    }));
  }

  document.getElementById('form-golden').addEventListener('submit', async e => {
    e.preventDefault();
    const f = new FormData(e.target);
    const { error } = await sb.from('golden_points').insert({
      name: f.get('name').trim(),
      latitude: Number(f.get('latitude')),
      longitude: Number(f.get('longitude')),
      reward_half_wron: Number(f.get('reward_half_wron')),
      radius_meters: Number(f.get('radius_meters'))
    });
    if (error) return showToast(error.message);
    e.target.reset();
    showToast('Dodano Złoty Punkt');
    loadGolden();
  });

  async function loadCorporate() {
    const { data, error } = await sb.from('corporate_leagues').select('*').order('starts_at', { ascending: false });
    if (error) return;
    const tb = document.getElementById('corporate-tbody');
    tb.innerHTML = data.map(r => `
      <tr>
        <td><strong>${r.company_name}</strong></td>
        <td>${r.title}</td>
        <td><code>${r.invite_code}</code></td>
        <td>${r.starts_at} → ${r.ends_at}</td>
        <td><button class="btn danger sm" data-del-corp="${r.id}">Usuń</button></td>
      </tr>
    `).join('');
    tb.querySelectorAll('[data-del-corp]').forEach(b => b.addEventListener('click', async () => {
      const { error } = await sb.from('corporate_leagues').delete().eq('id', b.dataset.delCorp);
      if (error) return showToast(error.message);
      loadCorporate();
    }));
  }

  document.getElementById('form-corporate').addEventListener('submit', async e => {
    e.preventDefault();
    const f = new FormData(e.target);
    const { error } = await sb.from('corporate_leagues').insert({
      company_name: f.get('company_name').trim(),
      title: f.get('title').trim(),
      invite_code: f.get('invite_code').trim().toUpperCase(),
      starts_at: f.get('starts_at'),
      ends_at: f.get('ends_at')
    });
    if (error) return showToast(error.message);
    e.target.reset();
    showToast('Utworzono Ligę Firmową');
    loadCorporate();
  });

  async function loadClubs() {
    const { data, error } = await sb.from('clubs').select('*').order('name');
    if (error) return;
    const tb = document.getElementById('clubs-tbody');
    tb.innerHTML = data.map(r => `
      <tr>
        <td><strong>${r.name}</strong></td>
        <td>${r.short_name || '—'}</td>
        <td>${r.league_name || '—'}</td>
        <td><span style="display:inline-block;width:16px;height:16px;border-radius:4px;background:${r.kit_color};vertical-align:middle;"></span></td>
        <td><button class="btn danger sm" data-del-club="${r.id}">Usuń</button></td>
      </tr>
    `).join('');
    tb.querySelectorAll('[data-del-club]').forEach(b => b.addEventListener('click', async () => {
      const { error } = await sb.from('clubs').delete().eq('id', b.dataset.delClub);
      if (error) return showToast(error.message);
      loadClubs();
    }));
  }

  document.getElementById('form-club').addEventListener('submit', async e => {
    e.preventDefault();
    const f = new FormData(e.target);
    const { error } = await sb.from('clubs').insert({
      name: f.get('name').trim(),
      short_name: f.get('short_name').trim() || null,
      league_name: f.get('league_name').trim() || null,
      kit_color: f.get('kit_color')
    });
    if (error) return showToast(error.message);
    e.target.reset();
    showToast('Dodano klub');
    loadClubs();
  });

  loadAll();
})();
