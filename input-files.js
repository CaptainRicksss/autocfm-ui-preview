'use strict';
// File decoding is local. Preview does not call a language model.
const tablePreviewSequence={};
function fileOptions(headers,value,optional=false){return (optional?'<option value="">不选</option>':'<option value="">请选择</option>')+headers.map(h=>`<option value="${esc(h)}" ${h===value?'selected':''}>${esc(h)}</option>`).join('');}
async function previewTable(prefix, reset=false){
 const file=$('#'+prefix+'-file').files[0];if(!file)return;
 const sequence=(tablePreviewSequence[prefix]||0)+1;tablePreviewSequence[prefix]=sequence;
 const host=$('#'+prefix+'-preview');host.textContent='正在本地读取表格…';
 try{
  const data=await upload(file,'preview'), sheet=reset?null:$('#'+prefix+'-sheet').value||null;
  const r=await api('/api/table-preview',{...data,sheet,header_row:Number($('#'+prefix+'-header').value)});
  if(tablePreviewSequence[prefix]!==sequence||$('#'+prefix+'-file').files[0]!==file)return;
  $('#'+prefix+'-sheet').innerHTML=r.sheets.map(s=>`<option value="${esc(s)}" ${s===r.sheet?'selected':''}>${esc(s)}</option>`).join('');
  host.innerHTML=`<p>${r.records??'?'} 条记录；当前工作表：${esc(r.sheet)}。预览仅在本地显示，不调用模型。</p>`+
   `<details><summary>核对前几行与表头</summary><div class="table-preview-scroll"><table>${r.preview.map(row=>`<tr><th>行 ${row.row}</th>${row.values.map(v=>`<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</table></div></details>`+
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
 }catch(e){if(tablePreviewSequence[prefix]===sequence)host.textContent=e.message;}
 finally{if(tablePreviewSequence[prefix]===sequence)window.AutoCFMProject?.changed();}
}
for(const prefix of ['dictionary','table']){
 $('#'+prefix+'-file').onchange=()=>{ $('#'+prefix+'-header').value='1';previewTable(prefix,true);};
 $('#'+prefix+'-refresh').onclick=()=>previewTable(prefix);
 $('#'+prefix+'-sheet').onchange=()=>previewTable(prefix);
}
function resetTableInputs(){
 $('#table-layout').value='INDIVIDUAL';setTableLayout();
 for(const prefix of ['dictionary','table']){
  tablePreviewSequence[prefix]=(tablePreviewSequence[prefix]||0)+1;
  $('#'+prefix+'-file').value='';$('#'+prefix+'-sheet').innerHTML='';$('#'+prefix+'-header').value='1';$('#'+prefix+'-preview').innerHTML='';
 }
 $('#upload-receipt').innerHTML='';
}
async function loadOrdinaryExampleFiles(example,current){
 const selectors={table_data:'#table-file',network_edges:'#network-edges',network_nodes:'#network-nodes',document:'#documents',data_dictionary:'#dictionary-file'};
 const fetched=await Promise.all(example.ordinary_files.map(async entry=>{
  if(!selectors[entry.role])throw Error('未知示例文件用途');
  const url=window.AutoCFMAPI.url('/api/example-file')+'?id='+encodeURIComponent(example.id)+'&role='+encodeURIComponent(entry.role);
  const response=await fetch(url,{credentials:new URL(url).origin===location.origin?'same-origin':'include'});
  if(!response.ok)throw Error('无法读取 '+entry.name);
  return {entry,file:new File([await response.blob()],entry.name)};
 }));
 if(!current())return;
 for(const {entry,file} of fetched){const files=new DataTransfer();files.items.add(file);document.querySelector(selectors[entry.role]).files=files.files;}
 await previewTable('table',true);if(!current())return;
 const m=example.table_mapping;
 if(['PAIRED_SUMMARIES','PAIRED_SUMMARIES_LONG'].includes(m.layout)){
  $('#table-layout').value=m.layout;setTableLayout();
  for(const [id,key] of Object.entries({'pair-id':'pair_column','pair-first':'first_outcome_column','pair-second':'second_outcome_column','pair-arm':'arm_column','pair-value':'outcome_column','pair-first-code':'first_value','pair-second-code':'second_value','pair-first-label':'first_policy','pair-second-label':'second_policy','pair-outcome':'outcome'}))$('#'+id).value=m[key]||'';
  dataReplacementOpen=false;updateFileStatus();scheduleFilePreview();return;
 }
 const values={'#map-id':m.id_column,'#map-treatment':m.treatment_column,'#map-outcome':m.outcome_column,
  '#map-on':m.treated_value,'#map-off':m.untreated_value,'#map-treatment-text':m.treatment,'#map-outcome-text':m.outcome,
  '#map-context':m.context,'#map-kind':m.outcome_kind,'#map-observation':m.observation_scheme||'记录范围与局限见研究说明。',
  '#network-kind':example.network_input.kind,'#network-completeness':example.network_input.completeness,'#network-description':example.network_input.description};
 for(const [selector,value] of Object.entries(values))document.querySelector(selector).value=value||'';
 dataReplacementOpen=false;updateFileStatus();scheduleFilePreview();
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
 const label=esc(s.label), body='<pre class="source-preview" style="white-space:pre-wrap;max-height:320px;overflow:auto">'+esc(s.text)+'</pre>';
 const file=['uploaded_network','shared_roster','shared_edges','uploaded_data_schema','uploaded_data_inventory'].includes(s.source_id);
 return file || s.text.length>1000
  ? '<details><summary>'+label+' · '+(inputLanguage()==='en'?'View original':'查看原文')+'</summary>'+body+'</details>'
  : '<h4>'+label+'</h4>'+body;
}
function inputSelection(){return {example_id:selected?.id||null,response_language:inputLanguage(),...studyInputValue(),use_example_network:!!(selected?.network_files&&$('#use-example-network')?.checked),use_example_data:!!$('#use-example-data')?.checked};}
function networkSize(network,key){const value=network?.[key];return Array.isArray(value)?value.length:(Number.isSafeInteger(value)&&value>=0?value:'未提供');}
let filePreviewGeneration=0,filePreviewTimer;
async function checkUploadInput(input,generation=null){
 const value=await api('/api/input-preview',{question:$('#question').value.trim()||'本地文件读取预览，尚未提出识别请求。',...input,...inputSelection()});
 const r=value.receipt, data=value.factual_data, map=value.table_import;
 if(generation!==null&&generation!==filePreviewGeneration)return value;
 $('#upload-receipt').innerHTML=`<p><b>${r.ready?'文件读取完成':'文件需要修改'}</b></p>`+
  r.files.map(f=>`<p>${esc(f.name)}：${Number.isInteger(f.characters)?f.characters+' 字符':'已完成本地读取'}${f.notes.length?'；'+esc(f.notes.join('；')):''}</p>`).join('')+
  (data?`<p>数据：${data.nodes} 个对象，${data.observed} 条结果，${data.features} 项特征。按对象编号对齐；数值在本地处理。</p>`:'')+
  (value.paired_summary?`<p>${value.paired_summary.pairs} 组配对实验，${value.paired_summary.networks} 张网络的结果汇总；保留原配对，未生成个人记录。</p>`:'')+
  (value.network?`<p>关系文件：${networkSize(value.network,'nodes')} 个对象，${networkSize(value.network,'edges')} 对联系。已读取完整文件${data?'，并与数值数据核对':''}。</p>`:'')+
  (map?`<p>启用编码 ${esc(map.mapping.treated_value)} → 1；未启用编码 ${esc(map.mapping.untreated_value)} → 0。未选入的列：${esc(map.unused_columns.join('、')||'无')}；其他工作表：${esc(map.other_sheets.join('、')||'无')}。</p>`:'')+
  (r.issues.length?`<ul class="message error">${r.issues.map(s=>`<li>${esc(s)}</li>`).join('')}</ul>`:'')+
  `<details><summary>查看读取内容</summary><p class="muted">${esc(r.message)}</p>${value.sources.map(sourcePreview).join('')}</details>`;
 if(!r.ready)throw Error('部分附件未能完整读取。请查看提示，提供文字版或拆分文件后重试；本次未调用模型。');
 return value;
}
$('#preview-input').onclick=async()=>{
 $('#preview-input').disabled=true;
 try{await checkUploadInput(await buildUploadInput());message('本地文件检查完成，没有调用模型。');}
 catch(e){message(e.message,true);}finally{$('#preview-input').disabled=false;}
};
function scheduleFilePreview(){
 const generation=++filePreviewGeneration;clearTimeout(filePreviewTimer);
 const hasFiles=[...document.querySelectorAll('.composer input[type=file]')].some(el=>el.files.length)||$('#use-example-network')?.checked||$('#use-example-data')?.checked;
 if(!hasFiles){$('#upload-receipt').innerHTML='';return;}
 $('#upload-receipt').textContent='正在检查所选文件…';
 filePreviewTimer=setTimeout(async()=>{
  try{const input=await buildUploadInput();if(generation!==filePreviewGeneration)return;await checkUploadInput(input,generation);}
  catch(e){if(generation===filePreviewGeneration)$('#upload-receipt').textContent=e.message;}
 },400);
}
document.querySelector('.composer').addEventListener('change',event=>{
 if(event.target.matches('input[type=file],#use-example-data,#use-example-network,#network-kind,#network-completeness,#network-description,[id^="map-"],[id^="pair-"],#table-sheet,#table-header'))scheduleFilePreview();
});
for(const el of document.querySelectorAll('.composer input,.composer select,.composer textarea')){
 el.addEventListener('change',()=>{if($('#upload-receipt').textContent)$('#upload-receipt').textContent='输入已修改；开始读取前会重新核对文件。';});
}
