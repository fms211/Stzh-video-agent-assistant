(() => {
  'use strict';
  const announce=(message,error=false)=>{
    document.documentElement.dataset.fontPreviewReady=String(!error);
    parent.postMessage({type:'stzh-font-preview-status',message,error},location.origin);
  };
  const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  function exactButton(label){return [...document.querySelectorAll('button')].find(button=>button.textContent.trim()===label&&!button.disabled&&button.getClientRects().length)}
  async function navigate(page){
    const main={dialogue:'创意工坊',history:'创意工坊',models:'模型与角色',gallery:'创作画廊',settings:'创意工坊'}[page];
    if(!main)return;exactButton(main)?.click();await delay(200);
    if(page==='dialogue'){
      document.querySelector('[data-testid="unified-composer"] [role="tab"]')?.click();await delay(200);
      [...document.querySelectorAll('button')].find(button=>(button.textContent.includes('Coze · 字体长问答')||button.textContent.includes('请整理一份城市漫游'))&&button.getClientRects().length)?.click();
    }
    if(page==='settings'){exactButton('个性化')?.click();await delay(180);exactButton('字体与排版')?.click();}
    if(page==='history'){
      [...document.querySelectorAll('[role="tab"]')].find(tab=>tab.textContent.trim()==='单助手'&&tab.closest('[data-testid="unified-composer"]'))?.click();await delay(250);
      exactButton('会话历史')?.click();
    }
  }
  window.addEventListener('message',event=>{
    if(event.origin!==location.origin||event.source!==parent||event.data?.type!=='stzh-font-preview')return;
    if(['dialogue','history','models','gallery','settings'].includes(event.data.page))void navigate(event.data.page);
  });
  async function enterDemo(){
    try{
      if(new URLSearchParams(location.search).get('manual')==='1'){
        announce('手动账号验收 · 使用产品账户入口切换账号');return;
      }
      const config=await(await fetch('/__font-preview/config.json')).json();
      let storedUser;try{storedUser=JSON.parse(localStorage.getItem('stzh_user')||'null')}catch{storedUser=null}
      // The production app owns its normal login/sync flow. Reload only once
      // after placing this isolated demo account in this origin's storage.
      const sharedGeneration=localStorage.getItem('stzh-font-demo-generation')||sessionStorage.getItem('stzh-font-demo-entered');
      if(sharedGeneration!==config.generation||!localStorage.getItem('stzh_token')||storedUser?.username!==config.username){
        const response=await fetch('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:config.username,password:config.password})});
        if(!response.ok)throw Error('合成演示账户尚未就绪');
        const account=await response.json();localStorage.setItem('stzh_token',account.token);localStorage.setItem('stzh_user',JSON.stringify(account.user));
        localStorage.setItem('stzh-font-demo-generation',config.generation);sessionStorage.setItem('stzh-font-demo-entered',config.generation);location.reload();return;
      }
      // Tabs in the same fixture generation reuse the valid shared identity.
      // Opening an acceptance tab must not rotate the manual tab's credential.
      localStorage.setItem('stzh-font-demo-generation',config.generation);
      for(let n=0;n<80&&!exactButton('创意工坊');n++){
        exactButton('点火并继续')?.click();exactButton('继续进入')?.click();await delay(100);
      }
      if(!exactButton('创意工坊'))throw Error('工作区尚未进入，请点击点火/继续进入');
      await navigate('dialogue');announce('演示已就绪 · 在个性化字体与排版中选择并保存');
    }catch(error){announce(error.message,true);}
  }
  window.addEventListener('DOMContentLoaded',()=>{setTimeout(()=>void enterDemo(),250)},{once:true});
})();
