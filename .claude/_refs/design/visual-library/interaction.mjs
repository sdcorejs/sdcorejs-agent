/** Fixed local-only behaviour, shared by standalone, static and live previews. */
export const PATTERN_SCRIPT = `(function(){
  "use strict";
  document.querySelectorAll("[data-pattern-id]").forEach(function(root){
    var state=root.querySelector("[data-preview-state]"), viewport=root.querySelector("[data-preview-viewport]");
    var status=root.querySelector("[data-preview-status]");
    function announce(){status.textContent=root.dataset.localStatus;}
    // Data regions show only with data; the search toolbar stays for every collection state but an unavailable role.
    // The page subtitle describes the loaded content: it stays with data and with no search results only.
    function setState(value){
      state.value=value;
      root.querySelectorAll("[data-preview-data]").forEach(function(region){region.hidden=value!=="data";});
      root.querySelectorAll("[data-preview-toolbar]").forEach(function(toolbar){toolbar.hidden=value==="permission-denied";});
      root.querySelectorAll("[data-preview-subtitle]").forEach(function(subtitle){subtitle.hidden=value!=="data"&&value!=="no-results";});
      root.querySelectorAll("[data-state-panel]").forEach(function(panel){panel.hidden=panel.dataset.statePanel!==value;});
    }
    state.addEventListener("change",function(){setState(state.value);});
    viewport.addEventListener("change",function(){root.dataset.viewport=viewport.value;});
    root.querySelectorAll("[data-preview-action]").forEach(function(button){button.addEventListener("click",announce);});
    root.querySelectorAll("[data-preview-retry]").forEach(function(button){button.addEventListener("click",function(){setState("data");announce();});});
    var drawer=root.querySelector("[data-preview-drawer]"), lastRecord=null;
    function setValue(target,text,tone){
      if(!tone){target.textContent=text;return;}
      var badge=document.createElement("span"), dot=document.createElement("span");
      badge.className="pp-badge";badge.dataset.tone=tone;dot.className="pp-badge-dot";dot.setAttribute("aria-hidden","true");
      badge.append(dot,document.createTextNode(text));target.replaceChildren(badge);
    }
    root.querySelectorAll("[data-preview-record]").forEach(function(button){button.addEventListener("click",function(){
      lastRecord=button;
      root.querySelectorAll("[data-detail-title]").forEach(function(title){title.textContent=button.dataset.previewRecord;});
      var cells=JSON.parse(button.dataset.recordCells), tones=button.dataset.recordTones?JSON.parse(button.dataset.recordTones):[];
      root.querySelectorAll("[data-record-value]").forEach(function(value){var i=Number(value.dataset.recordValue), k=cells[i]?i:0;setValue(value,cells[k],tones[k]);});
      if(drawer){drawer.hidden=false;drawer.querySelector("button").focus();}else announce();
    });});
    root.querySelectorAll("[data-close-drawer]").forEach(function(button){button.addEventListener("click",function(){drawer.hidden=true;if(lastRecord)lastRecord.focus();});});
    root.addEventListener("keydown",function(event){if(event.key==="Escape"&&drawer&&!drawer.hidden){drawer.hidden=true;if(lastRecord)lastRecord.focus();}});
    root.querySelectorAll("[data-preview-tab]").forEach(function(button){button.addEventListener("click",function(){
      root.querySelectorAll("[data-preview-tab]").forEach(function(tab){tab.setAttribute("aria-pressed",String(tab===button));});
      root.querySelectorAll("[data-tab-panel]").forEach(function(panel){panel.hidden=panel.dataset.tabPanel!==button.dataset.previewTab;});
    });});
    var steps=Array.from(root.querySelectorAll("[data-preview-step]")), current=0;
    function step(index) {
      current = Math.max(0, Math.min(steps.length - 1, index));
      const fields = root.querySelectorAll('[data-step-panel="0"] .pp-fields input');
      steps.forEach(function(button, i) {
        if (i === current) button.setAttribute('aria-current', 'step');
        else button.removeAttribute('aria-current');
      });
      root.querySelectorAll('[data-step-panel]').forEach(function(panel) {
        panel.hidden = Number(panel.dataset.stepPanel) !== current;
        if (panel.hidden || current === 0) return;
        panel.querySelectorAll('[data-record-value]').forEach(function(cell) {
          const field = fields[Number(cell.dataset.recordValue)];
          if (field) cell.textContent = field.value;
        });
      });
      root.querySelectorAll('[data-step-back]').forEach(function(b) { b.disabled = current === 0; });
      const end = current === steps.length - 1, submit = root.querySelector('[data-step-submit]');
      root.querySelectorAll('[data-step-next]').forEach(function(b) {
        const focused = b === document.activeElement;
        b.disabled = end; b.hidden = end; b.classList.toggle('pp-primary', !end);
        if (end && focused && submit) submit.focus();
      });
      if (submit) submit.classList.toggle('pp-primary', end);
    }
    steps.forEach(function(button,i){button.addEventListener("click",function(){step(i);});});
    root.querySelectorAll("[data-step-back]").forEach(function(b){b.addEventListener("click",function(){step(current-1);});});
    root.querySelectorAll("[data-step-next]").forEach(function(b){b.addEventListener("click",function(){step(current+1);});});
    root.querySelectorAll("[data-preview-search]").forEach(function(input){input.addEventListener("input",function(){
      var rows=root.querySelectorAll("[data-search-row]"), shown=0;
      rows.forEach(function(row){row.hidden=!row.textContent.toLocaleLowerCase().includes(input.value.toLocaleLowerCase());if(!row.hidden)shown++;});
      root.querySelectorAll("[data-search-empty]").forEach(function(message){message.hidden=shown>0;});
      // The count covers the same rows the search filters, in the initial render's format.
      root.querySelectorAll("[data-results-label]").forEach(function(results){results.textContent=results.dataset.resultsLabel+": "+(shown?"1\\u2013"+shown:"0")+" / "+rows.length;});
    });});
  });
}());`;
