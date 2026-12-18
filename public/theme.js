const root = document.documentElement;
root.dataset.theme = "light";
try { root.dataset.theme = localStorage.getItem("portfolio-theme") || "light"; } catch {}
addEventListener("DOMContentLoaded", () => {
 const menu = document.querySelector("details");
 const reduced = matchMedia("(prefers-reduced-motion: reduce)");
 document.querySelector("#theme").onclick = (e) => {
   const toggle = () => {
    root.dataset.theme = root.dataset.theme === "light" ? "dark" : "light";
    try { localStorage.setItem("portfolio-theme",root.dataset.theme); } catch {}
   };
   if(reduced.matches || !document.startViewTransition) return toggle();
   const x=e.clientX,y=e.clientY;
   document.startViewTransition(toggle).ready.then(()=>{
    root.animate({clipPath:["circle(0 at "+x+"px "+y+"px)","circle("+Math.hypot(innerWidth,innerHeight)+"px at "+x+"px "+y+"px)"]},{duration:480,easing:"ease-out",pseudoElement:"::view-transition-new(root)"});
   }).catch(()=>{});
 };
 document.addEventListener("click",e=>{if(!menu.contains(e.target))menu.open=false});
 document.addEventListener("keydown",e=>{if(e.key==="Escape" && menu.open){menu.open=false;menu.querySelector("summary").focus()}});
 const observer = new IntersectionObserver(entries=>{
  for(const entry of entries) entry.target.classList.toggle("play",entry.isIntersecting)
 },{threshold:.35});
 for(const demo of document.querySelectorAll(".demo")){
  observer.observe(demo);
  demo.addEventListener("pointerenter",()=>{
   if(reduced.matches)return;
   for(const a of demo.getAnimations({subtree:true})) if(a instanceof CSSAnimation && a.playState==="finished"){a.currentTime=0;a.play()}
  });
 }
 for(const box of document.querySelectorAll(".orbit,.cards article")){
  const art=box.querySelector(".stack");
  box.addEventListener("pointermove",e=>{
   if(e.pointerType!=="mouse" || reduced.matches)return;
   const rect=box.getBoundingClientRect(),x=(e.clientX-rect.left)/rect.width-.5,y=(e.clientY-rect.top)/rect.height-.5;
   if(art)art.style.translate=x*34+"px "+y*26+"px";
   else box.style.transform="perspective(1100px) rotateX("+(-5*y)+"deg) rotateY("+5*x+"deg) translateY(-4px)";
  });
  box.addEventListener("pointerleave",()=>{if(art)art.style.translate="";else box.style.transform=""});
 }
});
