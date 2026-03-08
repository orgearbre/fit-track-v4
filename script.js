// ═══════════════════════════════════════════════════════════════════════════
//  DATA STORE — IndexedDB (persistant) + localStorage (fallback)
// ═══════════════════════════════════════════════════════════════════════════
const DB_NAME = 'feedtrack';
const DB_VERSION = 1;
const STORE = 'kv';
let _db = null;

function openDB(){
  return new Promise((res,rej)=>{
    if(_db){ res(_db); return; }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = e => e.target.result.createObjectStore(STORE, {keyPath:'k'});
    req.onsuccess = e => { _db = e.target.result; res(_db); };
    req.onerror = () => rej(req.error);
  });
}

const DB = {
  async get(k, def=null){
    try{
      const db = await openDB();
      return new Promise(res=>{
        const tx = db.transaction(STORE,'readonly');
        const req = tx.objectStore(STORE).get(k);
        req.onsuccess = () => res(req.result ? req.result.v : def);
        req.onerror = () => res(def);
      });
    }catch{
      // fallback localStorage
      try{ const v=localStorage.getItem(k); return v===null?def:JSON.parse(v); }catch{ return def; }
    }
  },
  async set(k,v){
    try{
      const db = await openDB();
      return new Promise(res=>{
        const tx = db.transaction(STORE,'readwrite');
        tx.objectStore(STORE).put({k, v});
        tx.oncomplete = () => res();
        tx.onerror = () => res();
      });
    }catch{
      try{ localStorage.setItem(k, JSON.stringify(v)); }catch{}
    }
    // Double écriture localStorage pour compatibilité
    try{ localStorage.setItem(k, JSON.stringify(v)); }catch{}
  },
};

// ── Compat sync pour le démarrage (lu depuis localStorage au boot) ──
const LS = {
  get(k,def=null){try{const v=localStorage.getItem(k);return v===null?def:JSON.parse(v);}catch{return def;}},
  set(k,v){
    try{localStorage.setItem(k,JSON.stringify(v));}catch{}
    DB.set(k,v); // async write to IndexedDB
  },
};

// ── Migration : copier localStorage → IndexedDB au premier lancement ──
async function migrateToIndexedDB(){
  const migrated = localStorage.getItem('ft:idb_migrated');
  if(migrated) return;
  const keys = [];
  for(let i=0;i<localStorage.length;i++){
    const k = localStorage.key(i);
    if(k && k.startsWith('ft:')) keys.push(k);
  }
  for(const k of keys){
    try{
      const v = JSON.parse(localStorage.getItem(k));
      await DB.set(k, v);
    }catch{}
  }
  localStorage.setItem('ft:idb_migrated','1');
  console.log('[FeedTrack] Migration IDB OK —', keys.length, 'clés');
}
migrateToIndexedDB();

// Settings
let settings = LS.get('ft:settings', {
  name: 'Thibault',
  goal: 2200,
  darkMode: false,
  smokeEnabled: false,
  evaEnabled: true,
});

// ── CATÉGORIES SPORT PAR DÉFAUT ──────────────────────────────────────────
const DEFAULT_CATEGORIES = [
  { id: 'pecs',     label: 'Pecs',      emoji: '💪' },
  { id: 'triceps',  label: 'Triceps',   emoji: '🦾' },
  { id: 'epaules',  label: 'Épaules',   emoji: '🏋️' },
  { id: 'dos',      label: 'Dos',       emoji: '🦴' },
  { id: 'biceps',   label: 'Biceps',    emoji: '💥' },
  { id: 'abdos',    label: 'Abdos',     emoji: '🔹' },
];

let sportCategories = LS.get('ft:sportCategories', DEFAULT_CATEGORIES);

// ── EXERCICES PAR DÉFAUT ─────────────────────────────────────────────────
const DEFAULT_EXERCISES = [
  { id:1,  name:'Développé couché haltères',       sets:3, reps:12, weight:20, done:false, schema:null, category:'pecs'    },
  { id:2,  name:'Écarté couché haltères',           sets:3, reps:12, weight:14, done:false, schema:null, category:'pecs'    },
  { id:3,  name:'Pompes lentes',                    sets:3, reps:15, weight:0,  done:false, schema:null, category:'pecs'    },
  { id:4,  name:'Développé militaire haltères',     sets:3, reps:10, weight:16, done:false, schema:null, category:'epaules' },
  { id:5,  name:'Élévations latérales',             sets:3, reps:12, weight:8,  done:false, schema:null, category:'epaules' },
  { id:6,  name:'Élévations frontales + latérales', sets:3, reps:12, weight:8,  done:false, schema:null, category:'epaules' },
  { id:7,  name:'Extensions derrière tête',         sets:3, reps:12, weight:16, done:false, schema:null, category:'triceps' },
  { id:8,  name:'Kickback triceps',                 sets:3, reps:12, weight:10, done:false, schema:null, category:'triceps' },
  { id:9,  name:'Développé couché prise serrée',    sets:3, reps:10, weight:20, done:false, schema:null, category:'triceps' },
  { id:10, name:'Rowing haltère un bras',           sets:4, reps:10, weight:20, done:false, schema:null, category:'dos'     },
  { id:11, name:'Rowing double haltères',           sets:3, reps:12, weight:16, done:false, schema:null, category:'dos'     },
  { id:12, name:'Pull-over haltère',                sets:3, reps:12, weight:18, done:false, schema:null, category:'dos'     },
  { id:13, name:'Tirage haltères debout',           sets:3, reps:12, weight:14, done:false, schema:null, category:'dos'     },
  { id:14, name:'Curl biceps haltères',             sets:3, reps:12, weight:14, done:false, schema:null, category:'biceps'  },
  { id:15, name:'Curl marteau',                     sets:3, reps:12, weight:14, done:false, schema:null, category:'biceps'  },
  { id:16, name:'Curl biceps + Kickback superset',  sets:3, reps:10, weight:12, done:false, schema:null, category:'biceps'  },
  { id:17, name:'Planche',                          sets:3, reps:1,  weight:0,  done:false, schema:null, category:'abdos'   },
  { id:18, name:'Planche latérale alternée',        sets:3, reps:1,  weight:0,  done:false, schema:null, category:'abdos'   },
  { id:19, name:'Relevé jambes + twist oblique',    sets:3, reps:15, weight:0,  done:false, schema:null, category:'abdos'   },
  { id:20, name:'Crunch oblique',                   sets:3, reps:20, weight:0,  done:false, schema:null, category:'abdos'   },
];

// Today's key
const todayKey = () => new Date().toISOString().slice(0,10);
const dayLabel = (d) => {
  const dt = new Date(d+'T12:00:00');
  return dt.toLocaleDateString('fr-FR',{weekday:'short',day:'numeric',month:'short'});
};

// Date de début de l'app (lundi 2 mars 2026)
const APP_START_DATE = '2026-03-02';

// Retourne le lundi de la semaine d'une date (lundi = début de semaine)
function getMondayOf(dateStr){
  const dt = new Date(dateStr+'T12:00:00');
  const mon = new Date(dt);
  mon.setDate(dt.getDate() - ((dt.getDay()+6)%7));
  return mon.toISOString().slice(0,10);
}

// Filtrer les entrées à partir de la date de début
function filterFromStart(entries){
  return entries.filter(([d]) => d >= APP_START_DATE);
}

// ── GESTION DU CHANGEMENT DE JOUR ───────────────────────────────────────
const currentDay = todayKey();
const lastOpenedDay = LS.get('ft:lastOpenedDay', null);

if(lastOpenedDay && lastOpenedDay !== currentDay) {
  // L'app a été ouverte un autre jour → sauvegarder l'ancien jour dans le log
  const oldData = LS.get('ft:today:'+lastOpenedDay, null);
  if(oldData) {
    const oldLog = LS.get('ft:dailyLog', {});
    if(!oldLog[lastOpenedDay]) {
      const totalCal = Object.values(oldData.meals||{}).flat()
        .reduce((s,m)=>s+m.calories*(m.qty||1),0);
      const doneCount = (oldData.workout||[]).filter(e=>e.done).length;
      oldLog[lastOpenedDay] = {
        calories: totalCal,
        weight: oldData.weight,
        workoutDone: doneCount,
        workoutTotal: (oldData.workout||[]).length,
        smoke: oldData.smoke||0,
        eva: oldData.eva||0,
        validated: oldData.validated||false,
        workoutDetail: (oldData.workout||[]).map(e=>({
          name:e.name, sets:e.sets, reps:e.reps,
          weight:e.weight, done:e.done, category:e.category||null,
        })),
      };
      LS.set('ft:dailyLog', oldLog);
    }
  }
}
LS.set('ft:lastOpenedDay', currentDay);

// Charger ou créer les données du jour courant
const existingToday = LS.get('ft:today:'+currentDay, null);
let todayData = existingToday || {
  meals:{ breakfast:[], lunch:[], dinner:[], snacks:[] },
  workout: DEFAULT_EXERCISES.map(e=>({...e})),
  note:'',
  weight:null,
  smoke:0,
  eva:0,
  evaTime:0,
  validated:false,
};

let dailyLog = LS.get('ft:dailyLog', {});
let pendingSchema = null;
let currentMealCat = null;
let pendingDeleteIdx = null;
let editMealIdx = null;

// ═══════════════════════════════════════════════════════════════════════════
//  SAVE
// ═══════════════════════════════════════════════════════════════════════════
function saveData(autoSave=true) {
  const noteEl = document.getElementById('workout-note');
  if(noteEl) todayData.note = noteEl.value;

  // Écriture sync localStorage + async IndexedDB
  LS.set('ft:today:'+todayKey(), todayData);

  const totalCal = calcTotalCal();
  const doneCount = todayData.workout.filter(e=>e.done).length;
  dailyLog[todayKey()] = {
    calories: totalCal,
    weight: todayData.weight,
    workoutDone: doneCount,
    workoutTotal: todayData.workout.length,
    smoke: todayData.smoke,
    eva: todayData.eva,
    evaTime: todayData.evaTime||0,
    validated: todayData.validated,
    workoutDetail: todayData.workout.map(e=>({
      name: e.name, sets: e.sets, reps: e.reps,
      weight: e.weight, done: e.done, category: e.category||null,
    })),
  };
  LS.set('ft:dailyLog', dailyLog);
  LS.set('ft:settings', settings);
  LS.set('ft:sportCategories', sportCategories);

  if(autoSave){
    const dot = document.getElementById('saving-dot');
    if(dot){dot.style.display='inline-block';setTimeout(()=>dot.style.display='none',1200);}
  }
  updateAllUI();
}

// ── Export JSON ──
function exportData(){
  const data = {
    version: 2,
    exportDate: new Date().toISOString(),
    settings,
    sportCategories,
    todayData,
    dailyLog,
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], {type:'application/json'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'feedtrack-backup-'+todayKey()+'.json';
  a.click();
  URL.revokeObjectURL(url);
  showToast('✅ Sauvegarde exportée !');
}

// ── Import JSON ──
function importData(){
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json';
  input.onchange = async e => {
    const file = e.target.files[0];
    if(!file) return;
    try{
      const text = await file.text();
      const data = JSON.parse(text);
      if(!data.dailyLog) throw new Error('Format invalide');
      if(data.settings){ Object.assign(settings, data.settings); LS.set('ft:settings', settings); }
      if(data.sportCategories){ sportCategories = data.sportCategories; LS.set('ft:sportCategories', sportCategories); }
      if(data.dailyLog){ Object.assign(dailyLog, data.dailyLog); LS.set('ft:dailyLog', dailyLog); }
      if(data.todayData){ Object.assign(todayData, data.todayData); LS.set('ft:today:'+todayKey(), todayData); }
      showToast('✅ Données restaurées !');
      setTimeout(()=>window.location.reload(), 1000);
    }catch(err){
      showToast('❌ Fichier invalide');
    }
  };
  input.click();
}

// ── Rappel export automatique (1x/semaine) ──
function checkExportReminder(){
  const lastReminder = LS.get('ft:lastExportReminder', null);
  const now = Date.now();
  const WEEK = 7 * 24 * 60 * 60 * 1000;
  if(!lastReminder || (now - lastReminder) > WEEK){
    // Afficher un toast avec bouton export après 5s
    setTimeout(()=>{
      const toast = document.createElement('div');
      toast.style.cssText='position:fixed;bottom:90px;left:50%;transform:translateX(-50%);background:var(--card);border:1px solid var(--border);border-radius:16px;padding:12px 16px;display:flex;align-items:center;gap:12px;z-index:9999;box-shadow:0 8px 32px rgba(0,0,0,0.2);max-width:320px;width:90%';
      toast.innerHTML=`
        <span style="font-size:22px">💾</span>
        <div style="flex:1">
          <div style="font-size:13px;font-weight:700;color:var(--text)">Sauvegarde hebdo</div>
          <div style="font-size:11px;color:var(--text3)">Exporte tes données pour les protéger</div>
        </div>
        <button onclick="exportData();this.closest('div[style]').remove();LS.set('ft:lastExportReminder',Date.now());" style="background:var(--accent);color:#fff;border:none;border-radius:10px;padding:6px 12px;font-size:12px;font-weight:700;cursor:pointer">Exporter</button>
        <button onclick="this.closest('div[style]').remove();LS.set('ft:lastExportReminder',Date.now());" style="background:none;border:none;font-size:18px;cursor:pointer;color:var(--text3)">×</button>
      `;
      document.body.appendChild(toast);
      setTimeout(()=>toast.remove(), 12000);
    }, 5000);
  }
}

// ── Modifier un jour passé ──
function openEditDay(){
  const modal = document.getElementById('modal-edit-day');
  if(!modal) return;

  const sel = document.getElementById('edit-day-select');
  const logs = Object.keys(dailyLog).sort((a,b)=>b.localeCompare(a));
  sel.innerHTML = '<option value="">— Choisir un jour —</option>' +
    logs.map(d=>`<option value="${d}">${dayLabel(d)} (${d})</option>`).join('');

  document.getElementById('edit-day-fields').style.display='none';
  document.getElementById('edit-day-empty').style.display='none';
  document.getElementById('edit-day-smoke-row').style.display=settings.smokeEnabled?'':'none';
  openModal('modal-edit-day');
}

function loadDayForEdit(){
  const d = document.getElementById('edit-day-select').value;
  const fieldsEl = document.getElementById('edit-day-fields');
  const emptyEl = document.getElementById('edit-day-empty');
  if(!d){ fieldsEl.style.display='none'; emptyEl.style.display='none'; return; }

  const entry = dailyLog[d];
  if(!entry){ fieldsEl.style.display='none'; emptyEl.style.display='block'; return; }

  document.getElementById('edit-day-cal').value = entry.calories||0;
  document.getElementById('edit-day-weight').value = entry.weight||'';
  document.getElementById('edit-day-workout').value = entry.workoutDone||0;
  document.getElementById('edit-day-eva').value = entry.eva||0;
  document.getElementById('edit-day-smoke').value = entry.smoke||0;
  fieldsEl.style.display='block';
  emptyEl.style.display='none';
}

function saveDayEdit(){
  const d = document.getElementById('edit-day-select').value;
  if(!d) return;

  dailyLog[d] = {
    ...dailyLog[d],
    calories: parseFloat(document.getElementById('edit-day-cal').value)||0,
    weight: parseFloat(document.getElementById('edit-day-weight').value)||null,
    workoutDone: parseInt(document.getElementById('edit-day-workout').value)||0,
    eva: parseInt(document.getElementById('edit-day-eva').value)||0,
    smoke: parseInt(document.getElementById('edit-day-smoke').value)||0,
  };
  LS.set('ft:dailyLog', dailyLog);
  closeModal('modal-edit-day');
  showToast('✅ Jour mis à jour !');
  updateAllUI();
}

function calcTotalCal(){
  return Object.values(todayData.meals).flat().reduce((s,m)=>s+m.calories*(m.qty||1),0);
}
function calcGoal(){ return settings.goal || 2200; }

// ═══════════════════════════════════════════════════════════════════════════
//  NAVIGATION
// ═══════════════════════════════════════════════════════════════════════════
let currentPage = 'home';
function navigate(pageId){
  if(pageId===currentPage) return;
  const oldPage = document.getElementById('page-'+currentPage);
  const newPage = document.getElementById('page-'+pageId);
  if(!newPage) return;
  oldPage.classList.remove('active');
  oldPage.classList.add('out');
  setTimeout(()=>{ oldPage.classList.remove('out'); },220);
  currentPage = pageId;
  newPage.classList.add('active');
  document.querySelectorAll('.nav-btn').forEach(b=>{
    b.classList.toggle('active', b.dataset.page===pageId);
  });
  document.getElementById('content').scrollTop = 0;
  refreshPage(pageId);
}

function refreshPage(p){
  if(p==='home')     updateHome();
  else if(p==='meals')   updateMeals();
  else if(p==='workout') updateWorkout();
  else if(p==='stats')   updateStats();
  else if(p==='history') updateHistory();
  else if(p==='eva')     updateEva();
  else if(p==='smoke')   updateSmoke();
  else if(p==='settings') loadSettings();
}

function updateAllUI(){ refreshPage(currentPage); }

// ═══════════════════════════════════════════════════════════════════════════
//  HOME
// ═══════════════════════════════════════════════════════════════════════════
function updateHome(){
  const total = calcTotalCal();
  const goal = calcGoal();
  const exceeded = total > goal;
  const progress = Math.min(total/goal, 1);
  const gaugeColor = exceeded ? 'var(--red)' : 'var(--green)';

  document.getElementById('home-cal-num').textContent = total.toLocaleString('fr-FR');
  document.getElementById('home-cal-num').style.color = gaugeColor;
  document.getElementById('home-cal-bar').style.width = (progress*100)+'%';
  document.getElementById('home-cal-bar').style.background = gaugeColor;
  document.getElementById('home-cal-card').style.borderColor = exceeded ? '#FFD6D6' : '#C8EDD9';

  if(exceeded){
    const over = total - goal;
    document.getElementById('home-remain-num').textContent = '+'+over.toLocaleString('fr-FR');
    document.getElementById('home-remain-num').style.color = 'var(--red)';
    document.getElementById('home-remain-label').textContent = 'kcal dépassées ⚠️';
    document.getElementById('home-status-text').textContent = '🔴 Objectif dépassé';
    document.getElementById('home-status-text').style.color = 'var(--red)';
  } else {
    document.getElementById('home-remain-num').textContent = (goal-total).toLocaleString('fr-FR');
    document.getElementById('home-remain-num').style.color = 'var(--text)';
    document.getElementById('home-remain-label').textContent = 'kcal restantes';
    document.getElementById('home-status-text').textContent = '🟢 Dans l\'objectif';
    document.getElementById('home-status-text').style.color = 'var(--green)';
  }
  document.getElementById('home-goal-label').textContent = '/ '+goal.toLocaleString('fr-FR')+' kcal';

  const mealCount = Object.values(todayData.meals).flat().length;
  const done = todayData.workout.filter(e=>e.done).length;
  document.getElementById('pill-meals').textContent = mealCount;
  document.getElementById('pill-sport').textContent = done+'/'+todayData.workout.length;
  document.getElementById('pill-weight').textContent = todayData.weight ? todayData.weight+'kg' : '—';

  const smokePill = document.getElementById('pill-smoke-wrap');
  if(settings.smokeEnabled){
    smokePill.style.display='';
    document.getElementById('pill-smoke').textContent = todayData.smoke;
  } else { smokePill.style.display='none'; }

  const banner = document.getElementById('validated-banner');
  const vBtn = document.getElementById('validate-btn');
  if(todayData.validated){
    banner.style.display='flex';
    vBtn.textContent='✅ Journée validée';
    vBtn.classList.add('saved');
  } else {
    banner.style.display='none';
    vBtn.textContent='✅ Valider & Sauvegarder la journée';
    vBtn.classList.remove('saved');
  }

  const name = settings.name || 'toi';
  const h = new Date().getHours();
  const greet = h<12?'Bonjour':h<18?'Bon après-midi':'Bonsoir';
  document.getElementById('greeting-text').textContent = greet+' 👋';
  document.getElementById('greeting-name').textContent = name;
  document.getElementById('quick-smoke').style.display = settings.smokeEnabled ? '' : 'none';
}

// ═══════════════════════════════════════════════════════════════════════════
//  MEALS
// ═══════════════════════════════════════════════════════════════════════════
function updateMeals(){
  const total = calcTotalCal();
  const goal = calcGoal();
  const exceeded = total > goal;
  const gaugeColor = exceeded?'var(--red)':'var(--green)';
  const progress = Math.min(total/goal,1);

  document.getElementById('meals-total-num').innerHTML = total.toLocaleString('fr-FR')+' <span style="font-size:12px;color:var(--text3);font-weight:400">kcal</span>';
  document.getElementById('meals-total-num').style.color = gaugeColor;
  document.getElementById('meals-cal-bar').style.width=(progress*100)+'%';
  document.getElementById('meals-cal-bar').style.background=gaugeColor;
  document.getElementById('meals-status').style.color=gaugeColor;
  document.getElementById('meals-status').textContent = exceeded
    ? '⚠️ +'+(total-goal)+' kcal dépassées'
    : '✅ '+(goal-total)+' kcal restantes';
  document.getElementById('meals-total-card').style.borderColor=exceeded?'#FFD6D6':'#C8EDD9';

  const cats = {breakfast:'Petit-déjeuner',lunch:'Déjeuner',dinner:'Dîner',snacks:'Collations'};
  const icons = {breakfast:'☀️',lunch:'🌿',dinner:'🌙',snacks:'🍎'};
  const container = document.getElementById('meal-categories');
  container.innerHTML='';

  Object.entries(cats).forEach(([cat,label])=>{
    const items = todayData.meals[cat]||[];
    const catTotal = items.reduce((s,m)=>s+m.calories*(m.qty||1),0);
    const sec = document.createElement('div');
    sec.className='meal-section';
    sec.innerHTML=`
      <div class="meal-header">
        <span class="meal-icon-em">${icons[cat]}</span>
        <span class="meal-title">${label}</span>
        ${catTotal>0?`<span class="meal-total">${catTotal} kcal</span>`:''}
        <button class="btn-icon" onclick="openAddMeal('${cat}')">+</button>
      </div>
      ${items.length===0?`<div class="empty-state-sm">Aucun aliment</div>`:''}
      ${items.map((item,i)=>`
        <div class="meal-item">
          <div style="flex:1;min-width:0">
            <div class="meal-name">${item.name}</div>
            <div class="meal-detail">${item.qty>1?'×'+item.qty+'  ·  ':''}${item.calories*(item.qty||1)} kcal</div>
          </div>
          <div style="display:flex;align-items:center;gap:6px;flex-shrink:0">
            <button style="background:var(--card2);border:none;border-radius:8px;padding:5px 8px;font-size:13px;cursor:pointer" onclick="openEditMeal('${cat}',${i})">✏️</button>
            <button class="btn-remove" onclick="removeMeal('${cat}',${i})">×</button>
          </div>
        </div>
      `).join('')}
    `;
    container.appendChild(sec);
  });
}

// ═══════════════════════════════════════════════════════════════════════════
//  WORKOUT avec catégories
// ═══════════════════════════════════════════════════════════════════════════
function updateWorkout(){
  const done = todayData.workout.filter(e=>e.done).length;
  const total = todayData.workout.length;
  const progress = total ? (done/total)*100 : 0;
  document.getElementById('workout-progress-text').textContent=done+'/'+total;
  document.getElementById('workout-bar').style.width=progress+'%';
  document.getElementById('workout-note').value=todayData.note||'';

  const list = document.getElementById('exercise-list');
  list.innerHTML='';

  // Group by category
  const grouped = {};
  const uncategorized = [];
  todayData.workout.forEach((ex,i)=>{
    const cat = sportCategories.find(c=>c.id===ex.category);
    if(cat){
      if(!grouped[cat.id]) grouped[cat.id]=[];
      grouped[cat.id].push({ex,i});
    } else {
      uncategorized.push({ex,i});
    }
  });

  sportCategories.forEach(cat=>{
    const items = grouped[cat.id];
    if(!items || items.length===0) return;
    const section = document.createElement('div');
    const doneInCat = items.filter(({ex})=>ex.done).length;
    section.innerHTML=`<div class="sport-cat-header"><span class="sport-cat-emoji">${cat.emoji}</span><span class="sport-cat-name">${cat.label}</span><span class="sport-cat-count">${doneInCat}/${items.length}</span></div>`;
    items.forEach(({ex,i})=> section.appendChild(buildExCard(ex,i)));
    list.appendChild(section);
  });

  if(uncategorized.length>0){
    const section = document.createElement('div');
    section.innerHTML=`<div class="sport-cat-header"><span class="sport-cat-emoji">⚡</span><span class="sport-cat-name">Autres</span></div>`;
    uncategorized.forEach(({ex,i})=> section.appendChild(buildExCard(ex,i)));
    list.appendChild(section);
  }
}

function buildExCard(ex, i){
  const card = document.createElement('div');
  card.className='ex-card'+(ex.done?' done':'');
  card.innerHTML=`
    <button class="check-circle${ex.done?' done':''}" onclick="toggleExercise(${i})">${ex.done?'✓':''}</button>
    <div class="ex-info">
      <div class="ex-name${ex.done?' done':''}">${ex.name}</div>
      <div class="ex-details">${ex.sets} séries · ${ex.reps} reps${ex.weight>0?' · '+ex.weight+' kg':''}</div>
    </div>
    ${ex.schema?`<button class="ex-schema-btn" onclick="viewSchema(${i})">🖼️</button>`:''}
    <button class="btn-remove" onclick="confirmDeleteExercise(${i})">×</button>
  `;
  return card;
}

// ═══════════════════════════════════════════════════════════════════════════
//  STATS
// ═══════════════════════════════════════════════════════════════════════════
function updateStats(){
  const logs = Object.entries(dailyLog).sort((a,b)=>a[0].localeCompare(b[0]));
  const goal = calcGoal();

  const okDays = logs.filter(([,d])=>(d.calories||0)<=goal).length;
  const avgCal = logs.length ? Math.round(logs.reduce((s,[,d])=>s+(d.calories||0),0)/logs.length) : 0;
  document.getElementById('stats-cal-pills').innerHTML=`
    <div class="pill"><div class="pill-val">${logs.length}</div><div class="pill-label">Jours loggés</div></div>
    <div class="pill"><div class="pill-val">${okDays}</div><div class="pill-label">Jours OK</div></div>
    <div class="pill"><div class="pill-val">${avgCal}</div><div class="pill-label">Moy. kcal</div></div>
  `;

  setChart('cal-chart-container', renderLineChart(
    logs.map(([d,v])=>({label:dayLabel(d).slice(0,5), value:v.calories||0, over:(v.calories||0)>goal})),
    {goal, green:'var(--green)', red:'var(--red)', unit:'kcal', min:1000, max:3000}
  ));

  document.getElementById('stats-cal-list').innerHTML = logs.slice(-5).reverse().map(([d,v])=>`
    <div class="meal-item" style="padding:10px 0">
      <span style="font-size:13px;color:var(--text2)">${dayLabel(d)}</span>
      <div style="display:flex;align-items:center;gap:10px">
        <div class="mini-bar-wrap"><div class="mini-bar-fill" style="width:${Math.min(((v.calories||0)/goal)*100,100)}%;background:${(v.calories||0)>goal?'var(--red)':'var(--green)'}"></div></div>
        <span style="font-size:13px;font-weight:700;color:${(v.calories||0)>goal?'var(--red)':'var(--green)'};min-width:32px;text-align:right">${v.calories||0}</span>
      </div>
    </div>
  `).join('');

  const wData = logs.filter(([,d])=>d.weight).map(([d,v])=>({label:dayLabel(d).slice(0,5),value:v.weight}));
  const cur = todayData.weight;
  document.getElementById('stats-w-pills').innerHTML=`
    <div class="pill"><div class="pill-val">${cur?cur+' kg':'—'}</div><div class="pill-label">Actuel</div></div>
    <div class="pill"><div class="pill-val">${wData.length}</div><div class="pill-label">Entrées</div></div>
    <div class="pill"><div class="pill-val">${wData.length?Math.min(...wData.map(x=>x.value))+' kg':'—'}</div><div class="pill-label">Min</div></div>
  `;
  setChart('weight-chart-container', wData.length>=2
    ? renderLineChart(wData, {green:'var(--accent)',unit:'kg'})
    : '<div style="text-align:center;color:var(--text3);font-size:13px;padding:20px 0">Enregistrez votre poids chaque jour</div>');

  document.getElementById('stats-w-list').innerHTML = logs.filter(([,d])=>d.weight).slice(-30).reverse().map(([d,v])=>`
    <div class="meal-item" style="padding:10px 0">
      <span style="font-size:13px;color:var(--text2)">${dayLabel(d)}</span>
      <span style="font-size:14px;font-weight:700;color:var(--accent)">${v.weight} kg</span>
    </div>
  `).join('');
}

// ═══════════════════════════════════════════════════════════════════════════
//  HISTORIQUE avec menu dépliant exercices
// ═══════════════════════════════════════════════════════════════════════════
function updateStatsSmoke(){
  if(!settings.smokeEnabled) return;
  const logs = Object.entries(dailyLog).filter(([d])=>d>=APP_START_DATE).sort((a,b)=>a[0].localeCompare(b[0])).slice(-60);
  const smokeDays = logs.filter(([,v])=>(v.smoke||0)>0);
  const cleanDays = logs.filter(([,v])=>(v.smoke||0)===0);
  const avgSmoke = smokeDays.length ? Math.round(smokeDays.reduce((s,[,v])=>s+(v.smoke||0),0)/smokeDays.length) : 0;
  const maxSmoke = logs.length ? Math.max(...logs.map(([,v])=>v.smoke||0)) : 0;

  const pillsEl = document.getElementById('stats-smoke-pills');
  if(pillsEl) pillsEl.innerHTML = `
    <div class="pill"><div class="pill-val" style="color:var(--green)">${cleanDays.length}</div><div class="pill-label">Jours sans 🚭</div></div>
    <div class="pill"><div class="pill-val" style="color:var(--orange)">${smokeDays.length}</div><div class="pill-label">Jours fumés</div></div>
    <div class="pill"><div class="pill-val">${avgSmoke}</div><div class="pill-label">Moy./jour</div></div>
    <div class="pill"><div class="pill-val">${maxSmoke}</div><div class="pill-label">Max</div></div>
  `;

  const chartEl = document.getElementById('stats-smoke-chart');
  if(chartEl) chartEl.innerHTML = logs.length
    ? renderBarChartColored(logs.map(([d,v])=>({
        label:dayLabel(d).slice(0,5),
        value:v.smoke||0,
        color:(v.smoke||0)===0?'var(--green)':'var(--orange)'
      })))
    : '<div style="text-align:center;color:var(--text3);font-size:13px;padding:20px 0">Pas encore de données</div>';

  const listEl = document.getElementById('stats-smoke-list');
  if(listEl) listEl.innerHTML = logs.filter(([d])=>d>=APP_START_DATE).slice(-30).reverse().map(([d,v])=>`
    <div class="meal-item" style="padding:10px 0">
      <span style="font-size:13px;color:var(--text2)">${dayLabel(d)}</span>
      <div style="display:flex;align-items:center;gap:10px">
        <div class="mini-bar-wrap"><div class="mini-bar-fill" style="width:${Math.min(((v.smoke||0)/20)*100,100)}%;background:${(v.smoke||0)===0?'var(--green)':'var(--orange)'}"></div></div>
        <span style="font-size:13px;font-weight:700;color:${(v.smoke||0)===0?'var(--green)':(v.smoke||0)<=5?'var(--orange)':'var(--red)'}">${(v.smoke||0)===0?'0 🚭':(v.smoke||0)+' 🚬'}</span>
      </div>
    </div>
  `).join('') || '<div class="empty-state-sm">Pas encore de données</div>';
}


function updateHistory(){
  const logs = Object.entries(dailyLog).filter(([d])=>d>=APP_START_DATE).sort((a,b)=>b[0].localeCompare(a[0]));
  const goal = calcGoal();

  if(!logs.length){
    document.getElementById('history-weekly').innerHTML='<div class="empty-state"><div class="empty-state-icon">📅</div>Aucun historique.<br/>Validez votre première journée !</div>';
    document.getElementById('history-daily').innerHTML='<div class="empty-state"><div class="empty-state-icon">📋</div>Aucune donnée.</div>';
    return;
  }

  // Weekly tab (semaine lun → dim)
  const weeks = {};
  logs.forEach(([date,data])=>{
    const wk = getMondayOf(date);
    const mon = new Date(wk+'T12:00:00');
    if(!weeks[wk]) weeks[wk]={label:getWeekLabel(mon), days:[]};
    weeks[wk].days.push({date,data});
  });

  document.getElementById('history-weekly').innerHTML = Object.entries(weeks).map(([wk,{label,days}])=>{
    const avgCal = Math.round(days.reduce((s,{data:d})=>s+(d.calories||0),0)/days.length);
    const okDays = days.filter(({data:d})=>(d.calories||0)<=goal).length;
    return `
      <div class="week-card">
        <div class="week-title">${label}</div>
        <div class="pills-row" style="margin-bottom:12px">
          <div class="pill" style="padding:10px 6px"><div class="pill-val" style="font-size:13px">${days.length}j</div><div class="pill-label">Jours</div></div>
          <div class="pill" style="padding:10px 6px"><div class="pill-val" style="font-size:13px">${avgCal}</div><div class="pill-label">Moy. kcal</div></div>
          <div class="pill" style="padding:10px 6px"><div class="pill-val" style="font-size:13px">${okDays}/${days.length}</div><div class="pill-label">Jours OK</div></div>
        </div>
        ${days.map(({date,data:d})=>`
          <div class="day-row">
            <span class="day-label">${dayLabel(date)}</span>
            <div style="display:flex;align-items:center;gap:8px">
              ${d.weight?`<span style="font-size:11px;color:var(--accent);font-weight:600">${d.weight}kg</span>`:''}
              ${d.eva?`<span style="font-size:11px;color:var(--accent);font-weight:600">🎯${d.eva}</span>`:''}
              ${settings.smokeEnabled&&d.smoke?`<span style="font-size:11px;color:var(--orange);font-weight:600">🚬${d.smoke}</span>`:''}
              <div class="mini-bar-wrap"><div class="mini-bar-fill" style="width:${Math.min(((d.calories||0)/goal)*100,100)}%;background:${(d.calories||0)>goal?'var(--red)':'var(--green)'}"></div></div>
              <span style="font-size:12px;font-weight:700;color:${(d.calories||0)>goal?'var(--red)':'var(--green)'};min-width:30px;text-align:right">${d.calories||0}</span>
              ${d.validated?'<span style="font-size:11px">✅</span>':''}
            </div>
          </div>
        `).join('')}
      </div>
    `;
  }).join('');

  // Daily tab with collapsible exercise detail
  document.getElementById('history-daily').innerHTML = logs.map(([date,d])=>{
    const safeDate = date.replace(/-/g,'');
    const workoutDetail = d.workoutDetail || [];
    const doneExos = workoutDetail.filter(e=>e.done);
    return `
    <div class="week-card">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
        <div class="week-title" style="margin:0">${dayLabel(date)} ${d.validated?'✅':''}</div>
        <span style="font-size:13px;font-weight:700;color:${(d.calories||0)>goal?'var(--red)':'var(--green)'}">${d.calories||0} kcal</span>
      </div>
      <div class="pills-row" style="margin:0 0 10px">
        <div class="pill" style="padding:8px 6px"><div class="pill-val" style="font-size:12px">${d.weight?d.weight+' kg':'—'}</div><div class="pill-label">Poids</div></div>
        <div class="pill" style="padding:8px 6px"><div class="pill-val" style="font-size:12px">${d.workoutDone!=null?d.workoutDone+'/'+d.workoutTotal:'—'}</div><div class="pill-label">Sport</div></div>
        ${settings.evaEnabled?`<div class="pill" style="padding:8px 6px"><div class="pill-val" style="font-size:12px">${d.eva||0}</div><div class="pill-label">EVA</div></div>`:''}
        ${settings.smokeEnabled?`<div class="pill" style="padding:8px 6px"><div class="pill-val" style="font-size:12px">${d.smoke||0}🚬</div><div class="pill-label">Clopes</div></div>`:''}
      </div>
      ${workoutDetail.length>0?`
        <button class="history-exo-toggle" onclick="toggleHistoryExo('${safeDate}')">
          <span>💪 ${doneExos.length} exercice${doneExos.length!==1?'s':''} réalisé${doneExos.length!==1?'s':''}</span>
          <span id="arrow-${safeDate}">▼</span>
        </button>
        <div class="history-exo-detail" id="exodetail-${safeDate}" style="display:none">
          ${workoutDetail.map(e=>`
            <div class="history-exo-item${e.done?' done':' skipped'}">
              <span class="history-exo-status">${e.done?'✓':'○'}</span>
              <div style="flex:1">
                <div style="font-size:13px;font-weight:600;color:var(--text)">${e.name}</div>
                <div style="font-size:11px;color:var(--text3)">${e.sets} séries · ${e.reps} reps${e.weight>0?' · '+e.weight+' kg':''}</div>
              </div>
            </div>
          `).join('')}
        </div>
      `:''}
    </div>`;
  }).join('');
}

function toggleHistoryExo(safeDate){
  const detail = document.getElementById('exodetail-'+safeDate);
  const arrow = document.getElementById('arrow-'+safeDate);
  if(!detail) return;
  const open = detail.style.display!=='none';
  detail.style.display = open?'none':'block';
  if(arrow) arrow.textContent = open?'▼':'▲';
}

// ═══════════════════════════════════════════════════════════════════════════
//  EVA
// ═══════════════════════════════════════════════════════════════════════════
function toggleEvaWeek(){
  const detail = document.getElementById('eva-week-detail');
  const arrow = document.getElementById('eva-week-arrow');
  if(!detail) return;
  const open = detail.style.display !== 'none';
  detail.style.display = open ? 'none' : 'block';
  if(arrow) arrow.textContent = open ? '▼' : '▲';
}

function updateEva(){
  const count = todayData.eva||0;
  document.getElementById('eva-counter').textContent = count;
  document.getElementById('eva-today-count').textContent = count;

  // Semaine courante
  const weekEntries = Object.entries(dailyLog).filter(([d])=>isThisWeek(d));
  const weekTotal = weekEntries.reduce((s,[,v])=>s+(v.eva||0),0) + count;

  const weekTotalEl = document.getElementById('eva-week-total');
  if(weekTotalEl) weekTotalEl.textContent = weekTotal+' session'+(weekTotal!==1?'s':'');

  // Dots semaine
  const dots = document.getElementById('eva-week-dots');
  if(dots) dots.innerHTML = Array.from({length:Math.max(weekTotal,1)}).map((_,i)=>`
    <span style="font-size:20px">${i<weekTotal?'🎯':'⬜'}</span>
  `).join('');

  // Détail jours de la semaine
  const weekDaysEl = document.getElementById('eva-week-days');
  if(weekDaysEl){
    // Construire les 7 jours de la semaine courante
    const today = new Date();
    const monday = new Date(today);
    monday.setDate(today.getDate()-((today.getDay()+6)%7));
    monday.setHours(0,0,0,0);
    const days = [];
    for(let i=0;i<7;i++){
      const d = new Date(monday);
      d.setDate(monday.getDate()+i);
      const key = d.toISOString().slice(0,10);
      const isToday = key === currentDay;
      const logEntry = isToday ? {eva:count} : (dailyLog[key]||{});
      days.push({key, label: d.toLocaleDateString('fr-FR',{weekday:'short',day:'numeric'}), data: logEntry, isToday});
    }
    weekDaysEl.innerHTML = days.map(({key,label,data,isToday})=>`
      <div class="day-row">
        <span class="day-label" style="${isToday?'font-weight:700;color:var(--text)':''}">${label}${isToday?' (auj.)':''}</span>
        <span style="font-size:13px;font-weight:700;color:${(data.eva||0)>0?'var(--accent)':'var(--text3)'}">
          ${(data.eva||0)>0 ? (data.eva||0)+' 🎯' : '—'}
        </span>
      </div>
    `).join('');
  }

  // Historique 7 jours
  const logs = Object.entries(dailyLog).filter(([d])=>d>=APP_START_DATE).sort((a,b)=>b[0].localeCompare(a[0]));
  document.getElementById('eva-history-list').innerHTML = logs.length
    ? logs.map(([d,v])=>`
      <div class="meal-item" style="padding:10px 0">
        <span style="font-size:13px;color:var(--text2)">${dayLabel(d)}</span>
        <span style="font-size:14px;font-weight:700;color:var(--accent)">${v.eva||0} session${(v.eva||0)!==1?'s':''}</span>
      </div>
    `).join('')
    : '<div class="empty-state-sm">Pas encore de données</div>';

  // Graphique 14 jours
  const chartLogs = Object.entries(dailyLog).filter(([d])=>d>=APP_START_DATE).sort((a,b)=>a[0].localeCompare(b[0])).slice(-60);
  const allChartData = [...chartLogs];
  if(!allChartData.find(([d])=>d===currentDay) && count>0) {
    allChartData.push([currentDay, {eva:count}]);
  } else {
    allChartData.forEach(entry=>{ if(entry[0]===currentDay) entry[1]={...entry[1],eva:count}; });
  }
  setChart('eva-chart-container', allChartData.length >= 1
    ? renderBarChart(allChartData.map(([d,v])=>({label:dayLabel(d).slice(0,5), value:v.eva||0})), {color:'var(--accent)'})
    : '<div style="text-align:center;color:var(--text3);font-size:13px;padding:20px 0">Pas encore de données</div>');
}


function updateSmoke(){
  const count = todayData.smoke||0;
  document.getElementById('smoke-counter').textContent=count;
  const msg = count===0?'Bonne journée sans tabac 💚':count<=5?'Continue, tu peux réduire 💪':count<=10?'Attention, essaie de ralentir 🟡':'C\'est beaucoup aujourd\'hui 🔴';
  document.getElementById('smoke-message').textContent=msg;
  document.getElementById('smoke-message').style.color=count===0?'var(--green)':count<=5?'var(--text3)':count<=10?'var(--orange)':'var(--red)';

  const chartLogs = Object.entries(dailyLog).filter(([d])=>d>=APP_START_DATE).sort((a,b)=>a[0].localeCompare(b[0]));
  const todayStr = todayKey();
  const allChartData = [...chartLogs];
  if(!allChartData.find(([d])=>d===todayStr)) {
    allChartData.push([todayStr, {smoke:count}]);
  } else {
    allChartData.forEach(entry=>{ if(entry[0]===todayStr) entry[1]={...entry[1],smoke:count}; });
  }

  const smokeDays = allChartData.filter(([,v])=>(v.smoke||0)>0);
  const cleanDays = allChartData.filter(([,v])=>(v.smoke||0)===0);
  const avgSmoke = smokeDays.length ? Math.round(smokeDays.reduce((s,[,v])=>s+(v.smoke||0),0)/smokeDays.length) : 0;
  const pillsEl = document.getElementById('smoke-pills');
  if(pillsEl) pillsEl.innerHTML = `
    <div class="pill"><div class="pill-val" style="color:var(--green)">${cleanDays.length}</div><div class="pill-label">Jours sans 🚭</div></div>
    <div class="pill"><div class="pill-val" style="color:var(--orange)">${smokeDays.length}</div><div class="pill-label">Jours fumés</div></div>
    <div class="pill"><div class="pill-val">${avgSmoke}</div><div class="pill-label">Moy. / jour</div></div>
  `;

  setChart('smoke-chart-container', allChartData.length >= 1
    ? renderBarChartColored(allChartData.map(([d,v])=>({label:dayLabel(d).slice(0,5),value:v.smoke||0,color:(v.smoke||0)===0?'var(--green)':'var(--orange)'})))
    : '<div style="text-align:center;color:var(--text3);font-size:13px;padding:20px 0">Pas encore de données</div>');

  const logs7 = Object.entries(dailyLog).sort((a,b)=>b[0].localeCompare(a[0]));
  document.getElementById('smoke-history-list').innerHTML = logs7.length
    ? logs7.map(([d,v])=>`
      <div class="meal-item" style="padding:10px 0">
        <span style="font-size:13px;color:var(--text2)">${dayLabel(d)}</span>
        <div style="display:flex;align-items:center;gap:10px">
          <div class="mini-bar-wrap" style="width:60px"><div class="mini-bar-fill" style="width:${Math.min(((v.smoke||0)/20)*100,100)}%;background:${(v.smoke||0)===0?'var(--green)':'var(--orange)'}"></div></div>
          <span style="font-size:14px;font-weight:700;color:${(v.smoke||0)===0?'var(--green)':(v.smoke||0)<=5?'var(--orange)':'var(--red)'}">${(v.smoke||0)===0?'0 🚭':v.smoke+' 🚬'}</span>
        </div>
      </div>
    `).join('')
    : '<div class="empty-state-sm">Pas encore de données — commencez à tracker !</div>';
}

// ═══════════════════════════════════════════════════════════════════════════
//  ACTIONS
// ═══════════════════════════════════════════════════════════════════════════
function validateDay(){
  todayData.validated = true;
  saveData();
  showToast('✅ Journée validée et sauvegardée !');
  updateHome();
}

function openAddMeal(cat){
  editMealIdx = null;
  currentMealCat = cat;
  const labels={breakfast:'Petit-déjeuner',lunch:'Déjeuner',dinner:'Dîner',snacks:'Collations'};
  document.getElementById('modal-meal-title').textContent='Ajouter · '+labels[cat];
  document.getElementById('meal-name-input').value='';
  document.getElementById('meal-cal-input').value='';
  document.getElementById('meal-qty-input').value='1';
  document.getElementById('modal-meal-btn').textContent='Ajouter';
  document.getElementById('modal-meal-delete').style.display='none';
  openModal('modal-meal');
  setTimeout(()=>document.getElementById('meal-name-input').focus(),350);
}

function openEditMeal(cat, idx){
  editMealIdx = idx;
  currentMealCat = cat;
  const item = todayData.meals[cat][idx];
  const labels={breakfast:'Petit-déjeuner',lunch:'Déjeuner',dinner:'Dîner',snacks:'Collations'};
  document.getElementById('modal-meal-title').textContent='Modifier · '+labels[cat];
  document.getElementById('meal-name-input').value = item.name;
  document.getElementById('meal-cal-input').value = item.calories;
  document.getElementById('meal-qty-input').value = item.qty||1;
  document.getElementById('modal-meal-btn').textContent='Enregistrer';
  document.getElementById('modal-meal-delete').style.display='block';
  openModal('modal-meal');
  setTimeout(()=>document.getElementById('meal-name-input').focus(),350);
}

function saveMealItem(){
  const name = document.getElementById('meal-name-input').value.trim();
  const cal = parseInt(document.getElementById('meal-cal-input').value);
  const qty = parseInt(document.getElementById('meal-qty-input').value)||1;
  if(!name||!cal) return showToast('⚠️ Remplis le nom et les calories');
  if(editMealIdx !== null){
    const item = todayData.meals[currentMealCat][editMealIdx];
    item.name = name; item.calories = cal; item.qty = qty;
    saveData(); closeModal('modal-meal');
    showToast('✏️ '+name+' modifié !');
  } else {
    todayData.meals[currentMealCat].push({id:Date.now(),name,calories:cal,qty});
    saveData(); closeModal('modal-meal');
    showToast('✓ '+name+' ajouté !');
  }
  editMealIdx = null;
}

function deleteMealFromModal(){
  if(editMealIdx === null) return;
  const name = todayData.meals[currentMealCat][editMealIdx].name;
  todayData.meals[currentMealCat].splice(editMealIdx, 1);
  saveData(); closeModal('modal-meal');
  showToast('🗑 '+name+' supprimé');
  editMealIdx = null;
}

function removeMeal(cat,idx){
  todayData.meals[cat].splice(idx,1);
  saveData();
}

// ── EXERCICES ────────────────────────────────────────────────────────────
function openAddExercise(){
  const sel = document.getElementById('ex-category-select');
  if(sel){
    sel.innerHTML = sportCategories.map(c=>`<option value="${c.id}">${c.emoji} ${c.label}</option>`).join('');
  }
  document.getElementById('ex-name-input').value='';
  document.getElementById('ex-sets-input').value='3';
  document.getElementById('ex-reps-input').value='10';
  document.getElementById('ex-weight-input').value='20';
  document.getElementById('schema-preview-wrap').style.display='none';
  document.getElementById('schema-file').value='';
  pendingSchema=null;
  openModal('modal-exercise');
}

function addExercise(){
  const name = document.getElementById('ex-name-input').value.trim();
  if(!name) return showToast('⚠️ Donne un nom à l\'exercice');
  const catSel = document.getElementById('ex-category-select');
  const ex = {
    id:Date.now(),
    name,
    sets:parseInt(document.getElementById('ex-sets-input').value)||3,
    reps:parseInt(document.getElementById('ex-reps-input').value)||10,
    weight:parseInt(document.getElementById('ex-weight-input').value)||0,
    done:false,
    schema:pendingSchema||null,
    category: catSel ? catSel.value : null,
  };
  todayData.workout.push(ex);
  saveData();
  closeModal('modal-exercise');
  showToast('💪 '+name+' ajouté !');
}

// ── CONFIRMATION SUPPRESSION ─────────────────────────────────────────────
function confirmDeleteExercise(idx){
  pendingDeleteIdx = idx;
  const ex = todayData.workout[idx];
  document.getElementById('confirm-delete-name').textContent = ex.name;
  openModal('modal-confirm-delete');
}

function doDeleteExercise(){
  if(pendingDeleteIdx === null) return;
  const name = todayData.workout[pendingDeleteIdx].name;
  todayData.workout.splice(pendingDeleteIdx, 1);
  pendingDeleteIdx = null;
  saveData();
  closeModal('modal-confirm-delete');
  showToast('🗑 '+name+' supprimé');
}

function cancelDeleteExercise(){
  pendingDeleteIdx = null;
  closeModal('modal-confirm-delete');
}

function toggleExercise(idx){
  todayData.workout[idx].done = !todayData.workout[idx].done;
  saveData();
}

function viewSchema(idx){
  const ex = todayData.workout[idx];
  if(!ex.schema) return;
  document.getElementById('modal-schema-title').textContent=ex.name;
  document.getElementById('modal-schema-img').src=ex.schema;
  document.getElementById('modal-schema-desc').textContent=ex.sets+' séries · '+ex.reps+' reps · '+ex.weight+' kg';
  openModal('modal-schema');
}

function previewSchema(input){
  const file = input.files[0];
  if(!file) return;
  const reader = new FileReader();
  reader.onload = (e) => {
    pendingSchema = e.target.result;
    document.getElementById('schema-preview-img').src = e.target.result;
    document.getElementById('schema-preview-wrap').style.display='block';
  };
  reader.readAsDataURL(file);
}

function clearSchema(){
  pendingSchema=null;
  document.getElementById('schema-preview-wrap').style.display='none';
  document.getElementById('schema-file').value='';
}

function openAddWeight(){ openModal('modal-weight'); setTimeout(()=>document.getElementById('weight-input').focus(),350); }
function saveWeight(){
  const v = parseFloat(document.getElementById('weight-input').value);
  if(!v) return;
  todayData.weight = v;
  document.getElementById('weight-input').value='';
  saveData();
  closeModal('modal-weight');
  showToast('⚖️ Poids enregistré : '+v+' kg');
}

function changeEva(delta){
  todayData.eva = Math.max(0,(todayData.eva||0)+delta);
  saveData();
  const el = document.getElementById('eva-counter');
  if(el){ el.classList.add('bounce'); setTimeout(()=>el.classList.remove('bounce'),300); }
  updateEva();
}

function changeSmoke(delta){
  todayData.smoke = Math.max(0,(todayData.smoke||0)+delta);
  saveData();
  updateSmoke();
}

// ═══════════════════════════════════════════════════════════════════════════
//  GESTION DES CATÉGORIES
// ═══════════════════════════════════════════════════════════════════════════
function openManageCategories(){
  renderCategoryList();
  openModal('modal-categories');
}

function renderCategoryList(){
  const list = document.getElementById('cat-list');
  list.innerHTML = sportCategories.map((cat)=>`
    <div class="cat-row">
      <span class="cat-emoji-display">${cat.emoji}</span>
      <span class="cat-name-display">${cat.label}</span>
      <button class="btn-chip" style="font-size:11px;padding:4px 10px" onclick="startEditCat('${cat.id}')">✏️</button>
      ${sportCategories.length>1?`<button class="btn-remove" onclick="deleteCategory('${cat.id}')">×</button>`:''}
    </div>
  `).join('');
}

function startEditCat(catId){
  const cat = sportCategories.find(c=>c.id===catId);
  if(!cat) return;
  document.getElementById('edit-cat-id').value = catId;
  document.getElementById('edit-cat-emoji').value = cat.emoji;
  document.getElementById('edit-cat-label').value = cat.label;
  document.getElementById('modal-edit-cat-title').textContent = 'Modifier';
  openModal('modal-edit-cat');
}

function openAddCategory(){
  document.getElementById('edit-cat-id').value = '';
  document.getElementById('edit-cat-emoji').value = '';
  document.getElementById('edit-cat-label').value = '';
  document.getElementById('modal-edit-cat-title').textContent = 'Nouvelle catégorie';
  openModal('modal-edit-cat');
}

function saveCategory(){
  const catId = document.getElementById('edit-cat-id').value;
  const emoji = document.getElementById('edit-cat-emoji').value.trim() || '💪';
  const label = document.getElementById('edit-cat-label').value.trim();
  if(!label) return showToast('⚠️ Donne un nom à la catégorie');
  if(catId){
    const cat = sportCategories.find(c=>c.id===catId);
    if(cat){ cat.emoji=emoji; cat.label=label; }
  } else {
    sportCategories.push({id:'cat_'+Date.now(), label, emoji});
  }
  LS.set('ft:sportCategories', sportCategories);
  closeModal('modal-edit-cat');
  renderCategoryList();
  showToast('✅ Catégorie enregistrée');
}

function deleteCategory(catId){
  if(sportCategories.length<=1) return showToast('⚠️ Impossible de supprimer la dernière catégorie');
  sportCategories = sportCategories.filter(c=>c.id!==catId);
  LS.set('ft:sportCategories', sportCategories);
  renderCategoryList();
  showToast('🗑 Catégorie supprimée');
}

// ═══════════════════════════════════════════════════════════════════════════
//  SETTINGS
// ═══════════════════════════════════════════════════════════════════════════
function loadSettings(){
  document.getElementById('setting-name').value=settings.name||'';
  document.getElementById('setting-goal').value=settings.goal||2200;
  const goalDisp = document.getElementById('goal-display');
  if(goalDisp) goalDisp.textContent = (settings.goal||2200)+' kcal actuel';
  setToggle('toggle-dark', settings.darkMode);
  setToggle('toggle-smoke', settings.smokeEnabled);
  setToggle('toggle-eva', settings.evaEnabled);
  // Montrer/cacher onglet Clopes dans Suivi
  const tabSmoke = document.getElementById('tab-smoke-btn');
  if(tabSmoke) tabSmoke.style.display = settings.smokeEnabled ? '' : 'none';
}

function saveSettings(){
  settings.name = document.getElementById('setting-name').value.trim()||'Thibault';
  const newGoal = parseInt(document.getElementById('setting-goal').value)||2200;
  const goalChanged = newGoal !== settings.goal;
  settings.goal = newGoal;
  LS.set('ft:settings',settings);
  saveData(false);
  updateHome();
  if(goalChanged) showToast('🎯 Objectif mis à jour : '+newGoal+' kcal/jour');
}

function setToggle(id,on){
  const el=document.getElementById(id);
  if(el){ el.classList.toggle('on',on); }
}

function toggleDarkMode(btn){
  const goingDark = !settings.darkMode;
  settings.darkMode = goingDark;
  btn.classList.toggle('on', goingDark);
  const curtain = document.getElementById('sweep-curtain');
  const sweep = document.getElementById('theme-sweep');
  curtain.style.background = goingDark
    ? 'linear-gradient(to bottom, #0F1117 0%, #1A1D27 60%, transparent 100%)'
    : 'linear-gradient(to bottom, #F5F6FA 0%, #FFFFFF 60%, transparent 100%)';
  sweep.classList.add('sweeping');
  setTimeout(() => { document.documentElement.dataset.theme = goingDark ? 'dark' : ''; }, 260);
  setTimeout(() => { sweep.classList.remove('sweeping'); }, 700);
  LS.set('ft:settings', settings);
}

function toggleSmoke(btn){
  settings.smokeEnabled=!settings.smokeEnabled;
  btn.classList.toggle('on',settings.smokeEnabled);
  document.getElementById('quick-smoke').style.display=settings.smokeEnabled?'':'none';
  document.getElementById('pill-smoke-wrap').style.display=settings.smokeEnabled?'':'none';
  LS.set('ft:settings',settings);
}

function toggleEva(btn){
  settings.evaEnabled=!settings.evaEnabled;
  btn.classList.toggle('on',settings.evaEnabled);
  LS.set('ft:settings',settings);
}

// ═══════════════════════════════════════════════════════════════════════════
//  TABS
// ═══════════════════════════════════════════════════════════════════════════
function switchStatsTab(tab,btn){
  document.querySelectorAll('#page-stats .tab-btn').forEach(b=>b.classList.remove('active'));
  btn.classList.add('active');
  document.getElementById('stats-calories').style.display=tab==='calories'?'':'none';
  document.getElementById('stats-weight').style.display=tab==='weight'?'':'none';
  const smokeEl = document.getElementById('stats-smoke');
  if(smokeEl) smokeEl.style.display=tab==='smoke'?'':'none';
  // Masquer onglet clopes si non activé
  if(tab==='smoke') updateStatsSmoke();
}

function switchHistTab(tab,btn){
  document.querySelectorAll('#page-history .tab-btn').forEach(b=>b.classList.remove('active'));
  btn.classList.add('active');
  document.getElementById('history-weekly').style.display=tab==='weekly'?'':'none';
  document.getElementById('history-daily').style.display=tab==='daily'?'':'none';
}

// ═══════════════════════════════════════════════════════════════════════════
//  CHARTS
// ═══════════════════════════════════════════════════════════════════════════
function renderLineChart(data, opts={}){
  if(!data.length) return '<div style="text-align:center;color:rgba(255,255,255,0.3);padding:20px;font-size:12px;letter-spacing:1px">PAS ENCORE DE DONNÉES</div>';
  const W=320, H=130, PL=8, PR=8, PT=10, PB=24;
  const vals=data.map(d=>d.value);
  const minV = opts.min !== undefined ? opts.min : Math.min(...vals)*0.95;
  const maxV = opts.max !== undefined ? opts.max : Math.max(...vals)*1.05;
  const scaleX=(i)=>PL+(i/(data.length-1||1))*(W-PL-PR);
  const scaleY=(v)=>PT+(1-(v-minV)/(maxV-minV||1))*(H-PT-PB);
  const pathD = data.map((d,i)=>(i===0?'M':'L')+scaleX(i)+' '+scaleY(d.value)).join(' ');
  const areaD = pathD+' L'+scaleX(data.length-1)+' '+H+' L'+PL+' '+H+' Z';
  const goalY = opts.goal ? scaleY(opts.goal) : null;
  const uid = Math.random().toString(36).slice(2,7);
  return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:${H}px;overflow:visible">
    <defs>
      <linearGradient id="aG${uid}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#ffffff" stop-opacity="0.12"/>
        <stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
      </linearGradient>
      <filter id="glow${uid}">
        <feGaussianBlur stdDeviation="2" result="blur"/>
        <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
      </filter>
    </defs>
    <path d="${areaD}" fill="url(#aG${uid})"/>
    ${goalY?`<line x1="${PL}" y1="${goalY}" x2="${W-PR}" y2="${goalY}" stroke="rgba(255,255,255,0.25)" stroke-width="1" stroke-dasharray="4,4"/>`:''} 
    <path class="chart-line-animated" d="${pathD}" fill="none" stroke="rgba(255,255,255,0.15)" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
    <path class="chart-line-animated" d="${pathD}" fill="none" stroke="#fff" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" filter="url(#glow${uid})" style="animation-delay:0.1s"/>
    ${data.length<=14?data.map((d,i)=>`<circle cx="${scaleX(i)}" cy="${scaleY(d.value)}" r="2.5" fill="#fff" opacity="0.85"/>`).join(''):''}
    ${data.filter((_,i)=>i%(Math.ceil(data.length/5))===0||i===data.length-1).map((d)=>{const i=data.indexOf(d);return `<text x="${scaleX(i)}" y="${H-2}" text-anchor="middle" font-size="8" fill="rgba(255,255,255,0.3)" font-family="Outfit,sans-serif" letter-spacing="0.5">${d.label}</text>`;}).join('')}
  </svg>`;
}

function setChart(id, svgHtml){
  const el = document.getElementById(id);
  if(!el) return;
  el.innerHTML = svgHtml;
  // Double rAF : garantit que le navigateur a peint avant de relancer les animations
  requestAnimationFrame(()=>{
    requestAnimationFrame(()=>{
      el.querySelectorAll('.chart-bar-animated').forEach((bar, i) => {
        bar.style.animation = 'none';
        bar.getBoundingClientRect(); // force reflow
        bar.style.animation = '';
        bar.style.animationDelay = (i * 0.05) + 's';
      });
      el.querySelectorAll('.chart-line-animated').forEach(line => {
        line.style.animation = 'none';
        line.getBoundingClientRect();
        line.style.animation = '';
      });
    });
  });
}

function renderBarChart(data, opts={}){
  if(!data.length) return '';
  const W=320, H=110, PL=8, PR=8, PT=10, PB=24;
  const maxV = Math.max(...data.map(d=>d.value),1);
  const bw = Math.max(((W-PL-PR)/data.length)-4, 8);
  const uid = Math.random().toString(36).slice(2,7);
  return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:${H}px">
    <defs>
      <filter id="bglow${uid}">
        <feGaussianBlur stdDeviation="1.5" result="b"/>
        <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
      </filter>
    </defs>
    ${data.map((d,i)=>{
      const x=PL+i*((W-PL-PR)/data.length)+2;
      const bh=Math.max((d.value/maxV)*(H-PT-PB),2);
      const y=H-PB-bh;
      const delay=i*0.04;
      const alpha = d.value===0?'0.12':'0.9';
      return `
        <rect x="${x}" y="${H-PB-2}" width="${bw}" height="2" rx="1" fill="rgba(255,255,255,0.06)"/>
        <rect class="chart-bar-animated" x="${x}" y="${y}" width="${bw}" height="${bh}" rx="3"
          fill="#fff" opacity="${alpha}" style="animation-delay:${delay}s"
          ${d.value>0?`filter="url(#bglow${uid})"`:''} />
        <text x="${x+bw/2}" y="${H-2}" text-anchor="middle" font-size="8" fill="rgba(255,255,255,0.3)" font-family="Outfit,sans-serif">${d.label}</text>
        ${d.value>0?`<text x="${x+bw/2}" y="${y-4}" text-anchor="middle" font-size="8" fill="rgba(255,255,255,0.7)" font-weight="700" font-family="Outfit,sans-serif">${d.value}${opts.unit||''}</text>`:''}`;
    }).join('')}
  </svg>`;
}

function renderBarChartColored(data){
  if(!data.length) return '';
  const W=320, H=120, PL=8, PR=8, PT=14, PB=24;
  const maxV = Math.max(...data.map(d=>d.value),1);
  const bw = Math.max(((W-PL-PR)/data.length)-4, 6);
  return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:${H}px">
    ${data.map((d,i)=>{
      const x=PL+i*((W-PL-PR)/data.length)+2;
      const bh = d.value===0 ? 3 : Math.max((d.value/maxV)*(H-PT-PB),4);
      const y=H-PB-bh;
      const isClean = d.value===0;
      const col = isClean ? 'rgba(255,255,255,0.9)' : 'rgba(255,255,255,0.35)';
      const delay = i*0.04;
      return `<rect class="chart-bar-animated" x="${x}" y="${y}" width="${bw}" height="${bh}" rx="2"
          fill="${col}" style="animation-delay:${delay}s"/>
        <text x="${x+bw/2}" y="${H-4}" text-anchor="middle" font-size="7" fill="rgba(255,255,255,0.25)" font-family="Outfit,sans-serif">${d.label}</text>
        ${d.value>0?`<text x="${x+bw/2}" y="${y-3}" text-anchor="middle" font-size="8" fill="rgba(255,255,255,0.5)" font-weight="700" font-family="Outfit,sans-serif">${d.value}</text>`:`<text x="${x+bw/2}" y="${y-3}" text-anchor="middle" font-size="9" fill="rgba(255,255,255,0.9)" font-family="Outfit,sans-serif">·</text>`}`;
    }).join('')}
  </svg>`;
}

// ═══════════════════════════════════════════════════════════════════════════
//  MODALS
// ═══════════════════════════════════════════════════════════════════════════
function openModal(id){
  document.getElementById(id).classList.add('open');
}
function closeModal(id){
  const el=document.getElementById(id);
  el.querySelector('.modal-sheet').style.animation='sheetDown 0.25s ease forwards';
  el.style.opacity='0';
  el.style.transition='opacity 0.25s';
  setTimeout(()=>{
    el.classList.remove('open');
    el.style.opacity='';
    el.style.transition='';
    const sheet=el.querySelector('.modal-sheet');
    if(sheet)sheet.style.animation='';
  },260);
}
// Close on overlay click — bind after DOM ready
document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('.modal-overlay').forEach(overlay=>{
    overlay.addEventListener('click',e=>{ if(e.target===overlay) closeModal(overlay.id); });
  });
});

// ═══════════════════════════════════════════════════════════════════════════
//  TOAST
// ═══════════════════════════════════════════════════════════════════════════
let toastTimer;
function showToast(msg){
  const el=document.getElementById('toast');
  el.textContent=msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>el.classList.remove('show'),2500);
}

// ═══════════════════════════════════════════════════════════════════════════
//  HELPERS
// ═══════════════════════════════════════════════════════════════════════════
function getWeekLabel(monday){
  const dim=new Date(monday);dim.setDate(monday.getDate()+6);
  const fmt=(d)=>d.toLocaleDateString('fr-FR',{weekday:'short',day:'numeric',month:'short'});
  return fmt(monday)+' → '+fmt(dim);
}

function isThisWeek(dateStr){
  if(dateStr < APP_START_DATE) return false;
  const today=new Date();
  const monday=new Date(today);monday.setDate(today.getDate()-((today.getDay()+6)%7));
  monday.setHours(0,0,0,0);
  const d=new Date(dateStr+'T12:00:00');
  return d>=monday && d<=today;
}

// ═══════════════════════════════════════════════════════════════════════════
//  CLOCK
// ═══════════════════════════════════════════════════════════════════════════
function updateClock(){
  const now=new Date();
  document.getElementById('clock').textContent=
    String(now.getHours()).padStart(2,'0')+':'+String(now.getMinutes()).padStart(2,'0');

  // Détecter le changement de jour pendant que l'app est ouverte
  const newDay = now.toISOString().slice(0,10);
  if(newDay !== currentDay) {
    // Sauvegarder le jour en cours dans le log
    saveData(false);
    // Recharger la page pour démarrer le nouveau jour proprement
    window.location.reload();
  }
}
setInterval(updateClock,10000);
updateClock();

document.addEventListener('visibilitychange',()=>{ if(document.hidden) saveData(false); });

// ═══════════════════════════════════════════════════════════════════════════
//  INIT
// ═══════════════════════════════════════════════════════════════════════════
function init(){
  if(settings.darkMode) document.documentElement.dataset.theme='dark';
  document.getElementById('quick-smoke').style.display=settings.smokeEnabled?'':'none';
  document.getElementById('pill-smoke-wrap').style.display=settings.smokeEnabled?'':'none';
  updateHome();
  updateMeals();
  updateWorkout();
  setInterval(()=>saveData(false),30000);

  // Splash screen
  const splash = document.getElementById('splash-screen');
  if(splash){
    setTimeout(()=>{
      splash.classList.add('fade-out');
      setTimeout(()=>{ splash.style.display='none'; }, 650);
    }, 1800);
  }
}
init();

// ═══════════════════════════════════════════════════════════════════════════
//  PWA INSTALL
// ═══════════════════════════════════════════════════════════════════════════
let deferredInstallPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
  if (!localStorage.getItem('ft:installDismissed') && !window.navigator.standalone) {
    setTimeout(() => showInstallBanner(), 3000);
  }
});

function showInstallBanner() {
  if (document.getElementById('install-banner')) return;
  const banner = document.createElement('div');
  banner.id = 'install-banner';
  banner.innerHTML = `
    <span style="font-size:28px">📱</span>
    <div class="banner-text"><div class="banner-title">Installer FeedTrack</div><div class="banner-sub">Accès rapide depuis ton écran d'accueil</div></div>
    <button class="banner-install" onclick="installApp()">Installer</button>
    <button class="banner-close" onclick="dismissInstall()">×</button>
  `;
  document.body.appendChild(banner);
}

async function installApp() {
  if (!deferredInstallPrompt) return;
  deferredInstallPrompt.prompt();
  const { outcome } = await deferredInstallPrompt.userChoice;
  deferredInstallPrompt = null;
  dismissInstall();
}

function dismissInstall() {
  const banner = document.getElementById('install-banner');
  if (banner) banner.remove();
  localStorage.setItem('ft:installDismissed', '1');
}

window.addEventListener('appinstalled', () => {
  dismissInstall();
  showToast('✅ FeedTrack installé avec succès !');
});
