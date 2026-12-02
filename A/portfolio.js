(() => {
  const $ = id => document.getElementById(id);
  const charts = {};
  let combined;
  let combinedStrength;
  const labels = { waiting: 'Čekanje terminala', error: 'Podaci nisu dostupni', stale: 'Podaci su zastareli', disconnected: 'Terminal nije povezan', offline: 'Server nije dostupan' };
  const number = value => Number.isFinite(value) ? value.toFixed(2) : '—';

  // Preuzimanje izgleda postojećih input polja iz stil.css i primena na textarea elemente.
  function styleFields() {
    const probe = document.createElement('input');
    probe.type = 'text'; probe.readOnly = true;
    $('portfolioA').append(probe);
    const css = getComputedStyle(probe);
    const properties = ['width', 'height', 'box-sizing', 'border-top', 'border-right', 'border-bottom', 'border-left', 'border-radius', 'padding', 'margin', 'font-family', 'font-size', 'font-weight', 'line-height', 'letter-spacing', 'text-align', 'color', 'background-color'];
    document.querySelectorAll('#portfolio textarea').forEach(field => {
      properties.forEach(property => field.style.setProperty(property, css.getPropertyValue(property)));
      field.style.resize = 'none'; field.style.overflow = 'hidden'; field.style.verticalAlign = 'middle';
    });
    probe.remove();
  }
  function clearChart(id) {
    if (charts[id]) { charts[id].data.datasets[0].data = []; charts[id].update('none'); }
  }
  // Korekcija brokerskog vremena za -1 sat, uz prelazak datuma.
  function formatLastTradeTime(value) {
    const match = /^(\d{4})\.(\d{2})\.(\d{2}) (\d{2}):(\d{2}):(\d{2})$/.exec(value || '');
    if (!match) return '—';
    const [, year, month, day, hour, minute, second] = match.map(Number);
    const shifted = new Date(Date.UTC(year, month - 1, day, hour - 1, minute, second));
    const pad = number => String(number).padStart(2, '0');
    return `${pad(shifted.getUTCDate())}.${pad(shifted.getUTCMonth() + 1)}.${shifted.getUTCFullYear()}. ${pad(shifted.getUTCHours())}:${pad(shifted.getUTCMinutes())}:${pad(shifted.getUTCSeconds())}`;
  }
  const closureSelection = new Map();

  function renderClosure(p, trade) {
    const suffix = 'P' + p.id;
    const profit = $('lastProfit' + suffix);
    const date = $('lastDate' + suffix);
    const value = trade?.adjustedProfit;
    profit.style.color = value > 0 ? '#16a34a' : value < 0 ? '#dc2626' : '#6b7280';
    profit.style.fontWeight = 'bold';
    profit.title = Number.isFinite(value) ? 'Profit ' + number(trade.profit) + ' + swap (' + number(trade.swap) + ')' : '';
    date.title = trade ? 'Vreme brokera umanjeno za 1 sat.' : '';
    date.textContent = trade ? formatLastTradeTime(trade.closedAt) : '-';
    if (!trade) {
      profit.textContent = p.historyAvailable ? 'Nema zapisa u istoriji' : 'Istorija nije dostupna';
    } else {
      profit.textContent = Number.isFinite(value)
        ? (value > 0 ? '+' : '') + number(value) + ' ' + p.currency
        : 'Ponovo dodati izvoznik v1.11 na grafikon';
    }
  }

  function renderClosures(p) {
    const menu = $('portfolioClosures' + p.id);
    const trades = p.closedTrades ?? [];
    const day = formatLastTradeTime(p.lastTrade?.closedAt).slice(0, 10);
    let selection = closureSelection.get(p.id);
    if (selection?.day !== day) {
      selection = { day, index: null };
      closureSelection.set(p.id, selection);
    }

    const selected = selection.index !== null && trades[selection.index] ? selection.index : trades.length - 1;
    menu.hidden = trades.length < 2;
    const signature = JSON.stringify(trades.map(trade => trade.closedAt));
    if (menu.dataset.trades !== signature) {
      menu.dataset.trades = signature;
      menu.replaceChildren(...trades.map((trade, index) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.index = index;
        button.title = (index + 1) + '. zatvaranje: ' + formatLastTradeTime(trade.closedAt);
        button.setAttribute('aria-label', button.title);
        return button;
      }));
    }

    for (const button of menu.children) {
      button.setAttribute('aria-pressed', String(Number(button.dataset.index) === selected));
      button.onclick = () => {
        const index = Number(button.dataset.index);
        selection.index = index === trades.length - 1 ? null : index;
        renderClosures(p);
      };
    }
    renderClosure(p, trades[selected] ?? p.lastTrade);
  }

  function renderPortfolio(p) {
    const suffix = p.id === 'A' ? 'PA' : 'PB';
    const chartId = p.id === 'A' ? 'chartP2' : 'chartPB';
    const available = p.state === 'live';
    const status = labels[p.state] || '—';
    $('procenatKapitala' + suffix).value = available ? number(p.level) + (p.level === null ? '' : ' %') : '—';
    $('procenatKapitala' + suffix).title = available ? 'Nivo = equity / balance × 100' : status;
    $('valuta' + suffix).value = p.currency || '—';
    $('jacinaPortfolija' + p.id).value = available && p.strength !== null ? number(p.strength) + ' %' : '—';
    $('jacinaPortfolija' + p.id).title = 'Jačina = equity / zbir tržišnih vrednosti otvorenih pozicija × 100, u valuti računa.';
    const history = $('portfolioHistory' + p.id);
    const strengthHome = $('portfolioStrengthHome' + p.id);
    const showStrengthInCard = available && p.historyAvailable && !p.lastTrade;
    const strengthLabel = $('portfolioStrengthLabel' + p.id);
    const strengthValue = $('jacinaPortfolija' + p.id).parentElement;
    const strengthContainer = showStrengthInCard ? history.parentElement : strengthHome;
    if (strengthLabel.parentElement !== strengthContainer) {
      strengthContainer.append(strengthLabel, strengthValue);
    }
    history.hidden = showStrengthInCard;
    strengthHome.hidden = showStrengthInCard;
    if (!available) {
      $('portfolioClosures' + p.id).hidden = true;
      renderClosure(p, null);
      $('lastProfit' + suffix).textContent = status;
      $('lastDate' + suffix).textContent = p.exportedAt ? 'Podaci: ' + new Date(p.exportedAt).toLocaleString('sr-Latn-RS') : '-';
      clearChart(chartId); return;
    }
    renderClosures(p);
    if (!window.Chart) { $(chartId).title = 'Biblioteka grafikona nije učitana'; return; }
    const data = p.level === null ? [] : [Math.max(0, p.level), Math.max(0, 100 - p.level)];
    if (!charts[chartId]) charts[chartId] = new Chart($(chartId), {
      type: 'doughnut', data: { labels: ['Nivo %', 'Ostatak do 100%'], datasets: [{ data }] },
      options: { responsive: true, maintainAspectRatio: false, cutout: '60%', plugins: {
        legend: { display: true, position: 'bottom' }, tooltip: { callbacks: { label: context => `${context.label}: ${number(context.parsed)} %` } }
      } }
    });
    else { charts[chartId].data.datasets[0].data = data; charts[chartId].update('none'); }
  }
  function fitCombinedLegend() {
    const legend = $('combinedPortfolioLegend');
    if (!legend || !legend.clientWidth) return;
    if (window.matchMedia('(max-width: 700px)').matches) {
      const font = Chart.helpers.toFont(combined?.options.scales.x.title.font, Chart.defaults.font);
      legend.style.fontSize = font.size + 'px';
      legend.style.fontFamily = font.family;
      return;
    }
    legend.style.fontFamily = '';
    const css = getComputedStyle(legend);
    const available = legend.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight);
    const context = document.createElement('canvas').getContext('2d');
    context.font = '12px ' + css.fontFamily;
    const width = context.measureText(legend.textContent).width;
    if (available > 0 && width > 0) legend.style.fontSize = Math.min(12, 12 * available / (width + 2)) + 'px';
  }
  function renderChange(field, previous, current) {
    const change = Number.isFinite(previous) && previous !== 0 && Number.isFinite(current)
      ? (current - previous) / Math.abs(previous) * 100 : null;
    const rounded = Number.isFinite(change) ? Number(change.toFixed(2)) : null;
    field.textContent = rounded === null ? '—' : (rounded > 0 ? '+' : '') + number(rounded) + '%';
    field.dataset.trend = rounded > 0 ? 'up' : rounded < 0 ? 'down' : '';
    field.style.color = rounded > 0 ? '#16a34a' : rounded < 0 ? '#dc2626' : '#2563eb';
  }
  function renderCombined(p) {
    if (!window.Chart) return;
    if (!combined) combined = new Chart($('chartPortfolioInfo'), {
      type: 'scatter', data: { datasets: [{ label: 'Ukupno (CHF)', data: [], showLine: false, stepped: true, borderWidth: 2, tension: 0, pointRadius: 2, pointHoverRadius: 4 }] },
      options: { responsive: true, maintainAspectRatio: false, parsing: false,
        plugins: { tooltip: { enabled: false }, legend: { display: false } },
        scales: { x: { type: 'time', time: { unit: 'minute' }, title: { display: true, text: 'Vreme' } }, y: { title: { display: false }, ticks: { display: false } } }
      }
    });
    const series = combined.data.datasets[0];
    series.label = p.value === null ? 'Ukupno (CHF) — čekanje podataka / kursa' : p.usesLastQuote ? 'Ukupno (CHF) — poslednja kotacija' : 'Ukupno (CHF)';
    if (p.value !== null && p.usesLastQuote && typeof p.quoteTime === 'string' && /^\d{4}\.\d{2}\.\d{2} \d{2}:\d{2}:\d{2}$/.test(p.quoteTime)) {
      const [day, time] = p.quoteTime.split(' ');
      series.label += ' (' + day.split('.').reverse().join('.') + '. ' + time + ')';
    }
    let legend = $('combinedPortfolioLegend');
    if (!legend) {
      legend = document.createElement('button');
      legend.id = 'combinedPortfolioLegend';
      legend.type = 'button';
      legend.addEventListener('click', () => {
        const visible = !combined.isDatasetVisible(0);
        combined.setDatasetVisibility(0, visible);
        legend.setAttribute('aria-pressed', String(visible));
        combined.update('none');
      });
      legend.setAttribute('aria-pressed', 'true');
      $('combinedPortfolioChange').before(legend);
      new ResizeObserver(fitCombinedLegend).observe(legend);
    }
    legend.textContent = series.label;
    fitCombinedLegend();
    const dataset = series;
    legend.style.setProperty('--legend-color', typeof dataset.borderColor === 'string' ? dataset.borderColor : '#36a2eb');
    $('chartPortfolioInfo').title = series.label + (p.usesLastQuote ? ' — izvorno vreme brokerskog servera' : '');
    const hasValue = Number.isFinite(p.value) && Number.isFinite(p.sampledAt);
    if (hasValue && (!series.data.length || p.sampledAt > series.data.at(-1).x)) {
      series.data.push({ x: p.sampledAt, y: p.value });
      combined.options.scales.y.suggestedMin = p.value - 5; combined.options.scales.y.suggestedMax = p.value + 5;
    }
    series.data = series.data.filter(point => point.x >= Date.now() - 12 * 3600000).slice(-14400);
    renderChange($('combinedPortfolioChange'), series.data.at(-2)?.y, hasValue ? series.data.at(-1)?.y : null);
    combined.update('none');
  }
  function strengthColor(value) {
    if (value > 100) return '#16a34a';
    if (value === 100) return '#2563eb';
    if (value >= 75) return '#eab308';
    if (value >= 50) return '#f97316';
    return '#dc2626';
  }
  function renderCombinedStrength(p) {
    const canvas = $('chartPortfolioStrength');
    const hasValue = Number.isFinite(p.strength) && Number.isFinite(p.sampledAt);
    $('portfolioStrengthStatus').hidden = hasValue;
    if (!window.Chart) return;
    if (!combinedStrength) combinedStrength = new Chart(canvas, {
      type: 'scatter',
      data: { datasets: [{
        data: [], label: 'Agregirana jačina', showLine: true, borderWidth: 2, pointRadius: 3,
        pointBackgroundColor: ({ raw }) => strengthColor(raw?.y),
        pointBorderColor: ({ raw }) => strengthColor(raw?.y)
      }] },
      plugins: [{
        id: 'strengthReference',
        beforeDatasetsDraw({ ctx, chartArea, scales }) {
          const { left, right, bottom } = chartArea;
          const y = scales.y.getPixelForValue(100);
          ctx.save();
          ctx.fillStyle = 'rgba(54, 162, 235, 0.18)';
          ctx.fillRect(left, y, right - left, bottom - y);
          ctx.fillStyle = '#2563eb';
          ctx.fillRect(left, y - 0.5, right - left, 1);
          ctx.restore();
        }
      }],
      options: {
        responsive: true, maintainAspectRatio: false, parsing: false,
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: { label: ({ parsed }) => number(parsed.y) + ' %' } }
        },
        scales: {
          x: { type: 'time', time: { unit: 'minute' }, title: { display: true, text: 'Vreme' } },
          y: { suggestedMin: 0, suggestedMax: 110, ticks: { callback: value => value + ' %' } }
        }
      }
    });
    const series = combinedStrength.data.datasets[0];
    const last = series.data.at(-1);
    if (hasValue && (!last || p.sampledAt > last.x)) {
      series.data.push({ x: p.sampledAt, y: p.strength });
    }
    series.data = series.data.filter(point => point.x >= Date.now() - 12 * 3600000).slice(-14400);
    const latest = series.data.at(-1)?.y;
    if (Number.isFinite(latest)) series.borderColor = strengthColor(latest);
    const current = hasValue ? latest : null;
    const strengthValue = $('combinedStrengthValue');
    strengthValue.textContent = Number.isFinite(current) ? number(current) + '%' : '—';
    strengthValue.style.color = Number.isFinite(current) ? strengthColor(current) : '';
    const previous = series.data.at(-2)?.y;
    strengthValue.dataset.trend = Number.isFinite(current) && Number.isFinite(previous)
      ? current > previous ? 'up' : current < previous ? 'down' : '' : '';
    renderChange($('combinedStrengthChange'), previous, current);
    combinedStrength.update('none');
  }
  function displayPublisher(status) {
    const field = $('portfolioLastActive');
    const label = $('portfolioLastActiveMessage');
    const timestamp = status?.state === 'stopped' ? status.stoppedAt :
      status?.state === 'running' ? status.startedAt : status?.lastReceivedAt;
    const suffix = $('portfolioStatusSuffix');
    if (!Number.isFinite(timestamp) || timestamp <= 0) {
      label.textContent = 'Nema zabeleženog aktivnog prikaza.';
      field.hidden = true;
      if (suffix) suffix.remove();
      return;
    }
    label.textContent = status.state === 'stopped' ? 'Server je isključen: ' :
      status.state === 'running' ? 'Server je aktiviran: ' : 'Poslednji prijem podataka: ';
    field.hidden = false;
    field.dateTime = new Date(timestamp).toISOString();
    const parts = new Intl.DateTimeFormat('en-GB', {timeZone:'Europe/Belgrade',
      day:'2-digit', month:'2-digit', year:'numeric', hour:'2-digit', minute:'2-digit', second:'2-digit', hourCycle:'h23'}).formatToParts(timestamp);
    
      const values = Object.fromEntries(parts.map(p => [p.type, p.value]));

    field.textContent = values.day + '.' + values.month + '.' + values.year + '. ' + values.hour + ':' + values.minute + ':' + values.second;
    
    /*
    // Pomeranje za -1 sat, uz ispravno prelivanje dana/meseca/godine
    const shifted = new Date(Date.UTC(
      +values.year, +values.month - 1, +values.day,
      +values.hour - 1, +values.minute, +values.second
    ));
    const pad = n => String(n).padStart(2, '0');

    field.textContent = pad(shifted.getUTCDate()) + '.' + pad(shifted.getUTCMonth() + 1) + '.' +
      shifted.getUTCFullYear() + '. ' + pad(shifted.getUTCHours()) + ':' +
      pad(shifted.getUTCMinutes()) + ':' + pad(shifted.getUTCSeconds());
    */
   
    field.title = 'Vreme publisher-a; vremenska zona Europe/Belgrade.';


    if (!suffix) {
      const separator = document.createElement('span');
      separator.id = 'portfolioStatusSuffix'; separator.textContent = ' • ';
      field.after(separator);
    }
  }
  function setAvailability(available) {
    const changed = $('portfolio').hidden === available;
    $('portfolio').hidden = !available;
    $('portfolioNotice').hidden = available;
    if (available && changed) {
      styleFields();
      Object.values(charts).forEach(chart => chart.resize());
      if (combined) combined.resize();
      if (combinedStrength) combinedStrength.resize();
    }
  }
  async function refresh() {
    try {
      const response = await fetch('/api/portfolios', { cache: 'no-store', signal: AbortSignal.timeout(5000) });
      if (!response.ok) throw Error('Server');
      const data = await response.json();
      displayPublisher(data.publisher);
      const available = data.publisher?.state !== 'stopped' && ['A', 'B'].every(id => data.portfolios.some(p =>
        p.id === id && p.state === 'live' && Number.isFinite(p.exportedAt) &&
        Date.now() - p.exportedAt <= 30000 && p.exportedAt - Date.now() <= 5000));
      setAvailability(available);
      data.portfolios.forEach(renderPortfolio);
      try {
        renderCombined(data.combined);
        renderCombinedStrength(available ? data.combined : {});
      }
      catch { $('chartPortfolioInfo').title = 'Grafikon nije dostupan; proveriti učitavanje Chart.js vremenskog adaptera.'; }
    } catch {
      setAvailability(false);
      ['A', 'B'].forEach(id => renderPortfolio({ id, state: 'offline' }));
      if (combinedStrength) renderCombinedStrength({});
      renderChange($('combinedPortfolioChange'), null, null);
      if (combined) { combined.data.datasets[0].label = 'Ukupno (CHF) — server nije dostupan'; combined.update('none'); }
    } finally { setTimeout(refresh, 3000); }
  }
  if (window.Chart) {
    const font = Chart.helpers.toFont({}, Chart.defaults.font);
    document.querySelectorAll('.portfolio-chart-reading').forEach(reading => {
      reading.style.font = font.string;
    });
  }
  styleFields(); window.addEventListener('resize', styleFields); refresh();
})();
