'use strict';
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)],fmt=n=>Number.isFinite(n)?n.toLocaleString('en-US',{maximumFractionDigits:0}):'—',f=(n,k=2)=>Number.isFinite(n)?n.toFixed(k):'—',pc=(v,k=1)=>f(v*100,k)+'%',tm=(v,sec=true)=>v?new Date(v*1000).toLocaleTimeString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false,hour:'2-digit',minute:'2-digit',...(sec?{second:'2-digit'}:{})}):'—',dur=s=>s>0?(s>=3600?Math.floor(s/3600)+'时 ':'')+Math.floor(s/60%60)+'分 '+Math.floor(s%60)+'秒':'—',last=a=>a.at(-1)||{},sum=a=>a.reduce((b,c)=>b+c,0),mean=a=>sum(a)/Math.max(1,a.length),esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const mint='#4aded0',blue='#69a7ff',violet='#b39aff',gold='#ffbf70',red='#ff808b',colors=[mint,blue,violet,gold];
const icons={home:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',loss:'M2 18l6-7 4 3 9-11M15 3h6v6',data:'M3 6c0-5 18-5 18 0s-18 5-18 0v12c0 5 18 5 18 0V6M3 12c0 5 18 5 18 0',gpu:'M5 5h14v14H5zM9 9h6v6H9zM9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3',check:'M6 3h12v18H6zM9 11l2 2 4-4M9 17h6',export:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',pause:'M8 5v14M16 5v14',play:'M6 4l13 8-13 8z',pulse:'M2 12h4l4-9 4 18 4-9h4',clock:'M12 3a9 9 0 1 0 .01 0M12 7v5l3 2',flag:'M4 21V4c6-4 9 4 16 0v10c-7 4-10-4-16 0',target:'M12 3a9 9 0 1 0 .01 0M12 8a4 4 0 1 0 .01 0',arrow:'M5 12h14m-5-5 5 5-5 5'};
function ico(k,n=16){return '<svg class="ico" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" width="'+n+'" height="'+n+'"><path d="'+icons[k]+'"/></svg>'}
const views=['训练总览','学习质量','数据覆盖','四卡监控','验证与断点'],keys=['overview','quality','data','gpu','validation'];
let tab=Math.max(0,keys.indexOf(location.hash.slice(1))),D,T=[],V=[],G=[],C=[],H=[],P,plan,done=0,pause=false,busy=false,err=false,range=0,smooth=true,filter='',search='',sort='total',plots=[],hover=null;
const card=(s,cl='')=>'<article class="card '+cl+'">'+s+'</article>',row=(a,b='')=>'<div class="row">'+a+b+'</div>',title=(s,r='')=>row('<h2>'+s+'</h2>',r),mut=s=>'<span class="muted">'+s+'</span>',note=s=>'<div class="note">'+s+'</div>',bar=(p,c=mint)=>'<div class="progress"><i style="width:'+Math.min(p*100,100)+'%;--c:'+c+'"></i></div>',line=(s,v)=>'<div class="statline"><span>'+s+'</span><b>'+v+'</b></div>',seg=(items,act,key)=>'<div class="seg">'+items.map(([k,s])=>'<button data-'+key+'="'+k+'" class="'+(k==act?'on':'')+'">'+s+'</button>').join('')+'</div>',grid=(cl,...items)=>'<div class="grid '+cl+'">'+items.join('')+'</div>',pill=s=>'<span class="chip">'+s+'</span>',table=(cols,rows)=>'<div class="tablewrap"><table><thead><tr>'+cols.map(e=>'<th>'+e+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
function spark(a,c){
 if(a.length<2)return '<div class="spark"></div>';
 const lo=Math.min(...a),hi=Math.max(...a),points=a.map((v,i)=>f(200*i/(a.length-1),1)+','+f(hi===lo?15:28-25*(v-lo)/(hi-lo),1)).join(' ');
 return '<svg class="spark" viewBox="0 0 200 32" preserveAspectRatio="none"><polygon fill="'+c+'" opacity=".075" points="0,32 '+points+' 200,32"/><polyline points="'+points+'" stroke="'+c+'" stroke-width="1.65" vector-effect="non-scaling-stroke" fill="none" stroke-linejoin="round"/></svg>'
}
function stat(icon,name,val,desc,arr,c){return card('<div class="caption" style="color:'+c+'">'+ico(icon)+'<span style="color:#b4c4d7">'+name+'</span></div><div class="value">'+val+'</div><div class="desc">'+desc+'</div>'+spark(arr,c),'stat')}
const tr=(k,n=48)=>T.slice(-n).map(r=>r[k]),gpuTrail=(idx,k,n=55)=>G.slice(-n).map(g=>g[1].find(a=>a[0]===idx)?.[k]).filter(Number.isFinite);
function training(k){const a=T.filter(z=>z.step>=Math.max(0,range?P.step-range:0));let y=null;return a.map(o=>{y=y==null||!smooth?o[k]:.8*y+.2*o[k];return [o.step,y]})}
function valid(k){return V.filter(z=>z.step>=Math.max(0,range?P.step-range:0)).map(o=>[o.step,o[k]])}
function graph(sets,opt={}){
 const id=plots.length;plots.push({sets,opt});return '<div class="legend">'+sets.map(([t,c,arr])=>'<span><i style="background:'+c+'"></i>'+t+' <b>'+((opt.format||((v)=>f(v,4)))(arr.at(-1)?.[1]))+'</b></span>').join('')+'</div><div class="plot" data-chart="'+id+'" style="height:'+(opt.height||240)+'px"><canvas></canvas><div class="tip" hidden></div></div>'
}
function draw(el){
 let {sets,opt}=plots[+el.dataset.chart], canvas=el.firstChild,ctx=canvas.getContext('2d'),w=el.clientWidth,h=el.clientHeight,dpr=Math.min(devicePixelRatio,2),l=opt.left||48,r=w-18,t=12,b=h-29;canvas.width=w*dpr;canvas.height=h*dpr;ctx.scale(dpr,dpr);
 const points=sets.flatMap(s=>s[2]).filter(a=>Number.isFinite(a[1]));if(!points.length){ctx.fillStyle='#899db6';ctx.fillText('等待采样',30,40);return}
 const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);let x0=Math.min(...xs),x1=Math.max(...xs),lo=Math.min(...ys),hi=Math.max(...ys),p=(hi-lo||Math.abs(hi)*.1||1)*.12;
 lo=opt.min??(lo>=0?Math.max(0,lo-p):lo-p);hi=opt.max??(hi+p);if(x1===x0)x1++;if(hi===lo)hi++;
 const X=x=>l+(x-x0)/(x1-x0)*(r-l),Y=y=>b-(y-lo)/(hi-lo)*(b-t),xf=v=>opt.clock?tm(v,false):fmt(v),yf=opt.yf||((v)=>f(v,hi-lo<.1?3:2));
 ctx.font='11px "Segoe UI",sans-serif';ctx.fillStyle='#8296ae';ctx.textAlign='right';ctx.textBaseline='middle';ctx.lineWidth=1;
 for(let i=0;i<=4;i++){let q=lo+(hi-lo)*i/4,y=Y(q);ctx.fillText(yf(q),l-9,y);ctx.strokeStyle='#263449';ctx.setLineDash([3,4]);ctx.beginPath();ctx.moveTo(l,y);ctx.lineTo(r,y);ctx.stroke()}
 ctx.setLineDash([]);let ticks=w<450?3:6;for(let i=0;i<=ticks;i++){ctx.textAlign=i===ticks?'right':i===0?'left':'center';ctx.fillText(xf(x0+(x1-x0)*i/ticks),l+(r-l)*i/ticks,h-10)}
 if(opt.ref!=null){ctx.strokeStyle='#d7e5ff66';ctx.setLineDash([7,5]);ctx.beginPath();ctx.moveTo(l,Y(opt.ref));ctx.lineTo(r,Y(opt.ref));ctx.stroke();ctx.setLineDash([])}
 for(let [label,c,a,markers]of sets){if(!a.length)continue;const path=new Path2D();a.forEach(([x,y],j)=>path[j?'lineTo':'moveTo'](X(x),Y(y)));ctx.strokeStyle=c;ctx.lineJoin='round';ctx.lineWidth=markers?2.3:1.8;ctx.stroke(path);
 if(c===sets[0][1]&&opt.fill!==false){let gr=ctx.createLinearGradient(0,t,0,b);gr.addColorStop(0,c+'35');gr.addColorStop(1,c+'00');path.lineTo(X(last(a)[0]),b);path.lineTo(X(a[0][0]),b);path.closePath();ctx.fillStyle=gr;ctx.fill(path)}
 for(const [x,y]of markers?a:a.slice(-1)){ctx.fillStyle='#101925';ctx.strokeStyle=c;ctx.lineWidth=2;ctx.beginPath();ctx.arc(X(x),Y(y),3.3,0,Math.PI*2);ctx.fill();ctx.stroke()}}
 let tip=el.lastChild;tip.hidden=true;
 if(hover&&hover.id===el.dataset.chart){
  let x=Math.min(r,Math.max(l,hover.x)),q=x0+(x-l)/(r-l)*(x1-x0);ctx.strokeStyle='#9eb3cc77';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x,t);ctx.lineTo(x,b);ctx.stroke();
  tip.hidden=false;tip.style.left=Math.max(0,Math.min(x+10,w-205))+'px';tip.style.top='6px';tip.innerHTML='<b>'+(opt.clock?tm(q):'Step '+fmt(q))+'</b>';
  for(const [label,c,a,markers]of sets){if(!a.length)continue;let v=a.reduce((p,o)=>Math.abs(p[0]-q)<Math.abs(o[0]-q)?p:o);ctx.fillStyle=c;ctx.beginPath();ctx.arc(X(v[0]),Y(v[1]),4,0,Math.PI*2);ctx.fill();tip.innerHTML+='<div style="color:'+c+'">'+label+'　'+(opt.format||((x)=>f(x,4)))(v[1])+(markers?'　@ '+v[0]:'')+'</div>'}
 }
}
function chartTools(){return '<div class="flex">'+seg([[0,'全程'],[500,'500 步'],[100,'100 步']],range,'range')+'<button data-smooth="1" style="color:'+(smooth?mint:'#ced9e5')+'">'+(smooth?'已平滑':'原始')+'</button></div>'}
function trend(k,caption,info,opt={}){
 return card(title(caption,opt.tools?chartTools():'')+graph([['训练'+(smooth?' · EMA':''),mint,training(k)],['验证',violet,valid(k),true]],opt)+note(info))
}
function head(){
 const left=Math.max(0,plan.total-done),eta=left/D.rate;
 $('#hero').innerHTML=row('<div><div class="eyebrow">MENTA-V3　 /　 SELF-SUPERVISED　 ·　 01</div><div class="flex"><h1>跨窗事件自监督训练</h1><span class="tag '+(['已完成','训练中'].includes(D.status)?'':'warn')+'"><i class="dot"></i>'+D.status+'</span></div><div class="meta">144 训练节点<i></i>4 × RTX 3090<i></i>全局批量 64<i></i>第 '+P.epoch+' / '+plan.epochs+' 轮 · '+pc(P.epoch_step/plan.epoch_steps,1)+'<i></i>冻结 V3 基座</div></div>','<div class="eta">'+mut('预计剩余')+'<b>'+(D.status==='训练中'&&D.rate>0?dur(eta):'—')+'</b><div class="meta">已运行 '+dur(P.elapsed)+'　·　'+(left&&D.rate>0&&D.status==='训练中'?'预计 '+new Date((D.time+eta)*1000).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false})+' 完成':'训练计划 '+plan.epochs+' 轮')+'</div></div>')
}
function overview(){
 const v=last(V),pct=done/plan.total,rate=D.rate,util=mean(C.map(a=>a[2]));
 const stats=grid('stats',card(row('<div class="caption">'+ico('flag')+'训练进度</div>','<b class="perc">'+pc(pct,2)+'</b>')+'<div class="value">'+fmt(P.step)+'<small>/ '+fmt(plan.steps)+' 步</small></div>'+bar(pct)+'<div class="desc">'+fmt(done)+' / '+fmt(plan.total)+' 次访问</div>','stat'),
 stat('pulse','训练损失',f(P.loss,4),'最近 '+P.batches+' 步均值',tr('loss'),mint),
 stat('check','验证损失',f(v.loss,4),'第 '+fmt(v.step)+' 步 · 固定 256 条',V.map(o=>o.loss),violet),
 stat('target','时序判别胜率',pc(v.acc),'验证集 · 随机基准 50%',V.map(o=>o.acc),blue),
 stat('clock','训练吞吐',f(rate,1)+'<small>条 / 秒</small>','滚动均速 · '+f(P.seconds*1000,0)+' ms / 步',tr('speed'),gold));
 const gpu=card(title('GPU 实时负载',pill('平均 '+f(util,0)+'%'))+'<div class="sub">RTX 3090　·　24 GiB / 卡</div>'+C.map(([i,t,u,m,used,cap,pw])=>'<div class="gpurow">'+row('<span class="gname">GPU '+i+'</span>'+spark(gpuTrail(i,2),colors[i]),'<b class="num" style="color:'+colors[i]+'">'+u+'%</b>'+mut(t+'°C')+mut(f(pw,0)+' W'))+'<div class="usage">显存 '+bar(used/cap,colors[i])+f(used/1024,1)+' / 24 GiB</div></div>').join('')+note(row('总功耗　'+fmt(sum(C.map(a=>a[6])))+' W','<button data-view="3">四卡详情 '+ico('arrow',14)+'</button>')));
 return stats+grid('two',trend('loss','损失趋势','横轴为训练步数　·　验证点保留原值　·　最佳 '+f(D.ck.best,4)+'　·　最近断点 '+fmt(D.ck.step)+' 步',{tools:true,height:300}),gpu)+grid('two',trend('acc','真实排列 vs. 错误排列','同一中心，打乱外围六窗。胜率衡量顺序识别能力，不代表 NG 检出率。',{min:0,max:1,ref:.5,yf:v=>pc(v,0),format:v=>pc(v),height:182}),sources())+
 grid('halves',components(),operations())
}
function sources(){
 let n=sum(plan.counts.slice(0,13)),a=sum(P.counts.slice(0,13));return card(title('累计采样进度',pill('每轮 '+fmt(plan.epoch_total)+' 条'))+[['V4-G 历史库',a,n,mint],['SONTIA 145',done-a,plan.total-n,blue]].map(([k,v,m,c])=>'<div class="source">'+row('<b class="mini">'+k+'</b>',mut(fmt(v)+' / '+fmt(m))+'<b style="color:'+c+'">'+pc(v/m,2)+'</b>')+bar(v/m,c)+'</div>').join('')+'<div class="split"><div>'+mut('完整七窗 · 已访问')+'<strong>'+fmt(D.visits)+'</strong></div><div>'+mut('单窗 · 已访问')+'<strong>'+fmt(done-D.visits)+'</strong></div></div>'+note(row('已跳过 '+P.bad+' 条','<button data-view="2">项目明细 '+ico('arrow',14)+'</button>')))}
function components(){
 let a=[['局部掩码',P.local,1,mint],['跨窗预测',P.context,.8,blue],['错序对比',P.order,.3,violet]];
 return card(title('损失构成',pill('加权后'))+'<div class="bar">'+a.map(([k,v,m,c])=>'<span style="width:'+pc(v*m/P.loss,4)+';background:'+c+'"></span>').join('')+'</div>'+a.map(([k,v,m,c])=>line('<span style="color:'+c+'">●</span>　'+k+' × '+m,f(v*m,4)+'　'+pc(v*m/P.loss))).join('')+note('基于最近记录的训练批次。不同分量的量纲与优化难度不同。'))}
function operations(){
 return card(title('训练链路',pill(D.alerts.length?'存在提醒':'运行指标'))+line('学习率',P.lr.toExponential(3))+line('梯度范数 · 裁剪前',f(P.grad,4))+line('等待数据',f(P.wait*1000,2)+' ms / 步')+line('145 流式供数 · 预取估计',fmt(Math.min(96,Math.max(0,D.stream.ready-P.step)))+' 步')+line('检查点落后',fmt(P.step-D.ck.step)+' 步')+line('下一次验证',P.step===plan.steps?'已完成':fmt(Math.min(plan.steps,(Math.floor(P.step/plan.epoch_steps)+1)*plan.epoch_steps,P.step<100?100:250*(Math.floor(P.step/250)+1)))+' 步'))}
function quality(){return grid('halves',components(),operations(),trend('acc','时序判别胜率','同一中心的真实排列得分超过错序对照的比例。',{min:0,max:1,ref:.5,yf:v=>pc(v,0),format:v=>pc(v)}),card(title('训练速度与数据等待')+graph([['每步耗时',blue,training('seconds').map(([i,v])=>[i,v*1000])],['等待数据',gold,training('wait').map(([i,v])=>[i,v*1000])]],{min:0,yf:fmt,format:v=>f(v,2)+' ms'})+note('输入等待为各卡平均值，整体步时取主卡记录。')),...['local','context','order','margin','grad','lr'].map((k,i)=>i<4?trend(k,['局部掩码损失','跨窗预测损失','错序对比损失','真实排列分数优势'][i],'按训练步对齐 · 验证集固定 256 条',{tools:!i}):card(title(i===4?'梯度范数':'学习率')+graph([['训练',blue,training(k)]],i===4?{}:{format:v=>v.toExponential(2),yf:v=>v.toExponential(0),left:57}))))}
function projectRows(){
 let rows=plan.projects.map((n,i)=>({name:D.names[n]||n.split('/')[1],source:n.split('/')[0],v:P.counts[i],total:plan.counts[i]})).filter(o=>(!filter||o.source===filter)&&o.name.toLowerCase().includes(search.toLowerCase()));
 rows.sort((x,y)=>sort==='pct'?y.v/y.total-x.v/x.total:y[sort]-x[sort]);
 return table(['项目 / 来源组','节点','五轮计划访问','已访问','剩余次数','占全量','访问进度'],rows.map(({name,source,v,total})=>[esc(name),pill(source),fmt(total),fmt(v),fmt(total-v),pc(total/plan.total,2),bar(v/total,source==='145'?blue:mint)+pc(v/total,2)]))+note('匹配 '+rows.length+' 组 · 按来源分别列出，同一产品可能在不同库出现。访问量包含解码跳过项。')
}
function dataPage(){
 return grid('halves',sources(),card(title('训练输入结构',pill('44.1 kHz'))+[['七窗连续上下文',D.visits,plan.long,mint],['短录音 · 单窗',done-D.visits,plan.short,blue]].map(([k,v,n,c])=>'<div class="source">'+row('<b>'+k+'</b>',mut(fmt(v)+' / '+fmt(n)))+bar(v/n,c)+'</div>').join('')+line('累计访问窗口',fmt(6*D.visits+done))+line('成功读取次数',fmt(done-P.bad))+note('每轮重新裁剪、随机掩码和错序。单窗约 0.517 秒，只有完整七窗参与跨窗预测与错序对比。')))+card(title('五轮累计采样进度','<div class="flex"><input id="q" placeholder="搜索项目…" value="'+esc(search)+'">'+seg([['','全部'],['144','144'],['145','145']],filter,'filter')+'<select id="sort">'+[['total','按总量'],['v','按访问量'],['pct','按覆盖率']].map(([k,t])=>'<option value="'+k+'" '+(k===sort?'selected':'')+'>'+t+'</option>').join('')+'</select></div>')+'<div id="plist">'+projectRows()+'</div>')+
 grid('halves',chartHost('网络传输 · MB/s',[[3,'接收'],[4,'发送']]),chartHost('磁盘吞吐 · MB/s',[[5,'读取'],[6,'写入']]))
}
function chartHost(label,items){return card(title(label)+graph(items.map(([k,s],i)=>[s,colors[i],G.map(o=>[o[0],o[2][k]])]),{clock:true,min:0,yf:v=>f(v,1),format:v=>f(v,2),height:185}))}
document.addEventListener('input',e=>{if(e.target.id==='q'){search=e.target.value;$('#plist').innerHTML=projectRows()}});
document.addEventListener('change',e=>{if(e.target.id==='sort'){sort=e.target.value;$('#plist').innerHTML=projectRows()}});
function gpus(){return grid('four gpus',...C.map(([i,t,u,m,v,cap,pw,lim,fan,cl,mc,gen,width])=>card(title('GPU '+i,pill('RTX 3090'))+'<div class="gauge"><div class="ring" style="--c:'+colors[i]+';--p:'+u+'%"><b>'+u+'%</b></div><div>'+t+'°C<br>'+f(pw,0)+' W</div></div>'+line('显存',f(v/1024,1)+' / 24 GiB')+line('显存活动',m+'%')+line('风扇',fan+'%')+line('核心频率',fmt(cl)+' MHz')+line('显存频率',fmt(mc)+' MHz')+line('PCIe','Gen '+gen+' × '+width))))+grid('halves',...[[2,'计算利用率','%'],[1,'核心温度','°C'],[6,'功耗',' W'],[4,'显存占用',' MiB']].map(([k,l,unit])=>card(title(l)+graph([0,1,2,3].map(i=>['GPU '+i,colors[i],G.map(([t,a])=>[t,a.find(w=>w[0]===i)?.[k]]).filter(w=>Number.isFinite(w[1]))]),{clock:true,max:k===2?100:undefined,format:v=>fmt(v)+unit,yf:fmt,fill:false}))),card(title('主机运行状态')+['CPU 占用 %','内存已用 GiB','内存总量 GiB','网络接收 MB/s','网络发送 MB/s','磁盘读取 MB/s','磁盘写入 MB/s','数据盘剩余 GiB','训练盘剩余 GiB','系统盘剩余 GiB','共享内存剩余 GiB','一分钟负载'].map((v,i)=>line(v,f(H[i],1))).join('')),operations())}
function valPage(){return grid('halves',trend('loss','验证损失','256 条固定开发录音。',{tools:true}),card(title('模型快照')+line('最新检查点',fmt(D.ck.step)+' 步')+line('最近保存',tm(D.ck.time))+line('检查点大小',f(D.ck.size/1048576,2)+' MiB')+line('最佳验证损失',f(D.ck.best,6))+line('最佳快照',fmt(V.reduce((x,y)=>x.dev<y.dev?x:y).step)+' 步 · best.pt')+line('可训练参数',fmt(D.runtime.params))+line('冻结参数',fmt(D.runtime.frozen))+note('仅预训练跨窗事件编码器。NG 检出率、误报率、IoU 与专家权重将在监督阶段评估。')))+card(title('验证历史')+table(['步数','时间','总损失','局部掩码','跨窗预测','错序对比','时序胜率','分差'],[...V].reverse().map(v=>[fmt(v.step),tm(v.time),f(v.loss,5),f(v.local,5),f(v.context,5),f(v.order,5),pc(v.acc,2),f(v.margin,4)])))}
function render(){
 if(!D)return;
 P=D.latest;plan=D.plan;V=D.val;C=last(G)[1]||[];H=last(G)[2]||[];done=sum(P.counts);plots=[];
 if(!P.step)return;
 $('#alerts').innerHTML=[...(err?['连接中断，保留最后一次数据，正在重连']:[]),...(pause?['页面刷新已暂停，训练不受影响']:[]),...D.alerts].map(a=>'<div class="alert">'+esc(a)+'</div>').join('');
 head();
 $('nav').innerHTML=views.map((v,i)=>'<button data-view="'+i+'" class="'+(tab===i?'on':'')+'">'+ico(['home','loss','data','gpu','check'][i])+v+'</button>').join('');
 $('#sync').innerHTML=ico(pause?'play':'pause',14)+(pause?'恢复':'暂停刷新');
 const pos=$$('.tablewrap').map(t=>[t.scrollLeft,t.scrollTop]);$('#view').innerHTML=([overview,quality,dataPage,gpus,valPage][tab])();
 $$('.tablewrap').forEach((t,i)=>{if(pos[i])t.scrollTo(...pos[i])});$$('.plot').forEach(el=>{draw(el);el.onpointermove=e=>{hover={x:e.clientX-el.getBoundingClientRect().left,id:el.dataset.chart};draw(el)};el.onpointerleave=()=>{hover=null;if(el.isConnected)draw(el)}});
 $('#stamp').textContent='数据时间 '+tm(D.time)+' CST　·　每 3 秒刷新　·　训练每 5 步记录';
}
async function pull(){
 if(busy||pause)return;busy=true;
 try{
 let r=await fetch('/api/live?step='+(last(T).step||0)+'&since='+(last(G)[0]||0),{signal:AbortSignal.timeout(7000)});if(!r.ok)throw Error();
 let b=await r.json();if(pause)return;D=b;T.push(...b.train);G.push(...b.devices);G=G.slice(-3600);err=false;
 }catch(e){err=true;if(!D)$('#view').innerHTML='<div class="loading">暂时无法获取指标，正在重连…</div>'}
 finally{busy=false}
 if(!document.activeElement.matches('input,select'))render()
}
function navigate(n){tab=n;location.hash=keys[n];hover=null;render();scrollTo(0,0)}
window.onhashchange=()=>{tab=Math.max(0,keys.indexOf(location.hash.slice(1)));render()};
document.onclick=e=>{let b=e.target.closest('button');if(!b)return;const d=b.dataset;
 if('filter'in d){filter=d.filter;render()} if('view'in d)navigate(+d.view);
 if('range'in d){range=+d.range;render()}
 if('smooth'in d){smooth=!smooth;render()}
 if(b.id==='sync'){pause=!pause;hover=null;render();if(!pause)pull()}
 if(b.id==='export')$('#modal').showModal();
 if(b.id==='close')$('#modal').close();
 if(d.csv)download(d.csv)
};
$('#export').innerHTML=ico('export')+'导出';$('#sync').textContent='暂停刷新';
$('#downloads').innerHTML=['训练曲线','固定验证集','逐卡遥测','项目覆盖'].map((v,i)=>'<button data-csv="'+i+'">'+v+' · CSV '+ico('export')+'</button>').join('');
function download(k){
 const items=[()=>T,()=>V,()=>G.flatMap(([time,cards])=>cards.map(([gpu,temp,util,mem_util,used_MiB,total_MiB,watts,power_limit,fan,sm_MHz,mem_MHz,pcie_gen,pcie_width])=>({time,gpu,temp,util,mem_util,used_MiB,total_MiB,watts,power_limit,fan,sm_MHz,mem_MHz,pcie_gen,pcie_width}))),()=>plan.projects.map((name,i)=>({project:D.names[name]||name,source:name.split('/')[0],visits:P.counts[i],total:plan.counts[i]}))][+k]();
 if(!items.length)return;let names=Object.keys(items[0]),s=[names,...items.map(o=>names.map(a=>o[a]))].map(row=>row.map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(',')).join('\r\n');
 let a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+s],{type:'text/csv'}));a.download='MENTA-V3-'+['train','validation','gpu','coverage'][k]+'-'+P.step+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);$('#modal').close()
}
window.addEventListener('resize',()=>$$('.plot').forEach(draw));pull();setInterval(pull,3000);