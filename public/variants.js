const versions = {paper:'海报', ink:'黑白志', space:'粒子空间', glass:'玻璃桌面', fusion:'黑白玻璃'};
const choice = new URLSearchParams(location.search).get('style');
const mode = Object.hasOwn(versions,choice)?choice:'fusion';
document.body.className=mode;
const projects=items.map(([name,title,desc],i)=>({name,title,desc,slug:name.toLowerCase(),tech:['Vue 3 · Pinia · SQLite','Node.js · IPC · SQLite','Yjs · WebSocket · Canvas'][i]}));
const list=fn=>projects.map(fn).join('');
$('header').insertAdjacentHTML('beforebegin','<div class="styles">'+Object.entries(versions).map(([id,label])=>'<a href="?style='+id+'" '+(mode===id?'aria-current="page"':'')+'>'+label+'</a>').join('')+'</div>');
$('nav').innerHTML='<a href="#work">作品</a><a href="#lab">互动演示</a><a href="#notes">工程笔记</a><a href="/about">关于</a>';
const tabs=list((p,i)=>'<button data-p="'+i+'">'+p.name+'</button>');
const screen='<div class="screen"><div class="line"><b></b><a>进入应用 ↗</a></div><img alt=""></div>';
if(mode!=='paper'){
 window.onkeydown=null;
 $('.hero').innerHTML={
 ink:'<div class="headline"><h1>Selected<br>Works<span>.</span></h1><p>全栈开发作品选集<br>开放日协作工具　/　共三件</p></div><div class="spread"><div class="index">'+list((p,i)=>'<button data-p="'+i+'"><small>0'+(i+1)+'</small><strong>'+p.name+'</strong><span>'+p.title+'</span></button>')+'</div>'+screen+'</div>',
 space:'<canvas aria-hidden="true"></canvas><div class="spacecopy"><small>OPEN DAY　 /　 CREATIVE DEV</small><h1>协作实验室</h1><p>在同一场开放日里，探索审批、检索和实时同步。</p><a class="cta" href="#lab">试试交互演示 ↓</a></div><div class="orbitbar"><div class="picker">'+tabs+'</div><a class="jump"></a></div>',
 glass:'<div class="welcome"><small>OPEN DAY　 /　 WORKSPACE</small><h1>开放日工作台</h1><p>从第一次申请，到一起画下最后一条路线。</p></div><div class="desktop"><div class="dock">'+list((p,i)=>'<button data-p="'+i+'"><img src="/'+p.slug+'-mark.svg" alt="">'+p.name+'</button>')+'</div>'+screen+'<aside></aside></div>'
 }[mode==='fusion'?'ink':mode];
 if(mode==='fusion'){
   $('.headline').outerHTML='<div class="collection-title"><h1>开放日协作工具</h1><a href="#lab">试用互动演示 ↓</a></div>';
   $('.spread').id='collection';
   $('nav a').href='#collection';
   $('footer').after($('.styles'));
   $('.index').insertAdjacentHTML('afterend','<p class="project-description"></p>');
   const sidebar=document.createElement('div');
   sidebar.className='catalog';
   $('.spread').prepend(sidebar);
   sidebar.append($('.index'),$('.project-description'));
   $('.screen').insertAdjacentHTML('beforeend','<div class="caption" aria-live="polite"></div>');
 }
 const pick=i=>{
 const p=projects[i];
 document.querySelectorAll('[data-p]').forEach(b=>b.setAttribute('aria-pressed',Number(b.dataset.p)===i));
 if(mode==='space'){
 $('.jump').textContent=p.title+' ↗';$('.jump').href='/'+p.slug+'/';shape=i;render();
 }else{
 $('.screen b').textContent=p.title;
 $('.screen a').href='/'+p.slug+'/';
 $('.screen img').src='/'+p.slug+'.png';$('.screen img').alt=p.name+' 应用界面';
 if(mode==='fusion'){
   document.querySelector('.project-description').textContent=p.desc;
   $('.caption').innerHTML='<code>'+p.tech+'</code><a href="/projects/'+p.slug+'">项目详情 ↗</a>';
 }
 if(mode==='glass')$('aside').innerHTML='<small>0'+(i+1)+' / 03</small><h2>'+p.name+'</h2><p>'+p.desc+'</p><a href="/projects/'+p.slug+'">项目详情 ↗</a>';
 if(!reduce.matches)$('.screen img').animate([{opacity:.2,translate:'0 12px'},{}],{duration:350});
 }
 };
 let shape=0,render;
 if(mode==='space'){
 const canvas=$('canvas'),g=canvas.getContext('2d');
 let w,h,angle=.5,tilt=.2,raf,visible=true;
 const points=projects.map((_,i)=>Array.from({length:4600},(_,k)=>{
 const a=k%115/115*Math.PI*2,b=Math.floor(k/115)/40*Math.PI*2;
 const r=.64+.24*Math.cos(b);
 if(i===0)return [r*Math.cos(a),r*Math.sin(a),.24*Math.sin(b)+.32*Math.sin(3*a)];
 if(i===1)return [.8*Math.sin(b)*Math.cos(a),.8*Math.cos(b),.8*Math.sin(b)*Math.sin(a)];
 return [.68*Math.cos(a)+.18*Math.cos(b),.56*Math.sin(2*a)+.19*Math.sin(b),.35*Math.sin(a)+.18*Math.cos(b)]
 }));
 render=()=>{
 cancelAnimationFrame(raf);g.clearRect(0,0,w,h);
 const s=Math.min(w*.27,h*.43),cx=w*.74,cy=h*.46;
 const ca=Math.cos(angle),sa=Math.sin(angle),ct=Math.cos(tilt),st=Math.sin(tilt);
 g.fillStyle=['#b8ff7b','#89eaff','#feb4ef'][shape];
 for(const [x,y,z] of points[shape]){
 const u=x*ca-z*sa,v=x*sa+z*ca,d=1+.32*(v*ct+y*st);
 g.globalAlpha=Math.min(1,d*d*.58);g.fillRect(cx+s*u*d,cy+s*(y*ct-v*st)*d,1.65*d,1.65*d)
 }
 if(visible&&!reduce.matches){angle+=.003;raf=requestAnimationFrame(render)}
 };
 function fit(){w=canvas.clientWidth;h=canvas.clientHeight;canvas.width=w*2;canvas.height=h*2;g.scale(2,2);render()}
 new ResizeObserver(fit).observe(canvas);
 new IntersectionObserver(([e])=>{visible=e.isIntersecting;render()}).observe(canvas);
 $('.hero').onpointermove=e=>{if(!reduce.matches)tilt=(e.clientY-canvas.getBoundingClientRect().top)/h*1.5-.4};
 reduce.addEventListener('change',render);fit()
 }
 document.querySelectorAll('[data-p]').forEach(b=>b.onclick=()=>pick(+b.dataset.p));pick(0)
}
document.querySelectorAll('.grid a').forEach((a,i)=>a.insertAdjacentHTML('beforeend','<p>'+projects[i].desc+'</p><code>'+projects[i].tech+'</code>'));
import('/interaction.js').then(({playground,observePanels})=>{
 playground(projects);
 if(mode==='fusion') observePanels('.catalog,.screen,.grid a,#lab .picker,.sandbox,#notes details,#about');
 else document.querySelectorAll('#lab,#notes details,#about').forEach(el=>observer.observe(el));
});
$('footer').innerHTML='<a href="/">OpenDay　/　正式首页</a><a href="#">回到顶部 ↑</a>';
