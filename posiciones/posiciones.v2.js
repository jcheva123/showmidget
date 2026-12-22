// posiciones.v2.js — dark, líder destacado, zebra rows; Pos, N°, Var., Nombre, Total
const inscriptosSource = document.getElementById('tbl').dataset.inscriptos;
const STATE = { rows: [], sortKey: 'pos', sortDir: 'asc', leader: null };

function fmt(n){ if(n==null) return ''; return Number.isInteger(n)? String(n) : Number(n).toFixed(2).replace('.', ','); }
function safe(s){ return (s==null?'':String(s)); }

function positionChange(previous, current){
  if(previous == null || current == null) return {diff:null, dir:'same', label:'—'};
  const diff = previous - current;
  if(diff > 0) return { diff, dir: 'up', label: `↑ (+${diff})` };
  if(diff < 0) return { diff, dir: 'down', label: `↓ (${diff})` };
  return { diff: 0, dir: 'same', label: '• (0)' };
}

function computeLeader(){
  let leader = null;
  const withPos = STATE.rows.filter(r => typeof r.pos === 'number');
  if(withPos.length){
    leader = withPos.sort((a,b)=> a.pos - b.pos || (b.total ?? -Infinity) - (a.total ?? -Infinity))[0];
  } else {
    const withTotal = STATE.rows.filter(r => typeof r.total === 'number');
    if(withTotal.length){
      leader = withTotal.sort((a,b)=> (b.total ?? -Infinity) - (a.total ?? -Infinity))[0];
    }
  }
  STATE.leader = leader ? { nro: leader.nro, nombre: leader.nombre } : null;
}

function renderMeta(meta){
  const el = document.getElementById('meta');
  if(!el) return;
  const parts = [];
  if (meta.fechas_cumplidas) parts.push(`Cumplidas ${meta.fechas_cumplidas} fechas`);
  else if (meta.fecha_hasta) parts.push((meta.fecha_hasta === 1 ? '1 fecha cumplida' : `Cumplidas ${meta.fecha_hasta} fechas`));
  if (meta.extracted_at_utc) parts.push(`Actualizado: ${meta.extracted_at_utc}`);
  parts.push('VAR. indica puestos ganados o perdidos respecto de la fecha anterior');
  parts.push('Debajo del total figuran los puntos sumados en la fecha');
  el.textContent = parts.join(' • ');
}

function renderInscriptosRow(tr, piloto){
  const number = tr.insertCell();
  number.className = 'c';
  number.textContent = piloto.nro;
  const name = tr.insertCell();
  name.className = 'name';
  name.textContent = piloto.nombre;
}

function renderTable(rows){
  const tb = document.querySelector('#tbl tbody');
  tb.innerHTML = '';
  for(const r of rows){
    const tr = document.createElement('tr');
    if (inscriptosSource) {
      renderInscriptosRow(tr, r);
      tb.appendChild(tr);
      continue;
    }
    const isLeader = STATE.leader && r.nro === STATE.leader.nro && r.nombre === STATE.leader.nombre;
    if(isLeader) tr.classList.add('leader');
    tr.innerHTML = `
      <td class="c">${fmt(r.pos)}</td>
      <td class="c">${fmt(r.nro)}</td>
      <td class="c var-cell ${safe(r.varDir)}" title="${r.posAnterior == null ? "Sin referencia" : `Del puesto ${r.posAnterior} al ${r.pos}`}">${safe(r.varLabel)}</td>
      <td class="name">${safe(r.nombre)}</td>
      <td class="c strong">${fmt(r.total)}${r.gain == null ? "" : `<small style="display:block;color:#adb4be;font-size:10px">${r.gain >= 0 ? "+" : ""}${fmt(r.gain)}</small>`}</td>
    `;
    tb.appendChild(tr);
  }
}

function sortRows(rows, key, dir){
  const mult = dir === 'desc' ? -1 : 1;
  return [...rows].sort((a,b)=>{
    const va = (key==='nombre') ? safe(a[key]).toLowerCase() : a[key];
    const vb = (key==='nombre') ? safe(b[key]).toLowerCase() : b[key];
    if (va==null && vb==null) return 0;
    if (va==null) return 1;
    if (vb==null) return -1;
    if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * mult;
    return String(va).localeCompare(String(vb)) * mult;
  });
}

function applyFilter(){
  const q = (document.getElementById('results-search').value || '').trim().toLowerCase();
  let rows = STATE.rows;
  if(q){
    rows = rows.filter(r =>
      String(r.nro||'').includes(q) ||
      String(r.pos||'').includes(q) ||
      (r.nombre||'').toLowerCase().includes(q)
    );
  }
  rows = sortRows(rows, STATE.sortKey, STATE.sortDir);
  renderTable(rows);
}

async function loadJSON(){
  const url = new URL(inscriptosSource || 'posiciones.json', window.location.href).toString();
  try{
    const res = await fetch(url, { cache: 'no-store' });
    if(!res.ok) throw new Error(res.status + ' ' + res.statusText);
    const data = await res.json();
    if (inscriptosSource) {
      if (!Array.isArray(data)) throw new Error('Listado de inscriptos inválido');
      STATE.rows = data;
      document.getElementById('meta').textContent = `${STATE.rows.length} pilotos inscriptos`;
      applyFilter();
      return;
    }
    if(!data || !Array.isArray(data.standings)) throw new Error('JSON sin "standings"');
    STATE.rows = data.standings.map(r => {
      const pos = (typeof r.pos === 'number') ? r.pos : (r.pos ? Number(r.pos) : null);
      const nro = (typeof r.nro === 'number') ? r.nro : (r.nro ? Number(r.nro) : null);
      const ch = positionChange(r.posAnterior, pos);
      return {
        pos,
        nro,
        posAnterior: r.posAnterior,
        gain: r.totalAnterior == null || r.total == null ? null : r.total - r.totalAnterior,
        varDiff: ch.diff,
        varDir: ch.dir,
        varLabel: ch.label,
        nombre: r.nombre ?? '',
        total: (typeof r.total === 'number') ? r.total : (r.total ? Number(r.total) : null)
      };
    });
    computeLeader();
    renderMeta(data.meta || {});
    applyFilter();
  }catch(err){
    console.error('No se pudo cargar la tabla', err);
    const td = document.querySelector('#tbl tbody').insertRow().insertCell();
    td.colSpan = inscriptosSource ? 2 : 5;
    td.textContent = inscriptosSource ? 'No se pudo cargar el listado de inscriptos.' : 'No se pudo cargar la tabla de posiciones.';
  }
}

function setupSort(){
  document.querySelectorAll('#tbl thead th').forEach(th => {
    if (th.hidden) return;
    th.style.cursor = 'pointer';
    th.addEventListener('click', () => {
      const k = th.dataset.k;
      if(!k) return;
      if(STATE.sortKey === k) STATE.sortDir = (STATE.sortDir === 'asc') ? 'desc' : 'asc';
      else { STATE.sortKey = k; STATE.sortDir = 'asc'; }
      applyFilter();
    });
  });
}

window.addEventListener('DOMContentLoaded', () => {
  document.getElementById('results-search').addEventListener('input', applyFilter);
  if (inscriptosSource) {
    document.title = 'Pilotos inscriptos · Show Midget';
    document.querySelector('.page-heading .eyebrow').textContent = 'ESTIVAL 2026–2027 · FECHA 1';
    document.querySelector('.page-heading h1').innerHTML = 'PILOTOS<br><em>INSCRIPTOS.</em>';
    document.querySelectorAll('#tbl th[data-k="pos"], #tbl th[data-k="varDiff"], #tbl th[data-k="total"]')
      .forEach(th => { th.hidden = true; });
    STATE.sortKey = 'nro';
  }
  setupSort();
  loadJSON();
});
