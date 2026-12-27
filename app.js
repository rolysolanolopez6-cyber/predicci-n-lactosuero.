(function(){
  'use strict';
  const M = window.LACTOSUERO_MODEL;
  const $ = id => document.getElementById(id);
  const fmt = (v,d=2) => Number(v).toLocaleString('es-PE',{minimumFractionDigits:d,maximumFractionDigits:d});
  const meta=M.metadata;
  const dateInput=$('fecha');
  const today=new Date();
  dateInput.value=[today.getFullYear(),String(today.getMonth()+1).padStart(2,'0'),String(today.getDate()).padStart(2,'0')].join('-');
  const productSelect=$('tipo_producto');
  const productHint=document.createElement('div'); productHint.className='hint'; productHint.id='product-hint'; productHint.textContent='Nota: el modelo original se entrenó con queso fresco, queso semimaduro y yogurt griego. La opción mantequilla no cuenta con entrenamiento específico, por lo que su resultado no es confiable.'; productSelect.parentElement.appendChild(productHint);
  productSelect.addEventListener('change',()=>{productHint.style.display=productSelect.value==='mantequilla'?'block':'none';}); productHint.style.display='none';
  $('model-info').textContent=`Registros válidos: ${meta.registros_validos}. Periodo histórico: ${meta.fecha_desde} a ${meta.fecha_hasta}. El conjunto es sintético; valida el modelo con datos reales antes de tomar decisiones operativas.`;
  const HISTORY_KEY='prediccion_lactosuero_historial_v1';
  function readHistory(){try{return JSON.parse(localStorage.getItem(HISTORY_KEY)||'[]')}catch(_){return []}}
  function renderHistory(){
    const box=$('history-list'), rows=readHistory();
    if(!rows.length){box.textContent='Todavía no hay predicciones guardadas.';return;}
    box.innerHTML='';
    rows.forEach((r,i)=>{
      const item=document.createElement('div'); item.style.cssText='border:1px solid #d8e5e2;border-radius:10px;padding:10px;margin:8px 0;background:#f8fbfa';
      const title=document.createElement('strong'); title.textContent=`${r.fecha} · ${r.producto} · ${r.prediccion} L`;
      const detail=document.createElement('div'); detail.style.cssText='margin-top:5px;line-height:1.5'; detail.textContent=`Leche: ${r.leche} L | Agua de limpieza: ${r.agua} L | Grasa: ${r.grasa}% | Proteína: ${r.proteina}% | Sólidos: ${r.solidos}% | Temperatura: ${r.temperatura} °C | Rendimiento histórico: ${r.rendimiento}%`;
      const del=document.createElement('button'); del.type='button'; del.textContent='Eliminar'; del.style.cssText='margin-top:8px;padding:6px 10px;border:0;border-radius:7px;background:#fce8e6;color:#b42318';
      del.addEventListener('click',()=>{const all=readHistory();all.splice(i,1);localStorage.setItem(HISTORY_KEY,JSON.stringify(all));renderHistory()});
      item.append(title,detail,del);box.appendChild(item);
    });
  }
  renderHistory();
  $('clear-history').addEventListener('click',()=>{if(confirm('¿Borrar todo el historial guardado en este dispositivo?')){localStorage.removeItem(HISTORY_KEY);renderHistory()}});
  function transform(input){
    const out=[];
    M.numeric_features.forEach((name,i)=>{
      let v=input[name];
      if(v===null||v===undefined||!Number.isFinite(Number(v)))v=M.numeric_medians[i];
      out.push((Number(v)-M.numeric_means[i])/M.numeric_scales[i]);
    });
    M.categorical_features.forEach((name,i)=>{
      const cats=M.categories[i];
      const val=String(input[name]??'');
      cats.forEach(c=>out.push(c===val?1:0));
    });
    return out;
  }
  function predictVector(x){
    if(M.model_type==='Bosque aleatorio'){
      let sum=0;
      for(const t of M.trees){
        let node=0, guard=0;
        while(t.left[node]!==-1 && guard++<10000){
          const fi=t.feature[node];
          node=(Math.fround(x[fi]) <= t.threshold[node]) ? t.left[node] : t.right[node];
        }
        sum+=t.value[node];
      }
      return Math.max(0,sum/M.trees.length);
    }
    let y=M.intercept;
    for(let i=0;i<M.coefficients.length;i++)y+=M.coefficients[i]*x[i];
    return Math.max(0,y);
  }
  $('prediction-form').addEventListener('submit',function(ev){
    ev.preventDefault();
    const errorBox=$('form-error'); if(errorBox){errorBox.textContent='';errorBox.style.display='none';}
    try {
    const dateText=$('fecha').value;
    if(!dateText){alert('Selecciona la fecha del lote.');return;}
    const d=new Date(dateText+'T12:00:00');
    if(Number.isNaN(d.getTime())){alert('La fecha no es válida.');return;}
    const start=new Date(d.getFullYear(),0,0);
    const dayOfYear=Math.floor((d-start)/86400000);
    const input={
      mes:d.getMonth()+1, tipo_producto:productSelect.value==='mantequilla'?'queso_fresco':productSelect.value,
      volumen_leche_L:Number($('volumen_leche_L').value),
      grasa_leche_pct:Number($('grasa_leche_pct').value),
      proteina_leche_pct:Number($('proteina_leche_pct').value),
      solidos_totales_pct:Number($('solidos_totales_pct').value),
      temperatura_proceso_C:Number($('temperatura_proceso_C').value),
      rendimiento_historico_movil_pct:Number($('rendimiento_historico_movil_pct').value),
      agua_limpieza_L:Number($('agua_limpieza_L').value),
      anio:d.getFullYear(),dia_del_anio:dayOfYear,dia_semana:(d.getDay()+6)%7
    };
    for(const [k,v] of Object.entries(input)){
      if(typeof v==='number'&&!Number.isFinite(v)){alert('Revisa los campos numéricos.');return;}
      if(typeof v==='number'&&v<0&&k!=='temperatura_proceso_C'){alert('Los volúmenes, porcentajes e indicadores no pueden ser negativos.');return;}
    }
    if(input.mes<1||input.mes>12){alert('El mes debe estar entre 1 y 12.');return;}
    if(input.grasa_leche_pct>100||input.proteina_leche_pct>100||input.solidos_totales_pct>100||input.rendimiento_historico_movil_pct>100){alert('Los porcentajes deben estar entre 0 y 100.');return;}
    const pred=predictVector(transform(input));
    const productLabel=productSelect.options[productSelect.selectedIndex].text;
    const history=readHistory();
    history.unshift({fecha:dateText,producto:productLabel,prediccion:fmt(pred),leche:input.volumen_leche_L,agua:input.agua_limpieza_L,grasa:input.grasa_leche_pct,proteina:input.proteina_leche_pct,solidos:input.solidos_totales_pct,temperatura:input.temperatura_proceso_C,rendimiento:input.rendimiento_historico_movil_pct});
    try{localStorage.setItem(HISTORY_KEY,JSON.stringify(history.slice(0,100)));renderHistory()}catch(_){alert('No se pudo guardar el historial en este navegador.')}
    $('prediction').textContent=fmt(pred)+' L';
    $('model-name').textContent='Modelo seleccionado: '+meta.modelo_seleccionado;
    $('mape-valid').textContent=fmt(meta.mape_validacion_pct)+'%';
    $('mape-test').textContent=fmt(meta.mape_prueba_pct)+'%';
    $('r2-test').textContent=fmt(meta.r2_prueba,3);
    $('threshold-message').textContent=meta.mape_prueba_pct<=meta.umbral_mape_pct?'MAPE de prueba dentro del umbral configurado ('+fmt(meta.umbral_mape_pct)+'%).':'MAPE de prueba por encima del umbral configurado ('+fmt(meta.umbral_mape_pct)+'%); revisar datos, variables y modelo.';
    $('result').classList.add('show');
    $('result').scrollIntoView({behavior:'smooth',block:'start'});
    } catch(err) {
      console.error('Error al calcular la predicción:', err);
      const box=$('form-error');
      if(box){box.textContent='No se pudo calcular el resultado. Verifica que abriste index.html desde la carpeta completa descomprimida, con model-data.js y app.js en la misma carpeta. Detalle: '+(err && err.message ? err.message : 'error inesperado');box.style.display='block';}
      else { alert('No se pudo calcular. Abre index.html desde la carpeta descomprimida y verifica que model-data.js y app.js estén juntos.'); }
    }
  });
})();