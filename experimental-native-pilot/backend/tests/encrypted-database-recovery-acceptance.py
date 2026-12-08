"""Restore only the independently decrypted fictional copy into a fresh volume."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import secrets
import subprocess
import time
import sys
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'deployment/original/rehearsal'))
from verifier_runtime import install_verifier, fixture_arguments
from network_allocation import add_network_arguments, validate_pair, create_reviewed_network

p=argparse.ArgumentParser();p.add_argument('--crypto-result',type=Path,required=True);p.add_argument('--accepted-amd64',type=Path,required=True);p.add_argument('--output',type=Path,required=True);add_network_arguments(p);a=p.parse_args()
ipv4,ipv6=validate_pair(a.ipv4_subnet,a.ipv6_subnet)
repo=Path(__file__).resolve().parents[2];crypto=json.loads(a.crypto_result.read_text());prior=json.loads((a.accepted_amd64/'execution-03/acceptance.json').read_text())
assert crypto['result']=='passed' and crypto['databaseRestoreStarted'] is False
native=Path(crypto['verifiedNativeDirectory']);verified=json.loads((native.parent/'verified-bundle.json').read_text())
assert verified['receiptSha256']==crypto['receiptPin']['sha256'] and verified['nativeArchiveSha256']==crypto['sourceArchiveSha256']
out=a.output;out.mkdir(mode=0o700);env=os.environ.copy();env.pop('DOCKER_CONTEXT',None)
env.update(DOCKER_HOST='unix:///Users/jamesdykstra/.colima/birdeye-recovery/docker.sock',DOCKER_CONFIG='/Users/jamesdykstra/.config/docuscout-recovery/docker-cli')
suffix=secrets.token_hex(4);prefix='docuscout-encrypted-'+suffix;ip=str(ipv6.network_address+0x21)
images={k:prior['images'][v]['Id'] for k,v in [('app','docuscout-original-amd64:306f20984800'),('pg','docuscout-postgres-amd64:306f20984800'),('tools','docuscout-amd64-rehearsal-tools:306f20984800')]}
record=dict(startedAt=time.time(),stages=[],containers=[],volumes=[],network=prefix,images=images,sourceRuntimeAvailable=False,sourceVolumeMounted=False,externalStorageVerified=False)
counter=0


def save(): (out/'acceptance.json').write_text(json.dumps(record,indent=2)+'\n')
def docker(*args,expected=0,timeout=120):
    global counter
    counter+=1;t=time.monotonic();r=subprocess.run(['docker',*args],env=env,text=True,capture_output=True,timeout=timeout)
    (out/f'command-{counter:03d}.json').write_text(json.dumps({'command':['docker',*args],'exitCode':r.returncode,'stdout':r.stdout,'stderr':r.stderr,'elapsedSeconds':round(time.monotonic()-t,4)},indent=2)+'\n')
    if expected is not None: assert r.returncode==expected,(counter,r.stderr[-300:])
    return r
def inspect(name): return json.loads(docker('inspect',name).stdout)[0]
def stage(name):record['stages'].append(name);save();print('PASS',name,flush=True)
def create(name,image,opts,cmd):
    docker('create','--name',name,'--platform','linux/amd64','--memory','512m','--memory-swap','512m','--cpus','1','--label','docuscout.encrypted-rehearsal='+suffix,*opts,image,*cmd)
    record['containers'].append(name);save();docker('start',name)
def stop(name):
    if inspect(name)['State']['Running']:docker('stop','--time','20',name)
    assert not inspect(name)['State']['Running']


helper,pg,tools,app=[prefix+'-'+x for x in ['bootstrap','postgres','tools','app']]
try:
    for image in images.values():assert json.loads(docker('image','inspect',image).stdout)[0]['Architecture']=='amd64'
    old=[n for n in prior['containers'] if n.endswith('-source-pg') or '-app-' in n]
    assert all(not inspect(n)['State']['Running'] for n in old)
    record['unavailableSourceContainers']=old
    record['networkAllocation']=create_reviewed_network(docker,prefix,str(ipv4),str(ipv6),out);save()
    for kind in ['data','recovery','guard']:
        name=prefix+'-'+kind
        check=docker('volume','inspect',name,expected=None);assert check.returncode!=0
        docker('volume','create','--label','docuscout.encrypted-rehearsal='+suffix,name);record['volumes'].append(name)
    data,private,guard=record['volumes'];save()
    create(helper,images['pg'],['--network','none','--user','0','--entrypoint','sh','--mount','type=volume,src='+data+',dst=/data'],['-c','trap "exit 0" TERM INT; while :; do sleep 1 & wait $!; done'])
    docker('exec',helper,'sh','-ec','test ! -e /data/pgdata; install -d -o postgres -g postgres -m 700 /data/pgdata /data/config /data/tls; chown postgres:postgres /data')
    for file in ['postgresql.conf','pg_hba.conf']:docker('cp',str(repo/'deployment/original'/file),helper+':/data/config/'+file)
    docker('exec',helper,'sh','-ec','chown postgres:postgres /data/config/*; gosu postgres initdb -D /data/pgdata --encoding=UTF8 --locale=C.UTF-8 --auth-local=peer --auth-host=scram-sha-256 > /data/initdb.log')
    docker('exec','--user','postgres',helper,'sh','-ec','umask 077; openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj /CN=fictional-encrypted-recovery -keyout /data/tls/server.key -out /data/tls/server.crt')
    docker('exec','--user','postgres',helper,'pg_ctl','-D','/data/pgdata','-o',"-c listen_addresses='' -c unix_socket_directories=/tmp",'-l','/data/bootstrap.log','-w','start')
    docker('exec','--user','postgres',helper,'psql','-h','/tmp','-U','postgres','-v','ON_ERROR_STOP=1','-c',"CREATE ROLE docuscout_recovery LOGIN SUPERUSER PASSWORD 'FictionalRecoveryOnly2893'; CREATE ROLE docuscout_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD 'FictionalAppOnly2893';")
    docker('exec','--user','postgres',helper,'createdb','-h','/tmp','-U','postgres','-T','template0','-O','docuscout_recovery','docuscout_restore_production')
    docker('exec','--user','postgres',helper,'pg_ctl','-D','/data/pgdata','-m','fast','-w','stop');stop(helper)
    create(pg,images['pg'],['--network',prefix,'--ip6',ip,'--read-only','--tmpfs','/tmp:mode=1777','--tmpfs','/var/run/postgresql:uid=999,gid=999,mode=0775','-e','PGDATA=/data/pgdata','--mount','type=volume,src='+data+',dst=/data'],[])
    create(tools,images['tools'],['--network',prefix,'--read-only','--tmpfs','/tmp:mode=1777','--mount','type=volume,src='+private+',dst=/private','--mount','type=volume,src='+guard+',dst=/guards','-e','SOURCE_HOST='+ip,'-e','RESTORE_HOST='+ip],['/app/backend/tests/relay.cjs'])
    # Only the authenticated/decrypted bundle enters the new operator volume.
    docker('cp',str(native),tools+':/private/backup')
    docker('cp',str(a.accepted_amd64/'execution-03/private-copy/workflow.json'),tools+':/private/workflow.json')
    docker('exec','--user','0',tools,'cp','/app/backend/tests/outbound-guard.cjs','/guards/outbound-guard.cjs')
    docker('exec','--user','0',tools,'chown','-R','postgres:postgres','/private','/guards')
    record['workflowVerifier']=install_verifier(docker,tools,repo);save()
    original_volumes=set(prior['volumes'])
    for name in record['containers']:assert all(m.get('Name') not in original_volumes for m in inspect(name)['Mounts'])
    stage('fresh-isolated-target-without-original-runtime-or-volume')
    def fixture(phase,extras=None,expected=0):
        opts=['-e','PG_FIXTURE_HOST='+ip]
        for k,v in (extras or {}).items():opts+=['-e',k+'='+str(v)]
        return docker('exec',*opts,*fixture_arguments(tools,phase),expected=expected,timeout=700)
    t=time.monotonic()
    fixture('recovery',{'RECOVERY_OPERATION':'restore','RECOVERY_OUTPUT':'restored','SOURCE_IDENTIFIER':'fictional-encrypted-target','RELAY_PORT':55434})
    record['nativeRestoreSeconds']=round(time.monotonic()-t,4)
    fixture('grant');stage('native-restore-from-authenticated-copy-matches-all-content')
    values=dict(NODE_ENV='production',PORT='3000',DOCUSCOUT_SECRET_SOURCE='environment',POSTGRES_URL='postgresql://docuscout_app:FictionalAppOnly2893@docuscout-original-pg.internal:5432/docuscout_restore_production',
                JWT_SECRET='fictional-amd64-access-secret-at-least-32',JWT_REFRESH_SECRET='fictional-amd64-refresh-secret-at-least-32',SKIP_MIGRATIONS='true',SKIP_DB_INIT='true',LOG_STDOUT_ONLY='true',LOG_LEVEL='error',DB_POOL_MAX='5',AWS_EC2_METADATA_DISABLED='true',DOCUSCOUT_WEB_ROOT='/app/web',FRONTEND_URL='https://fictional-docuscout.invalid',ALLOWED_ORIGINS='https://fictional-docuscout.invalid')
    opts=['--network',prefix,'--add-host','docuscout-original-pg.internal:'+ip,'--read-only','--tmpfs','/tmp:mode=1777','--mount','type=volume,src='+guard+',dst=/fixture,readonly']
    for k,v in values.items():opts+=['-e',k+'='+v]
    create(app,images['app'],opts,['node','--require','/fixture/outbound-guard.cjs','dist/standalone.js'])
    origin='http://'+inspect(app)['NetworkSettings']['Networks'][prefix]['IPAddress']+':3000'
    for _ in range(50):
        r=docker('exec',tools,'node','-e',"fetch("+json.dumps(origin+'/ready')+",{headers:{'x-forwarded-proto':'https'},signal:AbortSignal.timeout(1000)}).then(r=>process.exit(r.status===200?0:1)).catch(()=>process.exit(1))",expected=None)
        if r.returncode==0:break
        time.sleep(.2)
    else:raise RuntimeError('Original app failed readiness')
    fixture('verify-workflows',{'APP_ORIGIN':origin,'RESULT_FILE':'encrypted-copy-workflows.json'});stop(app)
    stage('existing-account-quote-cost-approval-and-tenant-continuity')
    fixture('recovery',{'RECOVERY_OPERATION':'inventory','RECOVERY_OUTPUT':'before-rejected-restore','SOURCE_IDENTIFIER':'fictional-encrypted-target','RELAY_PORT':55434})
    r=fixture('recovery',{'RECOVERY_OPERATION':'restore','RECOVERY_OUTPUT':'refused-existing-target','SOURCE_IDENTIFIER':'fictional-encrypted-target','RELAY_PORT':55434},expected=1)
    assert 'DESTINATION_NOT_EMPTY' in r.stderr
    fixture('recovery',{'RECOVERY_OPERATION':'inventory','RECOVERY_OUTPUT':'after-rejected-restore','SOURCE_IDENTIFIER':'fictional-encrypted-target','RELAY_PORT':55434})
    docker('exec',tools,'node','-e',"const f=require('fs'),a=require('assert/strict');const x=JSON.parse(f.readFileSync('/private/before-rejected-restore/inventory.json')),y=JSON.parse(f.readFileSync('/private/after-rejected-restore/inventory.json'));a.deepEqual(x.structure,y.structure);a.deepEqual(x.data,y.data)")
    stage('existing-database-refused-and-all-content-preserved')
    record['result']='passed'
except Exception as error:
    record['result']='failed-preserved';record['failure']=str(error);raise
finally:
    for name in record['containers']:
        try:
            r=docker('logs',name,expected=None);(out/(name+'.log')).write_text(r.stdout+r.stderr);stop(name)
        except Exception as error:record.setdefault('stopErrors',[]).append(type(error).__name__)
    if tools in record['containers']:docker('cp',tools+':/private',str(out/'recovery-evidence'),expected=None)
    record['containersStopped']=all(not inspect(n)['State']['Running'] for n in record['containers'])
    record['volumesRetained']=True;record['finishedAt']=time.time();record['elapsedSeconds']=round(record['finishedAt']-record['startedAt'],4);save()
