const root = document.querySelector('#requests');
const message = document.querySelector('#message');
const headers = {'Content-Type':'application/json','X-DocuScout-Demo':'lightspace-v1','X-Demo-Role':'provider'};
const element = (tag,text,className) => { const node=document.createElement(tag); node.textContent=text; if(className) node.className=className; return node; };
async function api(path,body) { const response=await fetch('/api/lightspace'+path,{headers,method:body?'POST':'GET',body:body?JSON.stringify(body):undefined}); const result=await response.json(); if(!response.ok) throw new Error(result.error); return result; }
async function refresh() {
  try {
    const requests=await api('/requests'); root.replaceChildren();
    if(!requests.length) root.append(element('p','No project briefs yet. Submit one in the LightSpace buyer demo.'));
    for(const request of requests) {
      const q=request.quote, card=element('article','');
      card.append(element('p',`${request.propertyId} · revision ${request.revision} · ${request.stage.replaceAll('_',' ')}`,'badge'),element('h2','Water resilience blueprint'),element('p',request.brief),element('p',new Intl.NumberFormat('en-US',{style:'currency',currency:q.currency}).format(q.total),'money'));
      for(const line of q.lines) card.append(element('p',`${line.quantity} × ${line.description} · $${line.unitPrice.toFixed(2)}`));
      card.append(element('p',q.terms,'muted'),element('p',`Original quote ${q.id}\nOriginal version ${q.versionId}`,'muted'));
      const action=request.stage==='pending_approval'?'issue':request.stage==='accepted'?'deliver':null;
      if(action) {
        const button=element('button',action==='issue'?'Simulate provider approval and issue':'Simulate sample delivery');
        button.onclick=async()=>{button.disabled=true;try{
          await api(`/requests/${encodeURIComponent(request.id)}/${action}`,action==='issue'?{propertyId:request.propertyId,quoteId:q.id,versionId:q.versionId,revision:q.revision,contentHash:q.contentHash}:{propertyId:request.propertyId,confirm:true});
          message.textContent=action==='issue'?'Quote issued. The buyer can now review and accept it in LightSpace.':'Sample planning document saved. The buyer can now review it in LightSpace.'; await refresh();
        }catch(error){message.textContent=error.message;button.disabled=false;}};card.append(button);
      }
      if(request.accepted) card.append(element('p',`Buyer acceptance recorded ${new Date(request.accepted.acceptedAt).toLocaleString()}. Payment not connected. $0 collected.`,'muted'));
      if(request.delivery) { const details=element('details','');details.append(element('summary',request.delivery.title),element('pre',request.delivery.content));card.append(details); }
      if(request.delivery?.reviewedAt) card.append(element('p','Buyer review complete.','badge'));
      root.append(card);
    }
  }catch(error){message.textContent=error.message;}
}
document.querySelector('#refresh').onclick=refresh;refresh();
