/* PAXORA seasonal Christmas details — remove this file include after the festive period. */
(()=>{
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  if (document.getElementById("paxora-festive-layer")) return;

  const style = document.createElement("style");
  style.id = "paxora-festive-style";
  style.textContent = `
    #paxora-festive-layer{position:fixed;inset:0;z-index:90;pointer-events:none;overflow:hidden}
    .paxora-snowflake{position:absolute;top:-18px;color:rgba(226,247,255,.78);font-size:10px;line-height:1;filter:drop-shadow(0 0 5px rgba(190,235,255,.28));animation:paxoraSnowFall linear infinite}
    @keyframes paxoraSnowFall{to{transform:translate3d(var(--drift),105vh,0) rotate(360deg)}}
    #paxora-holiday-lights{position:fixed;top:0;left:0;width:100%;height:7px;z-index:101;pointer-events:none;display:flex;justify-content:space-around;align-items:flex-start;opacity:.82}
    #paxora-holiday-lights i{display:block;width:5px;height:8px;border-radius:0 0 5px 5px;background:#53d6c2;box-shadow:0 0 9px currentColor;animation:paxoraTwinkle 2.4s ease-in-out infinite alternate}
    #paxora-holiday-lights i:nth-child(3n){background:#d8e8ff;animation-delay:.7s}
    #paxora-holiday-lights i:nth-child(3n + 1){background:#b7e8d2;animation-delay:1.2s}
    @keyframes paxoraTwinkle{from{opacity:.38;transform:scaleY(.8)}to{opacity:1;transform:scaleY(1.2)}}
    .paxora-seasonal-note{display:inline-flex;align-items:center;gap:8px;margin:0 0 18px;padding:7px 12px;border:1px solid rgba(83,214,194,.24);border-radius:30px;background:rgba(83,214,194,.07);color:#bcefe6;font-size:10px;letter-spacing:1.1px}
    .paxora-seasonal-note span{color:#53d6c2}
    @media(max-width:600px){.paxora-snowflake{font-size:8px}#paxora-holiday-lights{height:5px}#paxora-holiday-lights i{width:4px;height:6px}}
    @media(prefers-reduced-motion:reduce){#paxora-festive-layer,#paxora-holiday-lights{display:none}}
  `;
  document.head.appendChild(style);

  const lights = document.createElement("div");
  lights.id = "paxora-holiday-lights";
  lights.setAttribute("aria-hidden","true");
  for(let i=0;i<34;i++){const bulb=document.createElement("i");bulb.style.animationDelay=(Math.random()*2.2).toFixed(2)+"s";lights.appendChild(bulb);}
  document.body.appendChild(lights);

  const layer = document.createElement("div");
  layer.id = "paxora-festive-layer";
  layer.setAttribute("aria-hidden","true");
  const count = window.innerWidth < 600 ? 17 : 28;
  for(let i=0;i<count;i++){
    const flake=document.createElement("span");
    flake.className="paxora-snowflake";
    flake.textContent="✦";
    flake.style.left=(Math.random()*100)+"%";
    flake.style.opacity=(.25+Math.random()*.55).toFixed(2);
    flake.style.fontSize=(7+Math.random()*7)+"px";
    flake.style.setProperty("--drift",((Math.random()-.5)*100)+"px");
    flake.style.animationDuration=(13+Math.random()*17)+"s";
    flake.style.animationDelay=(-Math.random()*25)+"s";
    layer.appendChild(flake);
  }
  document.body.appendChild(layer);

  const hero = document.querySelector(".hero .container");
  if(hero && !hero.querySelector(".paxora-seasonal-note")){
    const note=document.createElement("div");
    note.className="paxora-seasonal-note";
    note.innerHTML='<span>✦</span> SEASON’S GREETINGS FROM PAXORA';
    const heading=hero.querySelector(".hero h1");
    if(heading) heading.parentNode.insertBefore(note,heading);
  }

  /* Festive treatment for the initial PAXORA loading screen. */
  const loader = document.getElementById("pageLoader");
  if(loader){
    loader.style.overflow="hidden";
    loader.style.isolation="isolate";
    const loaderStyle=document.createElement("style");
    loaderStyle.textContent=`
      #pageLoader:before{content:"";position:absolute;inset:0;z-index:-1;background:radial-gradient(ellipse at 50% 38%,rgba(83,214,194,.13),transparent 48%),radial-gradient(ellipse at 15% 90%,rgba(190,225,255,.07),transparent 38%)}
      .paxora-loader-lights{position:absolute;top:0;left:0;right:0;display:flex;justify-content:space-around;pointer-events:none}
      .paxora-loader-lights i{width:7px;height:12px;border-radius:0 0 7px 7px;background:#53d6c2;box-shadow:0 0 13px currentColor;animation:paxoraTwinkle 1.8s ease-in-out infinite alternate}
      .paxora-loader-lights i:nth-child(3n){background:#d8e8ff;animation-delay:.5s}
      .paxora-loader-snow{position:absolute;inset:0;overflow:hidden;pointer-events:none}
      .paxora-loader-snow span{position:absolute;top:-15px;color:rgba(225,246,255,.8);text-shadow:0 0 10px rgba(190,235,255,.4);animation:paxoraSnowFall linear infinite}
      .paxora-loader-greeting{margin-top:23px;color:#a9eade;font-size:10px;letter-spacing:2px;text-transform:uppercase}
      .loader-logo{position:relative;text-shadow:0 0 28px rgba(83,214,194,.2)}
      @media(max-width:600px){.paxora-loader-lights i{width:5px;height:9px}.paxora-loader-greeting{font-size:9px;letter-spacing:1.3px}}
    `;
    loader.appendChild(loaderStyle);
    const garland=document.createElement("div");
    garland.className="paxora-loader-lights";
    garland.setAttribute("aria-hidden","true");
    for(let i=0;i<26;i++){const bulb=document.createElement("i");bulb.style.animationDelay=(Math.random()*2)+"s";garland.appendChild(bulb);}
    loader.appendChild(garland);
    const snow=document.createElement("div");
    snow.className="paxora-loader-snow";
    snow.setAttribute("aria-hidden","true");
    for(let i=0;i<20;i++){
      const flake=document.createElement("span");
      flake.textContent="✦";
      flake.style.left=(Math.random()*100)+"%";
      flake.style.opacity=(.2+Math.random()*.6).toFixed(2);
      flake.style.fontSize=(8+Math.random()*9)+"px";
      flake.style.setProperty("--drift",((Math.random()-.5)*70)+"px");
      flake.style.animationDuration=(7+Math.random()*9)+"s";
      flake.style.animationDelay=(-Math.random()*12)+"s";
      snow.appendChild(flake);
    }
    loader.appendChild(snow);
    const greeting=document.createElement("div");
    greeting.className="paxora-loader-greeting";
    greeting.textContent="✦ Season’s greetings ✦";
    loader.appendChild(greeting);
  }

})();