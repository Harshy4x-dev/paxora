/* PAXORA Christmas overlay — bold festive red, Santa hats and holiday decor. */
(()=>{
  if(document.getElementById("paxora-festive-layer")) return;
  const style=document.createElement("style");
  style.id="paxora-festive-style";
  style.textContent=`
    #paxora-festive-layer{position:fixed;inset:0;z-index:90;pointer-events:none;overflow:hidden}
    .paxora-snowflake{position:absolute;top:-22px;color:#fff;font-size:12px;line-height:1;text-shadow:0 0 8px rgba(255,255,255,.8),0 0 12px #d71920;animation:paxoraSnowFall linear infinite}
    .paxora-snowflake.red{color:#ff3342;text-shadow:0 0 10px rgba(255,35,55,.9)}
    @keyframes paxoraSnowFall{to{transform:translate3d(var(--drift),105vh,0) rotate(360deg)}}
    #paxora-holiday-lights{position:fixed;top:0;left:0;width:100%;height:13px;z-index:101;pointer-events:none;display:flex;justify-content:space-around;align-items:flex-start;background:linear-gradient(90deg,transparent,#d71920 10%,#d71920 90%,transparent);opacity:.98}
    #paxora-holiday-lights i{display:block;width:9px;height:14px;border-radius:0 0 8px 8px;background:#ff2638;box-shadow:0 0 13px #ff2638;animation:paxoraTwinkle 1.15s ease-in-out infinite alternate}
    #paxora-holiday-lights i:nth-child(3n){background:#53d6c2;box-shadow:0 0 13px #53d6c2;animation-delay:.4s}
    #paxora-holiday-lights i:nth-child(3n + 1){background:#fff1c2;box-shadow:0 0 13px #fff1c2;animation-delay:.75s}
    @keyframes paxoraTwinkle{from{opacity:.5;transform:scale(.8)}to{opacity:1;transform:scale(1.18)}}
    .paxora-santa-hat{position:absolute;right:-9px;top:-17px;font-size:24px;line-height:1;transform:rotate(18deg);filter:drop-shadow(0 2px 5px rgba(215,25,32,.65));pointer-events:none}
    .brand{position:relative}
    .brand .paxora-santa-hat{right:-8px;top:-16px}
    .paxora-seasonal-note{display:inline-flex;align-items:center;gap:8px;margin:0 0 18px;padding:8px 14px;border:1px solid rgba(255,55,65,.62);border-radius:30px;background:linear-gradient(90deg,rgba(215,25,32,.25),rgba(83,214,194,.1));color:#fff1f1;font-size:10px;letter-spacing:1.1px;box-shadow:0 0 22px rgba(215,25,32,.18)}
    .paxora-seasonal-note span{color:#ff4b55}
    #paxora-christmas-decor{position:fixed;right:12px;top:76px;z-index:91;pointer-events:none;font-size:30px;filter:drop-shadow(0 0 8px rgba(215,25,32,.6));animation:paxoraDecorFloat 3.5s ease-in-out infinite}
    @keyframes paxoraDecorFloat{50%{transform:translateY(8px) rotate(8deg)}}
    @media(max-width:600px){.paxora-snowflake{font-size:9px}#paxora-holiday-lights{height:9px}#paxora-holiday-lights i{width:6px;height:10px}.paxora-santa-hat{font-size:20px;top:-14px}#paxora-christmas-decor{right:8px;top:67px;font-size:24px}}
    @media(prefers-reduced-motion:reduce){.paxora-snowflake,#paxora-christmas-decor,#paxora-holiday-lights i{animation:none}}
  `;
  document.head.appendChild(style);
  const lights=document.createElement("div");lights.id="paxora-holiday-lights";lights.setAttribute("aria-hidden","true");
  for(let i=0;i<38;i++){const bulb=document.createElement("i");bulb.style.animationDelay=(Math.random()*1.4).toFixed(2)+"s";lights.appendChild(bulb)}
  document.body.appendChild(lights);
  const decor=document.createElement("div");decor.id="paxora-christmas-decor";decor.setAttribute("aria-hidden","true");decor.textContent="🎄";document.body.appendChild(decor);
  document.querySelectorAll(".brand").forEach(brand=>{if(!brand.querySelector(".paxora-santa-hat")){const hat=document.createElement("span");hat.className="paxora-santa-hat";hat.textContent="🎅";hat.setAttribute("aria-hidden","true");brand.appendChild(hat)}});
  const layer=document.createElement("div");layer.id="paxora-festive-layer";layer.setAttribute("aria-hidden","true");
  const count=window.innerWidth<600?24:40;
  for(let i=0;i<count;i++){const flake=document.createElement("span");flake.className="paxora-snowflake"+(i%4===0?" red":"");flake.textContent=i%3===0?"❄":"✦";flake.style.left=Math.random()*100+"%";flake.style.opacity=(.35+Math.random()*.6).toFixed(2);flake.style.fontSize=(8+Math.random()*9)+"px";flake.style.setProperty("--drift",((Math.random()-.5)*115)+"px");flake.style.animationDuration=(9+Math.random()*13)+"s";flake.style.animationDelay=(-Math.random()*18)+"s";layer.appendChild(flake)}
  document.body.appendChild(layer);
  const hero=document.querySelector(".hero .container");
  if(hero&&!hero.querySelector(".paxora-seasonal-note")){const note=document.createElement("div");note.className="paxora-seasonal-note";note.innerHTML='<span>🎄</span> MERRY CHRISTMAS FROM PAXORA <span>🎅</span>';const heading=hero.querySelector(".hero h1");if(heading)heading.parentNode.insertBefore(note,heading)}
  const loader=document.getElementById("pageLoader");
  if(loader){
    loader.style.overflow="hidden";loader.style.isolation="isolate";
    const loaderStyle=document.createElement("style");loaderStyle.textContent=`
      #pageLoader:before{content:"";position:absolute;inset:0;z-index:-1;background:radial-gradient(ellipse at 50% 38%,rgba(215,25,32,.25),transparent 48%),radial-gradient(ellipse at 15% 90%,rgba(83,214,194,.1),transparent 38%)}
      .paxora-loader-lights{position:absolute;top:0;left:0;right:0;display:flex;justify-content:space-around;pointer-events:none}
      .paxora-loader-lights i{width:9px;height:15px;border-radius:0 0 8px 8px;background:#ff2638;box-shadow:0 0 13px #ff2638;animation:paxoraTwinkle 1.2s ease-in-out infinite alternate}
      .paxora-loader-lights i:nth-child(3n){background:#53d6c2;box-shadow:0 0 13px #53d6c2}
      .paxora-loader-snow{position:absolute;inset:0;overflow:hidden;pointer-events:none}
      .paxora-loader-snow span{position:absolute;top:-15px;color:#fff;text-shadow:0 0 10px #d71920;animation:paxoraSnowFall linear infinite}
      .paxora-loader-greeting{margin-top:23px;color:#ffb9bd;font-size:11px;letter-spacing:2px;text-transform:uppercase}
      .loader-logo{position:relative;text-shadow:0 0 28px rgba(215,25,32,.4)}
      .paxora-loader-hat{position:absolute;top:-30px;right:-22px;font-size:33px;transform:rotate(18deg)}
      @media(max-width:600px){.paxora-loader-lights i{width:6px;height:10px}.paxora-loader-greeting{font-size:9px;letter-spacing:1.3px}.paxora-loader-hat{top:-24px;right:-17px;font-size:26px}}
    `;loader.appendChild(loaderStyle);
    const logo=loader.querySelector(".loader-logo");if(logo&&!logo.querySelector(".paxora-loader-hat")){const hat=document.createElement("span");hat.className="paxora-loader-hat";hat.textContent="🎅";hat.setAttribute("aria-hidden","true");logo.appendChild(hat)}
    const garland=document.createElement("div");garland.className="paxora-loader-lights";garland.setAttribute("aria-hidden","true");for(let i=0;i<28;i++){const bulb=document.createElement("i");bulb.style.animationDelay=(Math.random()*1.5)+"s";garland.appendChild(bulb)}loader.appendChild(garland);
    const snow=document.createElement("div");snow.className="paxora-loader-snow";snow.setAttribute("aria-hidden","true");for(let i=0;i<24;i++){const flake=document.createElement("span");flake.textContent=i%3===0?"❄":"✦";flake.style.left=Math.random()*100+"%";flake.style.opacity=(.3+Math.random()*.6).toFixed(2);flake.style.fontSize=(8+Math.random()*10)+"px";flake.style.setProperty("--drift",((Math.random()-.5)*75)+"px");flake.style.animationDuration=(6+Math.random()*9)+"s";flake.style.animationDelay=(-Math.random()*12)+"s";snow.appendChild(flake)}loader.appendChild(snow);
    const greeting=document.createElement("div");greeting.className="paxora-loader-greeting";greeting.textContent="🎄 Merry Christmas • Season’s Greetings 🎅";loader.appendChild(greeting)
  }
})();