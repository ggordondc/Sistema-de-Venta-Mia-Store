/* MIA STORE 2.2 - módulos complementarios. Datos guardados localmente. */
const extraKey='ms_extras_v22';
const extraDefault=()=>({repairs:[],suppliers:[],purchases:[],tasks:[],cash:{open:false,opening:0,movements:[],sessions:[]},users:[],activeUser:null});
let extra;
try {extra={...extraDefault(),...(JSON.parse(localStorage.getItem(extraKey))||{})};}catch(e){extra=extraDefault();}
extra.cash={...extraDefault().cash,...(extra.cash||{})};
function createAutomaticBackup(){
  const now=Date.now();
  const last=Number(localStorage.getItem('ms_auto_backup_last')||0);
  if(now-last<24*60*60*1000)return;
  try{
    const backups=JSON.parse(localStorage.getItem('ms_auto_backups')||'[]');
    let authSnapshot=null;
    try{authSnapshot=authStore;}catch{}
    backups.unshift({created:new Date().toISOString(),config,products,clients,sales,categories,extras:extra,auth:authSnapshot});
    localStorage.setItem('ms_auto_backups',JSON.stringify(backups.slice(0,5)));
    localStorage.setItem('ms_auto_backup_last',String(now));
  }catch(e){showToast('No se pudo crear la copia automática.',true);}
}
createAutomaticBackup();
window.addEventListener('beforeunload',createAutomaticBackup);
function renderAutomaticBackups(){
  const box=document.getElementById('automatic-backups');if(!box)return;
  box.replaceChildren();
  let backups=[];try{backups=JSON.parse(localStorage.getItem('ms_auto_backups')||'[]');}catch{}
  if(!backups.length){box.append(node('p','Aún no hay copias automáticas.','section-hint'));return;}
  backups.forEach((backup,index)=>{
    const row=node('div',undefined,'addon-item');
    const info=node('div');info.append(node('strong',`Copia automática ${index+1}`),node('small',new Date(backup.created).toLocaleString('es-PE')));
    row.append(info);box.append(row);
  });
}
setTimeout(renderAutomaticBackups,250);
function saveExtra(){try{localStorage.setItem(extraKey,JSON.stringify(extra));}catch(e){showToast('No se pudo guardar: almacenamiento lleno.',true);}}
const money=n=>'S/ '+Number(n||0).toFixed(2);
const el=id=>document.getElementById(id);
const newId=()=>Date.now()+Math.random();
const localDate=d=>new Date(d).toLocaleDateString('es-PE');
const isoDay=d=>{const x=new Date(d);return `${x.getFullYear()}-${String(x.getMonth()+1).padStart(2,'0')}-${String(x.getDate()).padStart(2,'0')}`;};
function node(tag,text,cls){const e=document.createElement(tag);if(text!==undefined)e.textContent=String(text);if(cls)e.className=cls;return e;}
function button(text,fn,cls='btn btn-outline btn-sm'){const b=node('button',text,cls);b.type='button';b.addEventListener('click',fn);return b;}
function itemList(id,records,display,actions){const box=el(id);box.replaceChildren();if(!records.length){box.append(node('p','Sin registros.','section-hint'));return;}records.forEach(record=>{const row=node('div',undefined,'addon-item');const info=node('div');info.append(node('strong',display(record)[0]));info.append(node('small',display(record)[1]));const controls=node('div',undefined,'addon-buttons');(actions?.(record)||[]).forEach(b=>controls.append(b));row.append(info,controls);box.append(row);});}
function kpis(id,data){const box=el(id);box.replaceChildren();data.forEach(([title,value])=>{const tile=node('div',undefined,'addon-kpi');tile.append(node('small',title),node('strong',value));box.append(tile);});}
function bars(id,data){const box=el(id);box.replaceChildren();const max=Math.max(1,...data.map(x=>x[1]));const legend=node('div',undefined,'chart-legend');legend.append(node('span','● Ventas'));box.append(legend);data.forEach(([label,value])=>{const col=node('div',undefined,'chart-col');col.title=`${label}: ${money(value)}`;col.setAttribute('aria-label',`${label}: ${money(value)}`);const v=node('strong',money(value));const bar=node('div',undefined,'chart-bar');bar.style.height=Math.max(3,Math.round(105*value/max))+'px';col.append(v,bar,node('small',label));box.append(col);});}
function soldSummary(){const m=new Map();sales.forEach(s=>(s.items||[]).forEach(i=>{const k=String(i.id);const old=m.get(k)||{name:i.name,qty:0,total:0,cost:0,cat:'Otros'};const p=products.find(x=>String(x.id)===k);old.qty+=Number(i.qty)||0;old.total+=(Number(i.qty)||0)*(Number(i.price)||0);old.cost+=(Number(i.qty)||0)*Number(p?.cost||0);old.cat=p?.cat||'Otros';m.set(k,old);}));return [...m.values()].sort((a,b)=>b.qty-a.qty);}
function renderDashboard(){
  const today=isoDay(new Date());
  const todaySales=sales.filter(s=>isoDay(s.date)===today);
  const total=todaySales.reduce((a,s)=>a+Number(s.total),0);
  const yesterday=new Date(); yesterday.setDate(yesterday.getDate()-1);
  const yesterdaySales=sales.filter(s=>isoDay(s.date)===isoDay(yesterday));
  const yesterdayTotal=yesterdaySales.reduce((a,s)=>a+Number(s.total),0);
  const change=yesterdayTotal>0?(total-yesterdayTotal)/yesterdayTotal*100: (total>0?100:0);
  const comparison=document.getElementById('dashboard-comparison');
  if(comparison){
    comparison.innerHTML=`
      <div><span>Ayer</span><strong>${money(yesterdayTotal)}</strong></div>
      <div><span>Hoy</span><strong>${money(total)}</strong></div>
      <div class="${change>=0?'positive':'negative'}"><span>Variación</span><strong>${change>=0?'↑':'↓'} ${Math.abs(change).toFixed(1)}%</strong></div>
    `;
  }
  const todayCost=todaySales.reduce((a,s)=>a+(s.items||[]).reduce((b,i)=>b+Number(products.find(p=>p.id===i.id)?.cost||0)*i.qty,0),0);
  kpis('dash-kpis',[
    ['Ventas de hoy',money(total)],
    ['Ganancia bruta estimada',money(total-todayCost)],
    ['Comprobantes',todaySales.length],
    ['Stock crítico',products.filter(p=>p.stock<=2).length]
  ]);
  const kpiCards=document.querySelectorAll('#dash-kpis .addon-kpi');
  kpiCards.forEach((card,index)=>{
    card.classList.add('dashboard-kpi-card',`dashboard-kpi-${index+1}`);
  });
  const dates=Array.from({length:7},(_,i)=>{const d=new Date();d.setDate(d.getDate()-(6-i));return [isoDay(d),d.toLocaleDateString('es-PE',{day:'2-digit',month:'2-digit'})];});
  bars('dash-chart',dates.map(([key,label])=>[label,sales.filter(s=>isoDay(s.date)===key).reduce((a,s)=>a+Number(s.total),0)]));
  itemList('dash-alerts',products.filter(p=>p.stock<=3).slice(0,15),p=>[p.name,`${p.stock} unidades · ${p.cat}`]);
  itemList('dash-top',soldSummary().slice(0,5),p=>[p.name,`${p.qty} unidades vendidas · ${money(p.total)}`]);
  document.querySelectorAll('#dash-alerts .addon-item').forEach(row=>row.classList.add('dashboard-alert-row'));
  document.querySelectorAll('#dash-top .addon-item').forEach(row=>row.classList.add('dashboard-top-row'));
  renderDashboardTasks();
}

function renderDashboardTasks(){
  const box=document.getElementById('dashboard-tasks');
  if(!box)return;
  box.replaceChildren();
  if(!extra.tasks.length){box.append(node('p','No hay tareas pendientes.','section-hint'));return;}
  extra.tasks.slice().reverse().forEach(task=>{
    const row=node('label',undefined,'dashboard-task');
    const check=document.createElement('input');check.type='checkbox';check.checked=!!task.done;
    check.addEventListener('change',()=>{task.done=check.checked;saveExtra();renderDashboardTasks();});
    row.append(check,node('span',task.text,task.done?'done':''));
    box.append(row);
  });
}
function addDashboardTask(){
  const input=document.getElementById('dashboard-task-input');
  const text=input?.value.trim();
  if(!text)return showToast('Escribe una tarea.',true);
  extra.tasks.push({id:newId(),text,done:false,created:new Date().toISOString()});
  saveExtra();input.value='';renderDashboardTasks();
}
function renderAdvanced(){const sold=soldSummary();const total=sales.reduce((a,s)=>a+Number(s.total),0);const cost=sold.reduce((a,i)=>a+i.cost,0);kpis('advanced-kpis',[['Ingresos',money(total)],['Costo estimado',money(cost)],['Margen bruto estimado',money(total-cost)],['Unidades vendidas',sold.reduce((a,p)=>a+p.qty,0)]]);const cats={};sold.forEach(x=>cats[x.cat]=(cats[x.cat]||0)+x.total);bars('category-chart',Object.entries(cats).sort((a,b)=>b[1]-a[1]).slice(0,10));itemList('advanced-products',sold.slice(0,15),p=>[p.name,`${p.qty} uds. · ${money(p.total)} · margen estimado ${money(p.total-p.cost)}`]);}
function renderRepairs(){itemList('repair-list',extra.repairs.slice().reverse(),r=>[`${r.client} · ${r.device}`,`${r.status} · ${r.problem} · ${money(r.budget)} · Entrega: ${r.due||'Sin fecha'}`],r=>[button('Editar',()=>{const f=el('repair-form');Object.keys(r).forEach(k=>{if(f.elements[k])f.elements[k].value=r[k]});f.scrollIntoView({behavior:'smooth',block:'center'});}),button('Eliminar',async()=>{if(!await miaConfirm('¿Eliminar esta orden de servicio?',{title:'Eliminar orden',acceptText:'Eliminar'}))return;extra.repairs=extra.repairs.filter(x=>x.id!==r.id);saveExtra();renderRepairs();},'btn btn-danger btn-sm')]);}
el('repair-form').addEventListener('submit',e=>{e.preventDefault();const f=e.currentTarget;const obj=Object.fromEntries(new FormData(f));obj.budget=Number(obj.budget||0);if(!Number.isFinite(obj.budget)||obj.budget<0)return showToast('Presupuesto inválido.',true);if(obj.id){const old=extra.repairs.find(x=>String(x.id)===obj.id);if(old)Object.assign(old,obj);}else extra.repairs.push({...obj,id:newId(),created:new Date().toISOString()});saveExtra();f.reset();renderRepairs();showToast('Orden guardada.');});
function cashBalance(){return Number(extra.cash.opening)+extra.cash.movements.reduce((a,m)=>a+(m.kind==='gasto'?-1:1)*Number(m.amount),0);}
function cashTotals(){
  const movements=extra.cash.movements||[];
  const income=movements.filter(m=>m.kind!=='gasto').reduce((sum,m)=>sum+Number(m.amount||0),0);
  const expenses=movements.filter(m=>m.kind==='gasto').reduce((sum,m)=>sum+Number(m.amount||0),0);
  return {income,expenses};
}
function renderCash(){
  const c=extra.cash;
  const totals=cashTotals();
  const from=document.getElementById('cash-filter-from')?.value||'';
  const to=document.getElementById('cash-filter-to')?.value||'';
  const kind=document.getElementById('cash-filter-kind')?.value||'todos';
  const filtered=(c.movements||[]).filter(m=>{
    const day=isoDay(m.date);
    return (!from||day>=from)&&(!to||day<=to)&&(kind==='todos'||m.kind===kind);
  });
  const filteredIncome=filtered.filter(m=>m.kind!=='gasto').reduce((sum,m)=>sum+Number(m.amount||0),0);
  const filteredExpenses=filtered.filter(m=>m.kind==='gasto').reduce((sum,m)=>sum+Number(m.amount||0),0);
  kpis('cash-status',[
    ['Estado',c.open?'Abierta':'Cerrada'],
    ['Saldo inicial',money(c.opening)],
    ['Ingresos filtrados',money(filteredIncome)],
    ['Gastos filtrados',money(filteredExpenses)],
    ['Total al cierre',money(cashBalance())],
    ['Movimientos filtrados',filtered.length]
  ]);
  itemList('cash-history',filtered.slice().reverse().slice(0,40),m=>{
    const isExpense=m.kind==='gasto';
    return [`${isExpense?'Gasto (sale de caja)':'Ingreso (entra a caja)'} · ${isExpense?'−':'+'}${money(m.amount)}`,`${m.note} · ${localDate(m.date)}`];
  });
}
function openCash(){if(extra.cash.open)return showToast('La caja ya está abierta.',true);const value=Number(el('cash-opening').value);if(!Number.isFinite(value)||value<0)return showToast('Saldo inicial inválido.',true);extra.cash={open:true,opening:value,movements:[],sessions:extra.cash.sessions||[],started:new Date().toISOString()};saveExtra();renderCash();showToast('Caja abierta.');}
async function closeCash(){
  if(!extra.cash.open)return showToast('La caja ya está cerrada.',true);
  const totals=cashTotals();
  const closing=cashBalance();
  if(!await miaConfirm(`Cerrar caja\nSaldo inicial: ${money(extra.cash.opening)}\nIngresos: ${money(totals.income)}\nGastos: ${money(totals.expenses)}\nTotal al cierre: ${money(closing)}\n\n¿Confirmar cierre?`,{title:'Cerrar caja',acceptText:'Cerrar caja'}))return;
  extra.cash.sessions.push({
    started:extra.cash.started,
    ended:new Date().toISOString(),
    opening:Number(extra.cash.opening),
    income:totals.income,
    expenses:totals.expenses,
    closing,
    movements:extra.cash.movements
  });
  extra.cash.open=false;
  saveExtra();
  renderCash();
  showToast(`Caja cerrada. Total: ${money(closing)}.`);
}
el('cash-form').addEventListener('submit',e=>{e.preventDefault();if(!extra.cash.open)return showToast('Abre la caja primero.',true);const f=e.currentTarget;const d=Object.fromEntries(new FormData(f));const amount=Number(d.amount);if(!Number.isFinite(amount)||amount<=0)return showToast('Importe inválido.',true);extra.cash.movements.push({...d,amount,id:newId(),date:new Date().toISOString()});saveExtra();f.reset();renderCash();});
function renderPurchases(){const sup=el('purchase-supplier'),prod=el('purchase-product');const prevSup=sup.value,prevProd=prod.value;sup.replaceChildren();prod.replaceChildren();extra.suppliers.forEach(x=>sup.add(new Option(x.name,String(x.id))));products.forEach(x=>prod.add(new Option(`${x.name} (${x.stock})`,String(x.id))));if([...sup.options].some(o=>o.value===prevSup))sup.value=prevSup;if([...prod.options].some(o=>o.value===prevProd))prod.value=prevProd;itemList('supplier-list',extra.suppliers,x=>[x.name,`${x.doc||''} · ${x.phone||''}`],x=>[button('Eliminar',async()=>{if(!await miaConfirm('¿Eliminar proveedor?',{title:'Eliminar proveedor',acceptText:'Eliminar'}))return;extra.suppliers=extra.suppliers.filter(y=>y.id!==x.id);saveExtra();renderPurchases();},'btn btn-danger btn-sm')]);itemList('purchase-list',extra.purchases.slice().reverse().slice(0,30),x=>[`${x.productName} · ${x.qty} unidades`,`${x.supplierName} · ${money(x.qty*x.cost)} · ${localDate(x.date)}`]);}
el('supplier-form').addEventListener('submit',e=>{e.preventDefault();const f=e.currentTarget,d=Object.fromEntries(new FormData(f));extra.suppliers.push({...d,id:newId()});saveExtra();f.reset();renderPurchases();});
el('purchase-form').addEventListener('submit',async e=>{e.preventDefault();const f=e.currentTarget,d=Object.fromEntries(new FormData(f));const qty=Number(d.qty),cost=Number(d.cost);const product=products.find(x=>String(x.id)===d.product),supplier=extra.suppliers.find(x=>String(x.id)===d.supplier);if(!product||!supplier||!Number.isInteger(qty)||qty<1||!Number.isFinite(cost)||cost<0)return showToast('Compra inválida.',true);if(!await miaConfirm(`Registrar ${qty} unidades de ${product.name} por ${money(qty*cost)}?`,{title:'Registrar compra',acceptText:'Registrar',danger:false}))return;product.stock+=qty;product.cost=cost;extra.purchases.push({id:newId(),date:new Date().toISOString(),qty,cost,productId:product.id,productName:product.name,supplierId:supplier.id,supplierName:supplier.name});saveData();saveExtra();f.reset();renderPurchases();renderInventory();renderPOS();showToast('Compra registrada y stock actualizado.');});
/* Usuarios locales: perfiles para la interfaz, no autenticación de servidor. */
/* Copia de seguridad JSON: no se incluyen los datos privados de otros sitios. */
function exportBackup(){const payload={format:'MIA_STORE_BACKUP',version:2,created:new Date().toISOString(),config,products,clients,sales,categories,extras:extra,auth:authStore};const blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=`mia_store_respaldo_${isoDay(new Date())}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),3000);}
async function importBackup(event){const input=event.target,file=input.files?.[0];if(!file)return;try{if(file.size>15*1024*1024)throw Error('Archivo demasiado grande.');const data=JSON.parse(await file.text());if(data.format!=='MIA_STORE_BACKUP'||!Array.isArray(data.products)||!Array.isArray(data.clients)||!Array.isArray(data.sales)||!Array.isArray(data.categories)||!data.config||typeof data.config!=='object'||!data.extras||typeof data.extras!=='object')throw Error('No es un respaldo compatible.');if(!await miaConfirm('Esto reemplazará todos los datos actuales. ¿Continuar?',{title:'Restaurar respaldo',acceptText:'Restaurar'}))return;config=data.config;products=data.products;clients=data.clients;sales=data.sales;categories=data.categories;extra={...extraDefault(),...data.extras};extra.cash={...extraDefault().cash,...(extra.cash||{})};if(data.auth&&Array.isArray(data.auth.accounts))authStore=data.auth;saveAuth();saveData();saveExtra();applyConfigUI();refreshCategories();renderPOS();renderInventory();renderClients();logoutLocal();showToast('Respaldo restaurado. Inicia sesión nuevamente.');}catch(e){showToast(e.message||'Error de respaldo.',true);}finally{input.value='';}}
/* Integración de nuevos módulos con navegación y ventas existentes. */
const originalSwitchTab=switchTab;
switchTab=function(id){if(!isAdmin()&&['config','seguridad','respaldo','compras','analitica','reportes'].includes(id))return showToast('Esta sección requiere perfil administrador.',true);originalSwitchTab(id);if(typeof syncMenuIndicator==="function")syncMenuIndicator(id);if(id==='dashboard')renderDashboard();if(id==='analitica')renderAdvanced();if(id==='servicio')renderRepairs();if(id==='caja')renderCash();if(id==='compras')renderPurchases();if(id==='seguridad')renderUsers();if(id==='respaldo')renderAutomaticBackups();};
const originalEmitSale=emitSale;
emitSale=function(){const before=sales.length;originalEmitSale();if(sales.length>before&&extra.cash.open){const s=sales[0];if(s.payment==='Efectivo'){extra.cash.movements.push({id:newId(),kind:'ingreso',note:`Venta ${s.number}`,amount:Number(s.total),date:s.date,saleId:s.id});saveExtra();}}};
const originalDeleteAllSales=deleteAllSales;
deleteAllSales=function(){if(!isAdmin())return showToast('Solo administrador.',true);originalDeleteAllSales();};
const originalSaveConfig=saveConfig;
saveConfig=function(){if(!isAdmin())return showToast('Solo administrador.',true);originalSaveConfig();};
const originalDeleteProduct=deleteProduct;
deleteProduct=function(id){if(!isAdmin())return showToast('Solo administrador.',true);originalDeleteProduct(id);};
/* No guardar PIN en exportaciones compartidas sin advertencia: el JSON es privado. */
renderDashboard();


/* Libro Excel integral: respaldo/restauración de los módulos de MÍA STORE.
   El archivo es una copia editable/importable; el almacenamiento activo sigue siendo local. */
async function exportExcelBackup(){
  try{
    if(typeof JSZip==='undefined')throw Error('No se encontró el componente Excel.');
    const sections={productos:products,clientes:clients,ventas:sales,categorias:categories,configuracion:config,modulos:extra,usuarios:authStore};
    const esc=v=>String(v??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
    const col=n=>{let x='';for(n++;n;n=Math.floor((n-1)/26))x=String.fromCharCode(65+(n-1)%26)+x;return x;};
    const rows=[['Módulo','Registro JSON','Nota'],['META',JSON.stringify({format:'MIA_STORE_EXCEL_BACKUP',version:1,created:new Date().toISOString()}),'No editar esta fila']];
    for(const [name,value] of Object.entries(sections)){
      if(Array.isArray(value)){for(const record of value)rows.push([name,JSON.stringify(record),'']);}
      else rows.push([name,JSON.stringify(value),'']);
    }
    const xmlRows=rows.map((row,i)=>`<row r="${i+1}">${row.map((v,j)=>`<c r="${col(j)}${i+1}" t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`).join('')}</row>`).join('');
    const zip=new JSZip();
    zip.file('[Content_Types].xml','<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>');
    zip.file('_rels/.rels','<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>');
    zip.file('xl/workbook.xml','<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Base MIA STORE" sheetId="1" r:id="rId1"/></sheets></workbook>');
    zip.file('xl/_rels/workbook.xml.rels','<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>');
    zip.file('xl/worksheets/sheet1.xml',`<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${xmlRows}</sheetData></worksheet>`);
    const blob=await zip.generateAsync({type:'blob',compression:'DEFLATE'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=`mia_store_base_datos_${isoDay(new Date())}.xlsx`;a.click();setTimeout(()=>URL.revokeObjectURL(url),4000);showToast('Base de datos Excel descargada.');
  }catch(e){showToast(e.message||'No se pudo crear el Excel.',true);}
}
async function importExcelBackup(event){
  const input=event.target,file=input.files?.[0];if(!file)return;
  try{
    if(typeof JSZip==='undefined')throw Error('No se encontró el componente Excel.');
    if(!/\.xlsx$/i.test(file.name)||file.size>25*1024*1024)throw Error('Selecciona un archivo .xlsx de hasta 25 MB.');
    const zip=await JSZip.loadAsync(file),parser=new DOMParser();
    const read=async path=>{const f=zip.file(path);if(!f)throw Error('El Excel no contiene la hoja esperada.');const d=parser.parseFromString(await f.async('string'),'application/xml');if(d.querySelector('parsererror'))throw Error('El archivo Excel no es válido.');return d;};
    const wb=await read('xl/workbook.xml'),sheet=wb.getElementsByTagName('sheet')[0];if(!sheet)throw Error('No hay hojas en el Excel.');
    const rid=sheet.getAttribute('r:id')||sheet.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id');const rels=await read('xl/_rels/workbook.xml.rels');const rel=[...rels.getElementsByTagName('Relationship')].find(x=>x.getAttribute('Id')===rid);if(!rel)throw Error('No se encontró la hoja de datos.');
    const target=rel.getAttribute('Target').replace(/^\//,'').replace(/^xl\//,'');const doc=await read('xl/'+target);let shared=[];if(zip.file('xl/sharedStrings.xml')){const ss=await read('xl/sharedStrings.xml');shared=[...ss.getElementsByTagName('si')].map(si=>[...si.getElementsByTagName('t')].map(t=>t.textContent).join(''));}
    const cellText=c=>{const t=c.getAttribute('t');if(t==='inlineStr')return [...c.getElementsByTagName('t')].map(x=>x.textContent).join('');const v=c.getElementsByTagName('v')[0]?.textContent||'';return t==='s'?(shared[Number(v)]||''):v;};
    const rows=[...doc.getElementsByTagName('row')].map(r=>{const vals=[];[...r.getElementsByTagName('c')].forEach(c=>{const letters=(c.getAttribute('r')||'A').match(/^[A-Z]+/)[0];let n=0;for(const ch of letters)n=n*26+ch.charCodeAt(0)-64;vals[n-1]=cellText(c);});return vals;});
    if(rows[0]?.[0]!=='Módulo'||rows[0]?.[1]!=='Registro JSON')throw Error('No es una base Excel de MÍA STORE. Descarga primero el respaldo desde el sistema.');
    const data={productos:[],clientes:[],ventas:[],categorias:[],configuracion:null,modulos:null,usuarios:null};
    for(const row of rows.slice(1)){if(!row[0]||!row[1])continue;let value;try{value=JSON.parse(row[1]);}catch{throw Error(`Registro JSON inválido en módulo ${row[0]}.`);}if(row[0]==='META'){if(value.format!=='MIA_STORE_EXCEL_BACKUP')throw Error('Formato de respaldo Excel no reconocido.');continue;}if(Array.isArray(data[row[0]]))data[row[0]].push(value);else if(Object.prototype.hasOwnProperty.call(data,row[0]))data[row[0]]=value;}
    if(!Array.isArray(data.productos)||!Array.isArray(data.clientes)||!Array.isArray(data.ventas)||!Array.isArray(data.categorias)||!data.configuracion||!data.modulos)throw Error('El Excel está incompleto o fue modificado.');
    if(!await miaConfirm('Restaurar este Excel reemplazará productos, clientes, ventas, configuración, categorías, caja, compras, servicios y usuarios de este navegador. ¿Continuar?',{title:'Restaurar Excel',acceptText:'Restaurar'}))return;
    products=data.productos;clients=data.clientes;sales=data.ventas;categories=data.categorias;config=data.configuracion;extra={...extraDefault(),...data.modulos};extra.cash={...extraDefault().cash,...(extra.cash||{})};if(data.usuarios&&Array.isArray(data.usuarios.accounts))authStore=data.usuarios;
    saveData();saveExtra();saveAuth();applyConfigUI();refreshCategories();renderPOS();renderInventory();renderClients();renderDashboard();logoutLocal();showToast('Base Excel restaurada. Inicia sesión nuevamente.');
  }catch(e){showToast(e.message||'No se pudo restaurar el Excel.',true);}finally{input.value='';}
}
