
// ============================================================
// TTS
// ============================================================
const TTS = {
  supported: 'speechSynthesis' in window,
  voices: [], deVoice: null, arVoice: null,
  autoPlay: true, vol: 1.0, rate: 0.85, _ready: false, _pendingSpeak: null,
  init() {
    if (!this.supported) return;
    const load = () => {
      this.voices = speechSynthesis.getVoices();
      if (!this.voices.length) return;
      this._ready = true;
      this.deVoice = this.voices.find(v=>v.lang==='de-DE'&&v.localService)||this.voices.find(v=>v.lang==='de-DE')||this.voices.find(v=>v.lang.startsWith('de'));
      this.arVoice = this.voices.find(v=>v.lang==='ar-SA'&&v.localService)||this.voices.find(v=>v.lang==='ar-SA')||this.voices.find(v=>v.lang.startsWith('ar'));
      if (this._pendingSpeak) { const {text,lang,btnEl}=this._pendingSpeak; this._pendingSpeak=null; this.speak(text,lang,btnEl); }
    };
    load();
    speechSynthesis.addEventListener('voiceschanged', load);
    let polls=0;
    const poll=setInterval(()=>{if(this._ready||polls++>20){clearInterval(poll);return;}load();},250);
  },
  speak(text, lang='de', btnEl=null) {
    if (!this.supported||!text||text==='—') return;
    if (!this._ready) { this._pendingSpeak={text,lang,btnEl}; return; }
    try{speechSynthesis.cancel();}catch(e){}
    const utt=new SpeechSynthesisUtterance(text);
    utt.lang=lang==='de'?'de-DE':'ar-SA'; utt.rate=lang==='de'?this.rate:0.9; utt.volume=this.vol; utt.pitch=1.0;
    if(lang==='de'&&this.deVoice) utt.voice=this.deVoice;
    if(lang==='ar'&&this.arVoice) utt.voice=this.arVoice;
    const clearSpeaking=()=>document.querySelectorAll('.speak-btn,.speak-btn-inline,.pron-play-btn').forEach(b=>b.classList&&b.classList.remove('speaking'));
    if(btnEl) btnEl.classList&&btnEl.classList.add('speaking');
    else document.querySelectorAll('.speak-btn,.speak-btn-inline,.pron-play-btn').forEach(b=>b.classList&&b.classList.add('speaking'));
    utt.onend=utt.onerror=clearSpeaking;
    const safeDuration=Math.max(3000,text.length*120);
    const guard=setTimeout(clearSpeaking,safeDuration);
    utt.onend=()=>{clearTimeout(guard);clearSpeaking();};
    utt.onerror=()=>{clearTimeout(guard);clearSpeaking();};
    speechSynthesis.speak(utt);
  },
  speakAuto(text) { const isAr=/[\u0600-\u06FF]/.test(text); this.speak(text,isAr?'ar':'de'); },
  speakWithWave(text, waveEl, rate) {
    if (!this.supported||!text||text==='—') return;
    if (!this._ready) { this._pendingSpeak={text,lang:'de',btnEl:null}; return; }
    try{speechSynthesis.cancel();}catch(e){}
    const utt=new SpeechSynthesisUtterance(text);
    utt.lang='de-DE'; utt.rate=rate!==undefined?rate:this.rate; utt.volume=this.vol; utt.pitch=1.0;
    if(this.deVoice) utt.voice=this.deVoice;
    if(waveEl) waveEl.classList.add('active');
    const pb=document.getElementById('pronPlayBtn');
    if(pb) pb.classList.add('speaking');
    const stop=()=>{if(waveEl)waveEl.classList.remove('active');if(pb)pb.classList.remove('speaking');};
    const dur=Math.max(3000,text.length*150);
    const guard=setTimeout(stop,dur);
    utt.onend=()=>{clearTimeout(guard);stop();};
    utt.onerror=()=>{clearTimeout(guard);stop();};
    speechSynthesis.speak(utt);
  }
};

// ============================================================
// STORE
// ============================================================
const Store = {
  _words: [],
  getWords() { return [...this._words]; },
  saveWords(a) { this._words = [...a]; }
};

const Utils = {
  uid: ()=>Date.now().toString(36)+Math.random().toString(36).slice(2),
  toast(msg) {
    let el=document.createElement('div');el.className='toast';el.innerText=msg;
    document.body.appendChild(el);setTimeout(()=>el.remove(),2500);
  },
  confetti() {
    for(let i=0;i<40;i++){
      let d=document.createElement('div');
      d.style.cssText=`position:fixed;left:${Math.random()*100}vw;background:#FFCC00;width:8px;height:8px;border-radius:2px;top:-20px;pointer-events:none;z-index:2000;animation:fall 1.6s linear forwards`;
      document.body.appendChild(d);setTimeout(()=>d.remove(),1600);
    }
  }
};

// ============================================================
// GAME
// ============================================================
let G={score:0,streak:0,correct:0,total:0,lives:3,xp:0,level:1,totalXp:0,diff:'easy',category:'الكل',timerOn:false,reviewOn:false,wrongWords:[],reviewQueue:[],qCount:0};
let timerInt=null, currentWord=null;
const XP_BASE={easy:10,medium:15,hard:25};
const TIMER_VAL={easy:16,medium:12,hard:8};

function updateUI(){
  document.getElementById('pScore').innerText=G.score;
  document.getElementById('pStreak').innerText=G.streak;
  document.getElementById('pCorrect').innerText=G.correct;
  document.getElementById('pLives').innerHTML='❤️'.repeat(Math.max(0,G.lives));
  let need=G.level*100;
  document.getElementById('xpFill').style.width=Math.min(100,(G.xp/need)*100)+'%';
  document.getElementById('xpNum').innerText=`${G.xp}/${need} XP`;
  document.getElementById('lvPill').innerText=`Lv.${G.level}`;
  document.getElementById('wrongCountLbl').innerText=`(${G.wrongWords.length})`;
  document.getElementById('reviewPlayBtn').style.display=G.wrongWords.length?'inline-block':'none';
  document.getElementById('clearWrongBtn').style.display=G.wrongWords.length?'inline-block':'none';
  let wl=document.getElementById('wrongList');
  if(!G.wrongWords.length) wl.innerHTML='<div class="review-empty">✨ لا توجد أخطاء بعد</div>';
  else{
    wl.innerHTML='';
    G.wrongWords.slice().reverse().forEach(w=>{
      let div=document.createElement('div');div.className='wrong-item';
      div.innerHTML=`<div class="wi-word">${w.type==='noun'&&w.article?w.article+' ':''}${w.word}</div><div class="wi-meta">${w.meaning} <span>${w.cat||''}</span></div>`;
      wl.appendChild(div);
    });
  }
}

function addXP(amt){
  G.xp+=amt; G.totalXp+=amt;
  let need=G.level*100;
  if(G.xp>=need){
    G.xp-=need; G.level++; Utils.confetti();
    document.getElementById('modalTtl').innerHTML='🎉 مستوى جديد!';
    document.getElementById('modalSub').innerHTML=`المستوى ${G.level}`;
    document.getElementById('levelModal').style.display='flex';
  }
  updateUI();
}

function nextQuestion(){
  if(timerInt) clearInterval(timerInt);
  if(G.lives<=0){G.lives=3;G.streak=0;Utils.toast('💔 نفدت الأرواح! تمت إعادة التشغيل');updateUI();}
  let allWords=Store.getWords(), pool;
  if(G.reviewOn){
    if(!G.reviewQueue.length){G.reviewOn=false;document.getElementById('togReview').classList.remove('on');Utils.toast('✅ انتهت المراجعة!');pool=G.category==='الكل'?allWords:allWords.filter(w=>w.cat===G.category);}
    else pool=G.reviewQueue;
  } else pool=G.category==='الكل'?allWords:allWords.filter(w=>w.cat===G.category);
  if(pool.length<2){document.getElementById('minWarn').style.display='block';document.getElementById('ansGrid').innerHTML='';return;}
  document.getElementById('minWarn').style.display='none';
  currentWord=pool[Math.floor(Math.random()*pool.length)];
  const CHOICES_COUNT={easy:4,medium:6,hard:10};
  let numChoices=CHOICES_COUNT[G.diff]||4;
  let distractors=allWords.filter(w=>w.id!==currentWord.id);
  for(let i=distractors.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[distractors[i],distractors[j]]=[distractors[j],distractors[i]];}
  let choices=[currentWord,...distractors.slice(0,numChoices-1)];
  while(choices.length<numChoices) choices.push({id:'dummy'+choices.length,word:'—',meaning:'—',type:'noun',article:'',cat:''});
  for(let i=choices.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[choices[i],choices[j]]=[choices[j],choices[i]];}
  document.getElementById('qWord').innerText=currentWord.word;
  document.getElementById('qCat').innerText=currentWord.cat||'عام';
  let typeTag=currentWord.type==='noun'?`📖 اسم | ${currentWord.article||''}`:currentWord.type==='verb'?`⚡ فعل`:`🎨 صفة`;
  document.getElementById('qTypeTag').innerHTML=typeTag;
  if(TTS.autoPlay) setTimeout(()=>TTS.speak(currentWord.word,'de'),300);
  let grid=document.getElementById('ansGrid'); grid.innerHTML='';
  choices.forEach(c=>{
    let btn=document.createElement('button'); btn.className='ans-btn'; btn.innerText=c.meaning; btn._choice=c;
    btn.onclick=()=>{
      document.querySelectorAll('.ans-btn').forEach(b=>b.disabled=true);
      let isCorrect=(c.id===currentWord.id);
      document.querySelectorAll('.ans-btn').forEach(b=>{
        if(b._choice.id===currentWord.id) b.classList.add('correct');
        else if(b._choice.id===c.id&&!isCorrect) b.classList.add('wrong');
      });
      if(isCorrect){G.streak++;G.correct++;let mult=G.streak>=3?2:1;G.score+=10*mult;addXP(XP_BASE[G.diff]*mult);G.reviewQueue=G.reviewQueue.filter(w=>w.id!==currentWord.id);}
      else{G.streak=0;G.lives=Math.max(0,G.lives-1);if(!G.wrongWords.find(w=>w.id===currentWord.id))G.wrongWords.push(currentWord);if(!G.reviewQueue.find(w=>w.id===currentWord.id))G.reviewQueue.push(currentWord);document.querySelectorAll('.ans-btn').forEach(b=>{if(b._choice.id===currentWord.id)b.classList.add('reveal');});}
      updateUI(); setTimeout(()=>nextQuestion(),1200);
    };
    grid.appendChild(btn);
  });
  G.qCount++;
  document.getElementById('progFill').style.width=Math.min(100,(G.qCount/40)*100)+'%';
  document.getElementById('progLbl').innerHTML=`السؤال ${G.qCount}`;
  if(G.timerOn){
    let max=TIMER_VAL[G.diff],left=max;
    let arc=document.getElementById('timerArc'),num=document.getElementById('timerNum');
    if(arc){arc.style.strokeDashoffset=0;num.innerText=left;timerInt=setInterval(()=>{left--;num.innerText=left;arc.style.strokeDashoffset=150-(left/max)*150;if(left<=0){clearInterval(timerInt);let wrongBtn=Array.from(document.querySelectorAll('.ans-btn')).find(b=>!b.disabled&&b._choice.id!==currentWord.id);if(wrongBtn)wrongBtn.click();else nextQuestion();}},1000);}
  }
}

const Game={
  init(){updateUI();nextQuestion();},
  setDiff(d,btn){G.diff=d;document.querySelectorAll('.diff-tab').forEach(b=>b.classList.remove('active'));btn.classList.add('active');if(timerInt)clearInterval(timerInt);nextQuestion();},
  toggleTimer(){G.timerOn=!G.timerOn;document.getElementById('togTimer').classList.toggle('on',G.timerOn);document.getElementById('timerWrap').style.display=G.timerOn?'flex':'none';nextQuestion();},
  toggleReview(){
    if(!G.reviewOn&&!G.wrongWords.length){Utils.toast('لا توجد أخطاء للمراجعة بعد');return;}
    G.reviewOn=!G.reviewOn;document.getElementById('togReview').classList.toggle('on',G.reviewOn);
    if(G.reviewOn)G.reviewQueue=[...G.wrongWords];else G.reviewQueue=[];nextQuestion();
  },
  startReview(){if(G.wrongWords.length){G.reviewOn=true;G.reviewQueue=[...G.wrongWords];document.getElementById('togReview').classList.add('on');nextQuestion();App.switchMode('play');}},
  clearWrong(){G.wrongWords=[];G.reviewQueue=[];G.reviewOn=false;document.getElementById('togReview').classList.remove('on');updateUI();Utils.toast('تم مسح قائمة الأخطاء');},
  rebuildCatPills(){
    let cats=['الكل',...new Set(Store.getWords().map(w=>w.cat).filter(Boolean))];
    let cont=document.getElementById('catPills');cont.innerHTML='';
    cats.forEach(c=>{
      let pill=document.createElement('div');pill.className='cat-pill'+(c===G.category?' active':'');pill.innerText=c;
      pill.onclick=()=>{G.category=c;document.querySelectorAll('.cat-pill').forEach(p=>p.classList.remove('active'));pill.classList.add('active');nextQuestion();};
      cont.appendChild(pill);
    });
  },
  next:nextQuestion
};

// ============================================================
// ADMIN
// ============================================================
const Admin={
  editId:null, page:1, PAGE:12,
  render(){
    let words=Store.getWords();
    let filterType=document.getElementById('filterType').value;
    let search=document.getElementById('searchInp').value.trim().toLowerCase();
    let filtered=words.filter(w=>(!filterType||w.type===filterType)&&(search===''||w.word.toLowerCase().includes(search)||w.meaning.toLowerCase().includes(search)));
    document.getElementById('aTotal').innerText=words.length;
    document.getElementById('aNouns').innerText=words.filter(w=>w.type==='noun').length;
    document.getElementById('aVerbs').innerText=words.filter(w=>w.type==='verb').length;
    document.getElementById('aAdjs').innerText=words.filter(w=>w.type==='adj').length;
    let totalPages=Math.ceil(filtered.length/this.PAGE);
    if(this.page>totalPages)this.page=totalPages||1;
    let slice=filtered.slice((this.page-1)*this.PAGE,this.page*this.PAGE);
    let tbody=document.getElementById('wordTbody');tbody.innerHTML='';
    document.getElementById('emptyState').style.display=slice.length===0?'block':'none';
    slice.forEach((w,i)=>{
      let typeLabel=w.type==='noun'?'اسم':(w.type==='verb'?'فعل':'صفة');
      let artHtml=w.type==='noun'?`<span class="type-badge">${w.article||'—'}</span>`:'—';
      let tr=document.createElement('tr');
      tr.innerHTML=`<td>${(this.page-1)*this.PAGE+i+1}</td><td><span class="type-badge ${w.type}">${typeLabel}</span></td><td>${artHtml}</td><td style="font-weight:bold;color:var(--text);">${w.word}</td><td style="color:var(--text);">${w.meaning}</td><td><span style="background:var(--bg3);padding:2px 10px;border-radius:20px;color:var(--text);">${w.cat||'—'}</span></td><td style="white-space:nowrap;"><button class="row-action-btn" title="استمع" onclick="TTS.speak('${w.word.replace(/'/g,"\\'")}','de')">🔊</button><button class="row-action-btn" onclick="Admin.startEdit('${w.id}')">✏️</button><button class="row-action-btn" onclick="Admin.deleteWord('${w.id}')">🗑️</button></td>`;
      tbody.appendChild(tr);
    });
    let pg=document.getElementById('pgBar');pg.innerHTML='';
    for(let p=1;p<=totalPages;p++){let btn=document.createElement('button');btn.className='pg-btn'+(p===this.page?' active':'');btn.innerText=p;btn.onclick=()=>{this.page=p;this.render();};pg.appendChild(btn);}
  },
  submit(){
    let type=document.getElementById('fType').value;
    let article=(type==='noun')?document.getElementById('fArticle').value:'';
    let word=document.getElementById('fWord').value.trim();
    let meaning=document.getElementById('fMeaning').value.trim();
    let cat=document.getElementById('fCat').value.trim()||'عام';
    if(!word||!meaning){Utils.toast('⚠️ املأ الكلمة والمعنى');return;}
    let words=Store.getWords();
    if(this.editId){
      let idx=words.findIndex(w=>w.id===this.editId);
      if(idx!==-1){words[idx]={...words[idx],type,article:(type==='noun'?article:''),word,meaning,cat};Store.saveWords(words);Utils.toast('✅ تم التعديل');this.cancelEdit();}
    } else {
      if(words.some(w=>w.word.toLowerCase()===word.toLowerCase())){Utils.toast('⚠️ الكلمة موجودة مسبقاً');return;}
      words.push({id:Utils.uid(),type,article:(type==='noun'?article:''),word,meaning,cat});
      Store.saveWords(words);Utils.toast('✅ تمت الإضافة بنجاح!');
    }
    this.render();this.clearForm();
    Game.rebuildCatPills();Pron.buildCatFilter();
  },
  startEdit(id){
    let w=Store.getWords().find(x=>x.id===id);if(!w)return;
    this.editId=id;
    document.getElementById('fType').value=w.type;
    document.getElementById('fArticle').value=w.article||'';
    document.getElementById('fWord').value=w.word;
    document.getElementById('fMeaning').value=w.meaning;
    document.getElementById('fCat').value=w.cat||'';
    document.getElementById('formTitle').innerHTML=`✏️ تعديل: ${w.word}`;
    document.getElementById('formBtn').innerText='💾 حفظ';
    document.getElementById('editActions').style.display='block';
    this.toggleArticleField();
  },
  cancelEdit(){this.clearForm();this.render();},
  deleteWord(id){if(confirm('حذف الكلمة؟')){Store.saveWords(Store.getWords().filter(w=>w.id!==id));this.render();Utils.toast('تم الحذف');}},
  clearForm(){
    this.editId=null;
    document.getElementById('fType').value='noun';
    document.getElementById('fArticle').value='';
    document.getElementById('fWord').value='';
    document.getElementById('fMeaning').value='';
    document.getElementById('fCat').value='';
    document.getElementById('formTitle').innerHTML='➕ إضافة كلمة جديدة';
    document.getElementById('formBtn').innerText='➕ إضافة';
    document.getElementById('editActions').style.display='none';
    this.toggleArticleField();
  },
  toggleArticleField(){let type=document.getElementById('fType').value;document.getElementById('articleField').style.display=(type==='noun')?'flex':'none';}
};
document.addEventListener('DOMContentLoaded',()=>{
  document.getElementById('fType').addEventListener('change',()=>Admin.toggleArticleField());
  Admin.toggleArticleField();
});

// ============================================================
// LUMI
// ============================================================
const Lumi = {
  selectedIds:new Set(), currentWord:null, activeTimer:null, isTimerRunning:false,
  currentTimerSec:0, remainingSec:0, wordIndex:0, shuffledPool:[],
  getSelectedWords(){return Store.getWords().filter(w=>this.selectedIds.has(w.id));},
  shuffle(arr){const a=[...arr];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;},
  showWord(w){
    if(!w)return;this.currentWord=w;
    const wd=document.getElementById('lumiWordDisplay'),md=document.getElementById('lumiMeaningDisplay');
    const display=w.type==='noun'&&w.article?w.article+' '+w.word:w.word;
    wd.style.opacity='0';md.style.opacity='0';wd.style.transform='translateY(10px)';
    setTimeout(()=>{wd.innerText=display;md.innerText=w.meaning;wd.style.transition='opacity 0.3s,transform 0.3s';md.style.transition='opacity 0.3s';wd.style.opacity='1';md.style.opacity='1';wd.style.transform='translateY(0)';},100);
    document.getElementById('lumiSelectedCount').innerText=this.getSelectedWords().length;
  },
  nextWord(){
    const pool=this.getSelectedWords();
    if(!pool.length){document.getElementById('lumiWordDisplay').innerText='—';document.getElementById('lumiMeaningDisplay').innerText='اختر كلمات أولاً';return;}
    if(!this.shuffledPool.length||this.wordIndex>=this.shuffledPool.length){this.shuffledPool=this.shuffle(pool);this.wordIndex=0;}
    this.showWord(this.shuffledPool[this.wordIndex++]);
  },
  _startCountdown(totalSec){
    this.currentTimerSec=totalSec;this.remainingSec=totalSec;this._updateCountdown();
    const overlay=document.getElementById('lumiCountdownOverlay');
    overlay.classList.remove('hiding');overlay.classList.add('visible');
  },
  _updateCountdown(){
    const numEl=document.getElementById('lumiCountdownNum'),barEl=document.getElementById('lumiCountdownBarFill');
    if(!numEl||!this.currentTimerSec)return;
    numEl.innerText=this.remainingSec;barEl.style.width=(this.remainingSec/this.currentTimerSec)*100+'%';
    const m=Math.floor(this.remainingSec/60),s=this.remainingSec%60;
    document.getElementById('lumiTimerStatus').innerText=`${m}:${s.toString().padStart(2,'0')}`;
  },
  _hideCountdown(){
    const overlay=document.getElementById('lumiCountdownOverlay');
    overlay.classList.add('hiding');setTimeout(()=>overlay.classList.remove('visible','hiding'),500);
  },
  setTimer(seconds){
    if(!this.getSelectedWords().length){this.showToast('⚠️ اختر كلمات أولاً');return;}
    this.clearTimer();this.isTimerRunning=true;this.currentTimerSec=seconds;this.remainingSec=seconds;
    document.querySelectorAll('.lumi-timer-btn').forEach(b=>b.classList.toggle('timer-active',parseInt(b.dataset.sec)===seconds));
    const stopBtn=document.getElementById('lumiStopBtn');if(stopBtn)stopBtn.style.display='';
    this.nextWord();this._startCountdown(seconds);
    this.activeTimer=setInterval(()=>{
      this.remainingSec--;this._updateCountdown();
      if(this.remainingSec<=0){this._hideCountdown();this.nextWord();setTimeout(()=>{if(this.isTimerRunning){this.remainingSec=this.currentTimerSec;this._startCountdown(this.currentTimerSec);}},350);}
    },1000);
  },
  clearTimer(){
    if(this.activeTimer)clearInterval(this.activeTimer);
    this.activeTimer=null;this.isTimerRunning=false;this.currentTimerSec=0;this.remainingSec=0;
    document.querySelectorAll('.lumi-timer-btn').forEach(b=>b.classList.remove('timer-active'));
    const stopBtn=document.getElementById('lumiStopBtn');if(stopBtn)stopBtn.style.display='none';
    document.getElementById('lumiTimerStatus').innerText='غير مفعّل';this._hideCountdown();
  },
  renderWordList(){
    const search=(document.getElementById('lumiSearch')?.value||'').toLowerCase();
    const all=Store.getWords(),filtered=search?all.filter(w=>w.word.toLowerCase().includes(search)||w.meaning.includes(search)):all;
    const list=document.getElementById('lumiWordList');if(!list)return;list.innerHTML='';
    if(!filtered.length){list.innerHTML='<div style="color:var(--muted);text-align:center;padding:20px;">لا توجد كلمات</div>';return;}
    filtered.forEach(w=>{
      const checked=this.selectedIds.has(w.id);
      const typeIcon=w.type==='noun'?'📖':w.type==='verb'?'⚡':'🎨';
      const articleHtml=w.type==='noun'&&w.article?`<span style="background:#FFCC00;color:#000;padding:1px 7px;border-radius:20px;font-size:10px;font-weight:900;">${w.article}</span> `:'';
      const row=document.createElement('div');row.className='lumi-word-row'+(checked?' selected':'');
      row.innerHTML=`<div style="width:20px;height:20px;border-radius:6px;border:2px solid ${checked?'#FFCC00':'var(--border)'};background:${checked?'#FFCC00':'transparent'};display:flex;align-items:center;justify-content:center;flex-shrink:0;transition:0.2s;">${checked?'<span style="color:#000;font-size:12px;font-weight:900;">✓</span>':''}</div><div style="flex:1;min-width:0;"><div style="font-weight:800;color:var(--lumi-row-text);font-size:14px;">${typeIcon} ${articleHtml}${w.word}</div><div style="color:var(--lumi-row-muted);font-size:12px;">${w.meaning}${w.cat?' • '+w.cat:''}</div></div>`;
      row.onclick=()=>{if(this.selectedIds.has(w.id))this.selectedIds.delete(w.id);else this.selectedIds.add(w.id);this.shuffledPool=[];this.renderWordList();this.updateCounter();if(!this.currentWord||!this.selectedIds.has(this.currentWord.id))this.nextWord();};
      list.appendChild(row);
    });
  },
  updateCounter(){document.getElementById('lumiSelectedCount').innerText=this.selectedIds.size;},
  selectAll(){Store.getWords().forEach(w=>this.selectedIds.add(w.id));this.shuffledPool=[];this.renderWordList();this.updateCounter();this.nextWord();},
  selectNone(){this.selectedIds.clear();this.shuffledPool=[];this.renderWordList();this.updateCounter();document.getElementById('lumiWordDisplay').innerText='—';document.getElementById('lumiMeaningDisplay').innerText='اختر كلمات أولاً';this.clearTimer();},
  showToast(msg,duration=2800){document.querySelectorAll('.lumi-toast').forEach(t=>t.remove());const t=document.createElement('div');t.className='lumi-toast';t.innerText=msg;document.body.appendChild(t);setTimeout(()=>t&&t.remove&&t.remove(),duration);},
  onOpen(){this.renderWordList();this.updateCounter();if(!this.isTimerRunning){document.getElementById('lumiWordDisplay').innerText='—';document.getElementById('lumiMeaningDisplay').innerText=this.selectedIds.size>0?'اضغط على وقت للبدء':'اختر كلمات ثم اضغط وقتاً';}},
  init(){document.querySelectorAll('.lumi-timer-btn:not(#lumiStopBtn)').forEach(btn=>{btn.addEventListener('click',()=>{const sec=parseInt(btn.dataset.sec);if(!isNaN(sec)&&sec>0)this.setTimer(sec);});});}
};

// ============================================================
// WRITE
// ============================================================
const Write = {
  currentWord:null, currentDir:'de', direction:'de', hintsOn:true, hintsUsed:0,
  category:'الكل', history:[], score:0, streak:0, correct:0, total:0, revealed:false,
  speakCurrent(){
    if(!this.currentWord)return;
    const w=this.currentWord,isDE=this.currentDir==='de';
    TTS.speak(isDE?w.word:w.meaning,isDE?'de':'ar',document.getElementById('speakWriteBtn'));
  },
  setDir(d,btn){
    this.direction=d;
    document.querySelectorAll('#wDirDE,#wDirAR,#wDirMix').forEach(b=>b.classList.remove('active'));
    btn.classList.add('active');this.next();
  },
  toggleHints(){this.hintsOn=!this.hintsOn;document.getElementById('wHintToggle').innerText=`💡 تلميح: ${this.hintsOn?'تشغيل':'إيقاف'}`;document.getElementById('wHintBtn').style.display=this.hintsOn?'':'none';},
  onCatChange(){this.category=document.getElementById('wCatFilter').value||'الكل';this.next();},
  buildCatFilter(){
    const sel=document.getElementById('wCatFilter');
    const cats=['الكل',...new Set(Store.getWords().map(w=>w.cat).filter(Boolean))];
    sel.innerHTML=cats.map(c=>`<option value="${c==='الكل'?'':c}">${c}</option>`).join('');
  },
  getPool(){const all=Store.getWords();return this.category==='الكل'?all:all.filter(w=>w.cat===this.category);},
  next(){
    const pool=this.getPool();
    if(!pool.length){document.getElementById('wMinWarn').style.display='block';document.getElementById('wQuestionCard').style.display='none';return;}
    document.getElementById('wMinWarn').style.display='none';document.getElementById('wQuestionCard').style.display='block';
    this.currentWord=pool[Math.floor(Math.random()*pool.length)];
    this.revealed=false;this.hintsUsed=0;
    const dir=this.direction==='mix'?(Math.random()>0.5?'de':'ar'):this.direction;
    this.currentDir=dir;
    const w=this.currentWord,isDE=dir==='de';
    const promptWord=isDE?(w.type==='noun'&&w.article?w.article+' '+w.word:w.word):w.meaning;
    document.getElementById('wPromptWord').innerText=promptWord;
    document.getElementById('wPromptLabel').innerText=isDE?'اكتب المعنى بالعربية':'اكتب الترجمة بالألمانية';
    const typeTag=w.type==='noun'?`📖 اسم${w.article?' | '+w.article:''}`:w.type==='verb'?'⚡ فعل':'🎨 صفة';
    document.getElementById('wPromptMeta').innerText=`${typeTag}  •  ${w.cat||'عام'}`;
    const inp=document.getElementById('wInput');inp.value='';inp.className='write-inp';inp.disabled=false;
    inp.placeholder=isDE?'اكتب المعنى بالعربية...':'Schreib auf Deutsch...';inp.focus();
    document.getElementById('wFeedback').style.display='none';
    document.getElementById('wNextBtn').style.display='none';
    document.getElementById('wCheckBtn').style.display='inline-block';
    document.getElementById('wCheckBtn').disabled=false;
    document.getElementById('wHintChips').innerHTML='';
    document.getElementById('wHintBtn').style.display=this.hintsOn?'':'none';
    if(TTS.autoPlay) setTimeout(()=>TTS.speak(isDE?w.word:w.meaning,isDE?'de':'ar'),350);
    this._updateStats();
  },
  showHint(){
    const w=this.currentWord,answer=this.currentDir==='de'?w.meaning:w.word;
    this.hintsUsed++;
    const reveal=answer.slice(0,Math.min(this.hintsUsed*2,answer.length-1));
    const chips=document.getElementById('wHintChips');
    chips.innerHTML=`<div class="write-hint-chip">💡 ${reveal}${'_'.repeat(Math.max(0,answer.length-reveal.length))}</div>`;
    if(reveal.length>=answer.length-1) document.getElementById('wHintBtn').style.display='none';
  },
  skipWord(){if(this.currentWord){this._addHistory(this.currentWord,'',false,true);this.total++;this.streak=0;this._updateStats();}this.next();},
  check(){
    if(!this.currentWord)return;
    const inp=document.getElementById('wInput'),userAnswer=inp.value.trim();
    if(!userAnswer){inp.focus();return;}
    const w=this.currentWord,correct=this.currentDir==='de'?w.meaning:w.word;
    const normalize=s=>s.trim().toLowerCase().replace(/\s+/g,' ');
    const isCorrect=normalize(userAnswer)===normalize(correct);
    const isClose=!isCorrect&&normalize(correct).includes(normalize(userAnswer))&&userAnswer.length>=2;
    this.total++;
    const feedback=document.getElementById('wFeedback');
    if(isCorrect){
      this.correct++;this.streak++;this.score+=this.hintsUsed===0?20:10;addXP(this.hintsUsed===0?20:10);
      inp.className='write-inp correct-inp';feedback.className='write-feedback correct';
      feedback.innerHTML=`✅ ممتاز! <strong>${correct}</strong>`;feedback.style.display='block';
      Utils.confetti();setTimeout(()=>TTS.speak(w.word,'de'),200);
    } else if(isClose){
      inp.className='write-inp wrong-inp';feedback.className='write-feedback wrong';
      feedback.innerHTML=`🔶 قريب! الإجابة الكاملة: <strong>${correct}</strong>`;feedback.style.display='block';
      this.streak=0;setTimeout(()=>TTS.speak(w.word,'de'),200);
    } else {
      this.streak=0;inp.className='write-inp wrong-inp';feedback.className='write-feedback wrong';
      feedback.innerHTML=`❌ الإجابة الصحيحة: <strong>${correct}</strong>`;feedback.style.display='block';
      setTimeout(()=>TTS.speak(w.word,'de'),200);
    }
    this.revealed=true;inp.disabled=true;
    document.getElementById('wCheckBtn').style.display='none';
    document.getElementById('wNextBtn').style.display='inline-block';
    document.getElementById('wHintBtn').style.display='none';
    this._addHistory(w,userAnswer,isCorrect,false);this._updateStats();
  },
  _addHistory(w,answer,correct,skipped){this.history.unshift({w,answer,correct,skipped,dir:this.currentDir});if(this.history.length>30)this.history.pop();this._renderHistory();},
  _renderHistory(){
    const list=document.getElementById('wHistoryList');
    document.getElementById('wHistoryCount').innerText=`(${this.history.length})`;
    if(!this.history.length){list.innerHTML='<div class="write-empty">✨ لم تبدأ بعد</div>';return;}
    list.innerHTML='';
    this.history.slice(0,15).forEach(h=>{
      const w=h.w,correctAns=h.dir==='de'?w.meaning:w.word;
      const prompt=h.dir==='de'?(w.type==='noun'&&w.article?w.article+' '+w.word:w.word):w.meaning;
      const div=document.createElement('div');div.className=`write-history-item ${h.skipped?'':h.correct?'wh-correct':'wh-wrong'}`;
      div.innerHTML=`<div class="wh-icon">${h.skipped?'⏭️':h.correct?'✅':'❌'}</div><div style="flex:1;"><div class="wh-word">${prompt}</div><div class="wh-answer">${h.skipped?`الإجابة: <span>${correctAns}</span>`:h.correct?`<span>${h.answer}</span>`:`كتبت: <em style="color:var(--muted)">${h.answer||'—'}</em>  •  الصحيح: <span>${correctAns}</span>`}</div></div>`;
      list.appendChild(div);
    });
  },
  clearHistory(){this.history=[];this.score=0;this.streak=0;this.correct=0;this.total=0;this._renderHistory();this._updateStats();},
  _updateStats(){
    document.getElementById('wScore').innerText=this.score;
    document.getElementById('wStreak').innerText=`🔥${this.streak}`;
    document.getElementById('wCorrect').innerText=this.correct;
    document.getElementById('wTotal').innerText=this.total;
    const acc=this.total?Math.round((this.correct/this.total)*100):0;
    document.getElementById('wAccLbl').innerText=`الدقة: ${this.total?acc+'%':'—'}`;
    document.getElementById('wProgLbl').innerText=`${this.total} سؤال`;
    document.getElementById('wProgFill').style.width=Math.min(100,(this.total/40)*100)+'%';
  },
  onOpen(){this.buildCatFilter();this.next();},
  init(){
    document.addEventListener('keydown',e=>{
      if(document.getElementById('writePage').classList.contains('active')){
        if(e.key==='Enter'){if(!this.revealed)this.check();else this.next();}
      }
    });
  }
};

// ============================================================
// 🎤 PRONUNCIATION MODULE — FULLY FIXED
// ============================================================
const Pron = {
  pool: [],
  currentIdx: 0,
  speechRate: 0.85,
  category: 'الكل',
  scores: {},
  practiced: 0,
  great: 0,
  pronStreak: 0,
  bestStreak: 0,
  totalAttempts: 0,
  intenseMode: false,
  intenseRepeats: 3,
  intenseRepeatsDone: 0,
  currentStep: 1,
  mediaRecorder: null,
  isRecording: false,
  audioContext: null,
  analyser: null,
  micStream: null,
  animFrame: null,
  micSupported: false,
  recognition: null,
  recognizedText: '',
  hasListened: false,
  lastScore: null,

  get currentWord() { return this.pool[this.currentIdx] || null; },

  init() {
    this.micSupported = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
    if (!this.micSupported) {
      document.getElementById('pronNoMic').style.display = 'block';
    }
    if (!TTS.supported) {
      document.getElementById('pronTtsWarn').style.display = 'block';
    }
  },

  buildCatFilter() {
    const sel = document.getElementById('pronCatFilter');
    if (!sel) return;
    const cats = ['الكل', ...new Set(Store.getWords().map(w => w.cat).filter(Boolean))];
    sel.innerHTML = cats.map(c => `<option value="${c === 'الكل' ? '' : c}">${c}</option>`).join('');
  },

  onCatChange() {
    this.category = document.getElementById('pronCatFilter').value || 'الكل';
    this.buildPool();
    this.renderList();
  },

  buildPool() {
    const all = Store.getWords();
    const typF = (document.getElementById('pronTypeFilter') || {}).value || '';
    const search = ((document.getElementById('pronSearch') || {}).value || '').toLowerCase();
    this.pool = all.filter(w => {
      const catOk = !this.category || this.category === 'الكل' || w.cat === this.category;
      const typOk = !typF || w.type === typF;
      const srchOk = !search || w.word.toLowerCase().includes(search) || w.meaning.includes(search);
      return catOk && typOk && srchOk;
    });
    if (!this.pool.length) {
      const bw = document.getElementById('pronBigWord');
      const mn = document.getElementById('pronMeaning');
      if (bw) bw.innerText = '—';
      if (mn) mn.innerText = 'أضف كلمات من صفحة الإدارة';
      return;
    }
    this.currentIdx = Math.min(this.currentIdx, this.pool.length - 1);
    this.showCurrent();
  },

  renderList() {
    this.buildPool();
    const list = document.getElementById('pronWordList');
    if (!list) return;
    list.innerHTML = '';
    if (!this.pool.length) {
      list.innerHTML = '<div style="color:var(--muted);text-align:center;padding:20px;">لا توجد كلمات</div>';
      return;
    }
    this.pool.forEach((w, i) => {
      const score = this.scores[w.id];
      const scoreIcon = score === 'great' ? '🌟' : score === 'ok' ? '👍' : score === 'retry' ? '🔄' : '○';
      const art = w.type === 'noun' && w.article
        ? `<span style="background:#FFCC00;color:#000;padding:1px 7px;border-radius:20px;font-size:10px;font-weight:900;margin-left:4px;">${w.article}</span>` : '';
      const typeIcon = w.type === 'noun' ? '📖' : w.type === 'verb' ? '⚡' : '🎨';
      const item = document.createElement('div');
      item.className = 'pron-word-item' + (i === this.currentIdx ? ' active' : '');
      item.innerHTML = `<span style="font-size:16px;">${typeIcon}</span><div style="flex:1;"><div class="pw-word">${art}${w.word}</div><div class="pw-meaning">${w.meaning}${w.cat ? ' • ' + w.cat : ''}</div></div><span class="pw-score-icon">${scoreIcon}</span><button onclick="event.stopPropagation();Pron.speakWord('${w.id}')" class="speak-btn-inline">🔊</button>`;
      item.onclick = () => { this.currentIdx = i; this.showCurrent(); this.renderList(); };
      list.appendChild(item);
    });
  },

  speakWord(id) {
    const w = Store.getWords().find(x => x.id === id);
    if (w) TTS.speak(w.word, 'de');
  },

  showCurrent() {
    const w = this.currentWord;
    if (!w) return;
    this.hasListened = false;
    this.intenseRepeatsDone = 0;

    // FIX: use correct IDs — pronArticlePill, pronBigWord, pronMeaning
    const artPill = document.getElementById('pronArticlePill');
    if (artPill) {
      if (w.type === 'noun' && w.article) {
        artPill.innerText = w.article;
        artPill.style.display = 'inline-block';
        const colors = { der: '#FFCC00', die: '#FF6B6B', das: '#6BCB77' };
        artPill.style.background = colors[w.article] || '#FFCC00';
        artPill.style.color = '#1A1A1A';
      } else {
        artPill.style.display = 'none';
      }
    }
    const bw = document.getElementById('pronBigWord');
    const mn = document.getElementById('pronMeaning');
    if (bw) bw.innerText = w.word;
    if (mn) mn.innerText = w.meaning;

    const tb = document.getElementById('pronTypeBadge');
    if (tb) tb.innerText = w.type === 'noun' ? '📖 اسم' : w.type === 'verb' ? '⚡ فعل' : '🎨 صفة';

    this._buildPhonetic(w.word);
    this._setStep(1);
    this._showSection('listen');
    this._hideResult();

    const readyBtn = document.getElementById('pronReadyBtn');
    if (readyBtn) readyBtn.style.display = 'none';

    this._updateIntenseDots();
    setTimeout(() => this.playWord(), 500);
  },

  _setStep(n) {
    this.currentStep = n;
    [1, 2, 3].forEach(i => {
      const step = document.getElementById('pstep' + i);
      if (!step) return;
      step.classList.remove('active', 'done');
      if (i < n) step.classList.add('done');
      else if (i === n) step.classList.add('active');
    });
    [1, 2].forEach(i => {
      const line = document.getElementById('psline' + i);
      if (line) line.classList.toggle('done', i < n);
    });
  },

  _showSection(name) {
    const sections = { listen: 'pronListenSection', record: 'pronRecordSection', result: 'pronResultSection' };
    Object.entries(sections).forEach(([key, id]) => {
      const el = document.getElementById(id);
      if (el) el.style.display = key === name ? 'block' : 'none';
    });
  },

  _buildPhonetic(word) {
    const card = document.getElementById('pronPhoneticCard');
    const lettersEl = document.getElementById('pronPhoneticLetters');
    const tipsEl = document.getElementById('pronPhoneticTips');
    if (!card || !lettersEl || !tipsEl) return;
    const combos = ['sch', 'ch', 'th', 'ei', 'ie', 'eu', 'äu', 'au', 'ng'];
    const comboMap = { 'sch': 'ش', 'ch': 'خ/ح', 'th': 'ت', 'ei': 'اي', 'ie': 'إي', 'eu': 'أوي', 'äu': 'أوي', 'au': 'آو', 'ng': 'نج' };
    const singleMap = { 'ü': 'ü', 'ö': 'ö', 'ä': 'ä', 'ß': 'س', 'w': 'ف', 'z': 'تس', 'v': 'ف' };
    lettersEl.innerHTML = '';
    let i = 0;
    while (i < word.length) {
      let matched = false;
      for (const combo of combos) {
        if (word.slice(i, i + combo.length).toLowerCase() === combo) {
          const chip = document.createElement('div');
          chip.className = 'pron-letter-chip highlight';
          chip.innerHTML = `<span class="pron-letter-de">${word.slice(i, i + combo.length)}</span><span class="pron-letter-ar">${comboMap[combo]}</span>`;
          lettersEl.appendChild(chip); i += combo.length; matched = true; break;
        }
      }
      if (!matched) {
        const c = word[i];
        const special = singleMap[c.toLowerCase()];
        const chip = document.createElement('div');
        chip.className = 'pron-letter-chip' + (special ? ' highlight' : '');
        chip.innerHTML = `<span class="pron-letter-de">${c}</span>${special ? `<span class="pron-letter-ar">${special}</span>` : ''}`;
        lettersEl.appendChild(chip); i++;
      }
    }
    const tips = [];
    if (/sch/i.test(word)) tips.push('sch = ش');
    if (/ch/i.test(word)) tips.push('ch = خ/ح');
    if (/ei/i.test(word)) tips.push('ei = اي');
    if (/ie/i.test(word)) tips.push('ie = إي طويل');
    if (/eu|äu/i.test(word)) tips.push('eu = أوي');
    if (/au/i.test(word)) tips.push('au = آو');
    if (/[üöä]/i.test(word)) tips.push('ü/ö/ä = أصوات خاصة');
    if (/w/i.test(word)) tips.push('w = ف');
    if (/z/i.test(word)) tips.push('z = تس');
    if (/ß/i.test(word)) tips.push('ß = س مطوّل');
    tipsEl.innerHTML = tips.slice(0, 4).map(t => `<span class="pron-tip-chip">${t}</span>`).join('');
    card.style.display = (tips.length > 0 || word.length > 2) ? 'block' : 'none';
  },

  playWord() {
    const w = this.currentWord;
    if (!w) return;
    const wave = document.getElementById('pronWave');
    TTS.speakWithWave(w.word, wave, this.speechRate);
    this.hasListened = true;
    const readyBtn = document.getElementById('pronReadyBtn');
    if (readyBtn) setTimeout(() => { readyBtn.style.display = 'inline-block'; }, 800);
  },

  setRate(r, btn) {
    this.speechRate = r;
    document.querySelectorAll('.pron-speed-btn').forEach(b => b.classList.remove('active'));
    if (btn) btn.classList.add('active');
  },

  goToRecord() {
    this._setStep(2);
    this._showSection('record');
    if (this.intenseMode) {
      const dotsEl = document.getElementById('pronRepeatDots');
      if (dotsEl) dotsEl.style.display = 'flex';
      this._updateIntenseDots();
    }
  },

  goToListen() {
    this._setStep(1);
    this._showSection('listen');
    if (this.isRecording) this._stopRecording();
  },

  showManualRate() {
    this._setStep(3);
    this._showSection('result');
    this._hideResult();
    const sr = document.getElementById('pronSelfRate');
    if (sr) sr.style.display = 'block';
    const sn = document.getElementById('pronScoreNum');
    if (sn) sn.innerText = '?';
  },

  toggleIntense() {
    this.intenseMode = !this.intenseMode;
    const badge = document.getElementById('pronIntenseToggle');
    const lbl = document.getElementById('pronIntenseLbl');
    if (badge) badge.classList.toggle('on', this.intenseMode);
    if (lbl) lbl.innerText = this.intenseMode ? 'تشغيل' : 'إيقاف';
    this._updateIntenseDots();
  },

  _updateIntenseDots() {
    const row = document.getElementById('pronRepeatDots');
    if (!row) return;
    if (!this.intenseMode) { row.style.display = 'none'; return; }
    row.style.display = 'flex';
    row.innerHTML = '';
    for (let i = 0; i < this.intenseRepeats; i++) {
      const dot = document.createElement('div');
      dot.className = 'pron-repeat-dot' + (i < this.intenseRepeatsDone ? ' done' : '');
      row.appendChild(dot);
    }
  },

  async toggleRecord() {
    if (this.isRecording) this._stopRecording();
    else await this._startRecording();
  },

  async _startRecording() {
    if (!this.micSupported) { this.showManualRate(); return; }
    this.recognizedText = '';
    try {
      this.micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
      this.analyser = this.audioContext.createAnalyser();
      this.analyser.fftSize = 64;
      const source = this.audioContext.createMediaStreamSource(this.micStream);
      source.connect(this.analyser);
      this.isRecording = true;
      const btn = document.getElementById('pronRecordBtn');
      if (btn) { btn.classList.add('recording'); btn.innerText = '⏹'; }
      const status = document.getElementById('pronRecordStatus');
      if (status) status.innerText = '🔴 جاري التسجيل... اضغط مرة أخرى للإيقاف';
      const sr = document.getElementById('pronSelfRate');
      if (sr) sr.style.display = 'none';
      const rm = document.getElementById('pronResultMsg');
      if (rm) rm.style.display = 'none';
      this._animateMicBars();
      const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (SR) {
        this.recognition = new SR();
        this.recognition.lang = 'de-DE';
        this.recognition.continuous = false;
        this.recognition.interimResults = false;
        this.recognition.onresult = (e) => {
          this.recognizedText = e.results[0][0].transcript.trim().toLowerCase();
          const conf = Math.round(e.results[0][0].confidence * 100);
          const st = document.getElementById('pronRecordStatus');
          if (st) st.innerText = `🎯 سمعت: "${e.results[0][0].transcript}" (${conf}%)`;
        };
        this.recognition.onerror = () => { this.recognizedText = ''; };
        try { this.recognition.start(); } catch (e2) {}
      }
    } catch (e) {
      const nm = document.getElementById('pronNoMic');
      if (nm) nm.style.display = 'block';
      Utils.toast('⚠️ لا يمكن الوصول للميكروفون');
    }
  },

  _stopRecording() {
    this.isRecording = false;
    if (this.animFrame) cancelAnimationFrame(this.animFrame);
    if (this.recognition) { try { this.recognition.stop(); } catch (e) {} this.recognition = null; }
    if (this.micStream) { this.micStream.getTracks().forEach(t => t.stop()); this.micStream = null; }
    if (this.audioContext) { try { this.audioContext.close(); } catch (e) {} this.audioContext = null; }
    const btn = document.getElementById('pronRecordBtn');
    if (btn) { btn.classList.remove('recording'); btn.innerText = '🎤'; }
    this._resetMicBars();
    setTimeout(() => this._compareAndJudge(), 700);
  },

  _normalize(s) {
    return (s || '').toLowerCase().replace(/[.,!?؟،]/g, '').replace(/ß/g, 'ss')
      .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').trim();
  },

  _compareAndJudge() {
    const w = this.currentWord;
    if (!w) return;
    const target = this._normalize(w.word);
    const said = this._normalize(this.recognizedText);
    if (!said) {
      const status = document.getElementById('pronRecordStatus');
      if (status) status.innerText = '✅ تم التسجيل — قيّم نطقك يدوياً';
      this._setStep(3); this._showSection('result'); this._hideResult();
      const sr = document.getElementById('pronSelfRate');
      if (sr) sr.style.display = 'block';
      const sn = document.getElementById('pronScoreNum');
      if (sn) sn.innerText = '?';
      return;
    }
    const similarity = this._similarity(target, said);
    let scoreLevel;
    if (similarity >= 0.80 || said.includes(target) || target.includes(said)) scoreLevel = 'great';
    else if (similarity >= 0.50) scoreLevel = 'ok';
    else scoreLevel = 'retry';
    this.applyScore(scoreLevel, Math.round(similarity * 100), said);
  },

  applyScore(scoreLevel, pct, saidText) {
    const w = this.currentWord;
    if (!w) return;
    this.lastScore = scoreLevel;
    this.scores[w.id] = scoreLevel;
    this.practiced++;
    this.totalAttempts++;
    if (scoreLevel === 'great') {
      this.great++;
      this.pronStreak++;
      if (this.pronStreak > this.bestStreak) this.bestStreak = this.pronStreak;
      if (this.pronStreak >= 3) Utils.confetti();
    } else if (scoreLevel === 'retry') {
      this.pronStreak = 0;
    }
    this._setStep(3);
    this._showSection('result');
    this._renderResult(scoreLevel, pct, saidText);
    this._updateStats();
    this.renderList();
    addXP(scoreLevel === 'great' ? 15 : scoreLevel === 'ok' ? 8 : 3);
    if (scoreLevel === 'retry') {
      setTimeout(() => { this._setStep(1); this._showSection('listen'); const rb = document.getElementById('pronReadyBtn'); if (rb) rb.style.display = 'none'; setTimeout(() => this.playWord(), 400); }, 1800);
    }
  },

  _renderResult(scoreLevel, pct, saidText) {
    const ringFill = document.getElementById('pronRingFill');
    const scoreNum = document.getElementById('pronScoreNum');
    const circumference = 289;
    if (ringFill && pct !== undefined) {
      const offset = circumference - (pct / 100) * circumference;
      ringFill.style.strokeDashoffset = offset;
      const color = scoreLevel === 'great' ? '#55C602' : scoreLevel === 'ok' ? '#FFCC00' : '#FE0000';
      ringFill.style.stroke = color;
    }
    if (scoreNum) scoreNum.innerText = pct !== undefined ? pct : '✓';
    const compareGrid = document.getElementById('pronCompareGrid');
    const targetEl = document.getElementById('pronTargetText');
    const saidEl = document.getElementById('pronSaidText');
    if (saidText && compareGrid) {
      compareGrid.style.display = 'flex';
      if (targetEl) targetEl.innerText = this.currentWord ? this.currentWord.word : '';
      if (saidEl) saidEl.innerText = saidText;
    } else if (compareGrid) {
      compareGrid.style.display = 'none';
    }
    if (saidText) this._renderCharDiff(this.currentWord ? this.currentWord.word.toLowerCase() : '', saidText);
    else { const cd = document.getElementById('pronCharDiff'); if (cd) cd.innerHTML = ''; }
    const msgEl = document.getElementById('pronResultMsg');
    if (msgEl) {
      msgEl.style.display = 'block';
      const msgs = { great: '🌟 ممتاز جداً! نطق رائع', ok: '👍 جيد! استمر في التحسن', retry: '🔄 لا بأس — استمع وأعد المحاولة' };
      msgEl.className = `pron-result-msg ${scoreLevel}`;
      msgEl.innerHTML = msgs[scoreLevel] + (pct !== undefined ? ` (${pct}%)` : '');
    }
    const srEl = document.getElementById('pronSelfRate');
    if (srEl) srEl.style.display = 'none';
  },

  _renderCharDiff(target, said) {
    const el = document.getElementById('pronCharDiff');
    if (!el) return;
    el.innerHTML = '';
    const tChars = [...target], sChars = [...said];
    tChars.forEach((c, i) => {
      const span = document.createElement('span');
      span.className = 'pron-char ' + (sChars[i] === c ? 'match' : 'miss');
      span.innerText = c; el.appendChild(span);
    });
    sChars.slice(tChars.length).forEach(c => {
      const span = document.createElement('span');
      span.className = 'pron-char extra'; span.innerText = c; el.appendChild(span);
    });
  },

  _hideResult() {
    const msgEl = document.getElementById('pronResultMsg');
    if (msgEl) msgEl.style.display = 'none';
    const cg = document.getElementById('pronCompareGrid');
    if (cg) cg.style.display = 'none';
    const cd = document.getElementById('pronCharDiff');
    if (cd) cd.innerHTML = '';
    const sr = document.getElementById('pronSelfRate');
    if (sr) sr.style.display = 'none';
    const rf = document.getElementById('pronRingFill');
    if (rf) { rf.style.strokeDashoffset = '289'; rf.style.stroke = '#FFCC00'; }
    const sn = document.getElementById('pronScoreNum');
    if (sn) sn.innerText = '—';
  },

  next() {
    if (!this.pool.length) return;
    if (this.isRecording) this._stopRecording();
    this.intenseRepeatsDone = 0;
    this.currentIdx = (this.currentIdx + 1) % this.pool.length;
    this.showCurrent();
    this.renderList();
  },

  prev() {
    if (!this.pool.length) return;
    if (this.isRecording) this._stopRecording();
    this.intenseRepeatsDone = 0;
    this.currentIdx = (this.currentIdx - 1 + this.pool.length) % this.pool.length;
    this.showCurrent();
    this.renderList();
  },

  skipWord() { this.next(); },

  _updateStats() {
    const set = (id, val) => { const el = document.getElementById(id); if (el) el.innerText = val; };
    set('pronPracticed', this.practiced);
    set('pronGreat', this.great);
    set('pronStreak', this.pronStreak + '🔥');
    set('pronAvgScore', this.practiced ? Math.round((this.great / this.practiced) * 100) + '%' : '—');
    set('pronTotalAttempts', this.totalAttempts);
    set('pronBestStreak', this.bestStreak);
    const retryCounts = {};
    Object.entries(this.scores).forEach(([id, sc]) => { if (sc === 'retry') retryCounts[id] = (retryCounts[id] || 0) + 1; });
    const hardestId = Object.keys(retryCounts).sort((a, b) => retryCounts[b] - retryCounts[a])[0];
    if (hardestId) {
      const hw = Store.getWords().find(x => x.id === hardestId);
      set('pronHardestWord', hw ? hw.word : '—');
    } else { set('pronHardestWord', '—'); }
  },

  _similarity(a, b) {
    if (!a || !b) return 0; if (a === b) return 1;
    const la = a.length, lb = b.length;
    const dp = Array.from({ length: la + 1 }, (_, i) => Array.from({ length: lb + 1 }, (_, j) => i === 0 ? j : j === 0 ? i : 0));
    for (let i = 1; i <= la; i++) for (let j = 1; j <= lb; j++)
      dp[i][j] = a[i-1] === b[j-1] ? dp[i-1][j-1] : 1 + Math.min(dp[i-1][j], dp[i][j-1], dp[i-1][j-1]);
    return 1 - dp[la][lb] / Math.max(la, lb);
  },

  _animateMicBars() {
    if (!this.isRecording || !this.analyser) return;
    const data = new Uint8Array(this.analyser.frequencyBinCount);
    this.analyser.getByteFrequencyData(data);
    const bars = document.querySelectorAll('.pron-mic-bar');
    bars.forEach((bar, i) => {
      const idx = Math.floor(i * data.length / bars.length);
      bar.style.height = Math.max(5, (data[idx] / 255) * 44) + 'px';
    });
    this.animFrame = requestAnimationFrame(() => this._animateMicBars());
  },

  _resetMicBars() {
    document.querySelectorAll('.pron-mic-bar').forEach(b => b.style.height = '5px');
  },

  onOpen() {
    this.buildCatFilter();
    this.buildPool();
    this.renderList();
  }
};

// ============================================================
// APP
// ============================================================
const App = {
  mode:'play', darkMode:false,
  toggleDark(){this.darkMode=!this.darkMode;document.body.classList.toggle('dark',this.darkMode);document.getElementById('themeBtn').innerText=this.darkMode?'☀️':'🌙';},
  switchMode(m){
    this.mode=m;
    ['play','admin','lumi','write','pron'].forEach(id=>{const el=document.getElementById(id+'Page');if(el)el.classList.toggle('active',m===id);});
    ['btnPlay','btnAdmin','btnLumi','btnWrite','btnPron'].forEach(id=>{const el=document.getElementById(id);if(el)el.classList.remove('active');});
    const activeBtn=document.getElementById('btn'+m.charAt(0).toUpperCase()+m.slice(1));
    if(activeBtn)activeBtn.classList.add('active');
    document.getElementById('gridBg').style.display=m==='lumi'?'none':'';
    document.body.classList.toggle('lumi-mode',m==='lumi');
    if(m==='admin')Admin.render();
    if(m==='play'){Game.rebuildCatPills();Game.next();}
    if(m==='lumi')Lumi.onOpen();
    if(m==='write')Write.onOpen();
    if(m==='pron')Pron.onOpen();
  },
  closeModal(){document.getElementById('levelModal').style.display='none';Game.next();}
};

// ============================================================
// SHARE
// ============================================================
const Share={
  copyLink(){
    const words=Store.getWords();if(!words.length){Utils.toast('❌ لا توجد كلمات');return;}
    try{
      const compact=words.map(w=>[w.type,w.article||'',w.word,w.meaning,w.cat||'']);
      const json=JSON.stringify(compact),encoded=btoa(unescape(encodeURIComponent(json)));
      const url=window.location.href.split('?')[0].split('#')[0]+'?d='+encoded;
      if(url.length>50000){Utils.toast('⚠️ الكلمات كثيرة جداً');return;}
      if(navigator.clipboard&&navigator.clipboard.writeText){
        navigator.clipboard.writeText(url).then(()=>{const el=document.getElementById('shareStatus');if(el){el.innerText=`✅ تم نسخ الرابط! يحتوي على ${words.length} كلمة`;el.style.display='block';setTimeout(()=>el.style.display='none',4000);}});
      }
    }catch(e){Utils.toast('❌ فشل النسخ');}
  },
  importFromURL(){
    try{
      const params=new URLSearchParams(window.location.search),d=params.get('d');if(!d)return false;
      const json=decodeURIComponent(escape(atob(d))),compact=JSON.parse(json);
      if(!Array.isArray(compact)||!compact.length)return false;
      const existing=Store.getWords();let added=0;
      compact.forEach(([type,article,word,meaning,cat])=>{if(!word||!meaning)return;if(!existing.find(w=>w.word.toLowerCase()===word.toLowerCase())){existing.push({id:Utils.uid(),type,article,word,meaning,cat:cat||'عام'});added++;}});
      if(added>0){Store.saveWords(existing);window.history.replaceState({},'',window.location.pathname);return added;}
      window.history.replaceState({},'',window.location.pathname);return 0;
    }catch(e){return false;}
  }
};

// ============================================================
// SAVE FILE
// ============================================================
const SaveFile={
  download(){
    const words=Store.getWords();if(!words.length){Utils.toast('❌ لا توجد كلمات');return;}
    let html=document.documentElement.outerHTML;
    const wordsJSON=JSON.stringify(words,null,2);
    const marker='/* __EMBEDDED_WORDS_START__ */';
    const markerEnd='/* __EMBEDDED_WORDS_END__ */';
    if(html.includes(marker)){const re=/\/\* __EMBEDDED_WORDS_START__ \*\/[\s\S]*?\/\* __EMBEDDED_WORDS_END__ \*\//;html=html.replace(re,`${marker}\nStore.saveWords(${wordsJSON});\n${markerEnd}`);}
    else{html=html.replace('seedData();',`${marker}\nStore.saveWords(${wordsJSON});\n${markerEnd}\nseedData();`);}
    const blob=new Blob([html],{type:'text/html;charset=utf-8'});
    const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='DeutschMeister.html';a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),1000);
    Utils.toast(`✅ تم حفظ الملف بـ ${words.length} كلمة!`);
  }
};

// ============================================================
// SEED DATA
// ============================================================
function seedData(){
  if(!Store.getWords().length){
    Store.saveWords([
      {id:Utils.uid(),type:'noun',article:'der',word:'Läufer',meaning:'عداء / متسابق',cat:'رياضة'},
      {id:Utils.uid(),type:'noun',article:'der',word:'Traum',meaning:'الحلم',cat:'مشاعر'},
      {id:Utils.uid(),type:'noun',article:'das',word:'Datum',meaning:'التاريخ',cat:'وقت'},
      {id:Utils.uid(),type:'noun',article:'das',word:'Bild',meaning:'الصورة',cat:'أشياء'},
      {id:Utils.uid(),type:'noun',article:'der',word:'Durst',meaning:'العطش',cat:'مشاعر'},
      {id:Utils.uid(),type:'noun',article:'die',word:'Enkel',meaning:'حفيد / أحفاد',cat:'عائلة'},
      {id:Utils.uid(),type:'noun',article:'die',word:'Faulheit',meaning:'الكسل',cat:'صفات'},
      {id:Utils.uid(),type:'noun',article:'die',word:'Freude',meaning:'الفرح / البهجة',cat:'مشاعر'},
      {id:Utils.uid(),type:'noun',article:'der',word:'Vogel',meaning:'العصفور',cat:'حيوانات'},
      {id:Utils.uid(),type:'noun',article:'der',word:'Kamm',meaning:'المشط',cat:'أشياء'},
      {id:Utils.uid(),type:'noun',article:'die',word:'Nase',meaning:'الأنف',cat:'جسم'},
      {id:Utils.uid(),type:'noun',article:'der',word:'Spiegel',meaning:'المرآة',cat:'منزل'},
      {id:Utils.uid(),type:'noun',article:'die',word:'Spinne',meaning:'العنكبوت',cat:'حيوانات'},
      {id:Utils.uid(),type:'noun',article:'der',word:'Stau',meaning:'ازدحام المرور',cat:'مدينة'},
      {id:Utils.uid(),type:'noun',article:'der',word:'Stein',meaning:'الحجر',cat:'طبيعة'},
      {id:Utils.uid(),type:'noun',article:'der',word:'Spaß',meaning:'المرح',cat:'مشاعر'},
      {id:Utils.uid(),type:'noun',article:'das',word:'Messer',meaning:'سكين',cat:'أشياء'},
      {id:Utils.uid(),type:'noun',article:'das',word:'Mädchen',meaning:'فتاة',cat:'أشخاص'},
      {id:Utils.uid(),type:'noun',article:'das',word:'Huhn',meaning:'دجاجة',cat:'حيوانات'},
      {id:Utils.uid(),type:'noun',article:'das',word:'Dach',meaning:'سقف',cat:'منزل'},
      {id:Utils.uid(),type:'noun',article:'der',word:'Fuchs',meaning:'ثعلب',cat:'حيوانات'},
      {id:Utils.uid(),type:'noun',article:'der',word:'Bär',meaning:'الدب',cat:'حيوانات'},
      {id:Utils.uid(),type:'noun',article:'das',word:'Bein',meaning:'رجل / ساق',cat:'جسم'},
      {id:Utils.uid(),type:'noun',article:'der',word:'Fuß',meaning:'قدم',cat:'جسم'},
      {id:Utils.uid(),type:'noun',article:'das',word:'Haar',meaning:'الشعر',cat:'جسم'},
      {id:Utils.uid(),type:'noun',article:'die',word:'Insel',meaning:'الجزيرة',cat:'طبيعة'},
      {id:Utils.uid(),type:'noun',article:'der',word:'Pfirsich',meaning:'الخوخ',cat:'طعام'},
      {id:Utils.uid(),type:'noun',article:'der',word:'Apfel',meaning:'التفاحة',cat:'طعام'},
      {id:Utils.uid(),type:'noun',article:'das',word:'Brot',meaning:'الخبز',cat:'طعام'},
      {id:Utils.uid(),type:'noun',article:'der',word:'Baum',meaning:'شجرة',cat:'طبيعة'},
      {id:Utils.uid(),type:'noun',article:'der',word:'Wald',meaning:'غابة',cat:'طبيعة'},
      {id:Utils.uid(),type:'noun',article:'die',word:'Wand',meaning:'حائط / جدار',cat:'منزل'},
      {id:Utils.uid(),type:'noun',article:'die',word:'Leute',meaning:'الناس',cat:'أشخاص'},
      {id:Utils.uid(),type:'noun',article:'der',word:'Tag',meaning:'اليوم',cat:'وقت'},
      {id:Utils.uid(),type:'noun',article:'die',word:'Ampel',meaning:'ضوء المرور',cat:'مدينة'},
      {id:Utils.uid(),type:'noun',article:'die',word:'Meinung',meaning:'الرأي',cat:'تواصل'},
      {id:Utils.uid(),type:'verb',article:'',word:'kaufen',meaning:'يشتري',cat:'تسوق'},
      {id:Utils.uid(),type:'verb',article:'',word:'messen',meaning:'يقيس',cat:'أفعال'},
      {id:Utils.uid(),type:'verb',article:'',word:'fördern',meaning:'يدعم / يرقى',cat:'عمل'},
      {id:Utils.uid(),type:'verb',article:'',word:'vergleichen',meaning:'يقارن',cat:'تفكير'},
      {id:Utils.uid(),type:'verb',article:'',word:'laufen',meaning:'يركض / يجري',cat:'رياضة'},
      {id:Utils.uid(),type:'adj',article:'',word:'frei',meaning:'حر',cat:'صفات'},
      {id:Utils.uid(),type:'adj',article:'',word:'jung',meaning:'شاب / صغير السن',cat:'صفات'},
      {id:Utils.uid(),type:'adj',article:'',word:'willkommen',meaning:'مرحباً',cat:'تواصل'},
      {id:Utils.uid(),type:'adj',article:'',word:'spät',meaning:'متأخر',cat:'وقت'},
      {id:Utils.uid(),type:'adj',article:'',word:'klug',meaning:'ذكي',cat:'صفات'},
      {id:Utils.uid(),type:'adj',article:'',word:'traurig',meaning:'حزين',cat:'مشاعر'},
      {id:Utils.uid(),type:'adj',article:'',word:'reich',meaning:'غني',cat:'صفات'},
      {id:Utils.uid(),type:'adj',article:'',word:'böse',meaning:'غاضب / شرير',cat:'مشاعر'},
      {id:Utils.uid(),type:'adj',article:'',word:'arm',meaning:'فقير',cat:'صفات'},
      {id:Utils.uid(),type:'adj',article:'',word:'neu',meaning:'جديد',cat:'صفات'},
      {id:Utils.uid(),type:'adj',article:'',word:'bunt',meaning:'ملون',cat:'ألوان'},
      {id:Utils.uid(),type:'adj',article:'',word:'bald',meaning:'قريباً',cat:'وقت'},
    ]);
  }
}

// ============================================================
// INIT
// ============================================================
seedData();
TTS.init();

const imported = Share.importFromURL();
if(imported && imported > 0) Utils.toast(`✅ تم استيراد ${imported} كلمة جديدة!`);

document.addEventListener('DOMContentLoaded',()=>{
  Admin.render();
  Game.init();
  Lumi.init();
  Write.init();
  Pron.init();
  Pron.buildCatFilter();
  Game.rebuildCatPills();
});