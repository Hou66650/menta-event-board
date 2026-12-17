from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
import os,subprocess,time,json,threading,gzip,datetime,shutil,math,urllib.parse
from pathlib import Path
from collections import deque
A=Path(__file__).parent
R=Path(os.environ['MENTA_RUN_DIR']).resolve(strict=True)
data_disk=os.getenv('MENTA_DATA_DISK','/mnt/disk2')
if not os.path.exists(data_disk):data_disk='/'
store=Path(os.getenv('MENTA_STATE_DIR','/var/lib/menta-event-board'))
store.mkdir(parents=True,exist_ok=True)
def get(p):
 try:return json.loads(p.read_text())
 except Exception:return {}
keys='index,temperature.gpu,utilization.gpu,utilization.memory,memory.used,memory.total,power.draw,power.limit,fan.speed,clocks.sm,clocks.mem,pcie.link.gen.current,pcie.link.width.current'.split(',')
def gpu():
 s=subprocess.run(['/usr/bin/nvidia-smi','--query-gpu='+','.join(keys),'--format=csv,noheader,nounits'],capture_output=True,timeout=2,text=True,check=True).stdout
 def val(x):
  try:return float(x)
  except:return None
 return [[val(a)for a in line.split(',')]for line in s.strip().splitlines()if line.strip()]
def io():
 cpu=list(map(int,open('/proc/stat').readline().split()[1:9]))
 net=[list(map(int,l.split(':')[1].split()))for l in open('/proc/net/dev')if ':'in l and l.strip().split(':')[0]!='lo']
 disks=[l.split()for l in open('/proc/diskstats') if l.split()[2]in ('sdb','nvme0n1','sda')]
 return time.time(),sum(cpu),cpu[3]+cpu[4],sum(v[0]for v in net),sum(v[8]for v in net),sum(int(v[5])*512 for v in disks),sum(int(v[9])*512 for v in disks)
def host(prev,now):
 t,c,i,rx,tx,rd,wr=[b-a for b,a in zip(now,prev)];mem={l.split(':')[0]:int(l.split()[1])/1048576 for l in open('/proc/meminfo')}
 return [round(x,3)for x in [100*(1-i/max(1,c)),mem['MemTotal']-mem['MemAvailable'],mem['MemTotal'],*[v/max(.01,t)/1e6 for v in (rx,tx,rd,wr)],*[shutil.disk_usage(p).free/2**30 for p in (data_disk,R,'/','/dev/shm')],os.getloadavg()[0]]]
def rows(p):
 if p.exists():
  with p.open()as f:
   for l in f:
    try:yield json.loads(l)
    except:continue
hist=deque(rows(store/'systems.jsonl'),maxlen=3600);snap={}
plan=get(R/'plan5.json')
names=get(A/'names.json')
steps=get(A/'visits.json')
if not plan or not isinstance(steps,list) or len(steps)!=plan['epoch_steps']+1 or steps[0]!=0 or steps[-1]!=plan['epoch_long']:
 raise ValueError('Check plan5.json and regenerate visits.json for this schedule')
def collect():
 global snap
 prev=io()
 while True:
  t=time.time()
  try:
   try:g=gpu()
   except:g=[]
   curr=io();sys=host(prev,curr);prev=curr
   z=[round(t,2),g,sys];hist.append(z)
   if (store/'systems.jsonl').exists()and (store/'systems.jsonl').stat().st_size>32*1024*1024:
    with open(store/'compact.tmp','w')as log:
     for row in list(hist)[:-1]:print(json.dumps(row,separators=(',',':')),file=log)
    (store/'compact.tmp').replace(store/'systems.jsonl')
   with open(store/'systems.jsonl','a')as f:print(json.dumps(z,separators=(',',':')),file=f)
   p,conf,rt,ck,stream,history,done,fail=[get(R/x)for x in ('progress.json','monitor-run.json','runtime.json','checkpoint.json','stream5.json','history.json','train.done','failed.json')]
   points=list(rows(R/'monitor.jsonl'))
   step=p.get('step',0);age=t-p.get('time',t)
   status='已完成' if done.get('step')==plan['steps'] else '失败' if fail else '进程停止' if not Path('/proc/'+str(rt.get('pid',-1))).is_dir() else '数据停滞' if age>90 else '训练中'
   alerts=[]
   if status not in ('训练中','已完成'):alerts.append(status+' · 请核查任务日志')
   if len(g)!=4:alerts.append('GPU 遥测不完整')
   if any((v[1]or 0)>=83 for v in g):alerts.append('GPU 温度 ≥ 83 °C')
   if p.get('bad',0):alerts.append('累计跳过 '+str(p['bad'])+' 条录音')
   if sys[8]<5:alerts.append('训练盘可用空间不足 5 GiB')
   if status=='训练中'and age>30:alerts.append('训练日志超过 30 秒未更新')
   if status=='训练中'and t-stream.get('time',0)>25 and stream.get('ready',0)<step+2 and step<plan['steps']-2:alerts.append('145 数据流等待补充')
   if step-ck.get('step',0)>275:alerts.append('检查点滞后')
   if len(points)>1:
    lo=points[max(0,len(points)-61)]
    rate=64*(step-lo['step'])/max(.01,p['elapsed']-lo['elapsed'])
   else:rate=0
   p.update(epoch=max(1,(step-1)//plan['epoch_steps']+1),epoch_step=(step-1)%plan['epoch_steps']+1 if step else 0)
   snap=dict(time=t,status=status,alerts=alerts,plan=plan,names=names,visits=steps[step%plan['epoch_steps']]+(step//plan['epoch_steps'])*plan['epoch_long'],latest=p,config=conf,runtime=rt,ck=ck,stream=stream,val=history.get('history',[]),train=points,rate=rate)
  except Exception as e:print(type(e).__name__,str(e)[:150],flush=True)
  time.sleep(max(.3,3-time.time()+t))
class Web(BaseHTTPRequestHandler):
 def log_message(self,*args):pass
 def do_GET(self):
  u=urllib.parse.urlsplit(self.path)
  if u.path=='/favicon.ico':
   self.send_response(204);self.end_headers();return
  if u.path=='/api/live':
   try:st=int(urllib.parse.parse_qs(u.query).get('step',['-1'])[0]);at=float(urllib.parse.parse_qs(u.query).get('since',['0'])[0])
   except:return self.send_error(400)
   obj=snap
   if not obj:return self.send_error(503)
   data=dict(obj,train=[v for v in obj['train']if v['step']>st],devices=[row for row in list(hist)if row[0]>at])
   content=json.dumps(data,ensure_ascii=False,allow_nan=False,separators=(',',':')).encode()
   typ='application/json'
  elif u.path=='/api/focus':
   try:content=(R/'focus.json').read_bytes()
   except FileNotFoundError:content=b'{}'
   typ='application/json'
  elif u.path in ('/','/index.html','/main.js','/style.css'):
   path=A/(u.path[1:]or 'index.html')
   content=path.read_bytes();typ={'.js':'application/javascript','.css':'text/css','.html':'text/html'}[path.suffix]
  else:return self.send_error(404)
  self.send_response(200)
  if 'gzip'in self.headers.get('Accept-Encoding',''):
   content=gzip.compress(content,compresslevel=2);self.send_header('Content-Encoding','gzip')
  self.send_header('Cache-Control','no-store');self.send_header('Content-Type',typ+'; charset=utf-8');self.send_header('Content-Length',str(len(content)))
  self.send_header('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-ancestors 'none'")
  self.send_header('X-Content-Type-Options','nosniff');self.end_headers();self.wfile.write(content)
if __name__=='__main__':
 threading.Thread(target=collect,daemon=True).start()
 ThreadingHTTPServer((os.getenv('MENTA_BIND','127.0.0.1'),int(os.getenv('MENTA_PORT','18792'))),Web).serve_forever()
