'use strict';
// File decoding is local. Preview does not call a language model.
const tablePreviewSequence={};
const exampleFileCache=new WeakMap();
function setInputFiles(element,files){
 const transfer=new DataTransfer();
 files.forEach(file=>transfer.items.add(file));
 element.files=transfer.files;
}
function clearTableMapping(){
 for(const el of document.querySelectorAll('[id^="map-"],[id^="pair-"]')){
  if(el.tagName==='SELECT'&&el.id!=='map-kind')el.replaceChildren();
  else if(el.matches('input,select'))el.value='';
 }
}
function fileOptions(headers,value,optional=false){return (optional?'<option value="">不选</option>':'<option value="">请选择</option>')+headers.map(h=>`<option value="${esc(h)}" ${h===value?'selected':''}>${esc(h)}</option>`).join('');}
async function previewTable(prefix, reset=false){
 const file=$('#'+prefix+'-file').files[0];if(!file)return;
 const sequence=(tablePreviewSequence[prefix]||0)+1;tablePreviewSequence[prefix]=sequence;
 const host=$('#'+prefix+'-preview');host.textContent='正在本地读取表格…';
 if(prefix==='table'&&reset){clearTableMapping();window.IDData?.syncMapping();}
 try{
  if(file.size>8*1024*1024)throw Error('单文件最多8MB，总计20MB。');
  const sheet=reset?null:$('#'+prefix+'-sheet').value||null, header=Number($('#'+prefix+'-header').value);
  if(!Number.isSafeInteger(header)||header<1)throw Error('请填写从 1 开始的表头行号。');
  const local=window.IDFeatured||csrf==='preview-token'||new URL(window.AutoCFMAPI.url('/api/table-preview')).origin!==location.origin;
  const r=local?await readLocalTable(file,sheet,header):
   await api('/api/table-preview',{...await upload(file,'preview'),sheet,header_row:header});
  if(tablePreviewSequence[prefix]!==sequence||$('#'+prefix+'-file').files[0]!==file)return;
  $('#'+prefix+'-sheet').innerHTML=r.sheets.map(s=>`<option value="${esc(s)}" ${s===r.sheet?'selected':''}>${esc(s)}</option>`).join('');
  const rows=r.preview.filter(row=>row.row>header).slice(0,5);
  host.innerHTML=`<p>${r.records??'?'} 条记录；当前工作表：${esc(r.sheet)}。预览仅在本地显示，不调用模型。</p>`+
   `<div class="table-preview-scroll" tabindex="0" role="region" aria-label="核对前几行与表头"><table><thead><tr><th scope="col">行</th>${r.headers.map(h=>`<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>`+
   rows.map(row=>`<tr><th scope="row">${esc(row.row)}</th>${r.headers.map((_,i)=>`<td>${esc(row.values[i]??'')}</td>`).join('')}</tr>`).join('')+
   '</tbody></table></div>'+
   (r.error?`<p class="message error">${esc(r.error)}</p>`:'')+
   (r.other_sheets?.length?`<p class="muted">未选入：${esc(r.other_sheets.join('、'))}。</p>`:'')+
   (r.skipped_preamble_rows?.length?'<p class="muted">表头前有标题或说明；数值导入不把它们当作观测，请把重要方案同时放入业务文字。</p>':'');
  if(prefix==='table'){
   for(const key of ['id','first','second','arm','value']){const el=$('#pair-'+key);el.innerHTML=fileOptions(r.headers,reset?'':el.value);}
   const aliases={id:['node_id','id','对象编号','门店编号'],treatment:['treatment','tool','处理','是否启用'],outcome:['outcome','score','结果','评分'],period:['period','week','时期']};
   for(const key of Object.keys(aliases)){
    const select=$('#map-'+key),prior=reset?'':select.value;
    const proposed=prior||r.headers.find(h=>aliases[key].includes(h.toLowerCase()))||'';
    select.innerHTML=fileOptions(r.headers,proposed,key==='period');
   }
   const old=reset?[]:Array.from($('#map-features').selectedOptions).map(o=>o.value);
   $('#map-features').innerHTML=r.headers.map(h=>`<option value="${esc(h)}" ${old.includes(h)?'selected':''}>${esc(h)}</option>`).join('');
  }
  return !r.error;
 }catch(e){if(tablePreviewSequence[prefix]===sequence){host.replaceChildren();const error=document.createElement('p');error.className='message error';error.textContent=e.message;host.append(error);}}
 finally{if(tablePreviewSequence[prefix]===sequence){window.IDData?.syncMapping();if(!window.IDData?.editing)window.AutoCFMProject?.changed();}}
}
for(const prefix of ['dictionary','table']){
 $('#'+prefix+'-file').onchange=()=>{ $('#'+prefix+'-header').value='1';previewTable(prefix,true);};
 $('#'+prefix+'-refresh').onclick=()=>previewTable(prefix);
 $('#'+prefix+'-sheet').onchange=()=>previewTable(prefix);
}
function resetTableInputs(){
 clearTableMapping();
 $('#table-layout').value='INDIVIDUAL';setTableLayout();
 for(const prefix of ['dictionary','table']){
  tablePreviewSequence[prefix]=(tablePreviewSequence[prefix]||0)+1;
  $('#'+prefix+'-file').value='';$('#'+prefix+'-sheet').innerHTML='';$('#'+prefix+'-header').value='1';$('#'+prefix+'-preview').innerHTML='';
 }
 if(!window.IDData?.editing)$('#upload-receipt').innerHTML='';
}
function applyExampleMapping(m){
 $('#table-layout').value=m.layout||'INDIVIDUAL';setTableLayout();
 if(['PAIRED_SUMMARIES','PAIRED_SUMMARIES_LONG'].includes(m.layout)){
  for(const [id,key] of Object.entries({'pair-id':'pair_column','pair-first':'first_outcome_column','pair-second':'second_outcome_column','pair-arm':'arm_column','pair-value':'outcome_column','pair-first-code':'first_value','pair-second-code':'second_value','pair-first-label':'first_policy','pair-second-label':'second_policy','pair-outcome':'outcome'}))$('#'+id).value=m[key]??'';
 }else{
  const values={'#map-id':m.id_column,'#map-treatment':m.treatment_column,'#map-outcome':m.outcome_column,
   '#map-period':m.period_column,'#map-missing':m.missing_outcome_values?.filter(Boolean).join(','),
   '#map-on':m.treated_value,'#map-off':m.untreated_value,'#map-treatment-text':m.treatment,'#map-outcome-text':m.outcome,
   '#map-context':m.context,'#map-kind':m.outcome_kind,'#map-observation':m.observation_scheme||'记录范围与局限见研究说明。'};
  for(const [selector,value] of Object.entries(values))$(selector).value=value??'';
  for(const option of $('#map-features').options)option.selected=m.feature_columns?.includes(option.value)||false;
 }
 window.IDData?.syncMapping();
}
async function restoreOrdinaryData(example,current=()=>example===selected){
 const table=exampleFileCache.get(example)?.table_data;
 if(!table)return;
 $('#data-file').value='';$('#schema-file').value='';$('#use-example-data').checked=false;
 $('#data-format').value='table';$('#table-header').value=example.table_mapping?.header_row||1;
 setInputFiles($('#table-file'),[table]);updateDataFiles();
 const ok=await previewTable('table',true);
 if(!current()||!ok||$('#table-file').files[0]!==table)return;
 if(example.table_mapping)applyExampleMapping(example.table_mapping);
 dataReplacementOpen=false;updateFileStatus();scheduleFilePreview();
}
async function loadOrdinaryExampleFiles(example,current){
 const selectors={table_data:'#table-file',network_edges:'#network-edges',network_nodes:'#network-nodes',document:'#documents',data_dictionary:'#dictionary-file'};
 const fetched=await Promise.all(example.ordinary_files.map(async entry=>{
  if(!selectors[entry.role])throw Error('未知示例文件用途');
  const url=window.AutoCFMAPI.exampleFile(example.id,entry.role);
  const response=await fetch(url,{credentials:new URL(url).origin===location.origin?'same-origin':'include'});
  if(!response.ok)throw Error('无法读取 '+entry.name);
  return {entry,file:new File([await response.blob()],entry.name)};
 }));
 if(!current())return;
 const cache=Object.fromEntries(fetched.map(({entry,file})=>[entry.role,file]));
 exampleFileCache.set(example,cache);
 for(const [role,file] of Object.entries(cache))if(role!=='table_data')setInputFiles($(selectors[role]),[file]);
 if(example.network_input){
  const network=example.network_input;
  $('#network-kind').value=network.kind;$('#network-completeness').value=network.completeness;
  $('#network-description').value=network.description;
 }
 if(cache.table_data)await restoreOrdinaryData(example,current);
 else{updateFileStatus();scheduleFilePreview();}
}
async function buildUploadInput(){
 const docs=Array.from($('#documents').files), nodes=Array.from($('#network-nodes').files), edges=Array.from($('#network-edges').files);
 const d=Array.from($('#dictionary-file').files),t=Array.from($('#table-file').files),npz=Array.from($('#data-file').files),schema=Array.from($('#schema-file').files);
 const all=[...docs,...nodes,...edges,...d,...t,...npz,...schema];
 if(all.length>10||docs.length+d.length>8)throw Error('最多10份文件，其中普通材料与字段说明合计最多8份。');
 if(all.reduce((n,f)=>n+f.size,0)>20*1024*1024||all.some(f=>f.size>8*1024*1024))throw Error('单文件最多8MB，总计20MB。');
 const files=await Promise.all([...docs.map(f=>upload(f,'document')),...nodes.map(f=>upload(f,'network_nodes')),...edges.map(f=>upload(f,'network_edges')),...npz.map(f=>upload(f,'data')),...schema.map(f=>upload(f,'data_schema')),...t.map(f=>upload(f,'table_data'))]);
 for(const f of d)files.push({...await upload(f,'data_dictionary'),sheet:$('#dictionary-sheet').value||null,header_row:Number($('#dictionary-header').value)});
 let network;
 if(nodes.length||edges.length||selected?.network_files&&$('#use-example-network')?.checked){
  if((nodes.length||edges.length)&&(!edges.length||(!nodes.length&&!($('#network-kind').value==='DIRECTED'&&t.length))))throw Error('请上传关系表及完整对象名单；有向关系可直接使用数据表中的名单。');
  network={kind:$('#network-kind').value,completeness:$('#network-completeness').value,description:$('#network-description').value.trim()};
 }
 let table_mapping;
 if(t.length){
  if(npz.length||schema.length||$('#use-example-data').checked)throw Error('表格数据、NPZ数据与示例数据只选择一种。');
  table_mapping={sheet:$('#table-sheet').value||null,header_row:Number($('#table-header').value),id_column:$('#map-id').value,treatment_column:$('#map-treatment').value,
   outcome_column:$('#map-outcome').value,feature_columns:Array.from($('#map-features').selectedOptions).map(o=>o.value),period_column:$('#map-period').value||null,
   treated_value:$('#map-on').value,untreated_value:$('#map-off').value,missing_outcome_values:['',...$('#map-missing').value.split(',').map(x=>x.trim()).filter(Boolean)],
   treatment:$('#map-treatment-text').value,outcome:$('#map-outcome-text').value,context:$('#map-context').value,outcome_kind:$('#map-kind').value,observation_scheme:$('#map-observation').value};
 }
 if(t.length&&$('#table-layout').value==='PAIRED_SUMMARIES')table_mapping={layout:'PAIRED_SUMMARIES',sheet:$('#table-sheet').value||null,header_row:Number($('#table-header').value),pair_column:$('#pair-id').value,first_outcome_column:$('#pair-first').value,second_outcome_column:$('#pair-second').value,first_policy:$('#pair-first-label').value,second_policy:$('#pair-second-label').value,outcome:$('#pair-outcome').value};
 if(t.length&&$('#table-layout').value==='PAIRED_SUMMARIES_LONG')table_mapping={layout:'PAIRED_SUMMARIES_LONG',sheet:$('#table-sheet').value||null,header_row:Number($('#table-header').value),pair_column:$('#pair-id').value,arm_column:$('#pair-arm').value,outcome_column:$('#pair-value').value,first_value:$('#pair-first-code').value,second_value:$('#pair-second-code').value,first_policy:$('#pair-first-label').value,second_policy:$('#pair-second-label').value,outcome:$('#pair-outcome').value};
 return {files,share_table_rows:true,...(network?{network}:{}),...(table_mapping?{table_mapping}:{})};
}
function setTableLayout(){const value=$('#table-layout').value,paired=value.startsWith('PAIRED_SUMMARIES');$('#paired-summary-mapping').hidden=!paired;$('#individual-table-mapping').hidden=paired;$('#pair-wide-fields').hidden=value==='PAIRED_SUMMARIES_LONG';$('#pair-long-fields').hidden=value!=='PAIRED_SUMMARIES_LONG';}
$('#table-layout').addEventListener('change',()=>{setTableLayout();scheduleFilePreview();});
function inputLanguage(){
 const text=$('#question').value;
 return /[a-z]/i.test(text)&&!/[\u3400-\u9fff]/.test(text)?'en':'zh';
}
function sourcePreview(s){
 const label=esc(s.label), body='<pre class="source-preview">'+esc(s.text)+'</pre>';
 const file=['uploaded_network','shared_roster','shared_edges','uploaded_data_schema','uploaded_data_inventory'].includes(s.source_id);
 return file || s.text.length>1000
  ? '<details><summary>'+label+' · '+(inputLanguage()==='en'?'View original':'查看原文')+'</summary>'+body+'</details>'
  : '<h4>'+label+'</h4>'+body;
}
function inputSelection(){return {example_id:selected?.id||null,response_language:inputLanguage(),...studyInputValue(),use_example_network:!!(selected?.network_files&&$('#use-example-network')?.checked),use_example_data:!!$('#use-example-data')?.checked};}
function networkSize(network,key){const value=network?.[key];return Array.isArray(value)?value.length:(Number.isSafeInteger(value)&&value>=0?value:'未提供');}
let filePreviewGeneration=0,filePreviewTimer;
async function checkUploadInput(input,generation=null,draft=null){
 const study=draft||{question:$('#question').value.trim()||'本地文件读取预览，尚未提出识别请求。',...inputSelection()};
 const value=await api('/api/input-preview',{...input,...study});
 const r=value.receipt, data=value.factual_data, map=value.table_import;
 if(generation!==null&&generation!==filePreviewGeneration)return value;
 const example=study.use_example_data && selected?.id===study.example_id && selected?.preview_estimation;
 const sources=example ? [{label:example.title,text:example.note},...value.sources] : value.sources;
 $('#upload-receipt').innerHTML=`<p><b>${r.ready?'文件读取完成':'文件需要修改'}</b></p>`+
  r.files.map(f=>`<p>${esc(f.name)}：${Number.isInteger(f.characters)?f.characters+' 字符':'已完成本地读取'}${f.notes.length?'；'+esc(f.notes.join('；')):''}</p>`).join('')+
  (data?`<p>数据：${data.nodes} 个对象，${data.observed} 条结果，${data.features} 项特征。按对象编号对齐；数值在本地处理。</p>`:'')+
  (value.paired_summary?`<p>${value.paired_summary.pairs} 组配对实验，${value.paired_summary.networks} 张网络的结果汇总；保留原配对，未生成个人记录。</p>`:'')+
  (value.network?`<p>关系文件：${networkSize(value.network,'nodes')} 个对象，${networkSize(value.network,'edges')} 对联系。已读取完整文件${data?'，并与数值数据核对':''}。</p>`:'')+
  (map?`<p>启用编码 ${esc(map.mapping.treated_value)} → 1；未启用编码 ${esc(map.mapping.untreated_value)} → 0。未选入的列：${esc(map.unused_columns.join('、')||'无')}；其他工作表：${esc(map.other_sheets.join('、')||'无')}。</p>`:'')+
  (r.issues.length?`<ul class="message error">${r.issues.map(s=>`<li>${esc(s)}</li>`).join('')}</ul>`:'')+
  `<details><summary>查看读取内容</summary><p class="muted">${esc(r.message)}</p>${sources.map(sourcePreview).join('')}</details>`;
 if(!r.ready)throw Error('部分附件未能完整读取。请查看提示，提供文字版或拆分文件后重试；本次未调用模型。');
 return value;
}
$('#preview-input').onclick=async()=>{
 $('#preview-input').disabled=true;
 try{await checkUploadInput(await buildUploadInput());message('本地文件检查完成，没有调用模型。');}
 catch(e){message(e.message,true);}finally{$('#preview-input').disabled=false;}
};
function scheduleFilePreview(){
 if(window.IDData?.editing)return;
 const generation=++filePreviewGeneration;clearTimeout(filePreviewTimer);
 const hasFiles=['documents','network-nodes','network-edges','dictionary-file','table-file','data-file','schema-file'].some(id=>$('#'+id).files.length)||$('#use-example-network')?.checked||$('#use-example-data')?.checked;
 if(!hasFiles){$('#upload-receipt').innerHTML='';return;}
 $('#upload-receipt').textContent='正在检查所选文件…';
 filePreviewTimer=setTimeout(async()=>{
  try{const input=await buildUploadInput();if(generation!==filePreviewGeneration)return;await checkUploadInput(input,generation);}
  catch(e){if(generation===filePreviewGeneration)$('#upload-receipt').textContent=e.message;}
 },400);
}
// Invalidate on edit. Waiting for blur can move the button between down and up.
$('#question').addEventListener('input',()=>{
 ++filePreviewGeneration;
 clearTimeout(filePreviewTimer);
 if($('#upload-receipt').textContent)
  $('#upload-receipt').textContent='输入已修改，开始分析前会重新核对文件。';
});

// Preview keeps five rows. A local calculation can opt into all records.
async function readLocalTable(file,sheet=null,header=1,collect=false){
 if(file.size>8*1024*1024)throw Error('单文件最多8MB，总计20MB。');
 const preview=[],rows=collect?[]:null;
 let records=0,headers=[],sheets=[],skipped=false;
 function add(row,values){
  if(row<header){skipped=true;return;}
  if(row===header){headers=Array.from(values,v=>String(v??'').trim());return;}
  if(!values.some(v=>String(v??'').trim()))return;
  rows?.push(values);
  if(records++<5)preview.push({row,values});
 }
 if(/\.xlsx$/i.test(file.name)){
  const book=await readWorkbook(file);
  sheets=book.map(s=>s.name);
  const selectedSheet=book.find(s=>s.name===sheet)||book[0];
  if(!selectedSheet)throw Error('没有可读取的工作表。');
  sheet=selectedSheet.name;
  await selectedSheet.read(add);
 }else if(/\.(csv|tsv)$/i.test(file.name)){
  sheet=/\.tsv$/i.test(file.name)?'TSV':'CSV';
  sheets=[sheet];
  readDelimited(await file.text(),sheet==='TSV'?'\t':',',add);
 }else throw Error('请选择 CSV、TSV 或 Excel（.xlsx）文件。');
 const error=!headers.length||headers.some(h=>!h)?'表头包含空列名，请核对表头行号。':
  new Set(headers).size!==headers.length?'表头有重复列名，请核对文件。':'';
 return {sheet,sheets,headers,preview,records,error,...(collect?{rows}:{}),other_sheets:sheets.filter(s=>s!==sheet),skipped_preamble_rows:skipped?[1]:[]};
}

function readDelimited(text,delimiter,add){
 let row=1,values=[],quoted=false,value='';
 for(let i=0;i<text.length;i++){
  const c=text[i];
  if(c==='"'&&(quoted||!value)){
   if(quoted&&text[i+1]==='"'){value+='"';i++;}
   else quoted=!quoted;
  }else if(!quoted&&(c===delimiter||c==='\n'||c==='\r')){
   values.push(value);value='';
   if(c!==delimiter){
    add(row++,values);values=[];
    if(c==='\r'&&text[i+1]==='\n')i++;
   }
  }else value+=c;
 }
 if(quoted)throw Error('文件中存在未闭合的引号，请检查数据。');
 if(value||values.length)add(row,[...values,value]);
}

// Both XLSX and NPZ use ZIP. Only inflate requested entries, with a shared limit.
async function readLocalArchive(file,invalid,oversized){
 const bytes=new Uint8Array(await file.arrayBuffer()),view=new DataView(bytes.buffer);
 const u16=i=>view.getUint16(i,true),u32=i=>view.getUint32(i,true);
 const decoder=new TextDecoder(),entries=new Map();
 let end=bytes.length-22;
 while(end>=0&&end>=bytes.length-65557&&u32(end)!==0x06054b50)end--;
 if(end<0||end<bytes.length-65557)throw invalid();
 let offset=u32(end+16);
 for(let i=0;i<u16(end+10);i++){
  if(offset+46>end||u32(offset)!==0x02014b50)throw invalid();
  const length=u16(offset+28);
  entries.set(decoder.decode(bytes.subarray(offset+46,offset+46+length)),offset);
  offset+=46+length+u16(offset+30)+u16(offset+32);
 }
 let remaining=48*1024*1024;
 async function read(name){
  const pos=entries.get(name);
  if(pos==null)throw invalid();
  const local=u32(pos+42),method=u16(pos+10);
  if(local+30>end||u32(local)!==0x04034b50||![0,8].includes(method)||u16(pos+8)&1)throw invalid();
  const start=local+30+u16(local+26)+u16(local+28),size=u32(pos+20);
  if(start+size>end)throw invalid();
  if(u32(pos+24)>remaining)throw oversized();
  let stream=new Blob([bytes.subarray(start,start+size)]).stream();
  if(method===8)stream=stream.pipeThrough(new DecompressionStream('deflate-raw'));
  const reader=stream.getReader(),chunks=[];
  while(true){
   const {done,value}=await reader.read();
   if(done)break;
   remaining-=value.byteLength;
   if(remaining<0){await reader.cancel();throw oversized();}
   chunks.push(value);
  }
  return new Uint8Array(await new Blob(chunks).arrayBuffer());
 }
 return {entries,read};
}
async function readWorkbook(file){
 const invalid=()=>Error('无法读取 Excel 工作簿，请另存为未加密的 .xlsx 或 CSV 文件。');
 const oversized=()=>Error('工作簿解压后过大，请仅保留需要的工作表或使用 CSV。');
 const {entries,read}=await readLocalArchive(file,invalid,oversized);
 async function xml(name){
  const source=new TextDecoder().decode(await read(name));
  if(/<!DOCTYPE/i.test(source))throw invalid();
  const doc=new DOMParser().parseFromString(source,'application/xml');
  if(doc.querySelector('parsererror'))throw invalid();
  return doc;
 }
 const descendants=(root,name)=>Array.from(root.getElementsByTagNameNS('*',name));
 const text=node=>descendants(node,'t').map(t=>t.textContent).join('');
 const rels=await xml('xl/_rels/workbook.xml.rels');
 const paths=new Map(descendants(rels,'Relationship').filter(r=>r.getAttribute('TargetMode')!=='External')
  .map(r=>[r.getAttribute('Id'),new URL(r.getAttribute('Target'),'https://workbook.invalid/xl/').pathname.slice(1)]));
 const workbook=await xml('xl/workbook.xml');
 return descendants(workbook,'sheet').map(s=>({
  name:s.getAttribute('name'),
  async read(add){
   const strings=entries.has('xl/sharedStrings.xml')?descendants(await xml('xl/sharedStrings.xml'),'si').map(text):[];
   const worksheet=await xml(paths.get(s.getAttribute('r:id')));
   for(const [index,row] of descendants(worksheet,'row').entries()){
    const values=[];
    for(const cell of descendants(row,'c')){
     const letters=/^[A-Z]+/.exec(cell.getAttribute('r')||'')?.[0];
     const column=letters?[...letters].reduce((n,c)=>n*26+c.charCodeAt(0)-64,0)-1:values.length;
     if(column>=16384)throw invalid();
     const type=cell.getAttribute('t'),raw=descendants(cell,'v')[0]?.textContent||'';
     values[column]=type==='s'?strings[Number(raw)]:type==='inlineStr'?text(cell):raw;
    }
    add(Number(row.getAttribute('r'))||index+1,values);
   }
  }
 }));
}
