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

  const CATEGORY_PL = {
    running: 'Bieganie',
    cycling: 'Kolarstwo',
    swimming: 'Pływanie',
    outdoor: 'Na zewnątrz',
    gym: 'Siłownia',
    water: 'Sporty wodne',
    winter: 'Sporty zimowe',
    racket: 'Sporty rakietowe',
    team: 'Sporty drużynowe',
    other: 'Inna'
  };

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(window.__t);
    window.__t = setTimeout(() => toastEl.classList.remove('show'), 4500);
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

  function escapeHtml(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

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

  if (!window.supabase || !window.supabase.createClient) {
    statusEl.textContent = 'Nie wczytano biblioteki Supabase';
    statusEl.className = 'status-pill err';
    return;
  }

  const sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);

  async function loadAll() {
    const [sTest, vTest] = await Promise.all([
      sb.from('sport_rates').select('sport_key').limit(1),
      sb.from('voucher_offers').select('id').limit(1)
    ]);

    if (!sTest.error && !vTest.error) {
      statusEl.textContent = 'Połączono z wroaktyw_prod';
      statusEl.className = 'status-pill ok';
    } else if (!vTest.error && sTest.error) {
      statusEl.textContent = 'Połączono (Vouchery OK · brak sport_rates)';
      statusEl.className = 'status-pill ok';
      showToast('Vouchery działają. Brak tabeli sport_rates: ' + sTest.error.message);
    } else {
      const errMsg = (vTest.error || sTest.error)?.message || 'nieznany błąd';
      statusEl.textContent = 'Błąd Supabase: ' + errMsg;
      statusEl.className = 'status-pill err';
      showToast('Błąd Supabase: ' + errMsg);
    }

    await Promise.allSettled([
      loadSports(),
      loadLeagues(),
      loadConfig(),
      loadWindows(),
      loadGolden(),
      loadCorporate(),
      loadClubs(),
      loadVouchers()
    ]);
  }

  // --- SPORTY ---
  async function loadSports() {
    const { data, error } = await sb
      .from('sport_rates')
      .select('*')
      .order('parent_category_pl')
      .order('effort_tier')
      .order('display_name');
    if (error) return;
    document.getElementById('sports-count').textContent = data.length;
    const navCount = document.getElementById('nav-sports-count');
    if (navCount) navCount.textContent = data.length;
    const tb = document.getElementById('sports-tbody');
    tb.innerHTML = data.map(r => `
      <tr>
        <td><code>${escapeHtml(r.sport_key)}</code></td>
        <td><input data-f="display_name" value="${escapeHtml(r.display_name)}"></td>
        <td><span class="badge">${escapeHtml(r.parent_category_pl || '—')}</span></td>
        <td><span class="badge ${r.requires_gps ? 'gps' : ''}">${escapeHtml(r.effort_tier)}</span></td>
        <td><strong>${formatWrony(r.half_wron_per_unit)}</strong> / ${r.unit_minutes} min · limit <strong>${formatWrony(r.daily_cap_half_wron)}</strong></td>
        <td style="white-space:nowrap;">
          <input data-f="half_wron_per_unit" type="number" min="1" value="${r.half_wron_per_unit}" style="width:54px;"> /
          <input data-f="unit_minutes" type="number" min="5" value="${r.unit_minutes}" style="width:60px;">
        </td>
        <td><input data-f="daily_cap_half_wron" type="number" min="1" value="${r.daily_cap_half_wron}" style="width:64px;"></td>
        <td><button class="btn sm" data-save-sport="${escapeHtml(r.sport_key)}">Zapisz</button></td>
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
    const parentCat = f.get('parent_category');
    const payload = {
      sport_key: f.get('sport_key').trim().toLowerCase(),
      display_name: f.get('display_name').trim(),
      parent_category: parentCat,
      parent_category_pl: CATEGORY_PL[parentCat] || 'Inna',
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

  // --- LIGI ---
  async function loadLeagues() {
    const { data, error } = await sb.from('league_thresholds').select('*').order('sort_order');
    if (error) return;
    const tb = document.getElementById('leagues-tbody');
    tb.innerHTML = data.map(r => `
      <tr>
        <td><strong>${escapeHtml(r.display_name)}</strong> (<code>${escapeHtml(r.tier)}</code>)</td>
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

  // --- CONFIG ---
  async function loadConfig() {
    const { data, error } = await sb.from('game_config').select('*').order('key');
    if (error) return;
    const tb = document.getElementById('config-tbody');
    tb.innerHTML = data.map(r => `
      <tr>
        <td><code>${escapeHtml(r.key)}</code></td>
        <td><input data-f="value" value="${escapeHtml(r.value)}"></td>
        <td class="hint" style="margin:0;">${escapeHtml(r.description || '')}</td>
        <td><button class="btn sm" data-save-cfg="${escapeHtml(r.key)}">Zapisz</button></td>
      </tr>
    `).join('');
    tb.querySelectorAll('[data-save-cfg]').forEach(b => b.addEventListener('click', async () => {
      const val = b.closest('tr').querySelector('[data-f="value"]').value;
      const { error } = await sb.from('game_config').update({ value: val, updated_at: new Date().toISOString() }).eq('key', b.dataset.saveCfg);
      if (error) return showToast(error.message);
      showToast('Zapisano parametr');
    }));
  }

  // --- OKIENKA 2x ---
  async function loadWindows() {
    const { data, error } = await sb.from('bonus_windows').select('*').order('starts_at', { ascending: false });
    if (error) return;
    const tb = document.getElementById('windows-tbody');
    tb.innerHTML = data.map(r => `
      <tr>
        <td>${escapeHtml(r.title)}</td>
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

  // --- ZŁOTE PUNKTY ---
  async function loadGolden() {
    const { data, error } = await sb.from('golden_points').select('*').order('created_at', { ascending: false });
    if (error) return;
    const tb = document.getElementById('golden-tbody');
    tb.innerHTML = data.map(r => `
      <tr>
        <td><strong>${escapeHtml(r.name)}</strong></td>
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

  // --- LIGI FIRMOWE ---
  async function loadCorporate() {
    const { data, error } = await sb.from('corporate_leagues').select('*').order('starts_at', { ascending: false });
    if (error) return;
    const tb = document.getElementById('corporate-tbody');
    tb.innerHTML = data.map(r => `
      <tr>
        <td><strong>${escapeHtml(r.company_name)}</strong></td>
        <td>${escapeHtml(r.title)}</td>
        <td><code>${escapeHtml(r.invite_code)}</code></td>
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

  // --- KLUBY ---
  async function loadClubs() {
    const { data, error } = await sb.from('clubs').select('*').order('name');
    if (error) return;
    const tb = document.getElementById('clubs-tbody');
    tb.innerHTML = data.map(r => `
      <tr>
        <td><strong>${escapeHtml(r.name)}</strong></td>
        <td>${escapeHtml(r.short_name || '—')}</td>
        <td>${escapeHtml(r.league_name || '—')}</td>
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

  // --- VOUCHERY QR (natywnie w Supabase) ---
  const MONTHS_PL = [
    'Styczeń','Luty','Marzec','Kwiecień','Maj','Czerwiec',
    'Lipiec','Sierpień','Wrzesień','Październik','Listopad','Grudzień'
  ];
  const ASSIGN_PL = {
    catalog: 'Katalog korzyści',
    league_gold: 'Liga Złota',
    league_silver: 'Liga Srebrna',
    league_bronze: 'Liga Brązowa'
  };
  const STATUS_PL = {
    available: 'Wolny',
    assigned: 'Przypisany',
    used: 'Zrealizowany',
    expired: 'Wygasł'
  };

  let voucherDb = { offers: [], vouchers: [] };

  const expiryInput = document.getElementById('offerExpiry');
  const startDateInput = document.getElementById('offerLeagueStartDate');
  const endDateInput = document.getElementById('offerLeagueEndDate');
  const periodPreview = document.getElementById('leaguePeriodPreview');
  const assignSel = document.getElementById('offerAssignment');
  const periodWrap = document.getElementById('leaguePeriodWrap');
  const formMsg = document.getElementById('formMsg');

  const d30 = new Date(); d30.setDate(d30.getDate() + 30);
  expiryInput.value = d30.toISOString().slice(0, 10);
  const now = new Date();
  const firstDay = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
  const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString().slice(0, 10);
  startDateInput.value = firstDay;
  endDateInput.value = lastDay;

  function detectLeaguePeriod(sStr, eStr) {
    if (!sStr || !eStr) return '';
    const s = new Date(sStr + 'T00:00:00');
    const e = new Date(eStr + 'T00:00:00');
    if (isNaN(s) || isNaN(e) || e < s) return 'Nieprawidłowy zakres dat';
    const sIsFirst = s.getDate() === 1;
    const eIsLast = e.getDate() === new Date(e.getFullYear(), e.getMonth() + 1, 0).getDate();
    const diff = (e.getFullYear() - s.getFullYear()) * 12 + (e.getMonth() - s.getMonth()) + 1;
    if (sIsFirst && eIsLast) {
      if (diff === 1) return `Cały miesiąc: ${MONTHS_PL[s.getMonth()]} ${s.getFullYear()}`;
      if (diff >= 2) {
        const sLbl = s.getFullYear() === e.getFullYear() ? MONTHS_PL[s.getMonth()] : `${MONTHS_PL[s.getMonth()]} ${s.getFullYear()}`;
        return `${diff} mies.: ${sLbl}–${MONTHS_PL[e.getMonth()]} ${e.getFullYear()}`;
      }
    }
    return `Zakres: ${sStr} – ${eStr}`;
  }

  function updatePeriodPreview() {
    periodPreview.textContent = detectLeaguePeriod(startDateInput.value, endDateInput.value);
  }
  function syncLeagueVisibility() {
    periodWrap.hidden = assignSel.value === 'catalog';
  }
  startDateInput.addEventListener('change', updatePeriodPreview);
  endDateInput.addEventListener('change', updatePeriodPreview);
  assignSel.addEventListener('change', syncLeagueVisibility);
  updatePeriodPreview();
  syncLeagueVisibility();

  function formatAssignLabel(o) {
    const type = o.assignmentType || 'catalog';
    const base = ASSIGN_PL[type] || 'Katalog korzyści';
    if (type === 'catalog') return base;
    const extra = [o.leaguePeriod, o.leagueEndDate ? 'do ' + o.leagueEndDate : ''].filter(Boolean).join(' · ');
    return extra ? `${base} (${extra})` : base;
  }

  function redeemUrl(token) {
    let raw = (cfg.REDEEM_BASE_URL || '').trim();
    if (!raw || raw.includes('kasa.wroaktyw.pl')) {
      raw = 'https://wroaktyw.github.io/Wroaktyw_kasa';
    }
    const base = raw.replace(/\/$/, '');
    return `${base}/?token=${encodeURIComponent(token)}`;
  }

  function setFormMsg(text, isErr = false) {
    formMsg.style.color = isErr ? '#991B1B' : '#166534';
    formMsg.textContent = text;
  }

  async function loadVouchers() {
    const listEl = document.getElementById('offersList');
    try {
      const [pRes, oRes, vRes] = await Promise.all([
        sb.from('partners').select('id, name'),
        sb.from('voucher_offers').select('*').order('created_at', { ascending: false }),
        sb.from('vouchers').select('*').order('created_at', { ascending: true })
      ]);
      if (pRes.error) throw pRes.error;
      if (oRes.error) throw oRes.error;
      if (vRes.error) throw vRes.error;

      const pMap = {};
      (pRes.data || []).forEach(p => { pMap[p.id] = p.name; });

      voucherDb = {
        offers: (oRes.data || []).map(o => ({
          id: o.id,
          partnerName: pMap[o.partner_id] || 'Partner',
          title: o.title,
          costWrony: o.cost_wrony,
          assignmentType: o.assignment_type || 'catalog',
          leaguePeriod: o.league_period || null,
          leagueEndDate: o.league_end_date || null,
          expiresAt: o.expires_at ? String(o.expires_at).slice(0, 10) : ''
        })),
        vouchers: (vRes.data || []).map(v => ({
          id: v.id,
          offerId: v.offer_id,
          token: v.token,
          status: v.status || 'available',
          usedAt: v.used_at || null
        }))
      };
      renderVouchers();
    } catch (err) {
      listEl.innerHTML = `<div class="empty-box">Nie udało się pobrać voucherów: ${escapeHtml(err.message)}</div>`;
    }
  }

  function renderVouchers() {
    const db = voucherDb;
    document.getElementById('stOffers').textContent = db.offers.length;
    document.getElementById('stActive').textContent = db.vouchers.filter(v => v.status === 'available' || v.status === 'assigned').length;
    document.getElementById('stUsed').textContent = db.vouchers.filter(v => v.status === 'used').length;

    const q = (document.getElementById('partnerFilter')?.value || '').trim().toLowerCase();
    const filtered = q
      ? db.offers.filter(o =>
          o.partnerName.toLowerCase().includes(q) ||
          o.title.toLowerCase().includes(q) ||
          formatAssignLabel(o).toLowerCase().includes(q)
        )
      : db.offers;

    const listEl = document.getElementById('offersList');
    if (!db.offers.length) {
      listEl.innerHTML = '<div class="empty-box">Brak ofert. Utwórz pierwszą ofertę powyżej, aby wygenerować kody QR.</div>';
      return;
    }
    if (!filtered.length) {
      listEl.innerHTML = `<div class="empty-box">Brak ofert pasujących do „${escapeHtml(q)}”.</div>`;
      return;
    }

    listEl.innerHTML = filtered.map(o => {
      const vs = db.vouchers.filter(v => v.offerId === o.id);
      const rows = vs.map(v => {
        const exp = o.expiresAt ? (new Date(o.expiresAt + 'T23:59:59') < new Date()) : false;
        const st = v.status === 'used' ? 'used' : (exp ? 'expired' : v.status);
        const dt = v.usedAt ? new Date(v.usedAt).toLocaleString('pl-PL') : '—';
        return `
          <tr>
            <td class="token-cell">${escapeHtml(v.token)}</td>
            <td><strong>${escapeHtml(o.partnerName)}</strong></td>
            <td><span class="badge ${st}">${STATUS_PL[st] || st}</span></td>
            <td>${dt}</td>
            <td style="text-align:right;white-space:nowrap;">
              <button class="btn secondary sm" data-qr="${escapeHtml(v.token)}" data-title="${escapeHtml(o.title)}" data-partner="${escapeHtml(o.partnerName)}">QR</button>
              <a class="btn sm" href="${redeemUrl(v.token)}" target="_blank" rel="noopener">Kasa</a>
              <button class="btn danger sm" data-del-v="${v.id}" data-tok="${escapeHtml(v.token)}">Usuń</button>
            </td>
          </tr>
        `;
      }).join('');

      return `
        <div class="offer-item">
          <div class="offer-head">
            <div>
              <div class="offer-pills">
                <span class="partner-pill">${escapeHtml(o.partnerName)}</span>
                <span class="cat-pill ${escapeHtml(o.assignmentType)}">${escapeHtml(formatAssignLabel(o))}</span>
              </div>
              <p class="offer-title">${escapeHtml(o.title)}</p>
              <div class="offer-meta">${o.costWrony} WRON · Ważne do: ${o.expiresAt || '—'}</div>
            </div>
            <div class="offer-head-actions">
              <button class="btn secondary sm" data-print="${o.id}">Druk A4</button>
              <button class="btn danger sm" data-del="${o.id}" data-title="${escapeHtml(o.title)}">Usuń ofertę</button>
            </div>
          </div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Token</th><th>Partner</th><th>Status</th><th>Zrealizowano</th><th style="text-align:right;">Akcje</th></tr></thead>
              <tbody>${rows}</tbody>
            </table>
          </div>
        </div>
      `;
    }).join('');
  }

  document.getElementById('offerForm').addEventListener('submit', async e => {
    e.preventDefault();
    const submitBtn = e.target.querySelector('button[type="submit"]');
    const partnerName = document.getElementById('partnerName').value.trim();
    const offerTitle = document.getElementById('offerTitle').value.trim();
    if (!partnerName || !offerTitle) return setFormMsg('Uzupełnij nazwę partnera i tytuł vouchera.', true);

    const qty = Math.max(1, Math.min(100, parseInt(document.getElementById('offerQty').value, 10) || 1));
    const costWrony = parseInt(document.getElementById('offerCost').value, 10) || 1;
    const expiresAtDate = expiryInput.value;
    const assignmentType = assignSel.value || 'catalog';
    const isLeague = assignmentType !== 'catalog';
    const leaguePeriod = isLeague ? detectLeaguePeriod(startDateInput.value, endDateInput.value) : null;
    const leagueEndDate = isLeague ? (endDateInput.value || null) : null;

    try {
      submitBtn.disabled = true;
      submitBtn.textContent = 'Tworzę w Supabase…';
      const { data, error } = await sb.rpc('create_offer_with_batch', {
        p_partner_name: partnerName,
        p_title: offerTitle,
        p_cost_wrony: costWrony,
        p_quantity: qty,
        p_expires_at: expiresAtDate ? (expiresAtDate + 'T23:59:59Z') : null,
        p_assignment_type: assignmentType,
        p_league_period: leaguePeriod,
        p_league_end_date: leagueEndDate
      });
      if (error) throw error;

      e.target.reset();
      document.getElementById('offerCost').value = 15;
      document.getElementById('offerQty').value = 5;
      expiryInput.value = d30.toISOString().slice(0, 10);
      startDateInput.value = firstDay;
      endDateInput.value = lastDay;
      updatePeriodPreview();
      syncLeagueVisibility();

      await loadVouchers();
      const created = (data && data.created_vouchers) || qty;
      setFormMsg(`Zapisano ofertę i wygenerowano ${created} kodów QR.`);
      showToast(`Dodano ofertę (${created} kodów QR)`);
    } catch (err) {
      setFormMsg('Błąd: ' + err.message, true);
      showToast('Błąd tworzenia oferty: ' + err.message);
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Utwórz ofertę i wygeneruj kody';
    }
  });

  document.getElementById('offersList').addEventListener('click', async e => {
    const delVid = e.target.getAttribute('data-del-v');
    if (delVid) {
      const tok = e.target.getAttribute('data-tok') || '';
      if (!confirm(`Usunąć pojedynczy kod ${tok}?`)) return;
      const { error } = await sb.rpc('delete_voucher', { p_voucher_id: delVid });
      if (error) return showToast('Błąd usuwania kodu: ' + error.message);
      showToast(`Usunięto kod ${tok}`);
      loadVouchers();
      return;
    }

    const delId = e.target.getAttribute('data-del');
    if (delId) {
      const title = e.target.getAttribute('data-title') || 'tę ofertę';
      if (!confirm(`Usunąć ofertę „${title}” wraz ze wszystkimi jej kodami QR?`)) return;
      const { error } = await sb.rpc('delete_offer', { p_offer_id: delId });
      if (error) return showToast('Błąd usuwania oferty: ' + error.message);
      showToast('Usunięto ofertę');
      loadVouchers();
      return;
    }

    const printId = e.target.getAttribute('data-print');
    if (printId) {
      const offer = voucherDb.offers.find(o => o.id === printId);
      const vs = voucherDb.vouchers.filter(v => v.offerId === printId && v.status !== 'used');
      if (!offer || !vs.length) return showToast('Brak aktywnych kodów QR do druku w tej ofercie.');
      const printArea = document.getElementById('printArea');
      printArea.innerHTML = `
        <div style="padding:12px 16px 0;font-family:Carlito,sans-serif;">
          <h2 style="margin:0;font-size:18px;color:#170668;">${escapeHtml(offer.partnerName)} — ${escapeHtml(offer.title)}</h2>
          <p style="margin:2px 0 0;font-size:12px;color:#5C647D;">Ważne do: ${offer.expiresAt} · ${escapeHtml(formatAssignLabel(offer))} · Liczba kodów: ${vs.length}</p>
        </div>
        <div class="print-grid" id="printGrid"></div>
      `;
      const grid = document.getElementById('printGrid');
      vs.forEach(v => {
        const card = document.createElement('div');
        card.className = 'print-card';
        card.innerHTML = `<h4>${escapeHtml(offer.partnerName)}</h4><div class="p-sub">${escapeHtml(offer.title)}</div><div class="p-qr"></div><div class="p-tok">${escapeHtml(v.token)}</div>`;
        grid.appendChild(card);
        if (window.QRCode) {
          new QRCode(card.querySelector('.p-qr'), {
            text: redeemUrl(v.token), width: 120, height: 120,
            colorDark: '#170668', colorLight: '#ffffff', correctLevel: QRCode.CorrectLevel.M
          });
        }
      });
      setTimeout(() => window.print(), 250);
      return;
    }

    const tok = e.target.getAttribute('data-qr');
    if (tok) {
      const url = redeemUrl(tok);
      document.getElementById('qrTitle').textContent = e.target.getAttribute('data-title');
      document.getElementById('qrSub').textContent = e.target.getAttribute('data-partner') + ' · ' + tok;
      document.getElementById('qrLink').textContent = url;
      document.getElementById('qrTestLink').href = url;
      const box = document.getElementById('qrBox');
      box.innerHTML = '';
      if (window.QRCode) {
        new QRCode(box, { text: url, width: 210, height: 210, colorDark: '#170668', colorLight: '#ffffff', correctLevel: QRCode.CorrectLevel.M });
      } else {
        box.textContent = 'Token: ' + tok;
      }
      document.getElementById('qrModal').hidden = false;
    }
  });

  document.getElementById('qrCloseBtn').addEventListener('click', () => {
    document.getElementById('qrModal').hidden = true;
  });
  document.getElementById('qrModal').addEventListener('click', e => {
    if (e.target.id === 'qrModal') e.target.hidden = true;
  });
  document.getElementById('qrDownloadBtn').addEventListener('click', () => {
    const canvas = document.querySelector('#qrBox canvas');
    const img = document.querySelector('#qrBox img');
    const dataUrl = canvas ? canvas.toDataURL('image/png') : (img ? img.src : null);
    if (!dataUrl) return;
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = 'wroaktyw-qr-' + document.getElementById('qrSub').textContent.split(' · ').pop() + '.png';
    a.click();
  });

  document.getElementById('refreshVouchersBtn').addEventListener('click', async () => {
    await loadVouchers();
    showToast('Odświeżono vouchery');
  });
  document.getElementById('partnerFilter').addEventListener('input', renderVouchers);

  loadAll();
})();
