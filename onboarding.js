// Each entry follows controls that are available on the current screen.
const helpSteps={
  landing:[['.cards a','ابدأ من إدارة المخزون والمحاسبة لتجهيز الحسابات والصناديق والمواد.'],['.cards a:nth-child(2)','بعد استلام المواد وتسعير الأصناف، افتح نقطة البيع لتسجيل المبيعات.']],
  home:[
    ['.hero h1','من هون بتتابع المقصف. للتجهيز أول مرة ابدأ بدليل الحسابات، وبعده افتح إعدادات الربط المحاسبي.'],
    ['.currency-dashboard h2','راجع سعر الدولار قبل عملية بعملة أجنبية. زر التحديث يطلب آخر سعر من المصدر.'],
    ['.kpis','راجع قيمة المخزون ورصيد الصندوق الرئيسي والمبلغ المستحق للموردين.']
  ],
  accounts:[['.pagehead h1','جهّز حسابات الصناديق والموردين والعملاء. زر اليمين على الحساب في الشجرة بيفتح إجراءات الفرع.'],['a[href="#accountMappings"].link, [href="#accountMappings"]:not(.navbtn)','افتح الربط وحدّد الحساب اللي رح تُرحّل عليه كل وظيفة.']],
  accountMappings:[['.pagehead h1','كل صف بيمثل وظيفة بيستخدمها النظام عند ترحيل فاتورة أو سند.'],['tbody tr:first-child, .panel th','عدّل الربط واكتب رقم الحساب أو اختاره من القائمة. مثلاً اربط الصناديق بـ 181 حتى تقدر تختار صندوقاً فرعياً عند الدفع.']],
  cash:[['[data-op="capital"]','بعد ربط الصناديق، سجّل إيداع رأس المال ليتوفر رصيد للشراء.'],['[data-currency-action="mainCash"]','حدّد الصندوق اللي بدك تتابع رصيده على الرئيسية.'],['[data-currency-action="posCash"]','من هون بتحدّد صندوق قبض نقطة البيع. إذا اخترت صندوق بالليرة السورية، كل ما الكاشير يكبس «قبض نقدي» بينضاف مبلغ البيعة لهالصندوق.'],['[data-op="transfer"]','لنقل رصيد بين صندوقين اختر صندوق المصدر والوجهة وراجع سعر الصرف.']],
  currencies:[['.pagehead h1','الليرة السورية هي عملة الدفاتر. عرّف العملات اللي رح تستخدمها بالصناديق.'],['[data-currency-action="add"]','أدخل رمز العملة واسمها ولونها، ثم اربطها بالصندوق من واجهة الصناديق.']],
  catalog:[['.catalog-panel .panelhead','هون بتنظّم الأصناف اللي بتظهر بنقطة البيع. اضغط يمين على عنوان مجموعات البيع لإضافة مجموعة رئيسية.'],['.catalog-panel:nth-of-type(2) .panelhead','عرّف المواد اللي بتشتريها، مثل الخبز والجبنة. بعدها أضف سندويشة ضمن مجموعات البيع وحدّد مكوّناتها.']],
  stock:[['[data-op="receive"]','أدخل فاتورة الشراء بكميات المواد وتكلفتها. اختر المورد ووزّع الدفعة بين الصناديق أو اترك جزءاً على الحساب.'],['a[href="#production"].link','بعد استلام المكونات افتح أوامر التصنيع لتجهيز السندويشات.']],
  production:[['.pagehead h1','أمر التصنيع يسحب كميات الوصفة من المخزون ويضيف المنتج الجاهز بتكلفة مكوّناته.'],['[data-op="prep"]','اختر المنتج والكمية وراجع توفر المكوّنات قبل الترحيل.']],
  pricing:[['.pagehead h1','راجع تكلفة السندويشة بعد شراء المكوّنات وحدّد سعر بيعها قبل فتح نقطة البيع.'],['[data-op="policy"]','اضبط طريقة اقتراح الأسعار والتقريب وكيفية التعامل مع البيع بخسارة.']],
  history:[['.pagehead h1','تتبّع تسلسل الشراء والتصنيع والبيع. افتح رقم المستند لمراجعة تفاصيله.'],['input[type="date"]','اختر بداية الفترة ونهايتها لتضييق البحث عن الحركة.']],
  reports:[['.reportcontrols','حدّد الفترة لمراجعة أثر العمليات على الإيراد والتكلفة والأرصدة.'],['[data-report="ledger"], .filters','اختر دفتر الأستاذ ثم الحساب لتتبع مدينه ودائنه والرصيد بعد كل حركة.']],
  accountReport:[['.pagehead h1','راجع الحسابات الموجودة بالدليل مع أرصدتها.'],['.reportcontrols','اكتب رقم الحساب أو اختَر الحساب المطلوب لتضييق النتائج.']],
  pos:[['#posBarcode','ابحث عن الصنف بالاسم أو امسح الباركود واضغط Enter لإضافته للسلة. تكرار المسح يزيد الكمية.'],['.sale-groups','اختَر مجموعة لتصفية البطاقات واضغط على المنتج لإضافته.'],['.basket-head','راجع الأصناف وعدّل الكميات أو احذف سطراً قبل القبض.'],['#basketMethod','اختَر القبض النقدي أو البيع على الحساب أو توزيع الدفعة بين الصناديق.'],['[data-checkout]','أتمّ البيع لإصدار إيصال واحد بكل أصناف السلة.']],
  receipts:[['.pagehead h1','هون بتلاقي فواتير البيع اللي ترحّلت من نقطة البيع.'],['[data-doc]','افتح رقم الفاتورة لمراجعة الكمية والسعر وطريقة الدفع.']]
};

function installPageHelp(landing=false){
  const practiceMode=!landing&&demoMode;
  const header=document.querySelector('.headend');
  const replay=document.createElement('button');
  replay.className='secondary';replay.textContent='شرح الصفحة';
  header.prepend(replay);

  const overlay=document.createElement('dialog');
  overlay.id='pageTour';
  overlay.setAttribute('aria-labelledby','tourTitle');
  overlay.innerHTML='<div class="tour-light"></div><section class="tour-card"><small></small><h2 id="tourTitle"></h2><p></p><div class="actions"><button class="primary" data-next>التالي</button><button class="secondary" data-back>السابق</button><button class="link" data-close>إغلاق الشرح</button></div></section>';
  document.body.append(overlay);
  const card=overlay.querySelector('.tour-card'),light=overlay.firstElementChild;
  const follow=document.createElement('a');
  follow.className='primary tour-follow';
  card.querySelector('.actions').prepend(follow);
  const workflow={
    landing:['admin/','إدارة المخزون والمحاسبة'],home:['#accounts','دليل الحسابات'],
    accounts:['#accountMappings','ربط وظائف الترحيل'],accountMappings:['#currencies','تعريف العملات'],
    currencies:['#cash','تجهيز الصناديق'],cash:['#catalog','تعريف المواد'],
    catalog:['#stock','استلام المشتريات'],stock:['#production','تصنيع المنتجات'],
    production:['#pricing','تسعير الأصناف'],pricing:['../pos/','نقطة البيع'],
    pos:['#receipts','مراجعة فاتورة البيع'],receipts:['../admin/#history','تتبّع الحركات'],
    history:['#reports','مراجعة التقارير']
  };
  const next=card.querySelector('[data-next]'),back=card.querySelector('[data-back]');
  let current='',steps=[],index=0,seenKey='';
  function locate(){return document.querySelector(steps[index][0]);}
  function position(){
    if(!overlay.open)return;
    const rect=locate()?.getBoundingClientRect();
    if(!rect)return;
    const w=innerWidth,h=innerHeight;
    Object.assign(light.style,{top:(rect.top-3)+'px',left:(rect.left-3)+'px',width:(rect.width+6)+'px',height:(rect.height+6)+'px'});
    const posBelow=rect.bottom+12;
    const y=posBelow+card.offsetHeight<=h-8?posBelow:rect.top-card.offsetHeight-12;
    card.style.top=Math.max(8,Math.min(h-card.offsetHeight-8,y))+'px';
    card.style.left=Math.max(8,Math.min(w-card.offsetWidth-8,rect.right-card.offsetWidth))+'px';
  }
  function show(){
    locate().scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
    card.querySelector('small').textContent=(index+1)+' / '+steps.length;
    card.querySelector('h2').textContent=landing?'اختيار الواجهة':pages[page][0];
    card.querySelector('p').textContent=steps[index][1];
    const destination=workflow[current];
    follow.hidden=index!==steps.length-1||!destination;
    if(destination){
      const [path,title]=destination;
      follow.href=practiceMode&&path.startsWith('../')?path.replace(/\/(#|$)/,'/?demo=1$1'):path;
      follow.textContent='تابع إلى '+title+' ←';
    }
    back.hidden=index===0;
    next.hidden=!follow.hidden;
    next.textContent=index===steps.length-1?'إنهاء الشرح':'التالي';
    position();(follow.hidden?next:follow).focus({preventScroll:true});
  }
  function finish(){localStorage.setItem(seenKey,'1');overlay.close();}
  const continuationKey='maqsaf-tour-next-url';
  let tourTimer;
  function start(){
    clearTimeout(tourTimer);
    steps=helpSteps[current].filter(([selector])=>document.querySelector(selector));
    if(!steps.length)return;
    index=0;overlay.showModal();show();
  }
  function route(){
    const routeName=landing?'landing':isPos&&page==='home'?'pos':page;
    if(current===routeName)return;
    clearTimeout(tourTimer);
    if(overlay.open)overlay.close();
    current=routeName;seenKey=landing?'maqsaf-tour-v1-landing':key+'-tour-v1-'+(isPos?'pos':'admin')+'-'+current;
    const continued=sessionStorage.getItem(continuationKey)===location.href;
    sessionStorage.removeItem(continuationKey);
    if(continued||!localStorage.getItem(seenKey))tourTimer=setTimeout(start,500);
  }
  follow.onclick=()=>{
    sessionStorage.setItem(continuationKey,follow.href);
    finish();
  };
  next.onclick=()=>index===steps.length-1?finish():(index++,show());
  back.onclick=()=>{if(index){index--;show();}};
  card.querySelector('[data-close]').onclick=finish;
  overlay.addEventListener('cancel',e=>{e.preventDefault();finish();});
  overlay.addEventListener('click',e=>{if(!card.contains(e.target))finish();});
  window.addEventListener('resize',position);
  window.addEventListener('scroll',position,true);
  window.addEventListener('hashchange',route);
  replay.onclick=start;
  installPageMenu(replay,landing);
  route();
}

function installPageMenu(replay,landing){
  const main=document.querySelector('main');
  const menu=document.createElement('div');
  menu.className='page-menu';menu.setAttribute('popover','auto');menu.setAttribute('role','menu');menu.setAttribute('aria-label','إجراءات الصفحة');
  document.body.append(menu);
  const controls='button:not([disabled]), a[href]';
  main.addEventListener('contextmenu',event=>{
    const target=event.target;
    if(event.defaultPrevented||target.closest('[data-tree-account],input,textarea,select,[contenteditable=true]'))return;
    const choices=new Map();
    function add(el){
      const label=el?.getAttribute('aria-label')||el?.title||el?.textContent.trim();
      if(label&&!choices.has(label))choices.set(label,el);
    }
    const row=target.closest('tr,.tree-item,.log,.basket-row');
    const branch=target.closest('.tree-branch');
    const section=target.closest('.panel');
    const local=row||branch?.querySelector(':scope > .tree-body > .tree-actions');
    const collect=scope=>scope?.querySelectorAll(controls).forEach(add);
    collect(local);
    if(target.closest('.register')){add(target.closest('.product-tile:not(:disabled)'));add(main.querySelector('[data-checkout]:not(:disabled)'));}
    if(section){
      section.querySelectorAll(':scope > .panelhead,:scope > .filters,:scope > .reportcontrols').forEach(collect);
      if(section.matches('.currency-dashboard'))collect(section);
    }
    if(landing)collect(main.querySelector('.cards'));
    if(!landing&&!section&&!row && page==='catalog') main.querySelectorAll('.catalog-panel .panelhead button').forEach(el=>{
      choices.set(el.textContent.trim()+' · '+el.closest('.panelhead').querySelector('h2').textContent,el);
    });
    main.querySelectorAll('.pagehead,.hero').forEach(collect);
    if(!choices.size)main.querySelectorAll('.panelhead a, .filters button, .reportcontrols button').forEach(add);
    add(replay);
    event.preventDefault();
    menu.replaceChildren();
    for(const [label,control] of choices){
      const b=document.createElement('button');b.textContent=label;b.setAttribute('role','menuitem');
      b.onclick=()=>{menu.hidePopover();if(control.isConnected)control.click();};
      menu.append(b);
    }
    menu.showPopover();
    menu.style.left=Math.max(4,Math.min(event.clientX,innerWidth-menu.offsetWidth-4))+'px';
    menu.style.top=Math.max(4,Math.min(event.clientY,innerHeight-menu.offsetHeight-4))+'px';
    menu.firstElementChild.focus();
  });
  menu.addEventListener('keydown',e=>{
    if(!['ArrowDown','ArrowUp'].includes(e.key))return;
    e.preventDefault();
    const entries=[...menu.children],i=entries.indexOf(document.activeElement);
    entries[(i+(e.key==='ArrowDown'?1:-1)+entries.length)%entries.length].focus();
  });
  window.addEventListener('hashchange',()=>menu.hidePopover());
}
