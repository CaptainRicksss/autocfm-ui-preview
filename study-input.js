'use strict';
// Examples and blank studies submit exactly the same editable fields.
let dataReplacementOpen=false,dataDictionaryOpen=false;
function updateResearchUse(){
 const synthetic=$('#synthetic').checked;
 $('#research-use-kind').value=synthetic?'synthetic':'external';
 $('#research-use-note').textContent=synthetic?'研究用途：示例或模拟研究':'研究用途：真实研究';
}
$('#research-use-kind').addEventListener('change',()=>{
 $('#synthetic').checked=$('#research-use-kind').value==='synthetic';updateResearchUse();
});
// Question language only affects the labels. Choices always come from the user.
function showAssumptionChoices(reset=false){
 const group=$('#id-assumptions');
 if(!group)return;
 const en=/[a-z]/i.test($('#question').value)&&!/[\u3400-\u9fff]/.test($('#question').value);
 const choices=Array.from(group.querySelectorAll('input[type=checkbox]'));
 if(reset){for(const item of choices)item.checked=false;group.open=false;}
 for(const el of document.querySelectorAll('#id-assumptions [data-copy-en],#go-to-network-files')){
  if(!el.dataset.copyZh)el.dataset.copyZh=el.textContent;
  el.textContent=en?el.dataset.copyEn:el.dataset.copyZh;
  el.lang=en?'en':'zh-CN';
 }
 const count=choices.filter(e=>e.checked).length;
 $('#assumptions-status').textContent=en?(count?count+' selected':'Optional'):(count?'已选 '+count+' 项':'可选');
}
$('#question').addEventListener('input',()=>showAssumptionChoices());
$('#id-assumptions')?.addEventListener('change',()=>showAssumptionChoices());
$('#go-to-network-files')?.addEventListener('click',event=>{
 event.preventDefault();
 const panel=$('#network-input');
 panel.open=true;panel.scrollIntoView({block:'start'});
 panel.querySelector('summary').focus({preventScroll:true});
});
function studyInputValue(){
 return {study_fields:Object.fromEntries(['design','data','conditions'].map(key=>[key,$('#study-'+key).value])),
  common_assumptions:[['consistency','assume-consistency'],['finite_means','assume-finite-means']].filter(([,id])=>$('#'+id).checked).map(([code])=>code)};
}
function resetStudyInput(){
 dataReplacementOpen=false;dataDictionaryOpen=false;$('#data-format').value='table';
 $('#study-description').open=true;
 $('#study-description-title').innerHTML='研究说明 <span>已有方案中的内容不用重复填写</span>';
 for(const key of ['design','data','conditions'])$('#study-'+key).value='';
 showAssumptionChoices(true);
 for(const [kind,id] of [['data','use-example-data'],['network','use-example-network']]){
  $('#selected-'+kind+'-files').hidden=true;
  $('#selected-'+kind+'-files').innerHTML='<input id="'+id+'" type="checkbox" hidden>';
 }
 updateFileStatus();
}
function fillStudyInput(example){
 resetStudyInput();
 const form=example.study_form;
 if(!form)throw Error('示例尚未提供统一表单，请刷新页面或更新服务。');
 for(const key of ['design','data','conditions'])$('#study-'+key).value=form[key]||'';
 $('#study-description').open=false;
 $('#study-description-title').innerHTML='研究说明 <span>已载入研究安排、数据含义和条件；展开查看或修改</span>';
 const link=(role,name)=>`<a href="${esc(window.AutoCFMAPI.url('/api/example-file'))}?id=${encodeURIComponent(example.id)}&role=${encodeURIComponent(role)}" download>${esc(name)}</a>`;
 const network=example.network_files;
 const networkHTML=network?'<div class="loaded-file-card"><label><input id="use-example-network" type="checkbox" checked> 使用示例关系文件</label><p>'+network.files.map(f=>link(f.role,f.name)).join(' · ')+'</p><p class="muted">下载后可修改，用本栏的上传按钮替换。</p></div>':'<input id="use-example-network" type="checkbox" hidden>';
 $('#selected-network-files').innerHTML=networkHTML;$('#selected-network-files').hidden=!network;
 $('#use-example-data').checked=!!example.data;
 updateFileStatus();
 if(network){const d=network.declaration;$('#network-kind').value=d.kind;$('#network-completeness').value=d.completeness;$('#network-description').value=d.description;}
 else{$('#network-kind').value='';$('#network-completeness').value='UNKNOWN';$('#network-description').value='';}
 if(typeof scheduleFilePreview==='function')scheduleFilePreview();
}
resetStudyInput();
for(const id of ['network-nodes','network-edges'])$('#'+id).addEventListener('change',()=>{
 if($('#'+id).files.length){$('#use-example-network').checked=false;message('已改用上传的关系文件。请提供对象表和关系表，并核对数据编号。');}
 updateFileStatus();
});
for(const id of ['data-file','schema-file','table-file'])$('#'+id).addEventListener('change',()=>{
 if($('#'+id).files.length){
  $('#use-example-data').checked=false;
  if(id==='table-file'){
   $('#data-file').value='';$('#schema-file').value='';$('#data-format').value='table';
  }else{
   clearDataTable();$('#data-format').value='npz';
  }
  dataReplacementOpen=true;
  message('已改用上传的数据。请核对变量说明和对象范围。');
 }
 updateFileStatus();
});

function updateFileStatus(){
 updateDataFiles();
 const chosen=$('#use-example-network')?.checked?(selected?.network_files?.files||[]).map(f=>f.name):['network-nodes','network-edges'].flatMap(id=>[...$('#'+id).files].map(f=>f.name));
 $('#network-file-status').textContent=chosen.length?chosen.join(' · '):'未选择文件';
}
$('#selected-network-files').addEventListener('change',event=>{
 if(event.target.id!=='use-example-network')return;
 if(event.target.checked){
  for(const id of ['network-nodes','network-edges'])$('#'+id).value='';
 }
 updateFileStatus();
});
function updateDataFiles(){
 const exampleChecked=!!$('#use-example-data')?.checked;
 const files=[];
 if(exampleChecked){
  for(const [role,label] of [['data','数据'],['data_schema','变量说明']])if(selected?.[role])files.push({label,name:selected[role].split('/').pop(),role});
 }else{
  for(const [id,label] of [['table-file','数据'],['data-file','数据'],['schema-file','变量说明']])
   for(const f of $('#'+id).files)files.push({label,name:f.name});
 }
 for(const f of $('#dictionary-file').files)files.push({label:'补充说明',name:f.name});
 const hasData=exampleChecked||['table-file','data-file','schema-file'].some(id=>$('#'+id).files.length);
 const host=$('#selected-data-files');
 host.hidden=!files.length;
 host.innerHTML='<input id="use-example-data" type="checkbox" hidden'+(exampleChecked?' checked':'')+'>'+
  (files.length?'<div class="current-data-files"><div class="current-data-heading"><strong>当前文件</strong>'+(exampleChecked?'<span>来自示例</span>':'')+'</div><dl>'+files.map(f=>
   '<div><dt>'+f.label+'</dt><dd>'+(f.role?`<a href="${esc(window.AutoCFMAPI.url('/api/example-file'))}?id=${encodeURIComponent(selected.id)}&role=${encodeURIComponent(f.role)}" download>${esc(f.name)}</a><span class="file-download-note">下载</span>`:esc(f.name))+'</dd></div>').join('')+'</dl></div>':'');
 $('#data-file-status').textContent=files.length?'已选 '+files.length+' 份文件':'未添加数据';
 $('#replace-data').hidden=!hasData;
 $('#remove-data').hidden=!files.length;
 $('#restore-example-data').hidden=!selected?.data||exampleChecked;
 $('#data-file-actions').hidden=!files.length&&!selected?.data;
 $('#data-replacement').hidden=hasData&&!dataReplacementOpen;
 $('#replace-data').setAttribute('aria-expanded',String(!$('#data-replacement').hidden));
 $('#replace-data').textContent=dataReplacementOpen?'收起上传区':($('#table-file').files.length?'查看字段或替换数据':'替换数据');
 $('#data-replacement-hint').hidden=!hasData;
 const tableFormat=$('#data-format').value==='table';
 $('#table-upload').hidden=!tableFormat;$('#npz-upload').hidden=tableFormat;
 $('#table-mapping').hidden=!$('#table-file').files.length;
 $('#data-dictionary').hidden=!dataDictionaryOpen;
 $('#toggle-data-dictionary').setAttribute('aria-expanded',String(dataDictionaryOpen));
 $('#toggle-data-dictionary').textContent=dataDictionaryOpen?'收起变量说明表':($('#dictionary-file').files.length?'查看或替换变量说明表':'＋ 补充变量说明表（可选）');
 $('#remove-data-dictionary').hidden=!$('#dictionary-file').files.length;
 $('#dictionary-settings').hidden=!$('#dictionary-file').files.length;
}
function clearDataTable(){
 tablePreviewSequence.table=(tablePreviewSequence.table||0)+1;
 $('#table-file').value='';$('#table-sheet').innerHTML='';$('#table-header').value='1';$('#table-preview').innerHTML='';
 for(const el of document.querySelectorAll('[id^="map-"]')){
  if(el.tagName==='SELECT'&&el.id!=='map-kind')el.innerHTML='';else el.value='';
 }
}
$('#replace-data').onclick=()=>{
 dataReplacementOpen=!dataReplacementOpen;
 if(dataReplacementOpen)$('#data-format').value=$('#table-file').files.length?'table':($('#data-file').files.length||$('#schema-file').files.length?'npz':'table');
 updateDataFiles();if(dataReplacementOpen)$('#data-format').focus();
};
$('#data-format').onchange=updateDataFiles;
$('#remove-data').onclick=()=>{
 $('#use-example-data').checked=false;$('#data-file').value='';$('#schema-file').value='';
 resetTableInputs();clearDataTable();dataReplacementOpen=false;dataDictionaryOpen=false;$('#data-format').value='table';
 updateDataFiles();scheduleFilePreview();
};
$('#restore-example-data').onclick=()=>{
 $('#data-file').value='';$('#schema-file').value='';clearDataTable();
 $('#use-example-data').checked=true;dataReplacementOpen=false;
 updateDataFiles();scheduleFilePreview();
};
$('#toggle-data-dictionary').onclick=()=>{dataDictionaryOpen=!dataDictionaryOpen;updateDataFiles();};
$('#remove-data-dictionary').onclick=()=>{
 $('#dictionary-file').value='';$('#dictionary-sheet').innerHTML='';$('#dictionary-header').value='1';$('#dictionary-preview').innerHTML='';
 tablePreviewSequence.dictionary=(tablePreviewSequence.dictionary||0)+1;dataDictionaryOpen=false;
 updateDataFiles();scheduleFilePreview();
};
$('#dictionary-file').addEventListener('change',()=>{dataDictionaryOpen=true;updateDataFiles();});
