"""Check a dialogue file against the limits in brief.md."""
import re,sys
EX={'calm','happy','fierce','shout','hurt','surprised','worried'}
bad=0
for f in sys.argv[1:]:
    part=None; n={}; ans=0; branch=0; longest={}
    for i,l in enumerate(open(f),1):
        l=l.rstrip()
        if l.startswith('## '): part=l[3:].strip(); n[part]=0; branch=0; longest[part]=0; continue
        if not l.strip() or part is None: continue
        m=re.match(r'^(\* |  )?([A-Z]+)(?: \((\w+)\))?: (.+)$',l)
        if not m: print(f,i,'format:',l); bad=1; continue
        pre,who,ex,t=m.groups()
        if len(t)>90: print(f,i,len(t),'chars:',t); bad=1
        if ex and ex not in EX: print(f,i,'expression',ex); bad=1
        if who not in('PEBBLE','BORR','ULF','TIKK','ORM'): print(f,i,'speaker',who); bad=1
        if pre=='* ': ans+=1; branch=1; longest[part]=max(longest[part],branch)
        elif pre=='  ': branch+=1; longest[part]=max(longest[part],branch)
        else: n[part]+=1
    tot={p:n[p]+longest[p] for p in n}
    if not 6<=tot.get('offer',0)<=10 or not 4<=tot.get('served',0)<=6 or ans not in(2,3): bad=1; print(f,'size wrong')
    print(f,'longest path',tot,'answers',ans)
sys.exit(bad)
