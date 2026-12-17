"""Read-only CPU probes of a trusted V3 event training run. Run in its directory."""
import os, time, hashlib, json, sys
from pathlib import Path
os.environ['CUDA_VISIBLE_DEVICES']=''
import torch,numpy as np
from network import Encoder, Events, base,norm
torch.set_num_threads(4)
private=Path("private")
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def put(p,obj):
 temp=p.with_suffix('.fresh')
 temp.write_text(json.dumps(obj,allow_nan=False,separators=(',',':')))
 temp.replace(p)
def read(p):
 return json.loads(Path(p).read_text())
@torch.inference_mode()
def features():
 raw=private/'dev.npy';meta=read(private/'dev.json')
 key=sha(raw)+sha(base)+sha(norm)+sha(Path('network.py'))
 path=private/'focus_cache.pt'
 if path.exists():
  old=torch.load(path,map_location='cpu',weights_only=True)
  if old['key']==key:return old['x'],old['spec'],meta
 e=Encoder().eval()
 x=[];s=[]
 raw=torch.tensor(np.load(raw)).reshape(256,7,-1)
 for j,chunk in enumerate(raw.split(4)):
  y=chunk.flatten(0,1)
  x.append(e(y).reshape(-1,7,4,543))
  z=torch.fft.rfft(y.unfold(-1,1024,256)*torch.hann_window(1024,periodic=False),dim=-1).abs()[:,:,12:186]
  spec=torch.nn.functional.adaptive_avg_pool2d(z.square(),(22,48)).reshape(-1,154,48)
  spec=10*torch.log10(spec+1e-12)
  top=spec.flatten(1).amax(1)[:,None,None]
  s.append(((spec-top+60)*(255/60)).clamp(0,255).byte())
  if j%8==0:print('features',4*(j+1),time.ctime(),flush=True)
 x=torch.cat(x);s=torch.cat(s)
 torch.save(dict(x=x,spec=s,key=key),path.with_suffix('.tmp'))
 path.with_suffix('.tmp').replace(path)
 return x,s,meta
@torch.inference_mode()
def probe(x,s,meta):
 ck=torch.load('latest.pt',map_location='cpu',weights_only=False)
 assert ck['base']==sha(base) and ck['sha']==read('plan5.json')['sha']
 m=Events().eval();m.load_state_dict(ck['model'])
 n=len(x);z=m.inp(x)
 def encode(t):return m.loc(t+m.pos).mean(1)
 u=encode(z.flatten(0,1)).reshape(n,7,128)
 att=[]
 h=u+m.tm
 for layer in m.context.layers:
  q=layer.norm1(h)
  val,weights=layer.self_attn(q,q,q,need_weights=True,average_attn_weights=False)
  att.append(weights)
  h=layer(h)
 assert torch.allclose(m.context.norm(h),m.context(u+m.tm),atol=1e-5)
 att=torch.stack(att,1)
 assert torch.max(abs(att.sum(-1)-1))<.0001
 # 4 fixed, previously held-out permutation indices. The central window stays in place.
 perm=m.perm[[0,13,27,47]]
 def margin(y):
  test=torch.cat((y[:,None],y[:,perm]),1)
  o=m.context(test.flatten(0,1)+m.tm)
  a,b=o[:,:-1],o[:,1:]
  sc=m.order(torch.cat([a,b,(a-b).abs()],-1)).mean((1,2)).view(-1,5)
  return sc[:,0]-sc[:,1:].mean(1)
 base_gap=margin(u)
 changes=[]
 for k in range(4):
  masked=z.clone();masked[:,:,k]=m.hide[0,0]
  mod=encode(masked.flatten(0,1)).view(n,7,128)
  choices=u[:,None].expand(-1,7,-1,-1).clone()
  choices[:,range(7),range(7)]=mod
  change=base_gap[:,None]-margin(choices.flatten(0,1)).view(n,7)
  changes.append(change)
 diff=torch.stack(changes,2)
 def arr(t):return np.round(t.numpy().astype(float),5).tolist()
 def summary(ids):
  return dict(n=len(ids),att=arr(att[ids].mean(0)),effect=arr(diff[ids].mean(0)),sensitivity=arr(diff[ids].abs().mean(0)),gap=round(float(base_gap[ids].mean()),4),win=round(float((base_gap[ids]>0).float().mean()),4))
 groups={'all':summary(list(range(n)))}
 project=np.array([a[1]for a in meta])
 import base64
 for p in sorted(set(project.tolist())):
  ids=np.flatnonzero(project==p).tolist()
  group=summary(ids);group['examples']=[]
  for k in ids[:2]:
   ex=summary([k]);ex.update(index=k+1,spec=base64.b64encode(s[k].numpy().tobytes()).decode())
   group['examples'].append(ex)
  groups[str(p)]=group
 data=dict(step=ck['step'],time=time.time(),groups=groups,permutations=perm.tolist())
 put(Path('focus.json'),data)
 print('published',ck['step'],groups['all']['gap'],len(groups)-1,time.ctime(),flush=True)
 return ck['step']
if __name__=='__main__':
 x,s,meta=features();last=0
 while True:
  current=read('checkpoint.json')['step']
  if current!=last:last=probe(x,s,meta)
  if '--once'in sys.argv or Path('train.done').exists() and read('train.done')['step']==last:break
  time.sleep(12)
