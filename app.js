const $=id=>document.getElementById(id);let all=[],filtered=[],charts={};
const map=L.map('map',{zoomControl:true}).setView([-16.2,167.5],6);const sat=L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',{attribution:'Esri World Imagery'}).addTo(map);const street=L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© OpenStreetMap contributors'});L.control.layers({Satellite:sat,'Street map':street}).addTo(map);L.control.scale({imperial:false}).addTo(map);const cluster=L.markerClusterGroup().addTo(map);

function csvParse(text){const rows=[];let row=[],cell='',q=false;for(let i=0;i<text.length;i++){const c=text[i],n=text[i+1];if(c==='"'){if(q&&n==='"'){cell+='"';i++}else q=!q}else if(c===','&&!q){row.push(cell);cell=''}else if((c==='\n'||c==='\r')&&!q){if(c==='\r'&&n==='\n')i++;row.push(cell);if(row.some(x=>x!==''))rows.push(row);row=[];cell=''}else cell+=c}if(cell||row.length){row.push(cell);rows.push(row)}const h=rows.shift();return rows.map(r=>Object.fromEntries(h.map((x,i)=>[x,r[i]??''])))}
function uniq(field,data=all){return [...new Set(data.map(d=>d[field]).filter(v=>v&&v!=='Unknown'))].sort((a,b)=>String(a).localeCompare(String(b),undefined,{numeric:true}))}function fillSelect(id,vals,label){const s=$(id),old=s.value;s.innerHTML=`<option value="All">${label}</option>`;vals.forEach(v=>{const o=document.createElement('option');o.value=v;o.textContent=v;s.appendChild(o)});if([...s.options].some(o=>o.value===old))s.value=old}
function initFilters(){fillSelect('island',uniq('ISLAND'),'All islands');fillSelect('village',uniq('TOWN_VILLAGE'),'All villages');fillSelect('species',uniq('SPECIES'),'All species');fillSelect('year',uniq('YEAR'),'All years')}
function updateVillages(){const island=$('island').value;const d=island==='All'?all:all.filter(x=>x.ISLAND===island);fillSelect('village',uniq('TOWN_VILLAGE',d),'All villages')}
function apply(){const f={ISLAND:$('island').value,TOWN_VILLAGE:$('village').value,SPECIES:$('species').value,YEAR:$('year').value};filtered=all.filter(d=>Object.entries(f).every(([k,v])=>v==='All'||String(d[k])===String(v)));render()}
function count(field){const m={};filtered.forEach(d=>m[d[field]]=(m[d[field]]||0)+1);return Object.entries(m).sort((a,b)=>b[1]-a[1])}
function renderMap(){cluster.clearLayers();const bounds=[];filtered.forEach(d=>{const lat=+d.LATITUDE,lon=+d.LONGITUDE;if(!Number.isFinite(lat)||!Number.isFinite(lon))return;const safe=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));const pop=`<div style="min-width:240px;line-height:1.45"><b><i>${safe(d.SPECIES)}</i></b><hr><b>Island:</b> ${safe(d.ISLAND)}<br><b>Town/Village:</b> ${safe(d.TOWN_VILLAGE)}<br><b>Date:</b> ${safe(d.DATE_REPORTED||'Unknown')}<br><b>Reported by:</b> ${safe(d.BY_WHOM)}<br><b>Altitude:</b> ${safe(d.ALTITUDE||'Unknown')}<hr><b>Latitude:</b> ${lat.toFixed(6)}<br><b>Longitude:</b> ${lon.toFixed(6)}<hr><b>Description:</b><br>${safe(d.SITE_DESCRIPTION)}</div>`;L.circleMarker([lat,lon],{radius:6,weight:1,fillOpacity:.85}).bindPopup(pop).bindTooltip(`${safe(d.TOWN_VILLAGE)} | ${safe(d.ISLAND)}`).addTo(cluster);bounds.push([lat,lon])});if(bounds.length>1)map.fitBounds(bounds,{padding:[25,25]});else if(bounds.length===1)map.setView(bounds[0],14)}
function chart(id,type,entries,indexAxis){if(charts[id])charts[id].destroy();charts[id]=new Chart($(id),{type,data:{labels:entries.map(x=>x[0]),datasets:[{data:entries.map(x=>x[1]),label:'Records',borderWidth:2,tension:.2}]},options:{responsive:true,maintainAspectRatio:false,indexAxis:indexAxis||'x',plugins:{legend:{display:false}},scales:{x:{beginAtZero:indexAxis==='y',ticks:{precision:0}},y:{beginAtZero:indexAxis!=='y',ticks:{precision:0}}}}})}
function renderPriorityAreas(){
  const host=$('priorityAreas');
  if(!host)return;
  if(!filtered.length){host.innerHTML='<div class="priority-empty">No priority areas match the current filters.</div>';return;}

  const islandTotals={};
  const villageTotals={};
  filtered.forEach(d=>{
    const island=d.ISLAND||'Unknown';
    const village=d.TOWN_VILLAGE||'Unknown';
    islandTotals[island]=(islandTotals[island]||0)+1;
    const key=island+'|||'+village;
    villageTotals[key]=(villageTotals[key]||0)+1;
  });

  const maxIsland=Math.max(1,...Object.values(islandTotals));
  const maxVillage=Math.max(1,...Object.values(villageTotals));
  const rows=Object.entries(villageTotals).map(([key,villageCount])=>{
    const [island,village]=key.split('|||');
    const islandCount=islandTotals[island]||0;
    const score=0.5*(villageCount/maxVillage)+0.5*(islandCount/maxIsland);
    return {island,village,villageCount,islandCount,score};
  }).sort((a,b)=>b.score-a.score||b.villageCount-a.villageCount||b.islandCount-a.islandCount||a.village.localeCompare(b.village));

  const top=rows.slice(0,10);
  const safe=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const level=score=>score>=0.75?'Very high':score>=0.5?'High':score>=0.25?'Moderate':'Lower';
  const cls=score=>score>=0.75?'very-high':score>=0.5?'high':score>=0.25?'moderate':'lower';
  host.innerHTML=`<div class="priority-head"><span>Rank</span><span>Island / village</span><span>Village</span><span>Island</span><span>Priority</span></div>`+
    top.map((r,i)=>`<div class="priority-row">
      <span class="priority-rank">${i+1}</span>
      <span class="priority-place"><b>${safe(r.island)}</b><small>${safe(r.village)}</small></span>
      <span class="priority-count">${r.villageCount}</span>
      <span class="priority-count">${r.islandCount}</span>
      <span><span class="priority-badge ${cls(r.score)}">${level(r.score)}</span></span>
    </div>`).join('')+
    `<div class="priority-method"><b>Priority method:</b> 50% village record concentration + 50% island record concentration within the current filter selection. This is a screening priority based on record counts, not confirmed infestation severity.</div>`;
}

function render(){const years=filtered.map(d=>+d.YEAR).filter(Number.isFinite);$('kRecords').textContent=filtered.length;$('kIslands').textContent=new Set(filtered.map(d=>d.ISLAND)).size;$('kLocations').textContent=new Set(filtered.map(d=>d.TOWN_VILLAGE)).size;$('kPeriod').textContent=years.length?(Math.min(...years)===Math.max(...years)?Math.min(...years):`${Math.min(...years)}–${Math.max(...years)}`):'—';$('selectionText').textContent=`Showing ${filtered.length} of ${all.length} mappable records`;renderMap();const islands=count('ISLAND');const yearMap={};filtered.forEach(d=>{if(d.YEAR)yearMap[d.YEAR]=(yearMap[d.YEAR]||0)+1});const yearsEntries=Object.entries(yearMap).sort((a,b)=>+a[0]-+b[0]);chart('islandChart','bar',islands,'y');chart('yearChart','line',yearsEntries);renderPriorityAreas();const top=islands[0];$('insightText').innerHTML=filtered.length?`The selected filters contain <b>${filtered.length} records</b> across <b>${new Set(filtered.map(d=>d.ISLAND)).size} island(s)</b> and <b>${new Set(filtered.map(d=>d.TOWN_VILLAGE)).size} location(s)</b>. ${top?`The highest record count in the current selection is <b>${top[0]}</b> (${top[1]} records).`:''}`:'No records match the current filters.';$('status').textContent=`${filtered.length} records shown`}
$('island').addEventListener('change',()=>{updateVillages();apply()});['village','species','year'].forEach(id=>$(id).addEventListener('change',apply));$('reset').addEventListener('click',()=>{$('island').value='All';$('species').value='All';$('year').value='All';updateVillages();$('village').value='All';apply()});
fetch('data.csv').then(r=>{if(!r.ok)throw Error('Could not load data.csv');return r.text()}).then(t=>{all=csvParse(t);initFilters();filtered=all.slice();render();$('status').textContent=`${all.length} mappable records loaded`}).catch(e=>{$('status').textContent='Data failed to load';$('selectionText').textContent=e.message;console.error(e)});
